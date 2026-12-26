import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { SanguoTavernPanel } from "../src/ui/city/skins/parchment/SanguoTavernPanel.tsx"
import { TavernPanel } from "../src/ui/city/TavernPanel.tsx"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster } from "../src/general/engine.ts"

describe("酒館 Bug #3 / #5 與整數刀幣格式（item:54）", () => {
  const baseRoster = createRoster(GENERAL_CONFIG)
  const sampleGeneral = {
    id: "g_test_1",
    name: "玄甲親衛長",
    archetype: "brawler" as const,
    level: 1,
    exp: 0,
    equip: { weapon: null, armor: null, horse: null },
    skills: ["sk_slash"],
    recruitedAt: 1000,
  }
  const oneGeneralRoster = {
    ...baseRoster,
    activeId: sampleGeneral.id,
    generals: [sampleGeneral],
  }
  const commonProps = {
    roster: oneGeneralRoster,
    config: GENERAL_CONFIG,
    wallet: { coin: 4058.075, jade: 12.8 },
    rank: 2,
    prestige: 1280.9,
    lineupCap: 2,
    tavernLevel: 1,
    now: 1_700_000_000_000,
    onClose: () => {},
    onUpgrade: () => {},
    onRefresh: () => {},
    onRefreshPaid: () => {},
    onRefreshJade: () => {},
    onOpenRoster: () => {},
    onRecruit: () => {},
    onDismiss: () => {},
    onFeast: () => {},
  }

  it("SanguoTavernPanel：顯示 tavern_upgrade_btn、1 將 · 出戰位 1/2（非 3/4）且刀幣／玉石／聲望取整", () => {
    const html = renderToStaticMarkup(createElement(SanguoTavernPanel, { ...commonProps, scale: 1 }))
    expect(html).toContain('data-ui-id="tavern_upgrade_btn"')
    expect(html).toContain("⬆ 升級酒館")
    expect(html).toContain("麾下 1 將")
    expect(html).toContain("出戰位 1/2")
    expect(html).not.toContain("3/4")
    expect(html).toContain("當前可出戰 2/4 位")
    expect(html).toContain("4,058")
    expect(html).not.toContain("4,058.075")
    expect(html).not.toContain("12.8")
    expect(html).toContain("1,280")
  })

  it("TavernPanel（classic 回退）：同步顯示 tavern_upgrade_btn、出戰 2/4 與整數刀幣／玉石／聲望", () => {
    const html = renderToStaticMarkup(createElement(TavernPanel, commonProps))
    expect(html).toContain('data-ui-id="tavern_upgrade_btn"')
    expect(html).toContain("升級酒館")
    expect(html).toContain("當前可出戰 2/4 位")
    expect(html).toContain("4,058")
    expect(html).not.toContain("4,058.075")
    expect(html).toContain("1,280")
  })
})
