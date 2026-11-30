/**
 * WP-32 方案 A：三套一鍵陣勢偏好。
 *
 * 只決定「開局在 12×8 戰場左側出發區的站位」，不改兵種、不改統帥上限。
 * 陣勢以左側 3 列（x = 0..2）為出發區，縱向按武將數平均分佈：
 * - balance（平衡陣）：三列均分，中列略前（x=2），上下兩列退後（x=1／x=0 交替）。
 * - spear（鋒矢陣）：主將置最前（x=2，中線），副將成錐形後撤。
 * - guard（守禦陣）：全員貼後兩列（x=0／1），主將居中列守門。
 */
import type { RosterState } from "./types.ts"

export type FormationPref = "balance" | "spear" | "guard"

export const FORMATION_PREFS: { id: FormationPref; name: string; hint: string }[] = [
  { id: "balance", name: "平衡陣", hint: "三列出發，攻守均衡" },
  { id: "spear", name: "鋒矢陣", hint: "主將最前，集中突破" },
  { id: "guard", name: "守禦陣", hint: "全員後撤，穩守待機" },
]

export const DEFAULT_FORMATION_PREF: FormationPref = "balance"

export function isFormationPref(value: unknown): value is FormationPref {
  return value === "balance" || value === "spear" || value === "guard"
}

/** 把 n 個武將平均分到 rows 行，回傳每人的行號（置中，餘數平攤上下）。 */
function spreadRows(count: number, rows: number): number[] {
  if (count <= 0) return []
  const step = rows / count
  return Array.from({ length: count }, (_, index) => Math.min(rows - 1, Math.max(0, Math.round(step * index + step / 2 - 0.5))))
}

/**
 * 依陣勢偏好計算出發區站位（回傳 `"x,y"` → 武將 id 的對照，另回 grid 索引寫入用）。
 * 只排「已編入編隊且有兵」的武將，其餘留空，避免把沒兵的將擺上場。
 */
export function layoutFor(
  generals: readonly string[],
  pref: FormationPref,
  grid: { cols: number; rows: number },
): { id: string; x: number; y: number }[] {
  const ids = [...generals]
  if (ids.length === 0) return []
  const rows = Math.max(1, grid.rows)
  const ys = spreadRows(ids.length, rows)
  const mid = Math.floor(rows / 2)

  if (pref === "spear") {
    // 主將（第 0 位）最前、貼中線；其餘按序後撤一列並上下散開。
    return ids.map((id, index) => {
      if (index === 0) return { id, x: Math.min(2, grid.cols - 1), y: mid }
      const offset = Math.ceil(index / 2)
      const sign = index % 2 === 1 ? -1 : 1
      const y = Math.min(rows - 1, Math.max(0, mid + sign * offset))
      return { id, x: Math.max(0, Math.min(2, grid.cols - 1) - Math.min(2, offset)), y }
    })
  }

  if (pref === "guard") {
    // 全員退到最左兩列，主將守中列。
    return ids.map((id, index) => ({
      id,
      x: index === 0 ? Math.min(1, grid.cols - 1) : 0,
      y: index === 0 ? mid : ys[index],
    }))
  }

  // balance：三列交錯（2,1,0,2,1,0…），縱向平均。
  return ids.map((id, index) => ({
    id,
    x: Math.max(0, Math.min(2, grid.cols - 1) - (index % 3)),
    y: ys[index],
  }))
}

/**
 * 套用陣勢：以 grid 尺寸把「已編隊武將」重新擺到出發區，並記下偏好。
 * 回傳新 state（不可變）；無已編隊武將時只改偏好不動站位。
 */
export function applyFormationPref(
  state: RosterState,
  pref: FormationPref,
  grid: { cols: number; rows: number },
): { state: RosterState; placed: number } {
  const ids: string[] = []
  for (const slot of state.formation ?? []) {
    if (slot?.generalId && slot.unit && slot.count > 0 && !ids.includes(slot.generalId)) ids.push(slot.generalId)
  }
  // 主將優先排最前（鋒矢陣／守禦陣都以 activeId 為箭頭）。
  const ordered = state.activeId && ids.includes(state.activeId)
    ? [state.activeId, ...ids.filter((id) => id !== state.activeId)]
    : ids
  const next: RosterState = { ...state, formationPref: pref }
  if (ordered.length === 0) return { state: next, placed: 0 }
  const cells: (string | null)[] = Array.from({ length: grid.cols * grid.rows }, () => null)
  for (const row of layoutFor(ordered, pref, grid)) {
    const index = row.y * grid.cols + row.x
    if (index >= 0 && index < cells.length && cells[index] === null) cells[index] = row.id
  }
  return { state: { ...next, grid: cells }, placed: ordered.length }
}
