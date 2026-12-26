import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import screenSource from "../src/ui/city/CityScreen.tsx?raw"
import panelSource from "../src/ui/city/skins/parchment/SanguoGovUpgradePanel.tsx?raw"
import { capTiersOf, popCapacity, upgradePrestige } from "../src/config/facilities.ts"
import { monarchBonusFor } from "../src/config/monarch.ts"

const indexCss = readFileSync(new URL("../src/index.css", import.meta.url), "utf8")
const sanguoCss = readFileSync(new URL("../src/sanguoGovUpgrade.css", import.meta.url), "utf8")

describe("官府升級：三國水墨宣紙卷（白日淡墨版）", () => {
  it("CityScreen 僅於官府且 parchmentUpgradeUi 開啟時切換三國水墨版，保留舊版回退與北門路由", () => {
    expect(screenSource).toContain('upgradeBuilding.kind === "gov" && uiSkin.parchmentUpgradeUi')
    expect(screenSource).toContain('upgradeBuilding.kind === "gate_n" && uiSkin.parchmentUpgradeUi')
    expect(screenSource).toContain("<SanguoGovUpgradePanel")
    expect(screenSource).toContain("<UpgradeDialog")
    expect(indexCss).toContain('@import "./sanguoGovUpgrade.css";')
  })

  it("嚴格遵守 ui-check 紅線：組件原始碼零 rgba(、opacity、裸 hex 與 console.log", () => {
    expect(panelSource).not.toContain("rgba(")
    expect(panelSource).not.toContain("opacity")
    expect(panelSource).not.toContain("console.log")
    expect(panelSource).not.toMatch(/#[0-9A-Fa-f]{3,8}/)
    expect(sanguoCss).toContain(".sg-gov-dialog")
    expect(sanguoCss).toContain("@media (max-width: 720px)")
  })

  it("保留全部實機 QA、E2E 引導與佈局稽核所需 data-ui-id 及 1160 寬度上限與卡內關閉鈕", () => {
    expect(panelSource).toContain("const s = Math.min(scale, 1)")
    expect(panelSource).toContain('width: scale >= 1 ? "min(1160px, 94vw)" : Math.round(940 * s),')
    expect(panelSource).toContain('data-ui-id="upgrade_modal_close"')
    for (const id of [
      "upgrade_dialog",
      "upgrade_confirm",
      "upgrade_lock_bar",
      "upgrade_gov_caps",
      "upgrade_gov_salary",
      "gov_claim_salary",
      "gov_banner",
      "gov_duration",
      "gov_stage_panel",
      "gov_pop_big",
      "gov_pop_now",
      "gov_cap_resource",
      "gov_cap_pop",
      "gov_cap_military",
      "gov_cap_special",
      "gov_cap_note",
      "gov_unlock_note",
      "gov_general_slot",
      "gov_cost_",
    ]) {
      expect(panelSource).toContain(id)
    }
    expect(panelSource).not.toContain("gov_confirm_sum")
  })

  it("直連遊戲真實平衡與減免公式，無寫死假數值", () => {
    for (const sym of [
      "popCapacity",
      "capTiersOf",
      "upgradePrestige",
      "applyBuildSeconds",
      "applyWoodCost",
      "PROGRESSION_STAGES",
      "unlockedGeneralSlots",
      "tutorialBuildSpec",
    ]) {
      expect(panelSource).toContain(sym)
    }
    expect(panelSource).not.toContain("+150")
    expect(popCapacity(2, 1, monarchBonusFor(null)) - popCapacity(1, 1, monarchBonusFor(null))).toBe(60)
    expect(upgradePrestige(2)).toBe(8)
    expect(capTiersOf(2)).toEqual({ resource: 6, population: 6, military: 4, special: 2 })
  })
})
