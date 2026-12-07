/**
 * WP-13 BALANCE-FIX（DEC-01）獨立平衡層。
 *
 * 真源仍然係 data/internal.json、data/stages.json、data/units.json；
 * 呢個檔只擺「審計建議值」，由程式喺官方值之上接線，唔改紅線檔。
 * spec/BALANCE_AUDIT.md 第 7 節嘅每一行，喺呢度都有對應常數。
 */

/** 起始刀幣（審計建議 245608 → 12000）。真正入帳由 data/internal.json 讀，兩者要一致。 */
export const START_COIN = 12000

/**
 * 七兵每 100 兵造價（刀幣／糧食／生鐵／木材／石頭／玉石）。
 *
 * WP-53E：七兵種改「多元資源」消耗，唔再淨係刀幣＋糧食——
 * 刀兵食木、戟兵食鐵、弓兵重木、盾兵食鐵＋石、騎兵高刀幣＋鐵、
 * 學者食木＋石、神獸另要玉石；同時整體拉高，令 Lv.1 唔可以輕易囤千兵。
 */
export interface RecruitPrice {
  coin: number
  food: number
  iron: number
  wood?: number
  stone?: number
  jade?: number
}

export const RECRUIT_PRICE: Readonly<Record<string, RecruitPrice>> = {
  blade: { coin: 300, food: 120, iron: 0, wood: 30 },
  halberd: { coin: 420, food: 150, iron: 25 },
  bow: { coin: 330, food: 110, iron: 0, wood: 80 },
  shield: { coin: 520, food: 190, iron: 45, stone: 50 },
  cavalry: { coin: 900, food: 300, iron: 85 },
  scholar: { coin: 700, food: 40, iron: 0, wood: 55, stone: 45 },
  beast: { coin: 1600, food: 460, iron: 90, jade: 10 },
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
/**
 * WP-56A：官府前期刀幣曲線（Lv.1→5），之後每級 +4,000 平滑遞增。
 * 只影響建築升級成本，不動任何熱區座標或底圖。
 */
const GOV_EARLY_COIN: Readonly<Record<number, number>> = { 2: 1500, 3: 3000, 4: 5500, 5: 9000 }
/** 其他主城建築 Lv.1–5 的刀幣折扣（相對舊公式），令前期靠任務與收稅即可連升。 */
const EARLY_COIN_DISCOUNT: Readonly<Record<number, number>> = { 2: 0.7, 3: 0.8, 4: 0.9, 5: 1 }

export function buildCostForLevel(base: CostBag, nextLevel: number, id?: string): CostBag {
  const times = Math.max(1, nextLevel - 1)
  const factor = times <= 1 ? 1 : 1 + 0.5 * (times - 1)
  const scaled: CostBag = {}
  for (const [key, amount] of Object.entries(base)) {
    scaled[key] = Math.round(amount * factor)
  }
  if (id === "gov") {
    scaled.coin = GOV_EARLY_COIN[nextLevel] ?? (nextLevel > 5 ? 9000 + (nextLevel - 5) * 4000 : (base.coin ?? 0))
    // 木／石沿用平滑倍率，不再跟 8,000 舊基礎暴升。
    scaled.wood = Math.round((base.wood ?? 0) * factor)
    scaled.stone = Math.round((base.stone ?? 0) * factor)
  } else {
    const discount = EARLY_COIN_DISCOUNT[nextLevel]
    if (discount !== undefined && scaled.coin !== undefined) scaled.coin = Math.round(scaled.coin * discount)
  }
  scaled.iron = Math.round((scaled.coin ?? 0) * IRON_BUILD_RATIO)
  return scaled
}
