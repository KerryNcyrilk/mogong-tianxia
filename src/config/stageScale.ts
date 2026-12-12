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

/**
 * P0 平衡：首兩關敵軍精確覆寫（唔改紅線 stages.json）。
 * 第一關野村 40+80=120 → 30+50=80（低過玩家引導後上限 100，首戰可勝）；
 * 第二關山口 47+93+140=280 → 30+60+80=170（對齊徵兵營 Lv.2 上限約 160 + 主公／武將加成）。
 */
export const ENEMY_COUNT_OVERRIDE: Readonly<Record<string, readonly number[]>> = {
  s_yecun: [30, 50],
  s_shankou: [30, 60, 80],
}

/** 按倍率放大單一兵種數量（最少 1，保持整數）；首兩關走精確覆寫。 */
export function scaleEnemyCount(stageId: string, count: number, index = -1): number {
  const override = ENEMY_COUNT_OVERRIDE[stageId]
  if (override && index >= 0 && override[index] !== undefined) return override[index]
  const safe = Math.max(0, Math.floor(count))
  const mult = enemySizeMult(stageId)
  if (mult === 1) return safe
  return Math.max(1, Math.round(safe * mult))
}
