/**
 * WP-13 BALANCE-FIX（DEC-01）獨立平衡層。
 *
 * 真源仍然係 data/internal.json、data/stages.json、data/units.json；
 * 呢個檔只擺「審計建議值」，由程式喺官方值之上接線，唔改紅線檔。
 * spec/BALANCE_AUDIT.md 第 7 節嘅每一行，喺呢度都有對應常數。
 */

/** 起始刀幣（審計建議 245608 → 12000）。真正入帳由 data/internal.json 讀，兩者要一致。 */
export const START_COIN = 12000

/** 七兵每 100 兵造價（刀幣／糧食／生鐵）。神獸最貴、學者最便宜，盾／騎食生鐵。 */
export interface RecruitPrice {
  coin: number
  food: number
  iron: number
}

export const RECRUIT_PRICE: Readonly<Record<string, RecruitPrice>> = {
  blade: { coin: 300, food: 120, iron: 0 },
  halberd: { coin: 360, food: 144, iron: 0 },
  bow: { coin: 240, food: 96, iron: 0 },
  shield: { coin: 480, food: 192, iron: 50 },
  cavalry: { coin: 560, food: 224, iron: 80 },
  scholar: { coin: 210, food: 84, iron: 0 },
  beast: { coin: 1400, food: 560, iron: 0 },
}

/** 神獸單獨設上限；其餘六種維持「人口上限 × 4」。 */
export const BEAST_CAP = 20

/** 點兵校場列陣經驗：每小時（3600 實秒）+12，對齊 B6 規格。 */
export const DRILL_EXP_PER_HOUR = 12

/** S1–S3 勝場每人經驗。data/stages.json 的 0.6 係紅線，喺呢度按關卡覆寫（WP-25 加 S4／S5）。 */
export const WIN_EXP_PER_ENEMY_BY_STAGE: Readonly<Record<string, number>> = {
  s_yecun: 4,
  s_shankou: 4,
  s_qinying: 4,
  s_hangu: 5,
  s_xianyang: 6,
  // WP-27A：S6 190 兵×4=760、S7 245×4=980、S8 250×5=1250、S9 320×5=1600、S10 440×5=2200
  s_linzi: 4,
  s_chuishui: 4,
  s_queu: 5,
  s_julu: 5,
  s_moshou: 5,
}

/** 建築第 2 次起嘅生鐵出口：該次刀幣成本嘅 5%。 */
export const IRON_BUILD_RATIO = 0.05

export type CostBag = Record<string, number>

/**
 * 建築費用：第 1 次（升 2 級）用官方表；第 n 次（n≥2，即升 3 級起）
 * ＝官方表 × (1 + 0.5 × (n−1))，另加生鐵＝該次刀幣 × 5%。
 */
export function buildCostForLevel(base: CostBag, nextLevel: number): CostBag {
  const times = Math.max(1, nextLevel - 1)
  if (times <= 1) return { ...base }
  const factor = 1 + 0.5 * (times - 1)
  const scaled: CostBag = {}
  for (const [key, amount] of Object.entries(base)) {
    scaled[key] = Math.round(amount * factor)
  }
  scaled.iron = Math.round((scaled.coin ?? 0) * IRON_BUILD_RATIO)
  return scaled
}
