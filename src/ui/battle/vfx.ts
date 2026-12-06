import { marchPath } from "../../vfx/march.ts"
import { formatDamage } from "../../sandbox/format.ts"
import type { BoardLog } from "../../combat/board.ts"
import type { UnitType } from "../../combat/types.ts"
import { counterMultiplier } from "../../combat/counter.ts"
import { damageTierOf, tierText, type DamageTier } from "../../vfx/damageTier.ts"

/**
 * WP-26B（DEC-02 打擊感 v2）：戰鬥視覺回饋的純邏輯層。
 *
 * 這裡只做三件事——把戰鬥日誌轉成 VFX 事件、按時間算出位移／透明度／縮放、清理過期事件。
 * 不碰 Pixi、不碰 DOM，故可在 node 環境直接單元測試；渲染由 `BattleCanvas` 的 ticker 消費。
 */

export type VfxKind = "hit" | "crit" | "skill" | "heal" | "move"

export type VfxColor = "white" | "red" | "gold" | "green"

/** 一個已經「發生」的視覺事件；`cell` 是棋盤格座標，像素換算留給畫布。 */
export interface VfxEvent {
  id: number
  kind: VfxKind
  /** 受擊／受治療的部隊 id。 */
  unitId: string
  cell: { x: number; y: number }
  /** 正數，代表傷害或治療量（血量）。 */
  amount: number
  /** P0：本次真實損兵數；有值就以此為飄字主數字，與血池扣減同源。 */
  loss?: number
  /** 已格式化的飄字，例如 `-42 兵`、`暴擊 -4,567 血`、`+88`。 */
  text: string
  color: VfxColor
  /** 受擊方是否我方（決定紅字與震動基準）。 */
  onAlly: boolean
  /** 移動軌跡起點（僅 kind="move" 用；終點在 `cell`）。 */
  from?: { x: number; y: number }
  /** WP-41A：出手方兵種（決定彈道／刀光形態）。 */
  byType?: UnitType
  /** WP-41A：命中瞬間出手方所在格（畫貝茲刀光／箭弧的起點）。 */
  fromCell?: { x: number; y: number }
  /** WP-41A：傷害分級（普通／克制／會心一擊／治療）。 */
  tier?: DamageTier
  /** WP-41B：技能 id（暗金專屬技觸發 Cut-in 用）。 */
  skillId?: string
  bornMs: number
  lifeMs: number
  shakeMs: number
  shakeAmp: number
  flashMs: number
}

/** 緩動：先快後慢（位移、淡出用）。 */
export function easeOutCubic(t: number): number {
  const x = Math.min(1, Math.max(0, t))
  return 1 - Math.pow(1 - x, 3)
}

/** 緩動：超調回彈（壓扁回彈用）。 */
export function easeOutBack(t: number): number {
  const x = Math.min(1, Math.max(0, t))
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2)
}

export const VFX_TIMING = {
  lifeMs: 700,
  critLifeMs: 800,
  shakeMs: 200,
  critShakeMs: 240,
  flashMs: 150,
  shakeAmp: 4,
  critShakeAmp: 7,
  risePx: 34,
  popMs: 120,
  /** 移動軌跡：650ms 內由亮到暗，讓人睇得清棋子由邊行去邊。 */
  trailMs: 650,
  /** WP-26B-GAME-FEEL：命中頓幀（普攻 45ms／暴擊 85ms）。 */
  hitStopMs: 45,
  critHitStopMs: 85,
  /** 擊退位移（純視覺，唔改邏輯座標）。 */
  knockPx: 10,
  critKnockPx: 14,
  knockMs: 260,
  /** 壓扁回彈。 */
  squashMs: 220,
  /** 火花粒子。 */
  sparkMs: 300,
  sparkCount: 8,
} as const

/** 命中頓幀仲有冇剩（由最近一次命中事件起計）。 */
export function hitStopActive(events: readonly VfxEvent[], nowMs: number): boolean {
  let until = 0
  for (const event of events) {
    if (event.kind !== "hit" && event.kind !== "crit" && event.kind !== "skill") continue
    const stop = event.kind === "crit" ? VFX_TIMING.critHitStopMs : VFX_TIMING.hitStopMs
    until = Math.max(until, event.bornMs + stop)
  }
  return nowMs < until
}

/** 擊退：先出（easeOutCubic）再彈回，260ms 歸零；方向按受擊方推離原位。 */
export function knockOffset(event: VfxEvent, nowMs: number): { x: number; y: number } {
  if (event.kind !== "hit" && event.kind !== "crit" && event.kind !== "skill") return { x: 0, y: 0 }
  const t = (nowMs - event.bornMs) / VFX_TIMING.knockMs
  if (t <= 0 || t >= 1) return { x: 0, y: 0 }
  const amp = event.kind === "crit" ? VFX_TIMING.critKnockPx : VFX_TIMING.knockPx
  const dir = event.onAlly ? -1 : 1
  const out = t < 0.35 ? easeOutCubic(t / 0.35) : 1 - easeOutCubic((t - 0.35) / 0.65)
  return { x: dir * amp * out, y: -amp * 0.25 * out }
}

/** 壓扁：受擊瞬間横向拉闊、纵向壓低，easeOutBack 回彈。 */
export function squashScale(event: VfxEvent, nowMs: number): { x: number; y: number } {
  if (event.kind !== "hit" && event.kind !== "crit" && event.kind !== "skill") return { x: 1, y: 1 }
  const t = (nowMs - event.bornMs) / VFX_TIMING.squashMs
  if (t >= 1) return { x: 1, y: 1 }
  const amount = (event.kind === "crit" ? 0.14 : 0.09) * (1 - easeOutBack(Math.max(0, t)))
  const clamp = Math.min(0.2, Math.max(0, amount))
  return { x: 1 + clamp, y: 1 - clamp * 0.8 }
}

/** 事件存活上限：飄字、震動、閃光三者取其長。 */
export function vfxSpan(event: VfxEvent): number {
  return Math.max(event.lifeMs, event.shakeMs, event.flashMs)
}

/** 事件是否仍應被渲染。 */
export function isVfxAlive(event: VfxEvent, nowMs: number): boolean {
  return nowMs - event.bornMs < vfxSpan(event)
}

/** 丟棄已結束的事件；順帶避免長局累積。 */
export function pruneVfx(events: readonly VfxEvent[], nowMs: number): VfxEvent[] {
  return events.filter((event) => isVfxAlive(event, nowMs))
}

/**
 * 飄字主數字：P0 起一律講「兵」。
 * `troops > 0` → `42 兵`；若本次只磨損血池、尚未折損整隻兵，改用「護甲受損 -500」，
 * 嚴禁把數萬點原始 HP 當成兵數飄出，亦不以「扣 0 兵」假裝命中。
 */
function damageBody(amount: number, troops?: number): string {
  const hp = formatDamage(Math.max(0, Math.round(amount)))
  if (troops == null) return hp
  return troops > 0 ? `${formatDamage(troops)} 兵` : `護甲受損 -${hp}`
}

/** 是否屬「只磨血、未折兵」的護甲傷害（飄字整句自帶負號，不再加前綴）。 */
function armorOnly(troops?: number): boolean {
  return troops != null && troops <= 0
}

/** 飄字文字：普攻／技能扣血用負號，暴擊加「暴擊」前綴，回血用加號。 */
export function vfxText(kind: VfxKind, amount: number, troops?: number): string {
  if (kind === "heal") return `+${formatDamage(Math.max(0, Math.round(amount)))}`
  const body = damageBody(amount, troops)
  if (armorOnly(troops)) return body
  if (kind === "crit") return `暴擊 -${body}`
  return `-${body}`
}

export function vfxColor(kind: VfxKind, onAlly: boolean): VfxColor {
  if (kind === "heal") return "green"
  if (kind === "crit") return "gold"
  return onAlly ? "red" : "white"
}

export interface VfxQueueOptions {
  /** 事件 id 起點，呼叫端自行遞增。 */
  id: number
  bornMs: number
  /** 由部隊 id 查棋盤格；查不到（已陣亡離場）回 null，事件被丟棄。 */
  cellOf: (unitId: string) => { x: number; y: number } | null
  /** 該部隊是否我方。 */
  isAlly: (unitId: string) => boolean
  /** WP-41A：由部隊 id 查兵種（用於彈道形態與克制判定）。 */
  typeOf?: (unitId: string) => UnitType | null
}

/** 單條日誌 → 事件；移動／待機／託管切換／撤退不產生視覺。 */
export function eventFromLog(entry: BoardLog, options: VfxQueueOptions): VfxEvent | null {
  const targetId = entry.targetId ?? entry.unitId
  if (!targetId) return null

  let kind: VfxKind | null = null
  let amount = 0
  if (typeof entry.heal === "number" && entry.heal > 0) {
    kind = "heal"
    amount = entry.heal
  } else if (typeof entry.damage === "number" && entry.damage > 0) {
    kind = entry.crit ? "crit" : entry.kind === "skill" ? "skill" : "hit"
    amount = entry.damage
  }
  if (!kind) return null

  const cell = options.cellOf(targetId)
  if (!cell) return null

  const onAlly = options.isAlly(targetId)
  const crit = kind === "crit"
  const troops = typeof entry.loss === "number" ? entry.loss : undefined
  // WP-41A：克制關係（攻方剋守方）→ 金色「克制」印章；會心一擊蓋過克制。
  const byType = options.typeOf?.(entry.unitId) ?? undefined
  const defType = options.typeOf?.(targetId) ?? undefined
  const counter = byType != null && defType != null && counterMultiplier(byType, defType) > 1
  const tier = damageTierOf({ heal: kind === "heal" ? amount : 0, crit, counter })
  const body = damageBody(amount, troops)
  const text = armorOnly(troops)
    ? body
    : tier === "normal"
      ? vfxText(kind, amount, troops)
      : tier === "heal"
        ? vfxText(kind, amount)
        : tierText(tier, body)
  return {
    id: options.id,
    kind,
    unitId: targetId,
    cell,
    amount,
    loss: troops,
    text,
    color: tier === "crit" || tier === "counter" ? "gold" : vfxColor(kind, onAlly),
    onAlly,
    byType,
    fromCell: byType ? options.cellOf(entry.unitId) ?? undefined : undefined,
    tier,
    skillId: entry.skillId,
    bornMs: options.bornMs,
    lifeMs: crit ? VFX_TIMING.critLifeMs : VFX_TIMING.lifeMs,
    shakeMs: crit ? VFX_TIMING.critShakeMs : VFX_TIMING.shakeMs,
    shakeAmp: crit ? VFX_TIMING.critShakeAmp : VFX_TIMING.shakeAmp,
    flashMs: VFX_TIMING.flashMs,
  }
}

/** 移動軌跡事件：起點 `from` → 終點 `to`，路線由畫布按曼哈頓折線補。 */
export function moveEvent(
  from: { x: number; y: number },
  to: { x: number; y: number },
  id: number,
  bornMs: number,
): VfxEvent {
  return {
    id,
    kind: "move",
    unitId: "",
    cell: to,
    from,
    amount: 0,
    text: "",
    color: "gold",
    onAlly: true,
    bornMs,
    // WP-44 ①：行軍時間可能長過 650ms 軌跡（跨 5 格已 660ms），生命期取兩者較長，
    // 否則 prune 會在部隊未行完就剪走事件、棋子又彈回終點。
    lifeMs: Math.max(VFX_TIMING.trailMs, marchPath(from, to).totalMs + 40),
    shakeMs: 0,
    shakeAmp: 0,
    flashMs: 0,
  }
}

/** 軌跡透明度：前 60% 保持 0.9，之後線性淡出。 */
export function trailAlpha(event: VfxEvent, nowMs: number): number {
  const t = (nowMs - event.bornMs) / Math.max(1, event.lifeMs)
  if (t <= 0) return 0.9
  if (t >= 1) return 0
  return t < 0.6 ? 0.9 : 0.9 * (1 - (t - 0.6) / 0.4)
}

/** 只取日誌新增部分（`log.length` 比對），逐條轉事件並自動遞增 id。 */
export function queueFromLog(
  log: readonly BoardLog[],
  seenLength: number,
  options: VfxQueueOptions,
): { events: VfxEvent[]; nextId: number; seenLength: number } {
  const events: VfxEvent[] = []
  let id = options.id
  for (let i = Math.max(0, seenLength); i < log.length; i += 1) {
    const entry = log[i]
    if (!entry) continue
    const event = eventFromLog(entry, { ...options, id })
    if (event) {
      events.push(event)
      id += 1
    }
  }
  return { events, nextId: id, seenLength: log.length }
}

/** 受擊微震：正弦三段衰減，`shakeMs` 後歸零；水平為主、垂直極小。 */
export function shakeOffset(event: VfxEvent, nowMs: number): { x: number; y: number } {
  const t = (nowMs - event.bornMs) / Math.max(1, event.shakeMs)
  if (t <= 0 || t >= 1) return { x: 0, y: 0 }
  const decay = 1 - t
  return {
    x: Math.sin(t * Math.PI * 6) * event.shakeAmp * decay,
    y: Math.sin(t * Math.PI * 4) * event.shakeAmp * 0.18 * decay,
  }
}

/** 暴擊／技能命中閃光：150ms 內由全亮衰減到 0。 */
export function flashAlpha(event: VfxEvent, nowMs: number): number {
  const t = (nowMs - event.bornMs) / Math.max(1, event.flashMs)
  if (t <= 0) return 1
  if (t >= 1) return 0
  return 1 - t
}

/** 飄字：先 120ms 由 0.6 彈到基準大小（暴擊基準 1.25），之後保持。 */
export function popScale(event: VfxEvent, nowMs: number): number {
  const base = event.kind === "crit" ? 1.25 : 1
  const t = Math.min(1, Math.max(0, (nowMs - event.bornMs) / VFX_TIMING.popMs))
  return (0.6 + 0.4 * t) * base
}

/** 飄字上浮位移（負值＝向上），整段 life 內緩出到 `risePx`。 */
export function floatY(event: VfxEvent, nowMs: number): number {
  const t = Math.min(1, Math.max(0, (nowMs - event.bornMs) / Math.max(1, event.lifeMs)))
  const eased = 1 - (1 - t) * (1 - t)
  return -VFX_TIMING.risePx * eased
}

/** 飄字淡出：前 60% 全不透明，後 40% 線性歸零。 */
export function floatAlpha(event: VfxEvent, nowMs: number): number {
  const t = (nowMs - event.bornMs) / Math.max(1, event.lifeMs)
  if (t <= 0) return 1
  if (t >= 1) return 0
  if (t < 0.6) return 1
  return 1 - (t - 0.6) / 0.4
}

/** 顏色字串 → Pixi 用的 16 進位數值。 */
export const VFX_HEX: Record<VfxColor, number> = {
  white: 0xf6efe2,
  red: 0xc0342a,
  gold: 0xc9a227,
  green: 0x6e8b4f,
}
