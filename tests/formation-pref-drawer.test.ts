import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { FORMATION_PREFS } from "../src/general/formationPref.ts"
import { SanguoDrillPanel } from "../src/ui/city/skins/parchment/SanguoDrillPanel.tsx"
import { DrillPanel } from "../src/ui/city/DrillPanel.tsx"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster } from "../src/general/engine.ts"

describe("陣勢點擊展開下拉講解（#113）", () => {
  it("FORMATION_PREFS 具完整結構化欄位，且保留原 id/name/hint", () => {
    expect(FORMATION_PREFS.map((p) => p.id)).toEqual(["balance", "spear", "guard"])
    for (const row of FORMATION_PREFS) {
      expect(row.name.length).toBeGreaterThan(0)
      expect(row.hint.length).toBeGreaterThan(0)
      expect(row.archetype.length).toBeGreaterThan(0)
      expect(row.positioning.length).toBeGreaterThan(0)
      expect(row.details.length).toBeGreaterThanOrEqual(2)
      expect(row.bestFor.length).toBeGreaterThan(0)
    }
    const spear = FORMATION_PREFS.find((p) => p.id === "spear")!
    expect(spear.tradeoff).toContain("+5%")
  })

  const makeProps = (formationPref: "balance" | "spear" | "guard") => ({
    roster: { ...createRoster(GENERAL_CONFIG), formationPref },
    config: GENERAL_CONFIG,
    drillLevel: 1,
    pavilionLevel: 1,
    wallet: { food: 1000, coin: 1000 },
    onClose: () => {},
    onActive: () => {},
    onAssign: () => {},
    onRecallUnit: () => {},
    onRecallAll: () => {},
    onFill: () => {},
    onFillUnit: () => {},
    onTrainStart: () => {},
    onTrainCollect: () => {},
    onPref: () => {},
  })

  it("SanguoDrillPanel：預設展開現用陣勢下拉講解（鋒矢陣含硃紅代價）", () => {
    const html = renderToStaticMarkup(createElement(SanguoDrillPanel, makeProps("spear")))
    expect(html).toContain('data-ui-id="drill_pref_detail_spear"')
    expect(html).toContain('aria-expanded="true"')
    expect(html).toContain("閃擊速通")
    expect(html).toContain("sgm-form-drawer-tradeoff")
    expect(html).toContain("主動撤退時額外折損 +5% 兵力")
    expect(html).not.toContain('data-ui-id="drill_pref_detail_guard"')
  })

  it("DrillPanel（classic 回退）：同步展開選中陣勢下拉講解", () => {
    const html = renderToStaticMarkup(createElement(DrillPanel, makeProps("guard")))
    expect(html).toContain('data-ui-id="drill_pref_detail_guard"')
    expect(html).toContain('aria-expanded="true"')
    expect(html).toContain("零痛保兵")
    expect(html).toContain("40% 折損兵力轉為傷兵")
  })
})
