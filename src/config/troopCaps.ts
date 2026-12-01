/**
 * WP-32C：徵兵營七兵種各自獨立上限（取代舊「人口×4 全軍共用」）。
 *
 * 基礎兵（刀／戟／弓／盾）：每種上限 = base + Lv × 200（規格 Lv.1 各 600 → Lv.25 各 5,400）
 * 精銳兵（騎／學者）：每種上限 = base + Lv × 80（規格 Lv.1 各 230 → Lv.25 各 2,150）
 * 神獸：固定 20（不隨等級成長）
 *
 * base 取「規格值」與「開局兵力」之較大者：開局七行已預置 3,961 兵
 * （刀 1,200／戟 800／弓 960／盾 640／騎 320／學者 40／獸 1），若硬用 400 會令
 * Lv.1 一開局就有五個兵種超編、完全無法徵兵，故以開局兵力作 base，
 * 之後每升一級照 per 成長（刀 Lv.1 1,400 → Lv.25 6,200）。
 */
import type { GeneralConfig } from "../general/types.ts"
import { BEAST_CAP } from "../balance/wp13.ts"

export interface TroopCapRule {
  base: number
  per: number
}

/** 七兵種上限係數（base 為規格 Lv.0 截距）。 */
export const TROOP_CAP_RULES: Readonly<Record<string, TroopCapRule>> = {
  blade: { base: 400, per: 200 },
  halberd: { base: 400, per: 200 },
  bow: { base: 400, per: 200 },
  shield: { base: 400, per: 200 },
  cavalry: { base: 150, per: 80 },
  scholar: { base: 150, per: 80 },
  beast: { base: BEAST_CAP, per: 0 },
}

/** 徵兵營每升一級縮短 3% 徵兵工期，最高加速 50%（Lv.18 起封頂）。 */
export const BARRACK_SPEED_PER_LEVEL = 0.03
export const BARRACK_SPEED_FLOOR = 0.5

export function barrackSpeedMul(barrackLevel: number): number {
  const lv = Math.max(1, Math.round(barrackLevel))
  return Math.max(BARRACK_SPEED_FLOOR, 1 - BARRACK_SPEED_PER_LEVEL * (lv - 1))
}

/** 開局兵力（作 Lv.1 上限下限，避免一開局即超編）。 */
export function startTroopsOf(config: GeneralConfig, unit: string): number {
  const row = config.troops.find((item) => item.id === unit)
  return Math.max(0, Math.floor(row?.start ?? 0))
}

/**
 * P0：人口純增量加成——每 100 人口，基礎兵（刀／戟／弓／盾）獨立上限 +50、
 * 精銳（騎／學者）+20；神獸恆鎖 BEAST_CAP 20，不喫人口加成。
 */
export function popCapBonus(unit: string, pop: number): number {
  if (unit === "beast") return 0
  const blocks = Math.floor(Math.max(0, pop) / 100)
  const elite = unit === "cavalry" || unit === "scholar"
  return blocks * (elite ? 20 : 50)
}

/** P0：人口加速徵兵——每 500 人口 -5%，封頂 -40%。 */
export function popSpeedReduction(pop: number): number {
  return Math.min(0.4, Math.floor(Math.max(0, pop) / 500) * 0.05)
}

/** 該兵種在指定徵兵營等級＋人口下的獨立上限。 */
export function troopCapFor(config: GeneralConfig, unit: string, barrackLevel: number, pop = 0): number {
  const rule = TROOP_CAP_RULES[unit] ?? { base: 400, per: 200 }
  const lv = Math.max(1, Math.round(barrackLevel))
  const base = Math.max(rule.base, startTroopsOf(config, unit))
  return base + lv * rule.per + popCapBonus(unit, pop)
}

/** 七兵種上限清單（UI 概覽用）。 */
export function troopCapsOf(config: GeneralConfig, barrackLevel: number): { id: string; name: string; cap: number }[] {
  return config.troops.map((row) => ({ id: row.id, name: row.name, cap: troopCapFor(config, row.id, barrackLevel) }))
}
