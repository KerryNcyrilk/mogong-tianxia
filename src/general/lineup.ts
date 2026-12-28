/**
 * WP-39D / WP-63C：《麾下武將列表》出戰位切換——出戰位 1–4 由聲望／酒館解鎖，名冊不設上限。
 *
 * WP-63C 起使用顯式 `state.lineup`（4 格，可含 null 空位），與名冊順序解耦：
 * - 出戰中 ↔ 閒置：撤下出戰只清空該出戰格，殘兵無損退回徵兵營（零蒸發）。
 * - 名冊順序仍會同步整理（舊測試與排序穩定相容），但不再用來推算誰在出戰位。
 * - 舊存檔缺 `lineup` 欄位時，由 `rawLineupSlots` 沿用舊版名冊前 N 位 fallback。
 */
import type { RosterState } from "./types.ts"
import { lineupCapOf } from "../config/generalSlots.ts"
import { type ProgressionInput } from "../config/progression.ts"
import { recallGeneral } from "./recall.ts"
import { LINEUP_SLOT_COUNT, rawLineupSlots, visibleLineupSlots } from "./lineupState.ts"

export const LINEUP_SLOTS = LINEUP_SLOT_COUNT

/**
 * 當前可上陣格數（1–4）。傳入 `progression` 即以四階段武將位為準；
 * 未傳時先看測試全開，再退回聲望階梯（舊呼叫端行為不變）。
 */
export function lineupLimit(prestige: number, progression?: ProgressionInput, tavernLevel?: number): number {
  return Math.max(1, Math.min(LINEUP_SLOTS, lineupCapOf(prestige, progression, tavernLevel)))
}

/** 四格出戰位（未解鎖或空位為 null；嚴格排除駐防北門／世界遠征中的武將）。 */
export function lineupIds(state: RosterState, prestige: number, progression?: ProgressionInput, tavernLevel?: number): (string | null)[] {
  const out: (string | null)[] = Array.from({ length: LINEUP_SLOTS }, () => null)
  const limit = lineupLimit(prestige, progression, tavernLevel)
  const visible = visibleLineupSlots(state, limit)
  visible.forEach((id, index) => {
    out[index] = id
  })
  return out
}

/** 該將在名冊中的位置（名冊排序用；不再等於出戰位）。 */
export function slotOfGeneral(state: RosterState, id: string): number {
  return state.generals.findIndex((row) => row.id === id)
}

/**
 * 把 `id` 換入指定出戰位：
 * - 已在其他出戰位 → 與該位原將互換（被換者仍留在出戰位）。
 * - 原為閒置 → 直接填入空位或替換該位；被替換者先遣返殘兵、轉為閒置。
 * 若目標位高於解鎖上限、該將已在該位、或駐防／遠征中，回對應 reason（不改 state）。
 */
export function assignToSlot(
  state: RosterState,
  id: string,
  slotIndex: number,
  prestige: number,
  progression?: ProgressionInput,
  tavernLevel?: number,
): { state: RosterState; ok: boolean; reason?: "unknown-general" | "no-slot" | "locked-slot" | "same-slot" | "garrisoned" | "world-march"; returned?: number } {
  const from = slotOfGeneral(state, id)
  if (from < 0) return { state, ok: false, reason: "unknown-general" }
  if (state.northGateDefense?.garrisonGeneralId === id) return { state, ok: false, reason: "garrisoned" }
  if (state.busyReasons?.[id] === "world_march") return { state, ok: false, reason: "world-march" }
  if (slotIndex < 0 || slotIndex >= LINEUP_SLOTS) return { state, ok: false, reason: "no-slot" }
  const limit = lineupLimit(prestige, progression, tavernLevel)
  if (slotIndex >= limit) return { state, ok: false, reason: "locked-slot" }
  const visible = visibleLineupSlots(state, limit)
  const activeSlot = visible.findIndex((row) => row === id)
  if (activeSlot === slotIndex) return { state, ok: false, reason: "same-slot" }

  const raw = rawLineupSlots(state)
  const displaced = visible[slotIndex] ?? null
  let working = state
  let returned = 0
  if (activeSlot >= 0) {
    // 已出戰：交換兩個出戰位。
    raw[activeSlot] = displaced
    raw[slotIndex] = id
  } else {
    // 閒置上陣：若目標位原有人，先遣返其殘兵，轉為閒置。
    for (let i = 0; i < LINEUP_SLOT_COUNT; i += 1) {
      if (raw[i] === id) raw[i] = null
    }
    if (displaced) {
      const recalled = recallGeneral(working, displaced)
      if (recalled.ok) {
        working = recalled.state
        returned = recalled.returned ?? 0
      }
    }
    raw[slotIndex] = id
  }

  const generals = [...working.generals]
  if (from >= 0 && from < generals.length && from !== slotIndex) {
    const [moved] = generals.splice(from, 1)
    if (!moved) return { state, ok: false, reason: "unknown-general" }
    generals.splice(Math.min(slotIndex, generals.length), 0, moved)
  }
  return { state: { ...working, generals, lineup: raw }, ok: true, returned }
}

/**
 * 撤下該出戰位（任何武將包括最後一名皆可）：
 * 先遣返殘兵（無損回兵營池），清空該出戰格，再把該將移到名冊末尾（閒置）。
 */
export function benchFromSlot(
  state: RosterState,
  slotIndex: number,
): { state: RosterState; ok: boolean; returned: number; reason?: "no-slot" | "empty-slot" } {
  if (slotIndex < 0 || slotIndex >= LINEUP_SLOTS) return { state, ok: false, returned: 0, reason: "no-slot" }
  const raw = rawLineupSlots(state)
  const targetId = raw[slotIndex]
  if (!targetId) return { state, ok: false, returned: 0, reason: "empty-slot" }
  const target = state.generals.find((row) => row.id === targetId)
  if (!target) return { state, ok: false, returned: 0, reason: "empty-slot" }
  if (state.busyReasons?.[target.id] === "world_march") return { state, ok: false, returned: 0, reason: "empty-slot" }
  const recalled = recallGeneral(state, target.id)
  const nextLineup = raw.map((id) => (id === target.id ? null : id))
  const generals = [...recalled.state.generals]
  const at = generals.findIndex((row) => row.id === target.id)
  if (at >= 0) {
    const [moved] = generals.splice(at, 1)
    if (moved) generals.push(moved)
  }
  return {
    state: { ...recalled.state, generals, lineup: nextLineup },
    ok: true,
    returned: recalled.returned ?? 0,
  }
}

/** 開局君主（墨翟）不可解僱。 */
export const PROTECTED_GENERAL_IDS: readonly string[] = ["g_mozi"]

export function isProtectedGeneral(id: string): boolean {
  return PROTECTED_GENERAL_IDS.includes(id)
}