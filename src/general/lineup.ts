/**
 * WP-39D：《麾下武將列表》換將出戰——出戰位 1–4 由聲望決定，名冊不設上限。
 *
 * 名冊順序即出戰位：`generals[0..limit-1]` 為在陣。換將＝交換名冊位置（零新存檔欄位，舊檔天然相容）。
 * 換下必定先把該將身上（點兵校場 formation）殘兵全數遣返兵營池，嚴禁蒸發。
 */
import type { RosterState } from "./types.ts"
import { lineupCapOf } from "../config/generalSlots.ts"
import { type ProgressionInput } from "../config/progression.ts"
import { recallGeneral } from "./camp.ts"

export const LINEUP_SLOTS = 4

/**
 * 當前可上陣格數（1–4）。傳入 `progression` 即以四階段武將位為準；
 * 未傳時先看測試全開，再退回聲望階梯（舊呼叫端行為不變）。
 */
export function lineupLimit(prestige: number, progression?: ProgressionInput, tavernLevel?: number): number {
  return Math.max(1, Math.min(LINEUP_SLOTS, lineupCapOf(prestige, progression, tavernLevel)))
}

/** 四格出戰位（未解鎖或空位為 null；嚴格排除駐防北門武將）。 */
export function lineupIds(state: RosterState, prestige: number, progression?: ProgressionInput, tavernLevel?: number): (string | null)[] {
  const out: (string | null)[] = Array.from({ length: LINEUP_SLOTS }, () => null)
  const limit = lineupLimit(prestige, progression, tavernLevel)
  const garrisonId = state.northGateDefense?.garrisonGeneralId ?? null
  state.generals
    .filter((row) => row.id !== garrisonId && state.busyReasons?.[row.id] !== "world_march")
    .slice(0, limit)
    .forEach((row, index) => {
      out[index] = row.id
    })
  return out
}

/** 該將在名冊中的位置（同時即出戰位；≥limit 即後備）。 */
export function slotOfGeneral(state: RosterState, id: string): number {
  return state.generals.findIndex((row) => row.id === id)
}

/**
 * 把 `id` 換入指定出戰位：與該位原將互換名冊位置。
 * 若目標位高於聲望／階段上限、或該將已在該位，回對應 reason（不改 state）。
 */
export function assignToSlot(
  state: RosterState,
  id: string,
  slotIndex: number,
  prestige: number,
  progression?: ProgressionInput,
  tavernLevel?: number,
): { state: RosterState; ok: boolean; reason?: "unknown-general" | "no-slot" | "locked-slot" | "same-slot" | "garrisoned" | "world-march" } {
  const from = slotOfGeneral(state, id)
  if (from < 0) return { state, ok: false, reason: "unknown-general" }
  if (state.northGateDefense?.garrisonGeneralId === id) return { state, ok: false, reason: "garrisoned" }
  if (state.busyReasons?.[id] === "world_march") return { state, ok: false, reason: "world-march" }
  if (slotIndex < 0 || slotIndex >= LINEUP_SLOTS) return { state, ok: false, reason: "no-slot" }
  if (slotIndex >= lineupLimit(prestige, progression, tavernLevel)) return { state, ok: false, reason: "locked-slot" }
  if (from === slotIndex) return { state, ok: false, reason: "same-slot" }
  const generals = [...state.generals]
  const [moved] = generals.splice(from, 1)
  if (!moved) return { state, ok: false, reason: "unknown-general" }
  generals.splice(slotIndex, 0, moved)
  return { state: { ...state, generals }, ok: true }
}

/**
 * 換下該出戰位：先遣返殘兵（回兵營可用兵額），再把該將移到名冊末尾（後備）。
 */
export function benchFromSlot(
  state: RosterState,
  slotIndex: number,
): { state: RosterState; ok: boolean; returned: number; reason?: "no-slot" | "empty-slot" | "last-general" } {
  const target = state.generals[slotIndex]
  if (!target) return { state, ok: false, returned: 0, reason: slotIndex < 0 || slotIndex >= LINEUP_SLOTS ? "no-slot" : "empty-slot" }
  if (state.generals.length <= 1) return { state, ok: false, returned: 0, reason: "last-general" }
  const recalled = recallGeneral(state, target.id)
  const generals = [...recalled.state.generals]
  const at = generals.findIndex((row) => row.id === target.id)
  if (at >= 0) {
    const [moved] = generals.splice(at, 1)
    if (moved) generals.push(moved)
  }
  return { state: { ...recalled.state, generals }, ok: true, returned: recalled.returned ?? 0 }
}

/** 開局君主（墨翟）不可解僱。 */
export const PROTECTED_GENERAL_IDS: readonly string[] = ["g_mozi"]

export function isProtectedGeneral(id: string): boolean {
  return PROTECTED_GENERAL_IDS.includes(id)
}
