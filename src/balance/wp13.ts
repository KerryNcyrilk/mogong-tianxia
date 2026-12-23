/**
 * WP-13 BALANCE-FIX（DEC-01）獨立平衡層。
 *
 * 真源仍然係 data/internal.json、data/stages.json、data/units.json；
 * 呢個檔只擺「審計建議值」，由程式喺官方值之上接線，唔改紅線檔。
 * spec/BALANCE_AUDIT.md 第 7 節嘅每一行，喺呢度都有對應常數。
 */

import { buildCostFraction, coinCapAt, resourceCapAt } from "../config/economyCurves.ts"

/** 起始刀幣（P0 平衡正式開局 800；真正入帳由 `startProfile.ts` 的 FORMAL_START 讀，兩者要一致）。 */
export const START_COIN = 800

/** P0：勝場戰利品每敵刀幣（紅線 stages.json 原值 2，喺平衡層覆寫，唔改紅線檔）。 */
export const WIN_COIN_PER_ENEMY = 6

/**
 * WP-60C：七兵每 100 兵造價全面分階拉高（刀幣／糧食／生鐵／木材／石頭／玉石）。
 * 前期約 0.6–1 小時產出、中期 1.5–2.5 小時、後期 4–6 小時；神獸上限 20 隻，
 * 表內按「每 10 隻」規格換算成每百人值（3,500 → 35,000）。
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
  // P1 前期：刀兵不吃木（前期木材全留給建築），改以糧食計價——糧田產能足，收起木荒。
  blade: { coin: 700, food: 700, iron: 0, wood: 0 },
  halberd: { coin: 1500, food: 800, iron: 500, wood: 400 },
  bow: { coin: 800, food: 400, iron: 0, wood: 400 },
  shield: { coin: 1100, food: 600, iron: 280, stone: 420 },
  cavalry: { coin: 2400, food: 1400, iron: 750 },
  scholar: { coin: 2200, food: 700, iron: 0, wood: 800, stone: 700 },
  // 神獸每 10 隻：刀 1,500／糧 900／鐵 400／石 300（合計約 3,100 刀幣等值；×10 即每百人值）。
  // 2026-12-24 蒙地卡羅校準：上限鎖 20 令總血池只有 800，等造價下原價 7,300/10 隻全敗；減價約 57%。
  beast: { coin: 15000, food: 9000, iron: 4000, stone: 3000, jade: 10 },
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
 * WP-60C：建築升級成本三段曲線（前緊 15–30% 倉容 → 中緩 35–55% → 後高 60–85%）。
 *
 * 成本單一真相：比例 × 同階倉容 × 設施權重。倉容以「官府等級」為基準，
 * 參考級數取 `min(官府等級, 目標等級)`，確保任何時候成本都嚴格 ≤ 當前倉容。
 * `base` 只作未知設施的後備（維持舊平滑倍率），17 棟設施全部走新曲線。
 */
export interface BuildCostWeight {
  coin: number
  food?: number
  wood?: number
  stone?: number
  iron?: number
}

/** 設施權重（Lv.1→2 對照：官府刀 800＋木石各 200、農田刀 200＋木 220、民居刀 400＋糧木石）。 */
const BUILD_COST_WEIGHT: Readonly<Record<string, BuildCostWeight>> = {
  gov: { coin: 1.185, wood: 0.667, stone: 0.667 },
  house: { coin: 0.593, food: 1.067, wood: 1.267, stone: 0.667 },
  farm: { coin: 0.296, wood: 0.733 },
  forest: { coin: 0.296, wood: 0.733 },
  mine: { coin: 0.326, stone: 0.733 },
  quarry: { coin: 0.326, wood: 0.733 },
  barrack: { coin: 1.333, wood: 0.833, stone: 0.5 },
  drill: { coin: 1.333, wood: 0.833, stone: 0.5 },
  gate_n: { coin: 1.778, stone: 2 },
  market: { coin: 1.037, wood: 0.667 },
  tavern: { coin: 0.963, wood: 0.667 },
  pond: { coin: 0.741, wood: 0.5 },
  workshop: { coin: 1.111, wood: 0.833, stone: 0.333 },
  pavilion: { coin: 0.889, wood: 0.667 },
  stable: { coin: 1.185, wood: 0.833, iron: 0.333 },
  academy: { coin: 1.185, wood: 0.833, iron: 0.333 },
  shrine: { coin: 1.481, stone: 1.333, iron: 0.333 },
}

/** 未知設施的舊平滑倍率（只用於兼容，唔會再落喺 17 棟）。 */
function legacyBuildCost(base: CostBag, nextLevel: number): CostBag {
  const times = Math.max(1, nextLevel - 1)
  const factor = times <= 1 ? 1 : 1 + 0.5 * (times - 1)
  const scaled: CostBag = {}
  for (const [key, amount] of Object.entries(base)) scaled[key] = Math.round(amount * factor)
  scaled.iron = Math.round((scaled.coin ?? 0) * IRON_BUILD_RATIO)
  return scaled
}

export function buildCostForLevel(base: CostBag, nextLevel: number, id?: string, govLevel?: number): CostBag {
  const weight = id ? BUILD_COST_WEIGHT[id] : undefined
  if (!weight) return legacyBuildCost(base, nextLevel)
  const level = Math.max(2, Math.round(nextLevel))
  const gov = Math.max(1, Math.round(govLevel ?? level))
  // 倉容參考級：取官府與目標等級較低者，避免「官府低但硬升資源田」出現天價。
  const refLevel = Math.min(gov, level)
  const fraction = buildCostFraction(level)
  const coinCap = coinCapAt(refLevel)
  const resCap = resourceCapAt(refLevel)
  const cost: CostBag = { coin: Math.max(1, Math.round(fraction * coinCap * weight.coin)) }
  for (const key of ["food", "wood", "stone", "iron"] as const) {
    const w = weight[key]
    if (!w) continue
    cost[key] = Math.max(1, Math.round(fraction * resCap * w))
  }
  return cost
}
