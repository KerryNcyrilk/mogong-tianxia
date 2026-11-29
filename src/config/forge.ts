/**
 * WP-28A 工坊：裝備強化 +1~+10 與紅／金／暗金定向鍛造。
 * 強化：每級基礎六維 +10%；+1~+5 100% 必成；+6~+10 失敗不碎裝、不降級，
 * 只累積「祝福值」+20%，滿 100% 下一鍛必成。
 */

export const FORGE_MAX = 10

/** 各級成功率（升往該級）。+1~+5 必成。 */
export const FORGE_RATE: Readonly<Record<number, number>> = {
  1: 1, 2: 1, 3: 1, 4: 1, 5: 1,
  6: 0.55, 7: 0.45, 8: 0.35, 9: 0.28, 10: 0.22,
}

/** 失敗祝福 +20 點／100 滿。 */
export const FORGE_BLESS_STEP = 20
export const FORGE_BLESS_FULL = 100

/** 六維加成：每級 +10%（+10 即 ×2.0）。 */
export function forgeStatsFactor(level: number): number {
  const safe = Math.min(FORGE_MAX, Math.max(0, Math.floor(level)))
  return 1 + safe * 0.1
}

/** 強化到 `level + 1` 的實際成功率（含祝福值保底）。 */
export function forgeChance(level: number, bless: number): number {
  const next = Math.min(FORGE_MAX, level + 1)
  const raw = FORGE_RATE[next] ?? 1
  if (raw >= 1) return 1
  if (bless >= FORGE_BLESS_FULL) return 1
  return Math.min(1, raw + bless / FORGE_BLESS_FULL * 0.5)
}

/** 強化成本：碎片 2×目標級、生鐵 90×、刀幣 700×。 */
export function forgeCost(level: number): { shard: number; iron: number; coin: number } {
  const next = Math.min(FORGE_MAX, level + 1)
  return { shard: 2 * next, iron: 90 * next, coin: 700 * next }
}

export interface ForgeOutcome {
  ok: boolean
  level: number
  bless: number
  /** 保底是否在此次觸發（祝福滿 100）。 */
  guaranteed: boolean
  message: string
}

/**
 * 一次強化結算（純函數，注入 rng 便於測試）。
 * 失敗不降級不碎裝，只 +20 祝福；成功祝福清零。
 */
export function forgeOnce(level: number, bless: number, rng: () => number): ForgeOutcome {
  if (level >= FORGE_MAX) return { ok: false, level, bless, guaranteed: false, message: "已達 +10 頂" }
  const guaranteed = bless >= FORGE_BLESS_FULL
  const chance = forgeChance(level, bless)
  const success = guaranteed || rng() < chance
  if (success) {
    return { ok: true, level: level + 1, bless: 0, guaranteed, message: guaranteed ? "祝福滿值，必成 +" + (level + 1) : "強化成功 +" + (level + 1) }
  }
  return { ok: false, level, bless: Math.min(FORGE_BLESS_FULL, bless + FORGE_BLESS_STEP), guaranteed: false, message: `強化失敗（不碎不降），祝福 +${FORGE_BLESS_STEP}` }
}

/** 定向鍛造三檔：碎片／生鐵／刀幣成本。 */
export type ForgeTier = "red" | "gold" | "darkgold"
export const TARGET_TIER_LABEL: Record<ForgeTier, string> = { red: "朱紅定向", gold: "鎏金定向", darkgold: "暗金定向" }
export const TARGET_TIER_COST: Record<ForgeTier, { shard: number; iron: number; coin: number }> = {
  red: { shard: 12, iron: 900, coin: 6000 },
  gold: { shard: 35, iron: 2400, coin: 18000 },
  darkgold: { shard: 90, iron: 6000, coin: 48000 },
}

/**
 * 定向鍛造：由該階池中抽一款，暗金不重複已持有款。
 * `owned` 為已持有 eid 集合；池空時回 null（呼叫方退款／提示）。
 */
export function rollTargeted(tier: ForgeTier, pool: readonly string[], owned: ReadonlySet<string>, rng: () => number): string | null {
  const candidates = tier === "darkgold" ? pool.filter((eid) => !owned.has(eid)) : pool.slice()
  if (candidates.length === 0) return null
  const index = Math.floor(rng() * candidates.length) % candidates.length
  return candidates[index] ?? null
}
