/**
 * WP-37B → 2026-12-02 修訂：七兵種解鎖表（單一真相）。
 *
 * 原本按徵兵營／馬廄／書院／工坊等級逐級開兵；Kerry 實機試玩後要求
 * 「只要有資源就可以所有兵種都徵」，故全部改為 `barrack: 1`（即無建築鎖）。
 * 只讀內政建築等級（`InternalState.levels`），無副作用；UI 與徵兵上限同口徑。
 */
export interface UnitUnlockSpec {
  /** 徵兵營最低等級。 */
  barrack: number
  stable?: number
  academy?: number
  workshop?: number
}

/**
 * 2026-12-02 實機（Kerry）：取消七兵種建築鎖——「只要有資源就可以所有兵種都徵」。
 * 保留結構與 `unitUnlockState` 介面，日後要恢復門檻只需改這張表；
 * 徵兵上限仍受 `troopCaps`（兵種獨立上限）與資源約束。
 */
export const UNIT_UNLOCK: Readonly<Record<string, UnitUnlockSpec>> = {
  blade: { barrack: 1 },
  halberd: { barrack: 1 },
  bow: { barrack: 1 },
  shield: { barrack: 1 },
  cavalry: { barrack: 1 },
  scholar: { barrack: 1 },
  beast: { barrack: 1 },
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
