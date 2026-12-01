/**
 * WP-37B 馬廄方案 A（唔做獨立坐騎系統）。
 *
 * 馬廄每升一級：騎兵攻擊 +3%、全軍神速 +1、40×40 行軍減時 −2%（封頂 30%）。
 * Lv.3 解鎖騎兵徵兵（見 `src/config/unitUnlock.ts`）。
 * 每日可「伯樂相馬」最多 3 次，花少量糧食，隨機得坐騎裝備／精鐵碎片／刀幣。
 */
import { GEARS } from "./equipment30.ts"

export const STABLE_MAX_LEVEL = 15
export const STABLE_CAVALRY_ATK_PER_LEVEL = 0.03
export const STABLE_SPEED_PER_LEVEL = 1
/** 每級行軍減時 2%，封頂 30%。 */
export const STABLE_MARCH_CUT_PER_LEVEL = 0.02
export const STABLE_MARCH_CUT_CAP = 0.3
export const STABLE_DRAW_DAILY = 3
/** 相馬一次耗糧（少量）。 */
export const STABLE_DRAW_FOOD = 200

export interface StableAura {
  /** 騎兵攻擊乘數（1 + 3%×(Lv−1)）。 */
  cavalryAtk: number
  /** 全軍神速加值（每級 +1）。 */
  speed: number
  /** 行軍減時比例（0–0.30）。 */
  marchCut: number
}

export function stableAura(level: number): StableAura {
  const lv = Math.max(1, Math.round(level))
  const steps = lv - 1
  return {
    cavalryAtk: Math.round((1 + STABLE_CAVALRY_ATK_PER_LEVEL * steps) * 1000) / 1000,
    speed: STABLE_SPEED_PER_LEVEL * lv,
    marchCut: Math.min(STABLE_MARCH_CUT_CAP, Math.round(STABLE_MARCH_CUT_PER_LEVEL * steps * 1000) / 1000),
  }
}

/** 相馬獎勵種類權重：坐騎裝備 40／精鐵碎片 35／刀幣 25。 */
export type StableRewardKind = "mount" | "shard" | "coin"

export interface StableReward {
  kind: StableRewardKind
  label: string
  coin?: number
  shard?: number
  eid?: string
}

/** 坐騎池（只取現有 `GEARS` 的 mount 槽，避免另建一套）。 */
export const MOUNT_POOL: readonly string[] = GEARS.filter((gear) => gear.slot === "mount").map((gear) => gear.eid)

/** 隨機相馬結果（純函數：roll 0–1；mountRoll 0–1 選坐騎）。 */
export function stableDraw(level: number, roll = Math.random(), mountRoll = Math.random()): StableReward {
  const lv = Math.max(1, Math.round(level))
  const r = Math.max(0, Math.min(0.9999, roll))
  if (r < 0.4 && MOUNT_POOL.length > 0) {
    const index = Math.min(MOUNT_POOL.length - 1, Math.floor(Math.max(0, Math.min(0.9999, mountRoll)) * MOUNT_POOL.length))
    const eid = MOUNT_POOL[index]!
    const gear = GEARS.find((item) => item.eid === eid)
    return { kind: "mount", label: `坐騎裝備：${gear?.name ?? eid}`, eid }
  }
  if (r < 0.75) {
    const shard = 1 + Math.floor(Math.max(0, Math.min(0.9999, mountRoll)) * 2)
    return { kind: "shard", label: `精鐵碎片 +${shard}`, shard }
  }
  const coin = 200 + lv * 50
  return { kind: "coin", label: `刀幣 +${coin.toLocaleString()}`, coin }
}

/** 每日相馬次數（localStorage；測試可注入 storage）。 */
const DRAW_KEY = "mogong.stable.v1"

function dayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10)
}

export function stableDrawLeft(now = Date.now(), storage: Pick<Storage, "getItem"> = localStorage): number {
  try {
    const raw = storage.getItem(DRAW_KEY)
    if (!raw) return STABLE_DRAW_DAILY
    const parsed: unknown = JSON.parse(raw)
    const row = parsed as { day?: string; used?: number } | null
    if (!row || row.day !== dayKey(now)) return STABLE_DRAW_DAILY
    return Math.max(0, STABLE_DRAW_DAILY - Math.max(0, Math.floor(row.used ?? 0)))
  } catch {
    return STABLE_DRAW_DAILY
  }
}

export function stableDrawTaken(
  now = Date.now(),
  storage: Pick<Storage, "getItem" | "setItem"> = localStorage,
): void {
  try {
    const raw = storage.getItem(DRAW_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    const row = parsed as { day?: string; used?: number } | null
    const used = row?.day === dayKey(now) ? Math.max(0, Math.floor(row.used ?? 0)) : 0
    storage.setItem(DRAW_KEY, JSON.stringify({ day: dayKey(now), used: used + 1 }))
  } catch {
    // 私隱模式：次數不持久，只影響當日上限，不阻撓相馬。
  }
}
