import { readFileSync } from "node:fs"
import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import garrisonSource from "../src/ui/city/skins/parchment/SanguoNorthGateGarrisonPanel.tsx?raw"
import screenSource from "../src/ui/city/CityScreen.tsx?raw"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster } from "../src/general/engine.ts"
import { makeGeneral75 } from "../src/general/tavern75.ts"
import { assignTroops, trainStart } from "../src/general/camp.ts"
import { lineupIds } from "../src/general/lineup.ts"
import {
  NORTH_GATE_TROOP_UNITS,
  assignGarrisonGeneral,
  fillAllUnlockedGarrisonTroops,
  isGeneralInExpeditionSlots,
  northGateDefenseOf,
  recallAllGarrisonTroops,
  returnGarrisonGeneralToLineup,
  setGarrisonTroopCount,
  withdrawGarrisonGeneral,
} from "../src/config/northGateDefense.ts"
import type { ProgressionInput } from "../src/config/progression.ts"
import { SanguoNorthGateGarrisonPanel } from "../src/ui/city/skins/parchment/SanguoNorthGateGarrisonPanel.tsx"
import { garrisonCssVars } from "../src/ui/city/gateNav.ts"
import { tokenColors } from "../src/ui/city/tokens.ts"
import type { RosterState } from "../src/general/types.ts"

const gateCss = readFileSync(new URL("../src/sanguoGateExpedition.css", import.meta.url), "utf8")

const PROG_LV3: ProgressionInput = {
  govLevel: 3,
  levels: { gov: 3, tavern: 2, barrack: 2, gate_n: 2 },
  clearedStages: ["s_yecun"],
  tutorialStep: 10,
  tutorialCompleted: true,
  testUnlockAll: false,
}

/** 全鏈路總兵力：駐防兵 + 兵營庫存 + 出戰格帶兵（按兵種與總量雙重校驗）。 */
function totalByUnit(state: RosterState): Record<string, number> {
  const defense = northGateDefenseOf(state)
  const out: Record<string, number> = {}
  for (const unit of NORTH_GATE_TROOP_UNITS) {
    const barrack = Math.max(0, Math.floor(state.troops[unit] ?? 0))
    const garrison = Math.max(0, Math.floor(defense.garrisonTroops[unit] ?? 0))
    const formation = (state.formation ?? []).reduce(
      (sum, slot) => (slot?.unit === unit ? sum + Math.max(0, Math.floor(slot.count ?? 0)) : sum),
      0,
    )
    out[unit] = barrack + garrison + formation
  }
  return out
}

function makeTestRoster(extraIds: string[]): RosterState {
  const base = createRoster(GENERAL_CONFIG, 1_700_000_000_000)
  const extras = extraIds
    .map((id) => makeGeneral75(id, 1_700_000_000_000))
    .filter((row): row is NonNullable<typeof row> => row !== null)
  return {
    ...base,
    generals: [...base.generals, ...extras],
    troops: {
      blade: 160,
      bow: 90,
      shield: 80,
      halberd: 50,
      cavalry: 40,
      scholar: 20,
      beast: 10,
    },
  }
}

describe("北門「城防駐守」雙欄滑桿排版與三態守恆（item:62）", () => {
  it("滑桿調整、全調、清零、一鍵滿配與全部撤回兵營嚴格遵守兵力守恆", () => {
    const base = makeTestRoster(["g75_01", "g75_02"])
    const expected = totalByUnit(base)

    // 1. 滑桿拖動至任意中段值
    const slide = setGarrisonTroopCount(base, "blade", 73)
    expect(slide.ok).toBe(true)
    expect(slide.state.northGateDefense?.garrisonTroops.blade).toBe(73)
    expect(slide.state.troops.blade).toBe(87)
    expect(totalByUnit(slide.state)).toEqual(expected)

    // 2. 全調（將該兵種全數推滿至駐防）
    const full = setGarrisonTroopCount(slide.state, "blade", 160)
    expect(full.ok).toBe(true)
    expect(full.state.northGateDefense?.garrisonTroops.blade).toBe(160)
    expect(full.state.troops.blade).toBe(0)
    expect(totalByUnit(full.state)).toEqual(expected)

    // 3. 清零（全數退回兵營）
    const zero = setGarrisonTroopCount(full.state, "blade", 0)
    expect(zero.ok).toBe(true)
    expect(zero.state.northGateDefense?.garrisonTroops.blade ?? 0).toBe(0)
    expect(zero.state.troops.blade).toBe(160)
    expect(totalByUnit(zero.state)).toEqual(expected)

    // 4. 一鍵滿配（僅調度已解鎖兵種：blade / bow / shield；未解鎖兵種不得誤動）
    const filled = fillAllUnlockedGarrisonTroops(zero.state, ["blade", "bow", "shield"])
    expect(filled.added).toBe(160 + 90 + 80)
    expect(filled.state.northGateDefense?.garrisonTroops.blade).toBe(160)
    expect(filled.state.northGateDefense?.garrisonTroops.bow).toBe(90)
    expect(filled.state.northGateDefense?.garrisonTroops.shield).toBe(80)
    expect(filled.state.northGateDefense?.garrisonTroops.halberd ?? 0).toBe(0)
    expect(filled.state.troops.halberd).toBe(50)
    expect(totalByUnit(filled.state)).toEqual(expected)

    // 5. 全部撤回兵營
    const recalled = recallAllGarrisonTroops(filled.state)
    expect(recalled.returned).toBe(330)
    expect(recalled.state.troops.blade).toBe(160)
    expect(recalled.state.troops.bow).toBe(90)
    expect(recalled.state.troops.shield).toBe(80)
    expect(totalByUnit(recalled.state)).toEqual(expected)
  })

  it("對齊 WP-63C 官方三態切換（調離並駐守／撤回閒置／調回出戰）：殘兵退回兵營、零死鎖與遠征／修煉互斥", () => {
    // 單將零死鎖：僅 1 名武將亦可透過 WP-63C 官方三態切換駐防、撤回閒置、再調回出戰
    const solo = createRoster(GENERAL_CONFIG, 1_700_000_000_000)
    expect(solo.generals.length).toBe(1)
    const soloId = solo.generals[0]!.id
    const soloGarrison = assignGarrisonGeneral(solo, soloId, 0, PROG_LV3, 0)
    expect(soloGarrison.ok).toBe(true)
    expect(soloGarrison.state.northGateDefense?.garrisonGeneralId).toBe(soloId)
    expect(lineupIds(soloGarrison.state, 0, PROG_LV3, 0).every((slot) => slot === null)).toBe(true)
    const soloReturned = returnGarrisonGeneralToLineup(soloGarrison.state, 0, PROG_LV3, 0)
    expect(soloReturned.ok).toBe(true)
    expect(soloReturned.state.northGateDefense?.garrisonGeneralId).toBeNull()
    expect(lineupIds(soloReturned.state, 0, PROG_LV3, 0)[0]).toBe(soloId)

    // 雙將情境：先替第 1 將在出戰格編兵 60 刀兵，再執行「調離並駐守」
    let state = makeTestRoster(["g75_01"])
    const gen0 = state.generals[0]!.id
    const gen1 = state.generals[1]!.id
    const assignedFormation = assignTroops(state, GENERAL_CONFIG, gen0, "blade", 60, 0)
    expect(assignedFormation.ok).toBe(true)
    state = assignedFormation.state
    const expected = totalByUnit(state)

    // 遠征山河與修煉中之將領嚴禁派駐北門
    const withWorldMarch: RosterState = {
      ...state,
      busyReasons: { ...(state.busyReasons ?? {}), [gen1]: "world_march" },
    }
    expect(assignGarrisonGeneral(withWorldMarch, gen1, 200, PROG_LV3, 2).reason).toBe("world-march")

    const trained = trainStart(state, gen1, 2, 1_700_000_000_000)
    if (trained.ok) {
      expect(assignGarrisonGeneral(trained.state, gen1, 200, PROG_LV3, 2).reason).toBe("in-training")
    }

    // 正常調離並駐守：原帶 60 刀兵全數無損退回徵兵營，gen0 上任北門守將
    const transferred = assignGarrisonGeneral(state, gen0, 200, PROG_LV3, 2)
    expect(transferred.ok).toBe(true)
    expect(transferred.returned).toBe(60)
    expect(transferred.state.northGateDefense?.garrisonGeneralId).toBe(gen0)
    expect(transferred.state.formation.some((s) => s?.generalId === gen0)).toBe(false)
    expect(isGeneralInExpeditionSlots(transferred.state, gen0, 200, PROG_LV3, 2)).toBe(false)
    expect(isGeneralInExpeditionSlots(transferred.state, gen1, 200, PROG_LV3, 2)).toBe(true)
    expect(totalByUnit(transferred.state)).toEqual(expected)

    // 此時出戰格有空位，「調回出戰」可安全歸隊
    const returned = returnGarrisonGeneralToLineup(transferred.state, 200, PROG_LV3, 2)
    expect(returned.ok).toBe(true)
    expect(returned.state.northGateDefense?.garrisonGeneralId).toBeNull()
    expect(isGeneralInExpeditionSlots(returned.state, gen0, 200, PROG_LV3, 2)).toBe(true)
    expect(totalByUnit(returned.state)).toEqual(expected)

    // 出戰格已滿（4 將佔滿 3 格，1 將駐防）時「調回出戰」須回 lineup-full；撤回閒置則不自動擠回出戰位
    const fourGen = makeTestRoster(["g75_01", "g75_02", "g75_03"])
    const idleId = fourGen.generals[3]!.id
    const stationed = assignGarrisonGeneral(fourGen, idleId, 200, PROG_LV3, 2)
    expect(stationed.ok).toBe(true)
    expect(returnGarrisonGeneralToLineup(stationed.state, 200, PROG_LV3, 2).reason).toBe("lineup-full")
    const withdrawn = withdrawGarrisonGeneral(stationed.state, false)
    expect(withdrawn.ok).toBe(true)
    expect(withdrawn.state.northGateDefense?.garrisonGeneralId).toBeNull()
    expect(lineupIds(withdrawn.state, 200, PROG_LV3, 2)).not.toContain(idleId)
  })

  it("介面紅線與規格守衛：雙欄 40%/60%、滑桿取代 28 粒微鈕、僅顯已解鎖兵種、零裸 hex 與零粵語口語", () => {
    // WP-63C 單一真相：lineupIds / unitUnlockInfo 與底部下一解鎖預告
    expect(garrisonSource).toContain("orderedTroops(config.troops).filter(")
    expect(garrisonSource).toContain("unitUnlockInfo(troupe.id, progression).unlocked")
    expect(garrisonSource).toContain("lineupIds(")
    expect(garrisonSource).toContain("lineupLimit(")
    expect(garrisonSource).toContain("nextUnitUnlockHint(")
    expect(garrisonSource).toContain('type="range"')
    expect(garrisonSource).not.toContain("-10")
    expect(garrisonSource).not.toContain("+10")

    // SSR 實測：只渲染已解鎖兵種（對齊 WP-63B / WP-63C 建築解鎖）
    const roster = createRoster(GENERAL_CONFIG, 1_700_000_000_000)
    const earlyHtml = renderToStaticMarkup(
      React.createElement(SanguoNorthGateGarrisonPanel, {
        roster,
        config: GENERAL_CONFIG,
        prestige: 0,
        progression: {
          govLevel: 1,
          clearedStages: [],
          claimedQuests: [],
          siegeClearedWaves: 0,
          levels: { barrack: 1 },
          tutorialStep: 5,
          tutorialCompleted: true,
          testUnlockAll: false,
        },
        tavernLevel: 0,
        levels: { barrack: 1 },
        wallLevel: 2,
        season: null,
        eventDefenseBonus: 0,
        nowMs: 1_700_000_000_000,
        onAssignGeneral: () => {},
        onWithdrawGeneral: () => {},
        onReturnGeneralToLineup: () => {},
        onSetTroop: () => {},
        onFillAllTroops: () => {},
        onRecallAllTroops: () => {},
        onGoMoshouForge: () => {},
      }),
    )
    expect(earlyHtml).toContain("garrison_troop_row_blade")
    expect(earlyHtml).not.toContain("garrison_troop_row_bow")
    expect(earlyHtml).not.toContain("garrison_troop_row_cavalry")
    expect(earlyHtml).not.toContain("garrison_troop_row_beast")

    // 四層架構關鍵標識與繁體中文書面語文案
    for (const token of [
      "空虛告警",
      "尚可固守",
      "城防嚴密",
      "目前未指派守城將領",
      "調離並駐守",
      "指派駐守",
      "撤回閒置",
      "調回出戰",
      "前往麾下名冊",
      "前往酒館招募",
      "一鍵滿配",
      "全部撤回兵營",
      "全調",
      "清零",
      "前往【工坊 · 墨守鍛造】",
    ]) {
      expect(garrisonSource).toContain(token)
    }

    // 嚴禁廣東話口語、rgba(、opacity、裸 hex、console.
    for (const forbidden of ["嘅", "唔", "佢", "咗", "咁", "喺", "乜", "嘢", "嚟", "係", "rgba(", "opacity", "console."]) {
      expect(garrisonSource).not.toContain(forbidden)
    }
    expect(garrisonSource).not.toMatch(/#[0-9A-Fa-f]{3,8}/)

    // CityScreen 同時接入新三國駐守面板並保留經典 NorthGateGarrisonPanel 回退
    expect(screenSource).toContain("<SanguoNorthGateGarrisonPanel")
    expect(screenSource).toContain("<NorthGateGarrisonPanel")

    // CSS 雙欄結構、390px 單欄響應式與零裸 hex 驗證
    const garCssStart = gateCss.indexOf(".sg-gar-root")
    expect(garCssStart).toBeGreaterThan(0)
    const garCssSlice = gateCss.slice(garCssStart)
    expect(garCssSlice).not.toMatch(/#[0-9A-Fa-f]{3,8}/)
    expect(garCssSlice).toContain("grid-template-columns: 40% 1fr;")
    expect(garCssSlice).toContain("gap: 16px;")
    expect(garCssSlice).toContain("grid-template-columns: 100px 1fr 175px;")
    expect(garCssSlice).toContain("@media (max-width: 720px)")

    // 所有 garrisonCssVars() 皆屬 SKIN 登記色票
    const allowed = new Set(tokenColors())
    for (const value of Object.values(garrisonCssVars() as Record<string, string>)) {
      expect(allowed.has(value.toUpperCase())).toBe(true)
    }
  })
})
