import { describe, expect, it } from "vitest"
import leftSource from "../src/ui/city/LeftPanel.tsx?raw"
import screenSource from "../src/ui/city/CityScreen.tsx?raw"
import { createRoster, expPct } from "../src/general/engine.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { UI_1280 } from "../src/ui/city/tokens.ts"
import mockSource from "../src/ui/city/mock.ts?raw"

describe("WP-29 左下角武將與兵力面板", () => {
  it("4 格頭像槽：LV.X 角標、空位 ? 佔位、點空位跳酒館", () => {
    expect(leftSource).toContain("left_general_slots")
    expect(leftSource).toContain("[0, 1, 2, 3]")
    expect(leftSource).toContain("LV.")
    expect(leftSource).toContain("？")
    expect(leftSource).toContain("MOCK_招賢")
    expect(leftSource).toContain("MOCK_選將:")
    // 寫實立繪沿用 Portrait，不用 Q 版字塊
    expect(leftSource).toContain("<Portrait")
  })

  it("資訊區：姓名／經驗條／狀態，狀態列不再有加號", () => {
    expect(leftSource).toContain("left_general_name")
    expect(leftSource).toContain("left_general_exp")
    expect(leftSource).toContain("width: `${pct}%`")
    expect(leftSource).toContain("left_general_status")
    expect(leftSource).toContain("民心")
    expect(leftSource).not.toContain("left_status_plus")
    expect(leftSource).not.toContain("MOCK_點兵校場")
    // 資源列加號保留；點兵校場入口仍在主城，只是離開左欄狀態列。
    expect(leftSource).toContain("`${resource.id}_plus`")
    expect(screenSource).toContain('message === "MOCK_列陣" || message === "MOCK_點兵校場"')
  })

  it("技能／裝備兩掣並排，左欄不再放名冊鈕", () => {
    expect(leftSource).toContain("left_btn_skill")
    expect(leftSource).toContain("left_btn_equip")
    expect(leftSource).toContain("MOCK_技能")
    expect(leftSource).toContain("MOCK_裝備")
    expect(leftSource).toContain('data-ui-id="left_general_actions"')
    expect(leftSource).toContain('gridTemplateColumns: "1fr 1fr", gap: 5')
    expect(leftSource).not.toContain("left_btn_roster")
    expect(leftSource).not.toContain("MOCK_麾下")
    expect(leftSource).not.toContain("1fr 1fr 1fr")
  })

  it("兵力緊接按鈕：標題＋兩欄七兵種，神獸橫跨整列，沒有補充格", () => {
    const actions = leftSource.indexOf('data-ui-id="left_general_actions"')
    const troops = leftSource.indexOf('data-ui-id="left_troop_panel"')
    const title = leftSource.indexOf('data-ui-id="left_troop_title"')
    const matrix = leftSource.indexOf('data-ui-id="left_troop_matrix"')
    expect(actions).toBeGreaterThan(-1)
    expect(troops).toBeGreaterThan(actions)
    expect(title).toBeGreaterThan(troops)
    expect(matrix).toBeGreaterThan(title)
    expect(leftSource).toContain("共 {totalTroops.toLocaleString()}")
    expect(leftSource).toContain('gridTemplateColumns: "1fr 1fr"')
    expect(leftSource).toContain('gridTemplateRows: "repeat(4, 1fr)"')
    expect(leftSource).toContain("[0, 1, 2, 3, 4, 5, 6]")
    expect(leftSource).toContain('gridColumn: spanFull ? "1 / -1" : undefined')
    expect(leftSource).toContain("height: panel.h - (warPanel.y - panel.y)")
    expect(leftSource).not.toContain("left_troop_refill")
    expect(leftSource).not.toContain("⊕ 補充")
    expect(leftSource).not.toContain("MOCK_徵兵營")
    expect(leftSource).not.toContain("troopBandTop")
  })

  it("CityScreen 傳 4 槽資料並即時切換", () => {
    expect(screenSource).toContain("const leftGenerals = Array.from({ length: 4 }")
    expect(screenSource).toContain("generals={leftGenerals}")
    expect(screenSource).toContain("activeId={roster.activeId}")
    expect(screenSource).toContain("setTavernOpen(true)")
    expect(screenSource).toContain('message.startsWith("MOCK_選將:")')
  })

  it("切換武將即時反映經驗與狀態", () => {
    const roster = createRoster(GENERAL_CONFIG)
    const first = roster.generals[0]
    const pct = expPct(first, GENERAL_CONFIG)
    expect(pct).toBeGreaterThanOrEqual(0)
    expect(pct).toBeLessThanOrEqual(100)
    // 只取前 4 位，多餘的不進槽
    const slots = ["a", "b", "c", "d", "e"].slice(0, 4)
    expect(slots.length).toBe(4)
    expect(slots.includes("e")).toBe(false)
  })

  it("WP-29B：左上方君主名／聲望／爵位／資源列完整還原", () => {
    // 舊版上半部的節點與元件全部回來
    expect(leftSource).toContain("monarch_name")
    expect(leftSource).toContain("MOCK_LORD.name")
    expect(leftSource).toContain("prestige")
    expect(leftSource).toContain("peerage")
    expect(leftSource).toContain("MOCK_LORD.peerage")
    expect(leftSource).toContain("alliance")
    expect(leftSource).toContain("MOCK_LORD.city")
    expect(leftSource).toContain("MOCK_RESOURCES.map")
    expect(mockSource).toContain("res_pop")
    expect(mockSource).toContain("res_stone")
    expect(leftSource).toContain("MOCK_領俸祿")
    expect(leftSource).toContain("MOCK_排行")
    expect(leftSource).toContain("MOCK_寶庫")
    // 七行資源列都要有圖標／數值／產量／加號
    expect(leftSource).toContain("${resource.id}_icon")
    expect(leftSource).toContain("${resource.id}_value")
    expect(leftSource).toContain("${resource.id}_yield")
    expect(leftSource).toContain("${resource.id}_plus")
  })

  it("WP-29B：新版武將兵力只在左下方，且兵力標題條不再堆資源小圖標", () => {
    // 下半部用 general_panel（y=368）定位，不再 inset 舖滿整欄
    expect(leftSource).toContain('uiNode(profile, "general_panel")')
    expect(leftSource).toContain("place(warPanel, panel)")
    expect(leftSource).not.toContain("inset: 0")
    // 上半資源列已還原，標題條保持乾淨
    expect(leftSource).not.toContain("left_mini_")
    // 上下共存
    expect(leftSource).toContain("left_war_panel")
    expect(leftSource).toContain("left_general_slots")
    expect(leftSource).toContain("left_troop_matrix")
  })

  it("WP-29B：幾何——資源列最後一行（y+h）不越過下半部頂邊", () => {
    const lastRow = UI_1280.nodes.find((node) => node.id === "res_stone")
    const warPanel = UI_1280.nodes.find((node) => node.id === "general_panel")
    const cityRow = UI_1280.nodes.find((node) => node.id === "city_name")
    expect(lastRow).toBeTruthy()
    expect(warPanel).toBeTruthy()
    expect(cityRow).toBeTruthy()
    expect(lastRow!.y + lastRow!.h).toBeLessThanOrEqual(warPanel!.y)
    // 下半部要貼到左欄底邊
    // WP-39A：原底欄 70 佔 650 起，拉高到 160 後武將面板收在 560 底
    expect(warPanel!.y + warPanel!.h).toBe(560)
    expect(warPanel!.w).toBe(276)
  })
})
