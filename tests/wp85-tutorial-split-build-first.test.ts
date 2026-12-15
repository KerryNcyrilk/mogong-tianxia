// WP-85：新手引導「先叫玩家建築，之後再引導徵兵」——徵兵營與點兵校場各自拆成
// 「營造」與「操作」兩步，第 7／9 步只講營造，第 8／10 步才開介面徵兵／編隊。
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { TUTORIAL_LAST_STEP, TUTORIAL_STEPS, tutorialGoalMet, tutorialRecruitCapSeconds, tutorialStepDef } from "../src/config/tutorial.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { deserialize } from "../src/general/engine.ts"

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8")

describe("WP-85 引導先建築、後徵兵／編隊", () => {
  it("十步，且第 7／9 步係營造步、第 8／10 步係操作步", () => {
    expect(TUTORIAL_LAST_STEP).toBe(10)
    expect(TUTORIAL_STEPS).toHaveLength(10)
    expect(tutorialStepDef(7)?.title).toBe("營建徵兵營")
    expect(tutorialStepDef(8)?.title).toBe("徵召刀兵")
    expect(tutorialStepDef(9)?.title).toBe("營建點兵校場")
    expect(tutorialStepDef(10)?.title).toBe("點兵入伍")
    // 目標建築：7／8 都指徵兵營，9／10 都指點兵校場。
    expect(TUTORIAL_STEPS.map((def) => def.targets[0])).toEqual([
      "gov", "farm", "forest", "quarry", "mine", "house", "barrack", "barrack", "drill", "drill",
    ])
  })

  it("營造步唔會提「確認徵召／補兵」，操作步才講", () => {
    const build7 = tutorialStepDef(7)!
    const build9 = tutorialStepDef(9)!
    expect(build7.goal + build7.hint).not.toContain("確認徵召")
    expect(build7.dialogue).not.toContain("確認徵召")
    expect(build9.goal + build9.hint).not.toContain("補兵")
    expect(build9.dialogue).not.toContain("補兵")
    expect(build7.hint).toContain("確認營造")
    expect(build9.hint).toContain("確認營造")
    // 操作步要講清楚「自己拉滿」
    expect(tutorialStepDef(8)!.hint).toContain("自己拖到盡")
    expect(tutorialStepDef(10)!.hint).toContain("拖到最盡")
  })

  it("完成條件：建好即過營造步，兵員／編隊只卡操作步", () => {
    const noTroops = { troops: {}, formation: [] } as never
    expect(tutorialGoalMet(7, { barrack: 1 }, noTroops)).toBe(true)
    expect(tutorialGoalMet(7, { barrack: 0 }, noTroops)).toBe(false)
    expect(tutorialGoalMet(8, { barrack: 1 }, noTroops)).toBe(false)
    expect(tutorialGoalMet(8, { barrack: 1 }, { troops: { blade: 80 }, formation: [] } as never)).toBe(true)
    expect(tutorialGoalMet(9, { drill: 1 }, noTroops)).toBe(true)
    expect(tutorialGoalMet(9, { drill: 0 }, noTroops)).toBe(false)
    expect(tutorialGoalMet(10, { drill: 1 }, noTroops)).toBe(false)
    expect(tutorialGoalMet(10, { drill: 1 }, { troops: { blade: 80 }, formation: [{ generalId: "g", unit: "blade", count: 80 }] } as never)).toBe(true)
  })

  it("徵兵工期壓縮只由第 8 步起，營造徵兵營那步唔壓", () => {
    expect(tutorialRecruitCapSeconds({ step: 7, completed: false })).toBeNull()
    expect(tutorialRecruitCapSeconds({ step: 8, completed: false })).toBe(3)
    expect(tutorialRecruitCapSeconds({ step: 10, completed: false })).toBe(3)
    expect(tutorialRecruitCapSeconds({ step: 8, completed: true })).toBeNull()
  })

  it("存檔步數上限跟引導定義走（十步）", () => {
    const raw = JSON.stringify({
      version: 1,
      troops: { blade: 0, halberd: 0, bow: 0, shield: 0, cavalry: 0, scholar: 0, beast: 0 },
      tutorial: { step: 13, completed: false, skipped: false, claimedSteps: [1, 13] },
    })
    const row = deserialize(raw, GENERAL_CONFIG)
    expect(row?.tutorial?.step).toBe(10)
    expect(row?.tutorial?.claimedSteps).toEqual([1])
  })

  it("主城把徵兵／編隊判定掛在第 8／10 步，營造步共用同一條「確認營造」金框", () => {
    const city = read("src/ui/city/CityScreen.tsx")
    expect(city).toContain("const tutorialBuildStep = tutorialStep <= 7 || tutorialStep === 9")
    expect(city).toContain("const tutorialRecruited = tutorialStep === 8 &&")
    expect(city).toContain("const tutorialAssigned = tutorialStep === 10 &&")
    expect(city).toContain("tutorialStep === 8 && barrackBuilt")
    expect(city).toContain("tutorialStep === 10 && drillBuilt")
    // 營造卷宗一律框「確認營造」，唔會在第 7／9 步框到徵兵鍵
    expect(city).toContain('{ selector: \'[data-ui-id="upgrade_confirm"]\', hint: "確認營造" }')
  })
})
