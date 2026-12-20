/**
 * WP-35A-2-D：墨家典籍（75 名將＋30 神兵圖鑑）收集光環。
 *
 * - 每集齊 10 名名冊武將，全軍攻擊 +2%（永久，寫入出征戰力）。
 * - 每集齊一整個品階的裝備（該階全部件數都在行囊），全軍防禦 +2%。
 * - 純計算：只讀 `roster`，不改紅線資料。
 */
import type { RosterState } from "../general/types.ts"
import { recruited75 } from "../general/tavern75.ts"
import { GENERALS75 } from "./generals75.ts"
import { GEARS, tierCounts, type GearTier } from "./equipment30.ts"

export const CODEX_GENERALS_TOTAL = GENERALS75.length
export const CODEX_GEARS_TOTAL = 30
export const CODEX_GENERAL_STEP = 10
export const CODEX_BONUS_PER_STEP = 0.02
export const CODEX_TIER_ORDER: readonly GearTier[] = ["white", "green", "red", "gold", "darkgold"]
export const CODEX_TIER_LABEL: Readonly<Record<GearTier, string>> = {
  white: "白",
  green: "綠",
  red: "紅",
  gold: "金",
  darkgold: "暗金",
}

export interface CodexGenerals {
  owned: number
  total: number
  steps: number
  /** 攻擊加成（乘數增量，如 0.2 即 +20%）。 */
  atk: number
}

export interface CodexGears {
  owned: number
  total: number
  completeTiers: GearTier[]
  /** 防禦加成（加法，如 0.06 即 +6%）。 */
  def: number
}

/** 已收集名冊武將（以 id 為準，開局墨翟 `g_mozi` 不計入名冊）。 */
export function codexGeneralsOf(roster: RosterState): CodexGenerals {
  const owned = recruited75(roster).length
  const steps = Math.floor(owned / CODEX_GENERAL_STEP)
  return { owned, total: CODEX_GENERALS_TOTAL, steps, atk: Math.round(steps * CODEX_BONUS_PER_STEP * 100) / 100 }
}

/** 行囊內已擁有的裝備 eid 集合（同款多件只算一次）。 */
export function ownedGearIds(roster: RosterState): Set<string> {
  const set = new Set<string>()
  for (const item of roster.loot?.items ?? []) set.add(item.eid)
  return set
}

export function codexGearsOf(roster: RosterState): CodexGears {
  const owned = ownedGearIds(roster)
  const counts = tierCounts()
  const completeTiers: GearTier[] = []
  for (const tier of CODEX_TIER_ORDER) {
    const ids = GEARS.filter((gear) => gear.tier === tier).map((gear) => gear.eid)
    if (ids.length === 0) continue
    if (ids.every((eid) => owned.has(eid))) completeTiers.push(tier)
    void counts
  }
  return {
    owned: [...owned].filter((eid) => GEARS.some((gear) => gear.eid === eid)).length,
    total: CODEX_GEARS_TOTAL,
    completeTiers,
    def: completeTiers.length * CODEX_BONUS_PER_STEP,
  }
}

export interface CodexAura {
  atkBonus: number
  defBonus: number
  generals: CodexGenerals
  gears: CodexGears
}

export function codexAuraOf(roster: RosterState | null | undefined): CodexAura {
  if (!roster) {
    return {
      atkBonus: 0,
      defBonus: 0,
      generals: { owned: 0, total: CODEX_GENERALS_TOTAL, steps: 0, atk: 0 },
      gears: { owned: 0, total: CODEX_GEARS_TOTAL, completeTiers: [], def: 0 },
    }
  }
  const generals = codexGeneralsOf(roster)
  const gears = codexGearsOf(roster)
  return { atkBonus: generals.atk, defBonus: gears.def, generals, gears }
}

/** 光環摘要一行（UI 用）。 */
export function codexSummary(aura: CodexAura): string {
  const tiers = aura.gears.completeTiers.map((tier) => CODEX_TIER_LABEL[tier]).join("、")
  return `墨家典籍 ${aura.generals.owned}/${aura.generals.total} 將 · ${aura.gears.owned}/${aura.gears.total} 兵 · 全軍攻 +${Math.round(
    aura.generals.atk * 100,
  )}%　防 +${Math.round(aura.gears.def * 100)}%${tiers ? `（已齊 ${tiers}）` : ""}`
}
