import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster, deserialize, recruit, serialize } from "../src/general/engine.ts"
import { assignToSlot, benchFromSlot, lineupIds, lineupLimit } from "../src/general/lineup.ts"
import { formationBlocker } from "../src/general/camp.ts"
import { assignGarrisonGeneral, returnGarrisonGeneralToLineup, withdrawGarrisonGeneral } from "../src/config/northGateDefense.ts"
import { NorthGateGarrisonPanel } from "../src/ui/city/NorthGateGarrisonPanel.tsx"
import type { ProgressionInput } from "../src/config/progression.ts"
import type { RosterState } from "../src/general/types.ts"

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const readSrc = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8")
const T0 = 1_800_000_000_000

const STAGE2_PROG: ProgressionInput = {
  govLevel: 3,
  clearedStages: ["s_yecun"],
  claimedQuests: ["Q01", "Q02", "Q03"],
  siegeClearedWaves: 0,
  levels: { tavern: 1 },
  prestige: 200,
  tutorialStep: 5,
  tutorialCompleted: true,
  testUnlockAll: false,
}

function rosterWithGenerals(extraIds: string[]): RosterState {
  let state = createRoster(GENERAL_CONFIG, T0)
  state = { ...state, tavern: { ...state.tavern, offers: [...extraIds] } }
  for (const id of extraIds) {
    const res = recruit(state, GENERAL_CONFIG, id, { coin: 9_999_999, jade: 9_999_999 }, T0)
    if (!res.ok) throw new Error(`recruit failed: ${id} ${res.reason}`)
    state = res.state
  }
  return state
}

function withBladeArmy(state: RosterState, generalId: string, count: number): RosterState {
  const formation = (state.formation ?? []).map((_, index) =>
    index === 0
      ? { generalId, unit: "blade", count }
      : { generalId: null, unit: null, count: 0 },
  )
  return { ...state, troops: { ...state.troops, blade: 0 }, formation }
}

function totalTroops(state: RosterState): number {
  const inFormation = state.formation.reduce((sum, cell) => sum + Math.max(0, Math.floor(cell?.count ?? 0)), 0)
  const inBarrack = Object.values(state.troops).reduce((sum, n) => sum + Math.max(0, Math.floor(n ?? 0)), 0)
  const garrison = Object.values(state.northGateDefense?.garrisonTroops ?? {}).reduce(
    (sum, n) => sum + Math.max(0, Math.floor(n ?? 0)),
    0,
  )
  return inFormation + inBarrack + garrison
}

describe("WP-63C 武將三態切換：出戰中 ↔ 北門駐防 ↔ 閒置", () => {
  it("1) 最後一名出戰武將可撤下轉閒置；殘兵無損全數退回徵兵營、零蒸發", () => {
    const base = createRoster(GENERAL_CONFIG, T0)
    const id = base.generals[0]!.id
    const state = withBladeArmy(base, id, 180)
    const before = totalTroops(state)
    const out = benchFromSlot(state, 0)
    expect(out.ok).toBe(true)
    expect(out.returned).toBe(180)
    expect(out.state.troops.blade).toBe(180)
    expect(out.state.formation.some((slot) => slot.generalId === id)).toBe(false)
    expect(out.state.generals.length).toBe(1)
    expect(out.state.lineup).toEqual([null, null, null, null])
    expect(lineupIds(out.state, 0).every((slot) => slot === null)).toBe(true)
    expect(totalTroops(out.state)).toBe(before)
    expect(formationBlocker(out.state, GENERAL_CONFIG)).toBeTruthy()
  })

  it("2) 只有一名武將時可切到北門駐防、撤回閒置、再調回出戰，全程零死鎖", () => {
    const base = createRoster(GENERAL_CONFIG, T0)
    const id = base.generals[0]!.id
    const state = withBladeArmy(base, id, 160)
    const assigned = assignGarrisonGeneral(state, id, 0, undefined, 0)
    expect(assigned.ok).toBe(true)
    expect(assigned.returned).toBe(160)
    expect(assigned.state.northGateDefense?.garrisonGeneralId).toBe(id)
    expect(assigned.state.troops.blade).toBe(160)
    expect(lineupIds(assigned.state, 0).every((slot) => slot === null)).toBe(true)
    expect(totalTroops(assigned.state)).toBe(totalTroops(state))

    const returned = returnGarrisonGeneralToLineup(assigned.state, 0, undefined, 0)
    expect(returned.ok).toBe(true)
    expect(returned.state.northGateDefense?.garrisonGeneralId).toBeNull()
    expect(lineupIds(returned.state, 0)[0]).toBe(id)

    const assignedAgain = assignGarrisonGeneral(returned.state, id, 0, undefined, 0)
    expect(assignedAgain.ok).toBe(true)
    const withdrawn = withdrawGarrisonGeneral(assignedAgain.state, false)
    expect(withdrawn.ok).toBe(true)
    expect(withdrawn.state.northGateDefense?.garrisonGeneralId).toBeNull()
    expect(lineupIds(withdrawn.state, 0).every((slot) => slot === null)).toBe(true)
  })

  it("3) 駐防撤回後保持閒置，不會被舊版名冊順序自動頂回出戰位", () => {
    const base = rosterWithGenerals(["g75_01"])
    const a = base.generals[0]!.id
    const b = base.generals[1]!.id
    const assigned = assignGarrisonGeneral(base, b, 200, STAGE2_PROG, 1)
    expect(assigned.ok).toBe(true)
    const withdrawn = withdrawGarrisonGeneral(assigned.state, false)
    expect(withdrawn.ok).toBe(true)
    expect(withdrawn.state.northGateDefense?.garrisonGeneralId).toBeNull()
    expect(lineupIds(withdrawn.state, 200, STAGE2_PROG, 1)).not.toContain(b)
    expect(lineupIds(withdrawn.state, 200, STAGE2_PROG, 1)).toContain(a)
  })

  it("4) 出戰中武將可調離並駐守；舊守將轉閒置、新守將殘兵退回；出戰位滿時調回提示 lineup-full", () => {
    const base = rosterWithGenerals(["g75_01", "g75_02"])
    const [a, b, c] = [base.generals[0]!.id, base.generals[1]!.id, base.generals[2]!.id]
    const armed = withBladeArmy(base, a, 120)
    const limit = lineupLimit(200, STAGE2_PROG, 1)
    expect(limit).toBe(2)
    const full: RosterState = { ...armed, lineup: [a, b, null, null] }
    expect(lineupIds(full, 200, STAGE2_PROG, 1)).toEqual([a, b, null, null])

    // a 出戰中 → 調離並駐守：a 移出名冊、120 兵全退回兵營。
    const aGarrison = assignGarrisonGeneral(full, a, 200, STAGE2_PROG, 1)
    expect(aGarrison.ok).toBe(true)
    expect(aGarrison.returned).toBe(120)
    expect(aGarrison.state.troops.blade).toBe(120)
    expect(aGarrison.state.northGateDefense?.garrisonGeneralId).toBe(a)
    expect(lineupIds(aGarrison.state, 200, STAGE2_PROG, 1)).toEqual([null, b, null, null])

    // 再調離 b 駐守（替換 a）：a 轉閒置，唔會自動回出戰位。
    const bGarrison = assignGarrisonGeneral(aGarrison.state, b, 200, STAGE2_PROG, 1)
    expect(bGarrison.ok).toBe(true)
    expect(bGarrison.state.northGateDefense?.garrisonGeneralId).toBe(b)
    expect(lineupIds(bGarrison.state, 200, STAGE2_PROG, 1)).toEqual([null, null, null, null])

    // 北門駐將 b 想調回出戰：先放 a、c 進兩個出戰位令全滿，再調 b 應該被擋 lineup-full。
    const fillA = assignToSlot(bGarrison.state, a, 0, 200, STAGE2_PROG, 1)
    expect(fillA.ok).toBe(true)
    const fillC = assignToSlot(fillA.state, c, 1, 200, STAGE2_PROG, 1)
    expect(fillC.ok).toBe(true)
    expect(lineupIds(fillC.state, 200, STAGE2_PROG, 1)).toEqual([a, c, null, null])
    const fullReturn = returnGarrisonGeneralToLineup(fillC.state, 200, STAGE2_PROG, 1)
    expect(fullReturn.ok).toBe(false)
    expect(fullReturn.reason).toBe("lineup-full")
    // 唔會靜靜移除 b 或改動駐防狀態。
    expect(fullReturn.state.northGateDefense?.garrisonGeneralId).toBe(b)
  })

  it("5) 閒置武將上陣可替換原出戰位，被換下者殘兵退回徵兵營並轉閒置；顯式空 lineup 存檔可還原", () => {
    const base = rosterWithGenerals(["g75_01"])
    const a = base.generals[0]!.id
    const b = base.generals[1]!.id
    // 舊存檔 fallback：兩位皆在出戰位。
    expect(lineupIds(base, 200, STAGE2_PROG, 1)).toEqual([a, b, null, null])
    const benched = benchFromSlot(base, 1)
    expect(benched.ok).toBe(true)
    expect(lineupIds(benched.state, 200, STAGE2_PROG, 1)).toEqual([a, null, null, null])

    // 已撤下（閒置）仍可重新上陣。
    const back = assignToSlot(benched.state, b, 1, 200, STAGE2_PROG, 1)
    expect(back.ok).toBe(true)
    expect(lineupIds(back.state, 200, STAGE2_PROG, 1)).toEqual([a, b, null, null])

    // 顯式全空 lineup（例如唯一武將已閒置）序列化／反序列化後仍為空，唔會被舊版 fallback 誤填。
    const sole = createRoster(GENERAL_CONFIG, T0)
    const emptyLineup = benchFromSlot(sole, 0)
    expect(emptyLineup.ok).toBe(true)
    const restored = deserialize(serialize(emptyLineup.state), GENERAL_CONFIG)
    expect(restored).not.toBeNull()
    expect(restored?.lineup).toEqual([null, null, null, null])
    expect(lineupIds(restored!, 0).every((slot) => slot === null)).toBe(true)
  })

  it("6) 北門駐軍兵種列表只渲染已解鎖兵種（對齊 WP-63B 建築解鎖）", () => {
    const roster = createRoster(GENERAL_CONFIG, T0)
    const makeProps = (levels: Record<string, number>) => ({
      roster,
      config: GENERAL_CONFIG,
      prestige: 0,
      progression: {
        govLevel: 1,
        clearedStages: [],
        claimedQuests: [],
        siegeClearedWaves: 0,
        levels,
        tutorialStep: 5,
        tutorialCompleted: true,
        testUnlockAll: false,
      },
      tavernLevel: 0,
      wallLevel: 1,
      season: null,
      eventDefenseBonus: 0,
      nowMs: T0,
      onAssignGeneral: () => {},
      onWithdrawGeneral: () => {},
      onReturnGeneralToLineup: () => {},
      onAdjustTroop: () => {},
      onRecallAllTroops: () => {},
      onGoMoshouForge: () => {},
    })
    const early = renderToStaticMarkup(React.createElement(NorthGateGarrisonPanel, makeProps({ barrack: 1 })))
    expect(early).toContain("garrison_troop_row_blade")
    expect(early).not.toContain("garrison_troop_row_bow")
    expect(early).not.toContain("garrison_troop_row_cavalry")
    expect(early).not.toContain("garrison_troop_row_beast")

    const later = renderToStaticMarkup(React.createElement(NorthGateGarrisonPanel, makeProps({ barrack: 3, stable: 1 })))
    expect(later).toContain("garrison_troop_row_blade")
    expect(later).toContain("garrison_troop_row_shield")
    expect(later).toContain("garrison_troop_row_bow")
    expect(later).toContain("garrison_troop_row_cavalry")
    expect(later).not.toContain("garrison_troop_row_halberd")
  })

  it("7) UI 接線：名冊／北門／主城使用顯式 lineup 與三態切換文案", () => {
    const rosterSrc = readSrc("src/ui/city/RosterPanel.tsx")
    expect(rosterSrc).toContain("lineupIds(")
    expect(rosterSrc).toContain("撤下出戰")
    expect(rosterSrc).toContain("roster_bench_row_")
    expect(rosterSrc).toContain("出戰中")
    expect(rosterSrc).toContain("北門駐防")
    expect(rosterSrc).toContain("閒置")
    const gateSrc = readSrc("src/ui/city/NorthGateGarrisonPanel.tsx")
    expect(gateSrc).toContain("unitUnlockInfo")
    expect(gateSrc).toContain("lineupIds")
    expect(gateSrc).toContain("調離並駐守")
    expect(gateSrc).toContain("指派駐守")
    expect(gateSrc).toContain("撤回閒置")
    expect(gateSrc).toContain("調回出戰")
    expect(gateSrc).not.toContain("出戰格佔用（不可兼駐）")
    const citySrc = readSrc("src/ui/city/CityScreen.tsx")
    expect(citySrc).toContain("returnGarrisonGeneralToLineup")
    expect(citySrc).toContain("lineupIds(")
  })
})