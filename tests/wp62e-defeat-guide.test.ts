/**
 * WP-62E：戰敗整軍引導（結算頁提示＋回城青禾接住，指向資源建築與徵兵營）。
 */
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8")
const screen = read("../src/ui/city/CityScreen.tsx")
const bar = read("../src/ui/city/MoDiTutorialBar.tsx")
const expedition = read("../src/ui/expedition/ExpeditionView.tsx")

describe("WP-62E-1 結算頁只對戰敗提示", () => {
  it("惜敗卡存在，且以勝／撤退為排除條件", () => {
    expect(expedition).toContain('data-ui-id="settle_defeat_guide"')
    expect(expedition).toContain("{!win && !retreat ? (")
    expect(expedition).toContain("Lv.2 解鎖盾兵")
    expect(expedition).toContain("Lv.3 解鎖弓兵")
  })

  it("返回鍵在敗時改文案並寫入整軍待辦", () => {
    expect(expedition).toContain('mogong.defeatGuide.v1", "pending"')
    expect(expedition).toContain('"回 城 整 軍"')
  })
})

describe("WP-62E-2 回城由青禾接住", () => {
  it("主城有整軍卡與三個去向", () => {
    expect(screen).toContain('dataUiId="modi_defeat_bar"')
    expect(screen).toContain('"defeat_guide_farm"')
    expect(screen).toContain('"defeat_guide_barrack"')
    expect(screen).toContain('"defeat_guide_close"')
  })

  it("兩個去向各自開對應升級面板", () => {
    expect(screen).toContain('closeDefeatGuide(); setUpgradeKind("farm")')
    expect(screen).toContain('closeDefeatGuide(); setUpgradeKind("barrack")')
  })

  it("只彈一次：顯示即標 shown，關卡即標 seen", () => {
    expect(screen).toContain('mogong.defeatGuide.v1", "shown"')
    expect(screen).toContain('mogong.defeatGuide.v1", "seen"')
  })
})

describe("WP-62E-2b 戰敗保護比例入冊", () => {
  it("結算頁顯示返還比例與折損", () => {
    expect(expedition).toContain('data-ui-id="settle_defeat_guard"')
    expect(expedition).toContain("Math.round(report.guardPct * 100)")
  })
})

describe("WP-62E-4 引導聚焦時鎖定點擊", () => {
  it("聚光燈外攔截，目標熱區與面板操作放行", () => {
    expect(screen).toContain('window.addEventListener("click", block, true)')
    expect(screen).toContain('window.addEventListener("pointerdown", block, true)')
    expect(screen).toContain('"game_start_"')
    expect(screen).toContain("ALLOW_PREFIX")
    expect(screen).toContain('data-zone-id="${id}"')
    // WP-66：提示分兩拍——未開面板時叫她點那棟；面板開着時叫她先按面板上的掣。
    expect(screen).toContain("先跟著青禾：點她指的那棟")
    expect(screen).toContain("先按住面板上的掣，別處先別動")
  })
})

describe("WP-62E-5 首戰引導不斷鏈", () => {
  it("按出征野村後城中保留小條，金標由狀態推導可存活重載", () => {
    expect(screen).toContain('localStorage.getItem(OUTBOUND_KEY) === "armed"')
    expect(screen).toContain('localStorage.setItem(OUTBOUND_KEY, "armed")')
    expect(screen).toContain('localStorage.setItem(OUTBOUND_KEY, "done")')
    expect(screen).toContain('const firstFightHint = outboundArmed && !yecunCleared')
    expect(screen).toContain('data-ui-id="modi_outbound_hint"')
    expect(screen).toContain('data-ui-id="outbound_hint_go"')
    expect(screen).toContain("野村糧道未通")
  })
})

describe("WP-62E-3 引導條支援多按鈕", () => {
  it("actions 參數可取代單一 CTA", () => {
    expect(bar).toContain("actions?: { id: string; label: string")
    expect(bar).toContain("actions.map((action) => (")
    expect(bar).toContain("footerNote")
  })
})
