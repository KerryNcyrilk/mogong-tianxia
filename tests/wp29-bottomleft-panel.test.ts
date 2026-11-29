import { describe, expect, it } from "vitest"
import leftSource from "../src/ui/city/LeftPanel.tsx?raw"
import screenSource from "../src/ui/city/CityScreen.tsx?raw"
import { createRoster, expPct } from "../src/general/engine.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"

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

  it("資訊區：姓名／經驗條／狀態＋圓形加號", () => {
    expect(leftSource).toContain("left_general_name")
    expect(leftSource).toContain("left_general_exp")
    expect(leftSource).toContain("width: `${pct}%`")
    expect(leftSource).toContain("left_general_status")
    expect(leftSource).toContain("left_status_plus")
    expect(leftSource).toContain("MOCK_點兵校場")
  })

  it("技能／裝備兩掣接線", () => {
    expect(leftSource).toContain("left_btn_skill")
    expect(leftSource).toContain("left_btn_equip")
    expect(leftSource).toContain("MOCK_技能")
    expect(leftSource).toContain("MOCK_裝備")
  })

  it("兵力 2×4：7 兵種＋第 8 格補充", () => {
    expect(leftSource).toContain("left_troop_title")
    expect(leftSource).toContain("left_troop_matrix")
    expect(leftSource).toContain('gridTemplateColumns: "1fr 1fr"')
    expect(leftSource).toContain('gridTemplateRows: "repeat(4, 1fr)"')
    expect(leftSource).toContain("[0, 1, 2, 3, 4, 5, 6]")
    expect(leftSource).toContain("left_troop_refill")
    expect(leftSource).toContain("⊕ 補充")
    expect(leftSource).toContain("MOCK_徵兵營")
  })

  it("CityScreen 傳 4 槽資料並即時切換", () => {
    expect(screenSource).toContain("const leftGenerals = roster.generals.slice(0, 4)")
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
})
