import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8")

const shell = read("../src/ui/city/PanelHeader.tsx")
const drill = read("../src/ui/city/DrillPanel.tsx")
const tavern = read("../src/ui/city/TavernPanel.tsx")
const forge = read("../src/ui/city/ForgePanel.tsx")
const general = read("../src/ui/city/GeneralPanel.tsx")
const market = read("../src/ui/city/MarketPanel.tsx")
const recruit = read("../src/ui/expedition/RecruitPanel.tsx")

const PANELS: Array<[string, string]> = [
  ["TavernPanel", tavern],
  ["ForgePanel", forge],
  ["GeneralPanel", general],
  ["RecruitPanel", recruit],
]

describe("WP-34A 共用木框山水外殼", () => {
  it("PanelHeader 用山水橫幅＋黑底金框牌匾＋右側動作組", () => {
    expect(shell).toMatch(/HUD\.modalHeader/)
    expect(shell).toMatch(/backgroundSize: "100% 100%"/)
    expect(shell).toMatch(/background: STYLE\.border/)
    expect(shell).toMatch(/color: STYLE\.gold/)
    expect(shell).toMatch(/letterSpacing: 2/)
    expect(shell).toMatch(/marginLeft: "auto"/)
  })

  it("面板主按鈕與全寬金色主按鈕齊備（高度 ≥32）", () => {
    expect(shell).toMatch(/panelBtn/)
    expect(shell).toMatch(/padding: "9px 10px"/)
    expect(shell).toMatch(/panelPrimary/)
    expect(shell).toMatch(/width: "100%"/)
    expect(shell).toMatch(/background: STYLE\.gold/)
  })

  it("其餘高頻面板仍用共用外殼；市集與點兵校場改用寫實木框", () => {
    for (const [name, source] of PANELS) {
      expect(source, name).toMatch(/PanelHeader/)
    }
    expect(drill).toMatch(/data-ui-id="drill_header"/)
    expect(drill).toMatch(/woodFrameStyle/)
    expect(market).toMatch(/data-ui-id="market_plaque"/)
    expect(market).toMatch(/woodFrameStyle/)
    expect(tavern).toMatch(/dataId="tavern_header"/)
    expect(forge).toMatch(/dataId="forge_header"/)
    expect(general).toMatch(/dataId="general_header"/)
    expect(recruit).toMatch(/dataId="recruit_header"/)
  })

  it("各面板保留原 data-ui-id 契約", () => {
    expect(drill).toMatch(/data-ui-id="drill_panel"/)
    expect(tavern).toMatch(/data-ui-id="tavern_panel"/)
    expect(forge).toMatch(/data-ui-id="forge_panel"/)
    expect(general).toMatch(/data-ui-id="general_panel"/)
    expect(market).toMatch(/data-ui-id="market_panel"/)
    expect(recruit).toMatch(/data-ui-id="recruit_panel"/)
    expect(recruit).toMatch(/data-ui-id="recruit_upgrade_barrack"/)
    expect(forge).toMatch(/data-ui-id="forge_mats"/)
  })

  it("面板內文零粵語口語（唔／嘅／啲／咗／睇／撳／冇）", () => {
    for (const [name, source] of PANELS.concat([["DrillPanel", drill], ["MarketPanel", market]])) {
      for (const ch of ["唔", "嘅", "啲", "咗", "睇", "撳", "冇"]) {
        expect(source.includes(ch), `${name} 含「${ch}」`).toBe(false)
      }
    }
  })

  it("外殼清白：零 rgba／opacity／console，只讀不寫紅線資產", () => {
    for (const [name, source] of PANELS.concat([["PanelHeader", shell], ["DrillPanel", drill], ["MarketPanel", market]])) {
      expect(source, name).not.toMatch(/rgba\(/)
      expect(source, name).not.toMatch(/opacity/)
      expect(source, name).not.toMatch(/console\./)
      expect(source, name).not.toMatch(/data\/(units|stages|generals|cityLayoutV3)\.json/)
    }
  })
})
