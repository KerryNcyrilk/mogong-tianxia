/**
 * WP-32 方案 A ＋ 方向一「戰果／資源流派陣」：三套出戰陣勢偏好與數值真源。
 *
 * 1. 出發區站位（左側 3 列 x = 0..2）。
 * 2. 戰果／資源流派加成（單一真源 `formationEffectsOf(pref)`）：
 *    - balance（平衡陣／豐收養將）：勝場刀幣／糧草／資源／裝備掉率／出戰武將經驗 +20%。
 *    - spear（鋒矢陣／閃擊速通）：WP-38 山河卷行軍時間 -20%、主戰首回合我軍移動 +1；主動撤退額外折損 +5%。
 *    - guard（守禦陣／零痛保兵）：主戰戰後 40% 折損兵力轉為傷兵歸入兵營池。
 */
import type { RosterState } from "./types.ts"

export type FormationPref = "balance" | "spear" | "guard"

export interface FormationEffects {
  id: FormationPref
  name: string
  /** WP-38 山河卷單程行軍時間倍率（鋒矢陣 0.8 = -20%，其餘 1）。 */
  worldMarchMul: number
  /** 主戰首回合（turn === 1）我軍部隊移動力加成（鋒矢陣 +1，其餘 0）。 */
  turn1AllyMoveBonus: number
  /** 主戰主動撤退額外折損比例（鋒矢陣 0.05 = +5%，其餘 0）。 */
  retreatExtraLossPct: number
  /** 主戰戰後將折損兵力轉為傷兵返歸兵營的比例（守禦陣 0.4 = 40%，其餘 0）。 */
  woundedReturnPct: number
  /** 主戰勝利戰利品（刀幣／糧草資源／裝備掉率）倍率（平衡陣 1.2 = +20%，其餘 1）。 */
  victoryLootMul: number
  /** 主戰勝利出戰武將經驗倍率（平衡陣 1.2 = +20%，其餘 1）。 */
  victoryExpMul: number
}

const FORMATION_EFFECTS_MAP: Readonly<Record<FormationPref, FormationEffects>> = {
  balance: {
    id: "balance",
    name: "平衡陣",
    worldMarchMul: 1,
    turn1AllyMoveBonus: 0,
    retreatExtraLossPct: 0,
    woundedReturnPct: 0,
    victoryLootMul: 1.2,
    victoryExpMul: 1.2,
  },
  spear: {
    id: "spear",
    name: "鋒矢陣",
    worldMarchMul: 0.8,
    turn1AllyMoveBonus: 1,
    retreatExtraLossPct: 0.05,
    woundedReturnPct: 0,
    victoryLootMul: 1,
    victoryExpMul: 1,
  },
  guard: {
    id: "guard",
    name: "守禦陣",
    worldMarchMul: 1,
    turn1AllyMoveBonus: 0,
    retreatExtraLossPct: 0,
    woundedReturnPct: 0.4,
    victoryLootMul: 1,
    victoryExpMul: 1,
  },
}

export interface FormationPrefMeta {
  id: FormationPref
  name: string
  hint: string
  archetype: string
  positioning: string
  details: readonly string[]
  tradeoff?: string
  bestFor: string
}

export const FORMATION_PREFS: FormationPrefMeta[] = [
  {
    id: "balance",
    name: "平衡陣",
    hint: "勝場戰利・掉率・經驗 +20%",
    archetype: "豐收養將",
    positioning: "三列均衡交錯布陣，攻守兼備",
    details: [
      "主線勝場刀幣／糧草／資源戰利品 +20%",
      "裝備掉落率 ×1.20",
      "出戰武將戰鬥經驗 +20%",
    ],
    bestFor: "日常刷關、養將與積累資源",
  },
  {
    id: "spear",
    name: "鋒矢陣",
    hint: "行軍 -20%・首回移動 +1；撤退折損 +5%",
    archetype: "閃擊速通",
    positioning: "主將居最前中線突擊，副將成錐形翼護",
    details: [
      "《山河卷》遠征單程行軍時間 -20%",
      "主線戰鬥第 1 回合我軍全員移動力 +1",
    ],
    tradeoff: "主動撤退時額外折損 +5% 兵力",
    bestFor: "搶點遠征、先手奪高地與速推關卡",
  },
  {
    id: "guard",
    name: "守禦陣",
    hint: "戰後 40% 折損轉傷兵返營",
    archetype: "零痛保兵",
    positioning: "全員貼後兩列穩守，主將坐鎮中列迎敵",
    details: [
      "主線戰後 40% 折損兵力轉為傷兵返歸徵兵營（勝敗皆生效）",
      "大幅壓低攻堅戰損與補兵壓力",
    ],
    bestFor: "越級開荒、硬仗攻堅或兵力吃緊時",
  },
]

export const DEFAULT_FORMATION_PREF: FormationPref = "balance"

export function isFormationPref(value: unknown): value is FormationPref {
  return value === "balance" || value === "spear" || value === "guard"
}

/** 讀取陣勢流派加成（單一真源；缺省或非法值回落平衡陣）。 */
export function formationEffectsOf(pref?: FormationPref | null): FormationEffects {
  return FORMATION_EFFECTS_MAP[isFormationPref(pref) ? pref : DEFAULT_FORMATION_PREF]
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
  gate?: { infirmaryLevel?: number },
): { state: RosterState; placed: number; blocked: "" | "guard-locked" } {
  // WP-63B：守禦陣綁定醫館 Lv.1（已建成）；未建成一律不套用、不動現有站位。
  // 未傳 gate 者（舊呼叫端／單元測試）沿用原行為，不施加醫館鎖。
  if (gate && !formationPrefUnlocked(pref, gate.infirmaryLevel ?? 0)) {
    return { state, placed: 0, blocked: "guard-locked" }
  }
  const ids: string[] = []
  for (const slot of state.formation ?? []) {
    if (slot?.generalId && slot.unit && slot.count > 0 && !ids.includes(slot.generalId)) ids.push(slot.generalId)
  }
  // 主將優先排最前（鋒矢陣／守禦陣都以 activeId 為箭頭）。
  const ordered = state.activeId && ids.includes(state.activeId)
    ? [state.activeId, ...ids.filter((id) => id !== state.activeId)]
    : ids
  const next: RosterState = { ...state, formationPref: pref }
  if (ordered.length === 0) return { state: next, placed: 0, blocked: "" }
  const cells: (string | null)[] = Array.from({ length: grid.cols * grid.rows }, () => null)
  for (const row of layoutFor(ordered, pref, grid)) {
    const index = row.y * grid.cols + row.x
    if (index >= 0 && index < cells.length && cells[index] === null) cells[index] = row.id
  }
  return { state: { ...next, grid: cells }, placed: ordered.length, blocked: "" }
}

/**
 * WP-63B：守禦陣前置條件——醫館 Lv.1（已建成）。
 * 醫館未建成時回傳繁體書面語提示，並禁止套用。
 */
export const GUARD_PREF_LOCK_TEXT = "需先興建醫館（Lv.1）解鎖"
export const GUARD_PREF_MIN_INFIRMARY = 1

export function formationPrefLockText(pref: FormationPref, infirmaryLevel: number): string {
  if (pref !== "guard") return ""
  const level = Math.max(0, Math.floor(Number.isFinite(infirmaryLevel) ? infirmaryLevel : 0))
  return level >= GUARD_PREF_MIN_INFIRMARY ? "" : GUARD_PREF_LOCK_TEXT
}

export function formationPrefUnlocked(pref: FormationPref, infirmaryLevel: number): boolean {
  return formationPrefLockText(pref, infirmaryLevel) === ""
}
