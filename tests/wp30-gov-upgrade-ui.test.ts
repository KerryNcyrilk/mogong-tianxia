import { describe, expect, it } from "vitest"
import upgradeSource from "../src/ui/city/UpgradeDialog.tsx?raw"
import screenSource from "../src/ui/city/CityScreen.tsx?raw"
import { capTiersOf, popCapacity } from "../src/config/facilities.ts"

describe("WP-30 官府升級彈窗", () => {
  it("頂欄：官府牌＋級數→級數＋黑底工期＋關閉", () => {
    expect(upgradeSource).toContain('data-ui-id={facility?.id === "gov" ? "gov_banner" : undefined}')
    expect(upgradeSource).toContain("官府 · ${level}級 → ${next}級")
    expect(upgradeSource).toContain('"gov_duration"')
    expect(upgradeSource).toContain("工期")
    expect(upgradeSource).toContain("關閉")
  })

  it("人口上限大字＋每級增益＋兩行說明", () => {
    expect(upgradeSource).toContain("gov_pop_big")
    expect(upgradeSource).toContain("人口上限")
    expect(upgradeSource).toContain("現 {popNow.toLocaleString()} → {popNext.toLocaleString()}")
    expect(upgradeSource).toContain("+{150}／級")
    expect(upgradeSource).toContain("gov_cap_note")
    expect(upgradeSource).toContain("本級可將其他建築升至 Lv.")
    expect(upgradeSource).toContain("gov_unlock_note")
  })

  it("兩行暗條四檔對照（去金框格線），含「徵兵營」新名", () => {
    expect(upgradeSource).toContain("gov_cap_row_")
    expect(upgradeSource).toContain("background: STYLE.border")
    expect(upgradeSource).toContain('id: "gov_cap_resource"')
    expect(upgradeSource).toContain('id: "gov_cap_pop"')
    expect(upgradeSource).toContain('id: "gov_cap_military"')
    expect(upgradeSource).toContain('id: "gov_cap_special"')
    expect(upgradeSource).toContain("民居／徵兵營")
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

  it("底部提示＋全寬金色確認＋扣除總額", () => {
    expect(upgradeSource).toContain("確認後會先扣除資源，並加入建造隊列，完成後自動升級。")
    expect(upgradeSource).toContain("gov_confirm_sum")
    expect(upgradeSource).toContain("扣除總額")
    expect(upgradeSource).toContain('data-ui-id="upgrade_confirm"')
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
