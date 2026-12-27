/**
 * WP-49A 工坊【墨守鍛造】城防軍功坊配方與實際打造結算。
 *
 * 消耗 `defenseMedal`（墨守勳章）與工坊基礎材料，真正寫入行囊裝備（`loot`）或寶庫道具／碎片／祝福符。
 */

import type { InternalConfig, InternalState } from "../internal/types.ts"
import type { RosterState } from "../general/types.ts"
import { addDrops, lootOf } from "../engine/lootTable.ts"
import { grantItems } from "../general/treasury.ts"
import { gearOf } from "./equipment30.ts"
import { northGateDefenseOf, spendDefenseMedals } from "./northGateDefense.ts"

/** 所有北門獎勵與結算彈窗必附之提示文案。 */
export const MOSHOU_FORGE_HINT = "可前往【工坊 · 墨守鍛造】兌換或打造專屬防禦裝備與強化道具"

export type MoshouRecipeKind = "gear" | "consumable"

export interface MoshouForgeRecipe {
  id: string
  name: string
  kind: MoshouRecipeKind
  /** 若為專屬裝備，對應 `M01`–`M04`；若為道具／資源，見 `reward`。 */
  gearEid?: string
  reward?: {
    itemId?: string
    itemCount?: number
    shards?: number
    forgeFavor?: number
  }
  cost: {
    medal: number
    iron: number
    coin: number
  }
  summary: string
}

export const MOSHOU_FORGE_RECIPES: readonly MoshouForgeRecipe[] = [
  {
    id: "mf_armor_iron",
    name: "墨守玄鐵甲",
    kind: "gear",
    gearEid: "M01",
    cost: { medal: 12, iron: 600, coin: 2400 },
    summary: "史詩護甲（防 +28／統 +4），守城駐防重甲。",
  },
  {
    id: "mf_shield_feigong",
    name: "非攻重盾",
    kind: "gear",
    gearEid: "M02",
    cost: { medal: 24, iron: 1400, coin: 6000 },
    summary: "傳說重防護甲（防 +38／統 +6），固若金湯之象徵。",
  },
  {
    id: "mf_blueprint_crossbow",
    name: "城頭連弩圖譜",
    kind: "gear",
    gearEid: "M03",
    cost: { medal: 15, iron: 500, coin: 3200 },
    summary: "史詩兵書（智 +22／攻 +10／統 +5），城頭連弩典籍。",
  },
  {
    id: "mf_chariot_defense",
    name: "墨門守城戰車",
    kind: "gear",
    gearEid: "M04",
    cost: { medal: 28, iron: 1600, coin: 7200 },
    summary: "傳說坐騎（速 +14／防 +18／統 +8），城防突擊利器。",
  },
  {
    id: "mf_forge_favor",
    name: "墨守祝福符",
    kind: "consumable",
    reward: { forgeFavor: 1 },
    cost: { medal: 8, iron: 0, coin: 600 },
    summary: "下次工坊強化 100% 必成（寫入工坊祝福符存量）。",
  },
  {
    id: "mf_iron_shards",
    name: "百煉精鐵匣",
    kind: "consumable",
    reward: { shards: 10 },
    cost: { medal: 6, iron: 0, coin: 400 },
    summary: "獲得精鐵碎片 ×10，供裝備強化與定向鍛造。",
  },
  {
    id: "mf_rush_orders",
    name: "軍功急築令（×2）",
    kind: "consumable",
    reward: { itemId: "item_rush_order", itemCount: 2 },
    cost: { medal: 5, iron: 0, coin: 300 },
    summary: "急築令 ×2 寫入寶庫，縮短營造隊列建造工時。",
  },
  {
    id: "mf_exp_books",
    name: "墨門守城兵錄（×2）",
    kind: "consumable",
    reward: { itemId: "item_exp_book", itemCount: 2 },
    cost: { medal: 5, iron: 0, coin: 300 },
    summary: "武將兵法經驗書 ×2 寫入寶庫，助駐將快速歷練。",
  },
] as const

export function moshouRecipeOf(id: string | undefined): MoshouForgeRecipe | null {
  if (!id) return null
  return MOSHOU_FORGE_RECIPES.find((row) => row.id === id) ?? null
}

export interface CraftMoshouResult {
  ok: boolean
  reason?: "unknown-recipe" | "not-enough-medal" | "not-enough-iron" | "not-enough-coin"
  roster: RosterState
  internal: InternalState
  message: string
}

/** 實際消耗墨守勳章與材料，將專屬裝備寫入行囊或將道具寫入寶庫／碎片／祝福符。 */
export function craftMoshouItem(
  roster: RosterState,
  internal: InternalState,
  _internalConfig: InternalConfig,
  recipeId: string,
): CraftMoshouResult {
  const recipe = moshouRecipeOf(recipeId)
  if (!recipe) {
    return { ok: false, reason: "unknown-recipe", roster, internal, message: "未知墨守鍛造配方" }
  }

  const defense = northGateDefenseOf(roster)
  const iron = Number.isFinite(internal.resources.iron) ? Math.max(0, internal.resources.iron) : 0
  const coin = Number.isFinite(internal.resources.coin) ? Math.max(0, internal.resources.coin) : 0

  if (defense.defenseMedals < recipe.cost.medal) {
    return {
      ok: false,
      reason: "not-enough-medal",
      roster,
      internal,
      message: `墨守勳章不足：需 ${recipe.cost.medal} 枚（現 ${defense.defenseMedals} 枚）`,
    }
  }
  if (iron < recipe.cost.iron) {
    return {
      ok: false,
      reason: "not-enough-iron",
      roster,
      internal,
      message: `生鐵不足：需 ${recipe.cost.iron}（現 ${Math.floor(iron)}）`,
    }
  }
  if (coin < recipe.cost.coin) {
    return {
      ok: false,
      reason: "not-enough-coin",
      roster,
      internal,
      message: `刀幣不足：需 ${recipe.cost.coin}（現 ${Math.floor(coin)}）`,
    }
  }

  const spent = spendDefenseMedals(roster, recipe.cost.medal)
  if (!spent.ok) {
    return { ok: false, reason: "not-enough-medal", roster, internal, message: "墨守勳章不足" }
  }

  let nextRoster = spent.state
  if (recipe.kind === "gear" && recipe.gearEid && gearOf(recipe.gearEid)) {
    nextRoster = {
      ...nextRoster,
      loot: addDrops(lootOf(nextRoster), [recipe.gearEid]),
    }
  } else if (recipe.reward) {
    if (recipe.reward.shards && recipe.reward.shards > 0) {
      nextRoster = {
        ...nextRoster,
        shards: Math.max(0, Math.floor(nextRoster.shards ?? 0)) + recipe.reward.shards,
      }
    }
    if (recipe.reward.forgeFavor && recipe.reward.forgeFavor > 0) {
      nextRoster = {
        ...nextRoster,
        forgeFavor: Math.max(0, Math.floor(nextRoster.forgeFavor ?? 0)) + recipe.reward.forgeFavor,
      }
    }
    if (recipe.reward.itemId && recipe.reward.itemCount && recipe.reward.itemCount > 0) {
      nextRoster = grantItems(nextRoster, recipe.reward.itemId, recipe.reward.itemCount)
    }
  }

  const nextInternal: InternalState = {
    ...internal,
    resources: {
      ...internal.resources,
      iron: Math.max(0, iron - recipe.cost.iron),
      coin: Math.max(0, coin - recipe.cost.coin),
    },
  }

  return {
    ok: true,
    roster: nextRoster,
    internal: nextInternal,
    message: `墨守鍛造完成：已獲得【${recipe.name}】`,
  }
}
