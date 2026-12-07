import { describe, expect, it } from "vitest"
import citySource from "../src/ui/city/CityScreen.tsx?raw"
import techSource from "../src/ui/city/TechPanel.tsx?raw"
import panelSource from "../src/ui/city/skins/parchment/ParchmentAcademyPanel.tsx?raw"
import frameSource from "../src/ui/city/skins/parchment/ParchmentUpgradeFrame.tsx?raw"
import { TECH_TREE, TECH_MAX_LEVEL, techCost, techUnlockLevel, techUnlockedAt } from "../src/config/techTree.ts"

describe("WP-54C 墨家書院羊皮紙面板", () => {
  it("開關開啟走羊皮紙面板，關閉 100% 回退舊 TechPanel", () => {
    expect(citySource).toContain("uiSkin.parchmentUpgradeUi ? (")
    expect(citySource).toContain("<ParchmentAcademyPanel")
    expect(citySource).toContain("<TechPanel")
    expect(techSource).toContain('data-ui-id="tech_panel"')
  })

  it("12 項墨經全數保留，每項 5 級", () => {
    expect(TECH_TREE).toHaveLength(12)
    expect(TECH_MAX_LEVEL).toBe(5)
    expect(panelSource).toContain('["domestic", "military", "defence"]')
    expect(panelSource).toContain("parchment_tech_study_")
  })

  it("研習沿用 techCost／techUnlockLevel，不另立價格", () => {
    const def = TECH_TREE[0]!
    expect(techCost(def, 0).coin).toBeGreaterThan(0)
    expect(techUnlockLevel(def)).toBeGreaterThanOrEqual(1)
    expect(panelSource).toContain("techCost(")
    expect(panelSource).toContain("techUnlockLevel(")
    expect(panelSource).toContain("techUnlockedAt(")
  })

  it("書院等級達門檻才可研習高階墨經", () => {
    const late = TECH_TREE.reduce((best, def) => (techUnlockLevel(def) > techUnlockLevel(best) ? def : best), TECH_TREE[0]!)
    expect(techUnlockedAt(late, techUnlockLevel(late) - 1)).toBe(false)
    expect(techUnlockedAt(late, techUnlockLevel(late))).toBe(true)
  })

  it("升級主鈕交回 confirmUpgrade('academy')，統計格顯示上限與解鎖官府", () => {
    expect(citySource).toContain('confirmUpgrade("academy")')
    expect(panelSource).toContain('capFor("academy", gov)')
    expect(panelSource).toContain("facility?.unlockGov")
    expect(panelSource).toContain('uiId="parchment_academy_panel"')
  })

  it("複用 WP-54A 骨架與 aside 插槽，零 rgba(／opacity", () => {
    expect(frameSource).toContain("aside?: ReactNode")
    expect(panelSource).toContain("ParchmentUpgradeFrame")
    for (const source of [panelSource]) {
      expect(source).not.toContain("rgba(")
      expect(source).not.toContain("opacity")
    }
  })
})
