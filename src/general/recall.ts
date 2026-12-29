/**
 * 殘兵退回徵兵營（無損、零蒸發）。
 * 獨立成檔以避免 `northGateDefense ↔ camp ↔ engine` 循環依賴。
 */
import type { RosterState } from "./types.ts"

export function recallGeneral(
  state: RosterState,
  id: string,
): { state: RosterState; ok: boolean; reason?: string; returned?: number } {
  if (!state.generals.some((row) => row.id === id)) return { state, ok: false, reason: "unknown-general" }
  const next = JSON.parse(JSON.stringify(state)) as RosterState
  let returned = 0
  for (const slot of next.formation) {
    if (slot.generalId !== id) continue
    if (slot.unit && slot.count > 0) {
      next.troops[slot.unit] = (next.troops[slot.unit] ?? 0) + Math.floor(slot.count)
      returned += Math.floor(slot.count)
    }
    slot.generalId = null
    slot.unit = null
    slot.count = 0
  }
  return { state: next, ok: true, returned }
}