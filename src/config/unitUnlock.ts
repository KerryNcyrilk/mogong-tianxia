/**
 * WP-37B：七兵種建築解鎖鏈（單一真相）。
 *
 * 唔再「開局全兵種任徵」：徵兵營等級逐級開基礎兵，精銳要馬廄／書院，神獸要工坊。
 * 只讀內政建築等級（`InternalState.levels`），無副作用；UI 與徵兵上限同口徑。
 */
export interface UnitUnlockSpec {
  /** 徵兵營最低等級。 */
  barrack: number
  stable?: number
  academy?: number
  workshop?: number
}

export const UNIT_UNLOCK: Readonly<Record<string, UnitUnlockSpec>> = {
  blade: { barrack: 1 },
  halberd: { barrack: 2 },
  bow: { barrack: 3 },
  shield: { barrack: 4 },
  cavalry: { barrack: 5, stable: 3 },
  scholar: { barrack: 6, academy: 3 },
  beast: { barrack: 10, workshop: 6 },
}

export const BUILDING_SHORT_NAME: Readonly<Record<string, string>> = {
  barrack: "徵兵營",
  stable: "馬廄",
  academy: "書院",
  workshop: "工坊",
}

export interface UnlockNeed {
  id: string
  label: string
  need: number
  have: number
}

export interface UnitUnlockState {
  unlocked: boolean
  needs: UnlockNeed[]
  /** 未解鎖時的一行文案（含所需等級）；已解鎖為空字串。 */
  text: string
}

/** 依內政建築等級判某兵種是否可徵。 */
export function unitUnlockState(unit: string, levels: Readonly<Record<string, number>>): UnitUnlockState {
  const spec = UNIT_UNLOCK[unit]
  if (!spec) return { unlocked: true, needs: [], text: "" }
  const needs: UnlockNeed[] = []
  for (const key of ["barrack", "stable", "academy", "workshop"] as const) {
    const need = spec[key]
    if (!need) continue
    const have = Math.max(1, Math.floor(levels[key] ?? 1))
    if (have < need) needs.push({ id: key, label: BUILDING_SHORT_NAME[key] ?? key, need, have })
  }
  return {
    unlocked: needs.length === 0,
    needs,
    text: needs.map((row) => `${row.label} Lv.${row.need}（現 Lv.${row.have}）`).join("、"),
  }
}
