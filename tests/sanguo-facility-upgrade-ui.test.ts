import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import screenSource from "../src/ui/city/CityScreen.tsx?raw"
import panelSource from "../src/ui/city/skins/parchment/SanguoFacilityUpgradePanel.tsx?raw"
import upgradeDialogSource from "../src/ui/city/UpgradeDialog.tsx?raw"
import {
  SANGUO_FACILITY_KINDS,
  isSanguoFacilityKind,
} from "../src/ui/city/skins/parchment/SanguoFacilityUpgradePanel.tsx"
import {
  instantHarvestFor,
  popCapacity,
  productionDelta,
  productionPerHour,
  upgradePrestige,
} from "../src/config/facilities.ts"
import { coinCapFor, taxPerBatch } from "../src/config/economy.ts"
import { fullHours, resourceCapAt } from "../src/config/economyCurves.ts"
import { monarchBonusFor } from "../src/config/monarch.ts"
import { syncSeasonBoost } from "../src/config/seasons.ts"

const indexCss = readFileSync(new URL("../src/index.css", import.meta.url), "utf8")
const facilityCss = readFileSync(new URL("../src/sanguoFacilityUpgrade.css", import.meta.url), "utf8")

describe("第一批五棟基礎建築：三國寫實水墨宣紙卷升級面板", () => {
  it("覆蓋全部 5 棟基礎設施且 CityScreen 路由保留 gate_n、gov 與原版 UpgradeDialog 回退", () => {
    expect(SANGUO_FACILITY_KINDS).toEqual(["house", "farm", "forest", "mine", "quarry"])
    for (const kind of ["house", "farm", "forest", "mine", "quarry"]) {
      expect(isSanguoFacilityKind(kind)).toBe(true)
    }
    for (const other of ["gov", "gate_n", "barrack", "drill", "market", "academy"]) {
      expect(isSanguoFacilityKind(other)).toBe(false)
    }
    expect(screenSource).toContain('upgradeBuilding.kind === "gate_n" && uiSkin.parchmentUpgradeUi')
    expect(screenSource).toContain('upgradeBuilding.kind === "gov" && uiSkin.parchmentUpgradeUi')
    expect(screenSource).toContain("isSanguoFacilityKind(upgradeBuilding.kind) && uiSkin.parchmentUpgradeUi")
    expect(screenSource).toContain("<SanguoFacilityUpgradePanel")
    expect(screenSource).toContain("<UpgradeDialog")
    expect(indexCss).toContain('@import "./sanguoFacilityUpgrade.css";')
    // UpgradeDialog.tsx 維持完整回退契約
    expect(upgradeDialogSource).toContain('data-ui-id="upgrade_dialog"')
    expect(upgradeDialogSource).toContain('data-ui-id="house_collect_tax"')
  })

  it("嚴格遵守 ui-check 紅線：組件原始碼零 rgba(、opacity、裸 hex 與 console.log", () => {
    expect(panelSource).not.toContain("rgba(")
    expect(panelSource).not.toContain("opacity")
    expect(panelSource).not.toContain("console.log")
    expect(panelSource).not.toMatch(/#[0-9A-Fa-f]{3,8}/)
    expect(facilityCss).toContain(".sgf-dialog")
    expect(facilityCss).toContain("--mg-frame-max-h")
    expect(facilityCss).toContain("@media (max-width: 720px)")
  })

  it("保留全部 QA、E2E 與佈局稽核所需 data-ui-id 契約、1160 寬度上限與卡內關閉鈕", () => {
    expect(panelSource).toContain("const s = Math.min(scale, 1)")
    expect(panelSource).toContain('width: scale >= 1 ? "min(1160px, 94vw)" : Math.round(940 * s),')
    expect(panelSource).toContain('data-ui-id="upgrade_modal_close"')
    expect(panelSource).toContain('data-skin="sanguo-ink"')
    for (const id of [
      "upgrade_dialog",
      "upgrade_art",
      "upgrade_house_tax",
      "house_collect_tax",
      "upgrade_product",
      "upgrade_cap",
      "upgrade_tech",
      "upgrade_season",
      "upgrade_lock_bar",
      "upgrade_confirm",
    ]) {
      expect(panelSource).toContain(id)
    }
    // 五棟印章與詩句文案皆存在
    for (const phrase of [
      "廣廈萬間安黎庶",
      "春播一粟秋萬斛",
      "深林採木築高壘",
      "爐火千錘鑄利刃",
      "鑿山採石固金湯",
    ]) {
      expect(panelSource).toContain(phrase)
    }
  })

  it("直連真實遊戲平衡與經濟公式，無寫死假數值", () => {
    for (const sym of [
      "productionPerHour",
      "productionDelta",
      "capFor",
      "facilityLevel",
      "popCapacity",
      "upgradeBlock",
      "upgradePrestige",
      "resourceCapAt",
      "fullHours",
      "coinCapFor",
      "taxPerBatch",
      "applyBuildSeconds",
      "applyWoodCost",
      "tutorialBuildSpec",
      "buildCostForLevel",
      "SEASON_META",
      "monarchBonusFor",
    ]) {
      expect(panelSource).toContain(sym)
    }

    // 驗證真實平衡曲線數值一致
    // WP-62A：Lv.1 1,500、Lv.2 2,400、Lv.3 3,600（前期提速）。
    expect(productionPerHour("farm", 1)).toBe(1500)
    expect(productionPerHour("farm", 2)).toBe(2400)
    expect(productionDelta("farm", 2)).toBe(900)
    expect(productionDelta("farm", 3)).toBe(1200)
    expect(popCapacity(1, 2, monarchBonusFor(null)) - popCapacity(1, 1, monarchBonusFor(null))).toBe(80)
    expect(resourceCapAt(1)).toBe(2000)
    expect(resourceCapAt(2)).toBe(4000)
    expect(fullHours(resourceCapAt(2), productionPerHour("forest", 2))).toBeCloseTo(4000 / 2400, 5)
    expect(coinCapFor(2)).toBe(8000)
    expect(taxPerBatch(2, null, 1)).toBe(700)
    expect(taxPerBatch(2, null, 1.2)).toBe(840)
    syncSeasonBoost(true)
    try {
      expect(taxPerBatch(2, "autumn", 1)).toBe(805)
    } finally {
      syncSeasonBoost(false)
    }
    expect(upgradePrestige(2)).toBe(8)
    expect(upgradePrestige(3)).toBe(12)
  })
  it("WP-62C：四田升級面板預覽「完工即得」即時收成，且與引擎同一口徑", () => {
    expect(panelSource).toContain('data-ui-id="upgrade_instant_harvest"')
    expect(panelSource).toContain("完工即得：+")
    expect(panelSource).toContain("新等級 15 分鐘產量")
    expect(panelSource).toContain("instantHarvestFor")
    expect(facilityCss).toContain(".sgf-harvest-note")
    // 完工浮動提示由 CityScreen 統一發出。
    expect(screenSource).toContain("即時收成 +")
    // 森林 Lv.1→2：2,400／時 × 15 分鐘 ＝ +600 木材。
    expect(instantHarvestFor("forest", 2)).toBe(600)
    expect(instantHarvestFor("farm", 2)).toBe(600)
    expect(instantHarvestFor("quarry", 2)).toBe(600)
    expect(instantHarvestFor("mine", 2)).toBe(600)
    expect(instantHarvestFor("house", 2)).toBe(0)
  })
})
