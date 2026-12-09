/**
 * WP-32C：徵兵營七兵種各自獨立上限（取代舊「人口×4 全軍共用」）。
 *
 * 基礎兵（刀／戟／弓／盾）：每種上限 = base + (Lv−1) × 200（WP-53E：Lv.1 80–120 → Lv.25 約 4,900）
 * 精銳兵（騎／學者）：每種上限 = base + (Lv−1) × 80
 * 神獸：固定 20（不隨等級成長）
 *
 * WP-53E：Lv.1 收緊——刀／弓 120、戟 100、盾 80、騎／學者 80／60、神獸 20，
 * 之後每升一級照 per 成長（刀 Lv.25 = 6,120）。舊存檔既有超編兵照樣保留，
 * 只係該兵種要升徵兵營先可以再徵。
 */
import type { GeneralConfig } from "../general/types.ts"
import { BEAST_CAP } from "../balance/wp13.ts"

export interface TroopCapRule {
  base: number
  per: number
}

/**
 * WP-59D：徵兵營 Lv.1–10 基礎兵（刀／弓）上限平滑加速凸曲線，
 * 修正舊版 Lv.1→2 由 120 暴漲至 320／370 的斷層。
 * 盾 ≈85%、戟 ≈80%、騎 ≈55%、學者 ≈45%、神獸恆鎖 20（≈12% 量級）。
 */
export const BARRACK_CAP_TABLE = [100, 160, 260, 420, 700, 1100, 1700, 2600, 3800, 5500] as const

export const BARRACK_CAP_RATIO: Readonly<Record<string, number>> = {
  blade: 1,
  bow: 1,
  shield: 0.85,
  halberd: 0.8,
  cavalry: 0.55,
  scholar: 0.45,
}

/** 七兵種上限係數（base 為規格 Lv.0 截距；僅作舊介面相容）。 */
export const TROOP_CAP_RULES: Readonly<Record<string, TroopCapRule>> = {
  blade: { base: 120, per: 200 },
  halberd: { base: 100, per: 200 },
  bow: { base: 120, per: 200 },
  shield: { base: 80, per: 200 },
  cavalry: { base: 80, per: 80 },
  scholar: { base: 60, per: 80 },
  beast: { base: BEAST_CAP, per: 0 },
}

/** 徵兵營每升一級縮短 5% 徵兵工期，最高加速 65%（Lv.14 起封頂）。 */
export const BARRACK_SPEED_PER_LEVEL = 0.05
export const BARRACK_SPEED_FLOOR = 0.35

/** WP-59D：單批徵兵工期上限（秒）——後期大軍一鍵徵兵不再卡等。 */
export const RECRUIT_BATCH_CAP_SECONDS = 20 * 60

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
  void config
  const lv = Math.max(1, Math.round(barrackLevel))
  const idx = Math.min(BARRACK_CAP_TABLE.length, lv) - 1
  const base = BARRACK_CAP_TABLE[idx] ?? BARRACK_CAP_TABLE[0]
  // Lv.11 起沿用 Lv.10 曲線延伸（每級 ×1.45，取整至 50，避免斷崖）。
  const grown = lv > BARRACK_CAP_TABLE.length
    ? Math.round((base * Math.pow(1.45, lv - BARRACK_CAP_TABLE.length)) / 50) * 50
    : base
  // 神獸恆鎖 20，不隨徵兵營無限膨脹。
  if (unit === "beast") return BEAST_CAP
  const ratio = BARRACK_CAP_RATIO[unit] ?? 1
  return Math.round(grown * ratio) + popCapBonus(unit, pop)
}

/** 七兵種上限清單（UI 概覽用）。 */
export function troopCapsOf(config: GeneralConfig, barrackLevel: number): { id: string; name: string; cap: number }[] {
  return config.troops.map((row) => ({ id: row.id, name: row.name, cap: troopCapFor(config, row.id, barrackLevel) }))
}
