/**
 * WP-35A-2-E：純單機每日簽到補給（只認本地日期，絕不做在線計時／掛網寶箱）。
 *
 * - 每日（本地 `YYYY-MM-DD`）只可領一次；
 * - 連續登入 7 日一循環，斷一天即由第 1 日重新開始；
 * - WP-35A-C：寶庫（WP-36A）落地後，第 7 日改發「急築令 ×1」＋精鐵碎片 ×4，
 *   令消耗品有穩定來源；其餘日數照舊資源與碎片。
 */
import type { RosterState } from "../general/types.ts"

export interface CheckinReward {
  day: number
  label: string
  coin?: number
  food?: number
  wood?: number
  iron?: number
  stone?: number
  shards?: number
  /** WP-35A-C：寶庫道具 id（現時只有急築令）。 */
  item?: string
  itemCount?: number
}

export const CHECKIN_CYCLE_DAYS = 7

export const CHECKIN_CYCLE: readonly CheckinReward[] = [
  { day: 1, label: "刀幣 ×800", coin: 800 },
  { day: 2, label: "生鐵 ×300", iron: 300 },
  { day: 3, label: "精鐵碎片 ×2", shards: 2 },
  { day: 4, label: "糧食 ×1500", food: 1500 },
  { day: 5, label: "刀幣 ×1500", coin: 1500 },
  { day: 6, label: "木材 ×1200", wood: 1200 },
  { day: 7, label: "急築令 ×1 · 精鐵碎片 ×4", shards: 4, item: "item_rush_order", itemCount: 1 },
]

export interface CheckinState {
  /** 上次領取日期（本地 YYYY-MM-DD）；空字串即從未領過。 */
  last: string
  /** 連續登入日數（1 起）。 */
  streak: number
}

/** 本地日期鍵（不用 UTC，避免香港／東八區跨日錯位）。 */
export function dayKeyOf(now: number): string {
  const d = new Date(now)
  const pad = (v: number) => String(v).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function yesterdayKeyOf(now: number): string {
  return dayKeyOf(now - 24 * 60 * 60 * 1000)
}

export function checkinOf(roster: RosterState | null | undefined): CheckinState {
  const raw = roster?.checkin
  if (!raw) return { last: "", streak: 0 }
  return {
    last: typeof raw.last === "string" ? raw.last : "",
    streak: typeof raw.streak === "number" && Number.isFinite(raw.streak) && raw.streak > 0 ? Math.floor(raw.streak) : 0,
  }
}

export function canCheckin(roster: RosterState | null | undefined, now: number): boolean {
  return checkinOf(roster).last !== dayKeyOf(now)
}

/** 若今日可領，回第 1–7 日；今日已領回 0。 */
export function checkinDayOf(roster: RosterState | null | undefined, now: number): number {
  if (!canCheckin(roster, now)) return 0
  const meta = checkinOf(roster)
  const continued = meta.last === yesterdayKeyOf(now) && meta.streak > 0
  const streak = continued ? meta.streak + 1 : 1
  return ((streak - 1) % CHECKIN_CYCLE_DAYS) + 1
}

export function rewardOfDay(day: number): CheckinReward | null {
  return CHECKIN_CYCLE.find((item) => item.day === day) ?? null
}

export interface CheckinResult {
  state: RosterState
  ok: boolean
  day: number
  reward: CheckinReward | null
}

/** 領今日補給：已領回 `ok:false` 且 state 不變。 */
export function claimCheckin(roster: RosterState, now: number): CheckinResult {
  const today = dayKeyOf(now)
  const meta = checkinOf(roster)
  if (meta.last === today) return { state: roster, ok: false, day: 0, reward: null }
  const continued = meta.last === yesterdayKeyOf(now) && meta.streak > 0
  const streak = continued ? meta.streak + 1 : 1
  const day = ((streak - 1) % CHECKIN_CYCLE_DAYS) + 1
  return {
    state: { ...roster, checkin: { last: today, streak } },
    ok: true,
    day,
    reward: rewardOfDay(day),
  }
}

/** 七日循環預覽（UI 一行）。 */
export function checkinPreview(): string {
  return CHECKIN_CYCLE.map((item) => `${item.day}.${item.label}`).join("　")
}
