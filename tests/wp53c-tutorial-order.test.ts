import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { TUTORIAL_LAST_STEP, TUTORIAL_STEPS, tutorialGoalMet, tutorialStepDef } from "../src/config/tutorial.ts"
import { deserialize, serialize } from "../src/general/engine.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8")

describe("WP-53C 引導八步重排＋未解鎖隱藏", () => {
  it("八步次序：官府→農田→森林→石窟→礦山→民居→徵兵營→點兵校場", () => {
    expect(TUTORIAL_LAST_STEP).toBe(8)
    expect(TUTORIAL_STEPS.map((def) => def.targets[0])).toEqual([
      "gov",
      "farm",
      "forest",
      "quarry",
      "mine",
      "house",
      "barrack",
      "drill",
    ])
    expect(TUTORIAL_STEPS).toHaveLength(8)
    expect(tutorialStepDef(9)?.step).toBe(8)
  })

  it("第 2 步之後如果第 3 步條件早已達成，會直接追趕推進（唔會卡 2→3）", () => {
    const city = src("src/ui/city/CityScreen.tsx")
    expect(city).toContain("WP-53C：完成即連續追趕")
    expect(city).toContain("while (!nextCompleted)")
    expect(city).toContain("nextStep = candidate")
  })

  it("存檔正規化放寬到 8 步，舊存檔（step 5）仍可讀", () => {
    const raw = JSON.stringify({
      version: 1,
      troops: { blade: 0, halberd: 0, bow: 0, shield: 0, cavalry: 0, scholar: 0, beast: 0 },
      tutorial: { step: 9, completed: false, skipped: false, claimedSteps: [1, 2, 9] },
    })
    const row = deserialize(raw, GENERAL_CONFIG)
    expect(row?.tutorial?.step).toBe(8)
    expect(row?.tutorial?.claimedSteps).toEqual([1, 2])
    void serialize
  })

  it("世界層未解鎖一律隱藏；青禾卡顯示時不再只亮目標，免卡與背景高亮同時搶視線", () => {
    const layer = src("src/ui/city/V3WorldLayer.tsx")
    expect(layer).toContain("revealedIds")
    expect(layer).toContain("function isShown(")
    expect(layer).toContain("shownZones")
    expect(layer).toContain("if (lockOf(id) !== null) return false")
    const city = src("src/ui/city/CityScreen.tsx")
    expect(city).toContain("tutorialRevealed")
    expect(city).toContain("revealedIds={tutorialBarShown ? null : tutorialRevealed}")
    // 卡顯示時連背景聚光燈也要收，只留卡上的「前往目標」。
    expect(city).toContain("!anyModalOpen && !tutorialBarShown")
  })

  it("引導條不列步數與圓點（只講用途與操作），面板開啟時轉窄版防遮擋", () => {
    const bar = src("src/ui/city/MoDiTutorialBar.tsx")
    expect(bar).not.toContain("步｜")
    expect(bar).toContain("compact")
    expect(src("src/ui/city/CityScreen.tsx")).toContain("第 8 步「點兵入伍」")
    expect(src("src/ui/city/CityScreen.tsx")).toContain('guideText={tutorialActive && tutorialStep <= 6 ? tutorialDialogue.split("\\n")[0] : undefined}')
    expect(src("src/ui/city/UpgradeDialog.tsx")).toContain('data-ui-id="upgrade_guide"')
  })

  it("第 6 步民居落成即過，第 7／8 步要建築落成＋兵員與編隊判定", () => {
    const roster = { troops: { blade: 100 }, formation: [{ generalId: "g1", unit: "blade", count: 100 }] } as never
    // WP-76：目標一律由空地建成 Lv.1。
    expect(tutorialGoalMet(6, { house: 1 }, roster)).toBe(true)
    expect(tutorialGoalMet(7, { barrack: 1 }, { troops: { blade: 100 }, formation: [] } as never)).toBe(true)
    expect(tutorialGoalMet(7, { barrack: 0 }, { troops: { blade: 100 }, formation: [] } as never)).toBe(false)
    expect(tutorialGoalMet(8, { drill: 1 }, roster)).toBe(true)
    expect(tutorialGoalMet(8, { drill: 0 }, roster)).toBe(false)
  })
})
