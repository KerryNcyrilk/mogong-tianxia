/**
 * WP-63C：出戰位（4 格）顯式狀態的純讀取工具。
 *
 * `state.lineup` 為可選欄位：新存檔寫入 4 格（含 null 空位），與名冊順序解耦；
 * 舊存檔無此欄位時，沿用舊語意「名冊中非駐防、非世界遠征的前 4 位」作 fallback。
 */
import type { RosterState } from "./types.ts"

export const LINEUP_SLOT_COUNT = 4

/**
 * 讀取已物化的 4 格出戰位（不含目前北門駐防武將、去重）。
 * 無 `state.lineup` 時用舊版名冊順序推算，但不會把駐防／世界遠征中的武將算入。
 */
export function rawLineupSlots(state: RosterState): (string | null)[] {
  const out: (string | null)[] = Array.from({ length: LINEUP_SLOT_COUNT }, () => null)
  const validIds = new Set(state.generals.map((row) => row.id))
  const garrisonId = state.northGateDefense?.garrisonGeneralId ?? null
  const seen = new Set<string>()
  if (Array.isArray(state.lineup)) {
    for (let i = 0; i < LINEUP_SLOT_COUNT; i += 1) {
      const raw = state.lineup[i]
      const id = typeof raw === "string" && validIds.has(raw) ? raw : null
      if (!id || id === garrisonId || seen.has(id)) continue
      out[i] = id
      seen.add(id)
    }
    return out
  }
  let cursor = 0
  for (const general of state.generals) {
    if (cursor >= LINEUP_SLOT_COUNT) break
    if (general.id === garrisonId) continue
    if (state.busyReasons?.[general.id] === "world_march") continue
    if (seen.has(general.id)) continue
    out[cursor] = general.id
    seen.add(general.id)
    cursor += 1
  }
  return out
}

/**
 * 只回傳目前出戰上限（解鎖格數）內、且可出戰的武將。
 * 回傳長度固定等於上限；空位為 null。
 */
export function visibleLineupSlots(state: RosterState, limit: number): (string | null)[] {
  const cap = Math.max(0, Math.min(LINEUP_SLOT_COUNT, Math.floor(limit)))
  const raw = rawLineupSlots(state)
  const out: (string | null)[] = Array.from({ length: cap }, () => null)
  const garrisonId = state.northGateDefense?.garrisonGeneralId ?? null
  for (let i = 0; i < cap; i += 1) {
    const id = raw[i]
    if (!id || id === garrisonId) continue
    if (state.busyReasons?.[id] === "world_march") continue
    out[i] = id
  }
  return out
}