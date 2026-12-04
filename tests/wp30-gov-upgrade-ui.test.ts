import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import upgradeSource from "../src/ui/city/UpgradeDialog.tsx?raw"
import screenSource from "../src/ui/city/CityScreen.tsx?raw"
import { capTiersOf, popCapacity } from "../src/config/facilities.ts"
import { GOV_PANEL_BOX, PAVILION_PANEL_BOX, placeDesignBox } from "../src/ui/city/panelChrome.tsx"

function pngSize(file: string): { w: number; h: number } {
  const buf = readFileSync(file)
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) }
}

describe("WP-30 官府升級彈窗", () => {
  it("頂欄：官府牌＋級數→級數＋工期＋關閉", () => {
    expect(upgradeSource).toContain('data-ui-id="gov_banner"')
    expect(upgradeSource).toContain("官府")
    expect(upgradeSource).toContain("{level}級")
    expect(upgradeSource).toContain("{next}級")
    expect(upgradeSource).toContain('"gov_duration"')
    expect(upgradeSource).toContain("工期 {fmt(seconds)}")
    expect(upgradeSource).toContain("關閉")
    expect(upgradeSource).not.toContain("資源曲線")
    expect(upgradeSource).not.toContain("B5")
    expect(upgradeSource).not.toContain("WP-18")
  })

  it("人口上限大字＋每級增益＋兩行說明（數字來自設施表）", () => {
    expect(upgradeSource).toContain("gov_pop_big")
    expect(upgradeSource).toContain("人口上限")
    expect(upgradeSource).toContain("facility.popPerLevel")
    expect(upgradeSource).toContain("+{popStep}／級")
    expect(upgradeSource).toContain("gov_cap_note")
    expect(upgradeSource).toContain("本級可將其他建築升至 {maxOther}級")
    expect(upgradeSource).toContain("capTiersOf")
    expect(upgradeSource).toContain("gov_unlock_note")
    expect(upgradeSource).not.toContain("現 {popNow.toLocaleString()}")
  })

  it("兩行暗條四檔對照（去金框格線）", () => {
    expect(upgradeSource).toContain("gov_cap_row_")
    expect(upgradeSource).toContain("background: STYLE.border")
    expect(upgradeSource).toContain('id: "gov_cap_resource"')
    expect(upgradeSource).toContain('id: "gov_cap_pop"')
    expect(upgradeSource).toContain('id: "gov_cap_military"')
    expect(upgradeSource).toContain('id: "gov_cap_special"')
    expect(upgradeSource).toContain("民居／兵營")
    expect(upgradeSource).toContain("軍事／城牆")
    expect(upgradeSource).toContain("市集等")
  })

  it("爵位俸祿橫條與領取", () => {
    expect(upgradeSource).toContain("upgrade_gov_salary")
    expect(upgradeSource).toContain("gov_claim_salary")
    expect(upgradeSource).toContain("今日俸祿 刀幣")
  })

  it("四行資源表固定刀／木／石／鐵，需庫右對齊", () => {
    expect(upgradeSource).toContain('? (["coin", "wood", "stone", "iron"] as ResourceKey[])')
    expect(upgradeSource).toContain("gov_cost_${key}")
    expect(upgradeSource).toContain("需 {need.toLocaleString()}")
    expect(upgradeSource).toContain("庫 {have.toLocaleString()}")
  })

  it("底部提示＋全寬金箔確認＋扣額", () => {
    expect(upgradeSource).toContain("確認後會先扣除資源，並加入建造隊列，完成後自動升級。")
    expect(upgradeSource).toContain("gov_confirm_sub")
    expect(upgradeSource).toContain("扣 {total.toLocaleString()}")
    expect(upgradeSource).toContain('data-ui-id="upgrade_confirm"')
    expect(upgradeSource).toContain("PANEL.btnGoldPlaque")
    expect(upgradeSource).not.toContain("扣除總額")
  })

  it("1280 座標：官府 540×488 自 (336,16)，亭院右緣 1096", () => {
    const gov = placeDesignBox(GOV_PANEL_BOX, 1, 1004, 560, false)
    expect(gov).toEqual({ left: 336, top: 16, width: 540, height: 488 })
    expect(gov.left).toBe(336)
    expect(gov.top + gov.height).toBe(504)
    const pavilion = placeDesignBox(PAVILION_PANEL_BOX, 1, 1004, 560, false)
    expect(pavilion).toEqual({ left: 336, top: 16, width: 760, height: 400 })
    expect(pavilion.left + pavilion.width).toBe(1096)
    expect(screenSource).toContain("placeDesignBox(GOV_PANEL_BOX")
    const scenicCall = screenSource.slice(
      screenSource.indexOf('label="scenic"'),
      screenSource.indexOf("onClose={() => setScenicKind(null)}"),
    )
    expect(scenicCall).toContain("placeDesignBox(")
    expect(scenicCall).toContain("PAVILION_PANEL_BOX")
    expect(scenicCall).toContain("POND_PANEL_BOX")
    expect(scenicCall).toContain("SHRINE_PANEL_BOX")
  })

  it("專用無字素材尺寸，不覆蓋 hud_modal", () => {
    const root = resolve(__dirname, "../public/art/ui")
    expect(pngSize(resolve(root, "panel_wood_frame_nineslice_512.png"))).toEqual({ w: 512, h: 512 })
    expect(pngSize(resolve(root, "panel_silk_header.png"))).toEqual({ w: 1024, h: 132 })
    expect(pngSize(resolve(root, "panel_btn_wood_small.png"))).toEqual({ w: 104, h: 52 })
    expect(pngSize(resolve(root, "panel_btn_gold_chip.png"))).toEqual({ w: 184, h: 52 })
    expect(pngSize(resolve(root, "panel_btn_gold_plaque.png"))).toEqual({ w: 1024, h: 128 })
    expect(pngSize(resolve(root, "panel_btn_gold_plaque_disabled.png"))).toEqual({ w: 1024, h: 128 })
    expect(pngSize(resolve(root, "hud_modal_frame.png"))).toEqual({ w: 256, h: 256 })
  })

  it("上限與人口數值自洽", () => {
    const tiers = capTiersOf(5)
    expect(tiers.resource).toBe(15)
    expect(tiers.population).toBe(12)
    expect(tiers.military).toBe(8)
    expect(tiers.special).toBe(5)
    expect(popCapacity(5, 3)).toBeGreaterThan(popCapacity(4, 3))
  })

  it("官府入口由主城官府區觸發（CityScreen 傳 peerage／salary 回呼）", () => {
    expect(screenSource).toContain("onClaimSalary")
    expect(screenSource).toContain("peerage")
  })
})
