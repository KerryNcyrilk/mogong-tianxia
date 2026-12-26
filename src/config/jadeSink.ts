/**
 * WP-39C：玉石四大單機消耗——純數值層（UI 只讀常數與算式）。
 *
 * ① 玉石速成：建築／徵兵倒數按剩餘時間每 10 分鐘 2 玉，未滿 10 分鐘仍計 2 玉。
 * ② 玉石尋訪：30 玉一次，必出紅將以上，正常累計 10 刷保底。
 * ③ 增開工部佇列：100 玉永久解鎖第 2 條建造佇列。
 * ④ 珍寶兌換：急築令 10 玉／回神丹 15 玉／工坊祝福符 25 玉。
 */

/** 速成計價單位：10 分鐘。 */
export const JADE_RUSH_TICK_SECONDS = 10 * 60
/** 每個計價單位（不足亦計）2 玉。 */
export const JADE_RUSH_PER_TICK = 2

/** 速成所需玉：`ceil(剩餘秒 / 600) × 2`；已完工回 0。 */
export function jadeRushCost(remainingSeconds: number): number {
  const seconds = Math.max(0, Math.floor(remainingSeconds))
  if (seconds <= 0) return 0
  return Math.ceil(seconds / JADE_RUSH_TICK_SECONDS) * JADE_RUSH_PER_TICK
}

/** ② 玉石尋訪單次玉價。 */
export const JADE_SCOUT_COST = 30

/** ③ 第 2 條建造佇列售價（永久）。 */
export const BUILD_QUEUE_JADE_COST = 100
/** 建造佇列預設上限（未解鎖時）。 */
export const BUILD_QUEUE_BASE = 1
/** 解鎖後上限。 */
export const BUILD_QUEUE_MAX = 2

export type TreasureGoodId = "item_rush_order" | "spirit_pill" | "forge_favor"

export interface TreasureGood {
  id: TreasureGoodId
  name: string
  jade: number
  desc: string
}

/** ④ 寶庫「珍寶兌換」三款。 */
export const TREASURE_GOODS: readonly TreasureGood[] = [
  { id: "item_rush_order", name: "急築令 ×1", jade: 10, desc: "營造隊列即扣 15 分鐘建造工時（可疊加施用）" },
  { id: "spirit_pill", name: "回神丹 ×1", jade: 15, desc: "全體武將精神力即時回滿" },
  { id: "forge_favor", name: "工坊祝福符 ×1", jade: 25, desc: "下一次裝備強化必成（不耗碎片以外資源）" },
]

export function treasureGoodOf(id: string): TreasureGood | null {
  return TREASURE_GOODS.find((row) => row.id === id) ?? null
}
