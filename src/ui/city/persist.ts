import { INTERNAL_CONFIG } from "../../internal/config.ts"
import {
  NEUTRAL_TECH_YIELD,
  deserialize as deserializeInternal,
  save as saveInternal,
  serialize as serializeInternal,
  tick,
  type TechYieldMods,
} from "../../internal/engine.ts"
import type { InternalState } from "../../internal/types.ts"
import { GENERAL_CONFIG } from "../../general/config.ts"
import type { RosterState } from "../../general/types.ts"
import {
  deserialize as deserializeRoster,
  save as saveRoster,
  serialize as serializeRoster,
} from "../../general/engine.ts"
import type { ProgressionInput } from "../../config/progression.ts"
import type { Season } from "../../config/seasons.ts"
import { NEUTRAL_CITY_EVENT_BUFF_MODS, type CityEventBuffModifiers } from "../../config/cityEvents20.ts"
import { currentSeason } from "../../dev/devOverrides.ts"

export const LAST_AT_KEY = "mogong.internal.lastAt"
const OFFLINE_CAP_HOURS = 12

export function markSaved(at = Date.now()): void {
  try {
    localStorage.setItem(LAST_AT_KEY, String(at))
  } catch {
    // 私隱模式忽略
  }
}

/** 內政與名冊一起落地。新檔與定期自動存檔都走這裡，避免只寫內政、重載時名冊倒灌。 */
export function persistPlayState(
  internal: InternalState,
  roster: RosterState,
  storage?: Pick<Storage, "setItem">,
): void {
  saveInternal(internal, storage)
  saveRoster(roster, storage)
  if (!storage) markSaved()
}

export interface OfflineReport {
  seconds: number
  rows: { key: string; label: string; gain: number }[]
  state: InternalState
}

/** 離線收益：以存檔時間戳結算，上限 12 小時，受倉庫上限約束（tick 內已夾）。 */
export function settleOffline(
  state: InternalState,
  progression?: ProgressionInput,
  season: Season | null = currentSeason(),
  tech: TechYieldMods = NEUTRAL_TECH_YIELD,
  eventBuffs: CityEventBuffModifiers = NEUTRAL_CITY_EVENT_BUFF_MODS,
): OfflineReport | null {
  let last = 0
  try {
    last = Number(localStorage.getItem(LAST_AT_KEY) ?? 0)
  } catch {
    last = 0
  }
  if (!last) return null
  const seconds = Math.min(Math.floor((Date.now() - last) / 1000), OFFLINE_CAP_HOURS * 3600)
  if (seconds < 120) return null
  const next = tick(state, INTERNAL_CONFIG, seconds, tech, progression, season, eventBuffs)
  const rows = INTERNAL_CONFIG.resources
    .map((def) => ({
      key: def.key,
      label: def.name,
      gain: Math.floor(next.resources[def.key] - state.resources[def.key]),
    }))
    .filter((row) => row.gain > 0)
  return { seconds, rows, state: next }
}

export function exportSave(internal: InternalState, roster: RosterState): string {
  const payload = JSON.stringify({ internal, roster, at: Date.now() }, null, 0)
  return btoa(unescape(encodeURIComponent(payload)))
}

export function importSave(text: string): { internal: InternalState; roster: RosterState } | null {
  try {
    const raw = decodeURIComponent(escape(atob(text.trim())))
    const parsed = JSON.parse(raw) as { internal?: InternalState; roster?: RosterState } | null
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null
    if (!parsed.internal || typeof parsed.internal !== "object" || Array.isArray(parsed.internal)) return null
    if (!parsed.roster || typeof parsed.roster !== "object" || Array.isArray(parsed.roster)) return null
    if (parsed.internal.schema !== 1) return null
    const internal = deserializeInternal(serializeInternal(parsed.internal), INTERNAL_CONFIG)
    const roster = deserializeRoster(serializeRoster(parsed.roster), GENERAL_CONFIG)
    if (!internal || !roster) return null
    return { internal, roster }
  } catch {
    return null
  }
}
