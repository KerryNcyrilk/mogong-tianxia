/**
 * WP-27C：75 名戰國武將正式接入酒館招募。
 *
 * 只做「候選池／招募紀錄」的接駁層，唔改紅線 `data/generals.json`（4 原型池照舊可用）：
 * - `tavern75PoolIds` 以 `pool75ForTavern(酒館等級)` 為底，剔除已招募（同 id 或同名，開局墨翟 `g_mozi`
 *   與名冊 `g75_01` 同名，故一定唔會重複出現）；
 * - `makeGeneral75` 按名冊五檔生 `GeneralRecord`（帶 `tier75`／`growth`，六維由 `stats2009` 換算）；
 * - `recruited75` 供酒館名冊顯示已招募進度。
 */
import type { GeneralRecord, RosterState } from "./types.ts"
import { SKILLS_2009 } from "../config/generals2009.ts"
import { general75Of, pool75ForTavern, type General75 } from "../config/generals75.ts"

/** 名冊武將 → 存檔紀錄（五檔成長倍率寫入 record，`stats2009` 會優先採用）。 */
export function makeGeneral75(id: string, now = Date.now()): GeneralRecord | null {
  const entry = general75Of(id)
  if (!entry) return null
  return {
    id: entry.id,
    name: entry.name,
    archetype: entry.system,
    level: 1,
    exp: 0,
    equip: { weapon: null, armor: null, horse: null },
    skills: SKILLS_2009[entry.system].map((skill) => skill.id),
    recruitedAt: now,
    tier75: entry.tier,
    growth: entry.growth,
  }
}

/** 酒館當前可遇名冊（已剔除已招募；同 id 或同名皆視為已在麾下）。 */
export function tavern75Pool(state: RosterState, tavernLevel: number): General75[] {
  const takenIds = new Set(state.generals.map((item) => item.id))
  const takenNames = new Set(state.generals.map((item) => item.name))
  return pool75ForTavern(tavernLevel).filter((entry) => !takenIds.has(entry.id) && !takenNames.has(entry.name))
}

/** 只取 id 的清單（供 `refreshTavern` 合併候選）。 */
export function tavern75PoolIds(state: RosterState, tavernLevel: number): string[] {
  return tavern75Pool(state, tavernLevel).map((entry) => entry.id)
}

/** 已招募的名冊武將（依名冊次序，供名冊面板顯示）。 */
export function recruited75(state: RosterState): General75[] {
  // 以 id 為準：開局墨翟係 `g_mozi`，與名冊 `g75_01` 同名但唔同一人，唔可以計入名冊。
  const ids = new Set(state.generals.map((item) => item.id))
  return pool75ForTavern(99).filter((entry) => ids.has(entry.id))
}

/** 已招募數量／名冊總數（酒館名冊標題用）。 */
export function recruited75Count(state: RosterState): { used: number; total: number } {
  return { used: recruited75(state).length, total: pool75ForTavern(99).length }
}
