import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import upgradeSource from "../src/ui/city/UpgradeDialog.tsx?raw"
import screenSource from "../src/ui/city/CityScreen.tsx?raw"
import { UpgradeDialog } from "../src/ui/city/UpgradeDialog.tsx"
import { capTiersOf, popCapacity } from "../src/config/facilities.ts"
import { peerageOf } from "../src/config/economy.ts"
import { FORMAL_START, applyStartInternal } from "../src/general/startProfile.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createState } from "../src/internal/engine.ts"
import type { BuildingDef, InternalState } from "../src/internal/types.ts"

function playState(): InternalState {
  return applyStartInternal(createState(INTERNAL_CONFIG), FORMAL_START)
}

function buildingOf(kind: string): BuildingDef {
  const found = INTERNAL_CONFIG.buildings.find((item) => item.kind === kind)
  if (!found) throw new Error(`missing building ${kind}`)
  return found
}

function markup(kind: string, resources?: Partial<InternalState["resources"]>) {
  const internal = playState()
  if (resources) internal.resources = { ...internal.resources, ...resources }
  return renderToStaticMarkup(
    createElement(UpgradeDialog, {
      building: buildingOf(kind),
      internal,
      scale: 1,
      progression: { govLevel: internal.levels.gov ?? 1 },
      onConfirm: () => {},
      onClose: () => {},
      onClaimSalary: () => {},
      peerage: peerageOf(1280),
      prestige: 1280,
    }),
  )
}

describe("WP-30 官府升級彈窗", () => {
  it("頂牌是官府升級，關閉是牌上的叉，工期與開工在同一列", () => {
    expect(upgradeSource).toContain('data-ui-id="gov_banner"')
    expect(upgradeSource).toContain("官府升級")
    expect(upgradeSource).toContain("墨城政務")
    expect(upgradeSource).toContain('data-ui-id="gov_close"')
    expect(upgradeSource).toContain('aria-label="關閉"')
    expect(upgradeSource).toContain("×")
    expect(upgradeSource).toContain('"gov_duration"')
    expect(upgradeSource).toContain("工期 {fmt(seconds)}")
    expect(upgradeSource).toContain('data-ui-id="gov_start"')
    expect(upgradeSource).toContain("開工")
  })

  it("人口上限大字、現值箭頭，以及升級後四行", () => {
    expect(upgradeSource).toContain("gov_pop_big")
    expect(upgradeSource).toContain("人口上限")
    expect(upgradeSource).toContain("{popNow.toLocaleString()} → {popNext.toLocaleString()}")
    expect(upgradeSource).toContain("facility.popPerLevel ?? 150")
    expect(upgradeSource).toContain("gov_cap_note")
    expect(upgradeSource).toContain("其他建築可升至 Lv.")
    expect(upgradeSource).toContain("gov_unlock_note")
    expect(upgradeSource).toContain("上限續升")
    expect(upgradeSource).toContain("gov_general_slot")
    expect(upgradeSource).toContain("nextGeneralSlotText(prestige)")
    expect(upgradeSource).toContain("武將位 ${unlockedGeneralSlots(progression)} 位")
  })

  it("兩行四檔容量對照，含「徵兵營」新名", () => {
    expect(upgradeSource).toContain("gov_cap_row_")
    expect(upgradeSource).toContain("mg-gov-cap-cell")
    expect(upgradeSource).toContain('id: "gov_cap_resource"')
    expect(upgradeSource).toContain('id: "gov_cap_pop"')
    expect(upgradeSource).toContain('id: "gov_cap_military"')
    expect(upgradeSource).toContain('id: "gov_cap_special"')
    expect(upgradeSource).toContain("民居／徵兵營")
    expect(upgradeSource).toContain("軍事／城牆")
    expect(upgradeSource).toContain("市集等")
  })

  it("階段文案沿用 progression 全文，不刪「或完成 3 步主線」", () => {
    expect(upgradeSource).toContain("gov_stage_panel")
    expect(upgradeSource).toContain("下一階段：${nextDef.requirement}")
    expect(markup("gov")).toContain("下一階段：官府 Lv.3 且通關第 1 關（或完成 3 步主線）")
    expect(markup("gov")).toContain("階段二・固城")
    expect(markup("gov")).toContain("階段二解鎖預覽：礦山、石窟、北門城牆、墨家書院、市集、池塘")
  })

  it("爵位俸祿橫條與領取", () => {
    expect(upgradeSource).toContain("upgrade_gov_salary")
    expect(upgradeSource).toContain("gov_claim_salary")
    expect(upgradeSource).toContain("今日俸祿 刀幣")
    expect(markup("gov")).toContain("亭長・第 2 階　今日俸祿 刀幣 550・玉石 3")
    expect(markup("gov")).toContain("領取俸祿")
  })

  it("成本改成同一橫列，格式需／庫，不足標紅，不再寫扣除總額", () => {
    expect(upgradeSource).toContain('["coin", "wood", "stone", "iron"]')
    expect(upgradeSource).toContain("gov_cost_${key}")
    expect(upgradeSource).toContain("需 ${need.toLocaleString()}／庫 ${have.toLocaleString()}")
    expect(upgradeSource).toContain("・不足")
    expect(upgradeSource).not.toContain("扣除總額")
    expect(upgradeSource).not.toContain("gov_confirm_sum")
  })

  it("資源不足時底部與開工都停用，並寫出第一筆缺口", () => {
    const html = markup("gov")
    const gap = (8000 - 2500).toLocaleString()
    expect(html).toContain("資源不足")
    expect(html).toContain(`尚缺刀幣 ${gap}`)
    expect(html).toContain('data-ui-id="gov_confirm_sub"')
    expect(html).toContain('data-ui-id="gov_start"')
    expect(html).toContain("開工")
    expect(html.match(/disabled=""/g)?.length).toBe(2)
    expect(html).not.toContain("升級成本")
    expect(html).not.toContain("扣除總額")
    expect(html).not.toContain("墨城營造")
    expect(html).toContain("+150／級")
    expect(html).toContain("330")
    expect(html).toContain("480")
    expect(html).toContain("其他建築可升至 Lv.4")
    expect(html).toContain("武將位 1 位")
    expect(html).toContain("上限續升")
    expect(html).toContain("工期 00:05:45")
  })

  it("資源足夠時底部改確認升級，開工可按", () => {
    const html = markup("gov", { coin: 20000, wood: 2000, stone: 2000, iron: 2000 })
    expect(html).toContain("確認升級")
    expect(html).not.toContain("資源不足")
    expect(html).not.toContain("尚缺")
    expect(html).not.toContain("disabled")
  })

  it("其他建築仍走共用升級卷宗，不套官府眉題", () => {
    expect(upgradeSource).toContain("墨城營造")
    expect(upgradeSource).toContain('className="mg-upgrade-dialog"')
    const html = markup("farm")
    expect(html).toContain("墨城營造")
    expect(html).toContain("關閉")
    expect(html).toContain("升級成本")
    expect(html).not.toContain("墨城政務")
    expect(html).not.toContain("mg-gov-sheet")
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
    expect(screenSource).toContain('bare={upgradeBuilding.kind === "gov"}')
  })
})
