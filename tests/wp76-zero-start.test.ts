/**
 * WP-76 守衛：白手起家零建築開局。
 *
 * 正式局八棟基礎設施一律 Lv.0（空地），引導逐棟「由無到有」建至 Lv.1；
 * 未建時零產出、人口上限只有城內原有住戶，翻新／彈窗文案一律用「營建」而非「升級」。
 */
import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { FACILITIES, capFor, facilityLevel, popCapacity, productionPerHour } from "../src/config/facilities.ts"
import { facilityUnlockInfo } from "../src/config/progression.ts"
import { FORMAL_START, DEV_START } from "../src/general/startProfile.ts"
import { WAVE2_PLOT_IDS } from "../src/demo/cityPlots.ts"
import {
  TUTORIAL_STEPS,
  TUTORIAL_LAST_STEP,
  tutorialBuildSpec,
  tutorialGoalMet,
} from "../src/config/tutorial.ts"

const src = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")

describe("WP-76 零建築開局", () => {
  it("正式局八棟基礎設施一律 Lv.0；測試高庫存檔照舊高階", () => {
    const expectedBuildings: Record<string, number> = { gov: 0, house: 0, farm: 0, forest: 0, mine: 0, quarry: 0, barrack: 0, drill: 0 }
    for (const id of WAVE2_PLOT_IDS) expectedBuildings[id] = 0
    expect(FORMAL_START.buildings).toEqual(expectedBuildings)
    expect(DEV_START.buildings?.gov).toBe(7)
    // 舊存檔缺鍵者仍視為 Lv.1，唔會被誤判成「拆屋」。
    expect(facilityLevel({}, "gov")).toBe(1)
    expect(facilityLevel({ gov: 0 }, "gov")).toBe(0)
  })

  it("Lv.0 零產出、零上限；官府 Lv.0 只留 20 人原住戶容量", () => {
    expect(productionPerHour("farm", 0)).toBe(0)
    expect(productionPerHour("forest", 0)).toBe(0)
    expect(productionPerHour("farm", 1)).toBeGreaterThan(0)
    expect(popCapacity(0, 0)).toBe(20)
    expect(popCapacity(1, 0)).toBe(80)
    expect(popCapacity(1, 1)).toBe(80)
    // 官府 Lv.0 仍要留一級建造空間，否則連第一棟都起唔到。
    expect(capFor("farm", 0)).toBeGreaterThanOrEqual(1)
    expect(capFor("house", 0)).toBeGreaterThanOrEqual(1)
    expect(capFor("drill", 0)).toBeGreaterThanOrEqual(1)
  })

  it("引導十步全為「由空地建至 Lv.1」，文案零 Lv.2 目標", () => {
    expect(TUTORIAL_STEPS).toHaveLength(TUTORIAL_LAST_STEP)
    for (const step of TUTORIAL_STEPS) {
      expect(step.goal).not.toContain("Lv.2")
      expect(step.hint).not.toContain("升至 Lv.2")
      expect(step.goal + step.hint + step.dialogue).not.toContain("升級彈窗")
    }
    expect(tutorialGoalMet(1, { gov: 1 }, { troops: {}, formation: [] } as never)).toBe(true)
    expect(tutorialGoalMet(1, { gov: 0 }, { troops: {}, formation: [] } as never)).toBe(false)
    expect(tutorialGoalMet(7, { barrack: 1 }, { troops: { blade: 10 }, formation: [] } as never)).toBe(true)
    expect(tutorialGoalMet(8, { barrack: 1 }, { troops: { blade: 10 }, formation: [] } as never)).toBe(true)
    expect(tutorialGoalMet(10, { drill: 1 }, { troops: {}, formation: [{ generalId: "g", unit: "blade", count: 10 }] } as never)).toBe(true)
  })

  it("新手特惠只覆寫 0 → 1，Lv.1 之後回復標準曲線", () => {
    expect(tutorialBuildSpec("gov", 1, { step: 1, completed: false })).toEqual({ cost: { coin: 140, wood: 130 }, seconds: 6 })
    expect(tutorialBuildSpec("barrack", 1, { step: 7, completed: false })).toEqual({ cost: { coin: 90, wood: 65 }, seconds: 6 })
    expect(tutorialBuildSpec("drill", 1, { step: 8, completed: false })).toEqual({ cost: { coin: 90, wood: 65 }, seconds: 6 })
    expect(tutorialBuildSpec("gov", 2, { step: 1, completed: false })).toBeNull()
    expect(tutorialBuildSpec("gov", 1, { step: 1, completed: true })).toBeNull()
  })

  it("礦山／石窟隨官府 Lv.1 開放，唔再要 Lv.2", () => {
    for (const id of ["mine", "quarry"]) {
      const def = FACILITIES.find((item) => item.id === id)
      expect(def?.unlockGov).toBe(1)
    }
    expect(facilityUnlockInfo("mine", { govLevel: 1, tutorialCompleted: true }).unlocked).toBe(true)
    expect(facilityUnlockInfo("quarry", { govLevel: 1, tutorialCompleted: true }).unlocked).toBe(true)
  })

  it("UI 文案：官府卷宗寫「營建官府／確認營造」，熱區牌寫「待興建」", () => {
    const panel = src("src/ui/city/skins/parchment/SanguoGovUpgradePanel.tsx")
    expect(panel).toContain('? "營建官府"')
    expect(panel).toContain("確認營造 · Lv.")
    expect(panel).toContain("官府 未建 ➔ ")
    const dialog = src("src/ui/city/UpgradeDialog.tsx")
    expect(dialog).toContain("營建${building.label}")
    expect(dialog).toContain("確認營造（扣")
    expect(dialog).toContain("未建 → Lv.")
    const world = src("src/ui/city/V3WorldLayer.tsx")
    expect(world).toContain("· 待興建")
    const screen = src("src/ui/city/CityScreen.tsx")
    expect(screen).toContain('lv(id) <= 0 ? "未建 → Lv.1"')
  })
})
