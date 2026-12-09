/**
 * WP-53E：S1–S10 敵軍規模增量倍率（零改紅線 `data/stages.json` 及各分檔）。
 *
 * 背景：Lv.1 徵兵上限收緊到 80–120、七兵種改多元資源之後，我方前期兵力明顯縮水，
 * 舊敵軍數量會變成「十幾敵兵 vs 幾百我軍」的反向失衡。
 * 此檔只在載入時按關卡乘上倍率，令 S1 約 48 敵兵起，逐關平滑遞增到 S10 約 484。
 *
 * 純資料＋純函數；唔碰 `StageFile` schema，亦唔改任何 JSON。
 */

/** 每關敵軍數量倍率（S1 1.6 → S10 1.1，後期本來就夠多，只輕微上調）。 */
export const ENEMY_SIZE_MULT: Readonly<Record<string, number>> = {
  // WP-59D：敵軍總兵力已直接寫入 data/stages*.json（120→28,000），載入層不再二次放大。
  s_yecun: 1,
  s_shankou: 1,
  s_qinying: 1,
  s_hangu: 1,
  s_xianyang: 1,
  s_linzi: 1,
  s_chuishui: 1,
  s_queu: 1,
  s_julu: 1,
  s_moshou: 1,
}

/** 該關敵軍倍率；未列（例如寶塔試煉自組關）一律 1。 */
export function enemySizeMult(stageId: string): number {
  const mult = ENEMY_SIZE_MULT[stageId]
  return typeof mult === "number" && Number.isFinite(mult) && mult > 0 ? mult : 1
}

/** 按倍率放大單一兵種數量（最少 1，保持整數）。 */
export function scaleEnemyCount(stageId: string, count: number): number {
  const safe = Math.max(0, Math.floor(count))
  const mult = enemySizeMult(stageId)
  if (mult === 1) return safe
  return Math.max(1, Math.round(safe * mult))
}
