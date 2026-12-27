import type { ItemSprite } from "../art/items.ts"
import { boxSprites, expBookSprites, systemItemSprites } from "../art/items.ts"

/**
 * WP-36A：消耗品（寶庫道具）定義。
 *
 * 全繁體書面語、寫實古風零 Q 版。第一批七款對接 B2 `public/art/items/` 現成 52 檔素材，
 * 不新增美術檔；急築令借「加速符·30分」圖示，名稱與說明以本檔為準。
 */
export type ConsumableCategory = "speed" | "resource" | "growth"

export const CATEGORY_LABEL: Record<ConsumableCategory, string> = {
  speed: "加速",
  resource: "資源",
  growth: "養成",
}

export interface ConsumableGrant {
  resource: "coin" | "food" | "wood" | "iron" | "stone"
  amount: number
}

export interface ConsumableDef {
  id: string
  name: string
  category: ConsumableCategory
  sprite: ItemSprite
  desc: string
  /** 資源箱：使用後即時入庫。 */
  grant?: ConsumableGrant
  /** 經驗書：每本授予武將經驗。 */
  exp?: number
  /** 急築令：每枚扣減建造工時（秒）。 */
  rushSeconds?: number
  /** 「前往」快捷：工坊／營造隊列。 */
  goTo?: "forge" | "build"
}

/** 急築令每枚扣減建造工時（秒）：15 分鐘。 */
export const RUSH_SECONDS = 15 * 60

export const CONSUMABLES: ConsumableDef[] = [
  {
    id: "item_rush_order",
    name: "急築令",
    category: "speed",
    sprite: systemItemSprites.speedup30,
    desc: "頒於營造或徵兵隊列，每枚即時扣減十五分鐘建造工時。",
    rushSeconds: RUSH_SECONDS,
    goTo: "build",
  },
  {
    id: "item_iron_shard",
    name: "百煉精鐵碎片",
    category: "growth",
    sprite: boxSprites.iron,
    desc: "工坊定向鍛造之材，集齊即可指定品階打造兵甲。",
    goTo: "forge",
  },
  {
    id: "item_box_food",
    name: "糧秣補給箱",
    category: "resource",
    sprite: boxSprites.food,
    desc: "開箱即入糧秣一千五百。",
    grant: { resource: "food", amount: 1500 },
  },
  {
    id: "item_box_wood",
    name: "木材補給箱",
    category: "resource",
    sprite: boxSprites.wood,
    desc: "開箱即入木材一千五百。",
    grant: { resource: "wood", amount: 1500 },
  },
  {
    id: "item_box_iron",
    name: "生鐵補給箱",
    category: "resource",
    sprite: boxSprites.iron,
    desc: "開箱即入生鐵七百。",
    grant: { resource: "iron", amount: 700 },
  },
  {
    id: "item_box_coin",
    name: "刀幣補給箱",
    category: "resource",
    sprite: boxSprites.coin,
    desc: "開箱即入刀幣四千。",
    grant: { resource: "coin", amount: 4000 },
  },
  {
    id: "item_exp_book",
    name: "武將兵法經驗書",
    category: "growth",
    sprite: expBookSprites.m,
    desc: "授予所選武將兵法經驗八百點。",
    exp: 800,
  },
]

const BY_ID = new Map(CONSUMABLES.map((item) => [item.id, item]))

export function consumableOf(id: string): ConsumableDef | null {
  return BY_ID.get(id) ?? null
}

export function consumablesOf(category: ConsumableCategory | "all"): ConsumableDef[] {
  if (category === "all") return [...CONSUMABLES]
  return CONSUMABLES.filter((item) => item.category === category)
}
