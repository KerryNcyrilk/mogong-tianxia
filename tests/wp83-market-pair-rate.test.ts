import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { effectiveRate, pairRate, tradeReceive, type MarketQuote } from "../src/config/market.ts"

const quotes: MarketQuote[] = [
  { id: "q_wood_5", resource: "wood", title: "連營紮寨", rate: 2.35 },
  { id: "q_food_1", resource: "food", title: "關中豐登", rate: 2.00 },
]

describe("WP-83 市集成對匯率（來源行情要計入）", () => {
  it("來源價高：木材 2.35 換糧食 2.00 → 1.70（賣出有特惠）", () => {
    expect(pairRate("wood", "food", quotes, 1)).toBe(1.7)
    expect(tradeReceive(500, pairRate("wood", "food", quotes, 1))).toBe(294)
  })

  it("對稱可逆：糧食換木材 → 2.35", () => {
    expect(pairRate("food", "wood", quotes, 1)).toBe(2.35)
  })

  it("無行情一律基準 2:1，同資源回 1", () => {
    expect(pairRate("coin", "iron", [], 1)).toBe(2)
    expect(pairRate("wood", "wood", quotes, 1)).toBe(1)
  })

  it("折耗與天時／奇遇優惠只套一次", () => {
    const lv15 = pairRate("wood", "food", quotes, 15)
    expect(lv15).toBe(1.11) // 1.70 × 0.65 × 100 取兩位 = 1.11
    const lv1 = pairRate("wood", "food", quotes, 1)
    expect(lv15).toBeLessThan(lv1)
    // 天時優惠要起神壇才生效；未生效時成對匯率與平日一致，不會被季節重複打折。
    expect(pairRate("wood", "food", quotes, 1, "autumn")).toBe(pairRate("wood", "food", quotes, 1))
    // 奇遇商路 +25%：整條成對匯率只除一次，不是來源、目標各除一次。
    const buff = pairRate("wood", "food", quotes, 1, null, 1.25)
    expect(buff).toBeCloseTo(1.7 / 1.25, 2)
    // 與單資源 effectiveRate 同一折扣口徑，不會重複打折。
    expect(pairRate("food", "food", quotes, 1)).toBe(1)
    expect(effectiveRate("food", quotes, 1)).toBe(2)
  })

  it("三個面板與結算都走成對匯率", () => {
    const market = readFileSync(new URL("../src/ui/city/MarketPanel.tsx", import.meta.url), "utf8")
    const sanguo = readFileSync(new URL("../src/ui/city/skins/parchment/SanguoMarketPanel.tsx", import.meta.url), "utf8")
    const city = readFileSync(new URL("../src/ui/city/CityScreen.tsx", import.meta.url), "utf8")
    expect(market).toContain("pairRate(from, to, quotes, level")
    expect(sanguo).toContain("pairRate(from, to, quotes, level")
    expect(city).toContain("pairRate(from, to, quotes, level")
    expect(sanguo).toContain('market_pair_note')
  })
})
