import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { DRILL_PANEL_BOX, MARKET_PANEL_BOX, placeDesignBox } from "../src/ui/city/panelChrome.tsx"
import {
  MARKET_BASE_RATE,
  MARKET_KEYS,
  MARKET_MIN_AMOUNT,
  clampAmount,
  marketBriefOf,
  marketRumor,
  rateText,
  tradeCost,
  tradePrestige,
  tradeReceive,
} from "../src/config/market.ts"

const marketSource = readFileSync(new URL("../src/ui/city/MarketPanel.tsx", import.meta.url), "utf8")
const marketConfig = readFileSync(new URL("../src/config/market.ts", import.meta.url), "utf8")

describe("WP-33 市集：自訂兌換量", () => {
  it("只收正整數，空白與非數字歸零", () => {
    expect(clampAmount("", 5000)).toBe(0)
    expect(clampAmount("abc", 5000)).toBe(0)
    expect(clampAmount("12a34", 5000)).toBe(1234)
    expect(clampAmount("12.9", 5000)).toBe(129)
  })

  it("即時夾在持有量之內（上限保護）", () => {
    expect(clampAmount("99999", 51298)).toBe(51298)
    expect(clampAmount("5000", 300)).toBe(300)
    expect(clampAmount("0", 300)).toBe(0)
  })

  it("自訂量與快捷鈕都走同一上限：實得按向下取整", () => {
    const amount = clampAmount("777", 1000)
    expect(amount).toBe(777)
    expect(tradeReceive(amount, MARKET_BASE_RATE)).toBe(388)
    expect(tradeCost(388, MARKET_BASE_RATE)).toBe(776)
    expect(tradePrestige(amount)).toBe(2)
    expect(tradePrestige(5000)).toBe(6)
  })

  it("面板接 clampAmount，自訂框為文字輸入並標明上限", () => {
    expect(marketSource).toMatch(/clampAmount\(raw, holding\)/)
    expect(marketSource).toMatch(/market_custom/)
    expect(marketSource).toMatch(/inputMode="numeric"/)
    expect(marketSource).toMatch(/上限 \{fmt\(holding\)\}/)
  })
})

describe("WP-33 市集：版面與數量鈕", () => {
  it("快捷 100／500／1000／5000／全部 與對調鈕齊備", () => {
    expect(marketSource).toMatch(/const QUICK = \[100, 500, 1000, 5000\]/)
    expect(marketSource).toMatch(/market_quick_\$\{value\}/)
    expect(marketSource).toMatch(/market_quick_all/)
    expect(marketSource).toMatch(/全部/)
    expect(marketSource).toMatch(/market_swap/)
  })

  it("頂欄有市集牌匾、升級市集、關閉", () => {
    expect(marketSource).toMatch(/data-ui-id="market_plaque"/)
    expect(marketSource).toMatch(/市集/)
    expect(marketSource).toMatch(/woodFrameStyle/)
    expect(marketSource).toMatch(/升級市集/)
    expect(marketSource).toMatch(/market_close/)
    expect(marketSource).toMatch(/Lv\.\{level\}/)
  })

  it("左欄行情快報：改價倒數、傳聞條、五資源行情表", () => {
    expect(marketSource).toMatch(/market_next_tick/)
    expect(marketSource).toMatch(/距下次改價/)
    expect(marketSource).toMatch(/clockText/)
    expect(marketSource).toMatch(/market_rumor/)
    expect(marketSource).toMatch(/marketRumor\(/)
    expect(marketSource).toMatch(/MARKET_KEYS\.map/)
    expect(marketSource).toMatch(/rateText\(current\)/)
  })

  it("右欄兌換：付出／換／收到、深底金框預覽、全寬確認鈕", () => {
    expect(marketSource).toMatch(/market_from/)
    expect(marketSource).toMatch(/market_to/)
    expect(marketSource).toMatch(/market_preview/)
    expect(marketSource).toMatch(/持有 /)
    expect(marketSource).toMatch(/實得 /)
    expect(marketSource).toMatch(/聲望 \+/)
    expect(marketSource).toMatch(/market_confirm/)
    expect(marketSource).toMatch(/width: "100%"/)
  })

  it("底欄持倉單行顯示五資源", () => {
    expect(marketSource).toMatch(/market_holdings/)
    expect(marketSource).toMatch(/持倉：/)
    expect(marketSource).toMatch(/MARKET_LABEL\[key\]\} \$\{fmt\(resources\[key\] \?\? 0\)\}/)
    expect(MARKET_KEYS).toHaveLength(5)
  })
})

describe("WP-33 市集：全書面語", () => {
  it("傳聞句格式對齊規格", () => {
    const text = marketRumor({ id: "q_stone_3", resource: "stone", title: "殘垣取石", rate: 1.8 }, 1.8)
    expect(text).toBe("殘垣取石：石料今日價廉，1.80 換 1，宜趁低買入囤積。")
  })

  it("價高／價廉／照常三檔提示", () => {
    expect(marketBriefOf(MARKET_BASE_RATE * 1.5)).toEqual({ tone: "sell", label: "價高", note: "今日價高，宜趁高售出" })
    expect(marketBriefOf(MARKET_BASE_RATE * 0.6)).toEqual({ tone: "buy", label: "價廉", note: "今日價廉，宜買入囤積" })
    expect(marketBriefOf(MARKET_BASE_RATE).label).toBe("照常")
    expect(rateText(1.8)).toBe("1.80 : 1")
  })

  it("面板與配置零口語：偏平／偏貴／抵買／好抵／抵 不入境", () => {
    for (const banned of ["偏平", "偏貴", "抵買", "好抵", "平價"]) {
      expect(marketSource).not.toContain(banned)
    }
    for (const banned of ["偏平", "抵買", "好抵"]) {
      expect(marketConfig).not.toContain(banned)
    }
  })

  it("最少兌換量與鎖定提示齊備", () => {
    expect(MARKET_MIN_AMOUNT).toBe(10)
    expect(marketSource).toMatch(/MARKET_MIN_AMOUNT/)
    expect(marketSource).toMatch(/需官府 Lv\.2 解鎖市集/)
  })

  it("市集與點兵校場同鎖在 (336,16) 760×488，右緣 1096", () => {
    const market = placeDesignBox(MARKET_PANEL_BOX, 1, 1004, 560, false)
    const drill = placeDesignBox(DRILL_PANEL_BOX, 1, 1004, 560, false)
    expect(market).toEqual({ left: 336, top: 16, width: 760, height: 488 })
    expect(drill).toEqual(market)
    expect(market.left + market.width).toBe(1096)
    expect(market.top + market.height).toBe(504)
  })

  it("玩家可見處不寫折耗、基準匯率或測試刷新", () => {
    expect(marketSource).not.toContain("折耗")
    expect(marketSource).not.toContain("封頂 65%")
    expect(marketSource).not.toContain("基準 2:1")
    expect(marketSource).not.toContain("未上榜資源")
    expect(marketSource).not.toContain("立即刷新行情（測試）")
  })
})

describe("WP-33 市集：白名單與純淨度", () => {
  it("零 rgba／opacity（ui-check 硬規則）", () => {
    expect(marketSource).not.toMatch(/rgba\(/)
    expect(marketSource).not.toMatch(/opacity/)
  })

  it("零 console", () => {
    expect(marketSource).not.toMatch(/console\./)
  })

  it("冇引入紅線 JSON", () => {
    expect(marketSource).not.toMatch(/data\/(units|stages|generals|cityLayoutV3)\.json/)
    expect(marketConfig).not.toMatch(/data\/(units|stages|generals|cityLayoutV3)\.json/)
  })
})
