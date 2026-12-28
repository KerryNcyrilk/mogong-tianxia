/**
 * WP-63A 主城佇列牌資料層：把「建造佇列（內政 slots）」與「徵兵佇列（recruitQueue）」
 * 收斂成 HUD 可直接畫的兩三行狀態牌，並記錄「剛完工」的短暫暗金高亮事件。
 *
 * 純資料、零樣式：色票與框線全部留在組件內的 `STYLE`（ui-check 白名單）。
 */
import type { GeneralConfig } from "../../general/types.ts"
import type { InternalState, QueueSlot } from "../../internal/types.ts"
import { remainingOf, type RecruitJob } from "../../config/recruitQueue.ts"

export type QueueCardKind = "build" | "recruit"

export interface QueueCardRow {
  key: string
  kind: QueueCardKind
  /** 建築 id（build）或兵種 id（recruit）；點牌時用來開對應視窗。 */
  target: string
  title: string
  detail: string
  done: boolean
}

/** 完工高亮保留時間：夠玩家睇清「已完工」，又唔會長期壓住佇列。 */
export const QUEUE_DONE_LINGER_MS = 6000

interface DoneEvent {
  at: number
  row: QueueCardRow
}

let doneEvents: DoneEvent[] = []
const listeners = new Set<() => void>()
let version = 0

function bump(): void {
  version += 1
  for (const listener of listeners) listener()
}

/** 給 `useSyncExternalStore` 用的穩定快照：版本號遞增即代表完工牌有變。 */
export function queueCardVersion(): number {
  return version
}

export function subscribeQueueCard(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** 完工記一筆（建造 claim 成功／徵兵批次入庫時呼叫）。 */
export function noteQueueDone(
  input: { kind: QueueCardKind; target: string; title: string },
  now = Date.now(),
): void {
  const row: QueueCardRow = {
    key: `${input.kind}:${input.target}:${now}`,
    kind: input.kind,
    target: input.target,
    title: input.title,
    detail: input.kind === "build" ? "已完工" : "已徵募",
    done: true,
  }
  doneEvents = [...doneEvents.filter((event) => event.at + QUEUE_DONE_LINGER_MS > now), { at: now, row }].slice(-4)
  bump()
}

/** 未過保留期的完工牌。 */
export function listQueueDone(now = Date.now()): QueueCardRow[] {
  return doneEvents
    .filter((event) => event.at + QUEUE_DONE_LINGER_MS > now)
    .map((event) => event.row)
}

/**
 * 新局／測試重置：清空完工牌。
 * 進行中的佇列本身住在 internal.slots 與 recruitQueue，另由各自的 reset 負責。
 */
export function resetQueueCard(): void {
  doneEvents = []
  bump()
}

/** 倒數格式：`00:24`；滿一小時轉 `1:02:03`。 */
export function formatCountdown(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const rest = total % 60
  const pad = (value: number) => String(value).padStart(2, "0")
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${pad(minutes)}:${pad(rest)}`
}

function buildRowOf(slot: QueueSlot): QueueCardRow | null {
  if (!slot.kind) return null
  const level = Math.max(1, Math.floor(slot.levelAtStart) + 1)
  if (slot.status === "done") {
    return {
      key: `build:${slot.id}`,
      kind: "build",
      target: slot.kind,
      title: slot.label,
      detail: "已完工",
      done: true,
    }
  }
  const detail = slot.status === "queued" ? "待建" : formatCountdown(slot.remaining)
  return {
    key: `build:${slot.id}`,
    kind: "build",
    target: slot.kind,
    title: `${slot.label} Lv.${level}`,
    detail,
    done: false,
  }
}

function recruitRowOf(job: RecruitJob, config: GeneralConfig, now: number): QueueCardRow {
  const name = config.troops.find((row) => row.id === job.unit)?.name ?? job.unit
  const left = remainingOf(job, now)
  const finished = left <= 0
  return {
    key: `recruit:${job.id}`,
    kind: "recruit",
    target: job.unit,
    title: finished ? name : `徵募${name}`,
    detail: finished ? "已徵募" : formatCountdown(left),
    done: finished,
  }
}

/** 主城佇列牌全部行：進行中（建造 → 徵兵）在前，剛完工在後。 */
export function queueCardRows(input: {
  internal: InternalState
  jobs: readonly RecruitJob[]
  config: GeneralConfig
  now?: number
  /** 最多顯示幾行（超出只留最前，避免壓住主城）。 */
  limit?: number
}): QueueCardRow[] {
  const now = input.now ?? Date.now()
  const rows: QueueCardRow[] = []
  for (const slot of input.internal.slots ?? []) {
    const row = buildRowOf(slot)
    if (row) rows.push(row)
  }
  for (const job of input.jobs) {
    if (job.status !== "building") continue
    rows.push(recruitRowOf(job, input.config, now))
  }
  const done = listQueueDone(now).filter(
    (event) => !rows.some((row) => row.done && row.kind === event.kind && row.target === event.target),
  )
  const limit = Math.max(1, Math.floor(input.limit ?? 3))
  return [...rows, ...done].slice(0, limit)
}
