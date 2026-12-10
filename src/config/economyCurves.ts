/**
 * WP-60C 六者聯動經濟大曲線（單一真相，零依賴純常數／純函數）。
 *
 * 設計：前期緊湊（Lv.1–3，3.3–4.5 小時滿倉）→ 中期放緩（Lv.4–7，6–10 小時）
 * → 後期拉高（Lv.8–10，12–18 小時）。四資源（糧／木／鐵／石）共用一條產速曲線，
 * 倉容只看官府等級；Lv.10 起按 1.25 倍逐級外推（設施上限 30 級）。
 *
 * 呢個檔刻意唔 import 任何模組：`economy.ts`（倉容／刀幣）與 `balance/wp13.ts`（成本）
 * 都靠佢，避免互相 import 造成循環。
 */

/** 單一資源田產速（每小時），Lv.1–10；Lv.11+ 按 1.25 倍外推。 */
export const RATE_CURVE: readonly number[] = [600, 1000, 1500, 2400, 3600, 6000, 9500, 17000, 24000, 30000]

/** 四資源倉容（每種），跟官府等級，Lv.1–10。 */
export const RESOURCE_CAP_CURVE: readonly number[] = [2000, 4000, 6800, 14000, 27000, 52000, 95000, 220000, 360000, 540000]

/** 刀幣倉容，跟官府等級，Lv.1–10。 */
export const COIN_CAP_CURVE: readonly number[] = [4500, 8000, 15000, 28000, 58000, 105000, 200000, 320000, 620000, 1100000]

/** 刀幣產速，跟官府等級，Lv.1–10（Lv.1 1,200/時，Lv.10 90,000/時）。 */
export const COIN_RATE_CURVE: readonly number[] = [1200, 2100, 3600, 6000, 9000, 18000, 30000, 48000, 72000, 90000]

const CURVE_MIN_LEVEL = 1
const CURVE_TABLE_LEVEL = 10
const CURVE_MAX_LEVEL = 30
const CURVE_GROWTH = 1.25

function curveAt(curve: readonly number[], level: number): number {
  const lv = Math.max(CURVE_MIN_LEVEL, Math.min(CURVE_MAX_LEVEL, Math.round(level || CURVE_MIN_LEVEL)))
  if (lv <= CURVE_TABLE_LEVEL) return curve[lv - 1]
  return Math.round(curve[CURVE_TABLE_LEVEL - 1] * Math.pow(CURVE_GROWTH, lv - CURVE_TABLE_LEVEL))
}

/** 資源田單項產速（每小時）。四個資源共用同一曲線。 */
export function resourceRateAt(level: number): number {
  return curveAt(RATE_CURVE, level)
}

/** 四資源倉容（每種）。 */
export function resourceCapAt(govLevel: number): number {
  return curveAt(RESOURCE_CAP_CURVE, govLevel)
}

/** 刀幣倉容。 */
export function coinCapAt(govLevel: number): number {
  return curveAt(COIN_CAP_CURVE, govLevel)
}

/** 刀幣產速（每小時）。 */
export function coinRateAt(govLevel: number): number {
  return curveAt(COIN_RATE_CURVE, govLevel)
}

/** 滿倉所需小時（倉容 ÷ 產速），用於驗收曲線節奏。 */
export function fullHours(cap: number, rate: number): number {
  return rate > 0 ? cap / rate : Number.POSITIVE_INFINITY
}

/**
 * 建築升級成本佔「同階倉容」比例：前期 15–30%、中期 35–55%、後期 60–85%。
 * Lv.2–10 逐級查表，Lv.11+ 每級 +1%，封頂 85%。
 */
export function buildCostFraction(nextLevel: number): number {
  const lv = Math.max(2, Math.round(nextLevel))
  const table = [0.15, 0.22, 0.35, 0.4, 0.45, 0.5, 0.6, 0.68, 0.75]
  if (lv <= 10) return table[lv - 2]
  return Math.min(0.85, 0.75 + 0.01 * (lv - 10))
}
