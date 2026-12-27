import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import screenSource from "../src/ui/city/CityScreen.tsx?raw"
import panelSource from "../src/ui/city/skins/parchment/SanguoMarketPanel.tsx?raw"
import {
  MARKET_KEYS,
  clampAmount,
  discountFactor,
  effectiveRate,
  tradePrestige,
  tradeReceive,
  type MarketQuote,
} from "../src/config/market.ts"
import { syncSeasonBoost } from "../src/config/seasons.ts"

const indexCss = readFileSync(new URL("../src/index.css", import.meta.url), "utf8")
const marketCss = readFileSync(new URL("../src/sanguoMarket.css", import.meta.url), "utf8")

describe("市集面板：三國寫實水墨宣紙卷（白日淡墨版）", () => {
  it("CityScreen 於 parchmentUpgradeUi 開啟時切換 SanguoMarketPanel，保留原版 MarketPanel 一鍵回退", () => {
    expect(screenSource).toContain('import { SanguoMarketPanel } from "./skins/parchment/SanguoMarketPanel.tsx"')
    expect(screenSource).toContain('<CityModal label="market" frame={{ left: leftW, bottom: barH }}')
    expect(screenSource).toContain("<SanguoMarketPanel")
    expect(screenSource).toContain("<MarketPanel")
    expect(indexCss).toContain('@import "./sanguoMarket.css";')
  })

  it("嚴格遵守 ui-check 紅線：組件原始碼零 rgba(、opacity、裸 hex、console.log 與硬寫 /art/ 路徑", () => {
    expect(panelSource).not.toContain("rgba(")
    expect(panelSource).not.toContain("opacity")
    expect(panelSource).not.toContain("console.log")
    expect(panelSource).not.toMatch(/#[0-9A-Fa-f]{3,8}/)
    expect(panelSource).not.toMatch(/["'`]\/art\//)
    expect(marketCss).not.toContain("/art/")
    expect(panelSource).not.toContain("HUD.modalFrame")
    expect(marketCss).toContain(".sg-mkt-panel")
    expect(marketCss).toContain("@media (max-width: 720px)")
    expect(marketCss).toContain("max-height: var(--mg-frame-max-h, calc(100vh - 48px))")
    expect(marketCss).toContain("overflow-x: hidden")
  })

  it("完整保留全部 data-ui-id、sanguo-ink 標記、1160 寬度上限與卡內關閉鈕（並移除測試刷新按鈕）", () => {
    expect(panelSource).toContain('data-skin="sanguo-ink"')
    expect(panelSource).toContain("const s = Math.min(scale, 1)")
    expect(panelSource).toContain('width: scale >= 1 ? "min(1160px, 94vw)" : Math.round(940 * s),')
    expect(panelSource).toContain('data-ui-id="market_modal_close"')
    for (const id of [
      "market_panel",
      "market_upgrade",
      "market_brief",
      "market_next_tick",
      "market_rumor",
      "market_table",
      "market_row_${key}",
      "market_trade",
      "market_from",
      "market_swap",
      "market_to",
      "market_quick_${value}",
      "market_quick_all",
      "market_custom",
      "market_preview",
      "market_confirm",
      "market_holdings",
    ]) {
      expect(panelSource).toContain(id)
    }
    expect(panelSource).toContain("const QUICK = [100, 500, 1000, 5000] as const")
    expect(panelSource).toContain('buildingArt("market")')
    expect(panelSource).toContain("./assets/sanguo-ink-scroll-light.webp")
    expect(panelSource).toContain("./assets/sanguo-brush-stroke.webp")
    expect(panelSource).not.toContain("market_refresh")
    expect(panelSource).not.toContain("立即刷新行情（測試）")
  })

  it("全數直連真實市集公式，無硬編碼效果圖假數字", () => {
    for (const sym of [
      "discountFactor",
      "effectiveRate",
      "tradeReceive",
      "tradePrestige",
      "clampAmount",
      "marketBriefOf",
      "marketRumor",
      "rotateQuotes",
      "nextQuoteAt",
      "capFor",
      "facilityLevel",
    ]) {
      expect(panelSource).toContain(sym)
    }
    for (const mockValue of ["12,500", "08:42", "584 石料", "701 石料", "277 石料"]) {
      expect(panelSource).not.toContain(mockValue)
    }

    const sampleQuotes: MarketQuote[] = [{ id: "q_stone_3", resource: "stone", title: "殘垣取石", rate: 1.8 }]
    expect(discountFactor(1)).toBe(1)
    expect(discountFactor(3)).toBe(0.95)
    expect(discountFactor(15)).toBe(0.65)
    expect(effectiveRate("stone", sampleQuotes, 3)).toBe(1.71)
    expect(tradeReceive(1000, 1.71)).toBe(584)
    expect(tradePrestige(1000)).toBe(3)
    expect(clampAmount("99999", 500)).toBe(500)
    expect(MARKET_KEYS).toEqual(["food", "wood", "iron", "stone", "coin"])

    syncSeasonBoost(true)
    try {
      const autumnRate = effectiveRate("stone", sampleQuotes, 3, "autumn", 1)
      expect(autumnRate).toBeCloseTo(1.71 / 1.2, 6)
      expect(tradeReceive(1000, autumnRate)).toBe(701)
      const eventRate = effectiveRate("stone", sampleQuotes, 3, null, 1.25)
      expect(eventRate).toBeCloseTo(1.71 / 1.25, 6)
    } finally {
      syncSeasonBoost(false)
    }
  })
})
