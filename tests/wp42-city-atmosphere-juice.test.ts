import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it } from "vitest"
import {
  AMBIENT_ANCHORS,
  CITY_AMBIENT,
  CITY_ART,
  chimneySmokeAt,
  cloudShadowAt,
  colorTempAt,
  containFrame,
  petalAt,
  pondRippleAt,
} from "../src/vfx/cityAtmosphere.ts"
import { JUICE_TIMING, barBounce, countUpAt, flyPoint, isSheenTier, resourceTargetId, sheenGradient } from "../src/vfx/juice.ts"
import { resetVfxFlagsForTest, setVfxFlag, vfxOn } from "../src/config/vfxFlags.ts"

describe("WP-42 ① 活城氛圍粒子（純數學）", () => {
  it("藝術板與錨點落在 0–1 內", () => {
    expect(CITY_ART).toEqual({ w: 2496, h: 1440 })
    for (const anchor of Object.values(AMBIENT_ANCHORS)) {
      expect(anchor.x).toBeGreaterThanOrEqual(0)
      expect(anchor.x).toBeLessThanOrEqual(1)
      expect(anchor.y).toBeGreaterThanOrEqual(0)
      expect(anchor.y).toBeLessThanOrEqual(1)
    }
  })

  it("雲影同 seed 同時間完全一致，並且由右向左緩移", () => {
    const a = cloudShadowAt(1, 5000, 800, 450)
    expect(a).toEqual(cloudShadowAt(1, 5000, 800, 450))
    const later = cloudShadowAt(1, 9000, 800, 450)
    expect(later.x).toBeLessThan(a.x)
    expect(a.alpha).toBeLessThan(0.1)
  })

  it("工坊煙囪煙：半徑 5–25px、透明度極淡、同輸入同結果", () => {
    for (const ms of [0, 800, 1600, 2400, 3200]) {
      const smoke = chimneySmokeAt(0, ms, 800, 450)
      expect(smoke.r).toBeGreaterThanOrEqual(5)
      expect(smoke.r).toBeLessThanOrEqual(25.001)
      expect(smoke.alpha).toBeGreaterThanOrEqual(0)
      expect(smoke.alpha).toBeLessThanOrEqual(0.14)
      expect(smoke).toEqual(chimneySmokeAt(0, ms, 800, 450))
    }
  })

  it("池塘波紋：半徑有上限、透明度不超過 0.2、確定性", () => {
    for (const ms of [0, 1200, 2400, 3600]) {
      const ripple = pondRippleAt(0, ms, 800, 450)
      expect(ripple.rx).toBeGreaterThan(0)
      expect(ripple.rx).toBeLessThanOrEqual(800 * 0.036 + 0.001)
      expect(ripple.alpha).toBeGreaterThanOrEqual(0)
      expect(ripple.alpha).toBeLessThanOrEqual(0.2)
      expect(ripple).toEqual(pondRippleAt(0, ms, 800, 450))
    }
  })

  it("花瓣：落在樹冠到地面之間、翻轉角遞增、透明度有界", () => {
    const start = petalAt(2, 0, 800, 450)
    const later = petalAt(2, 300, 800, 450)
    expect(later.y).toBeGreaterThan(start.y)
    expect(later.rot).toBeGreaterThan(start.rot)
    expect(start.y).toBeGreaterThan(450 * 0.18)
    expect(start.y).toBeLessThan(450 * 0.5)
    expect(start.alpha).toBeLessThanOrEqual(0.5)
    expect(CITY_AMBIENT.petals).toBeGreaterThan(CITY_AMBIENT.ripples)
  })

  it("早晚色溫四段：晨暖、午白、暮橙、夜藍", () => {
    expect(colorTempAt(7).phase).toBe("morning")
    expect(colorTempAt(12).phase).toBe("noon")
    expect(colorTempAt(17).phase).toBe("evening")
    expect(colorTempAt(22).phase).toBe("night")
    expect(colorTempAt(17).alpha).toBeGreaterThan(colorTempAt(12).alpha)
    expect(colorTempAt(-1).phase).toBe("night")
  })

  it("contain 框保持 2496:1440 比例並居中（1512×982 安全區）", () => {
    const frame = containFrame({ x: 0, y: 0, w: 1512, h: 840 })
    expect(frame.w / frame.h).toBeCloseTo(CITY_ART.w / CITY_ART.h, 3)
    expect(frame.x).toBeGreaterThanOrEqual(0)
    expect(frame.x * 2 + frame.w).toBeCloseTo(1512, 0)
  })

  it("粒子模組不用 Math.random（確定性可測）", () => {
    const source = readFileSync("src/vfx/cityAtmosphere.ts", "utf8")
    expect(source.includes("Math.random")).toBe(false)
  })
})

describe("WP-42 ② 飛金與數字滾動", () => {
  it("貝茲飛行：起終點準確、中段抬高", () => {
    const from = { x: 0, y: 0 }
    const to = { x: 200, y: 0 }
    expect(flyPoint(from, to, 0, 80)).toEqual(from)
    expect(flyPoint(from, to, 1, 80)).toEqual(to)
    expect(flyPoint(from, to, 0.5, 80).y).toBeLessThan(-30)
  })

  it("數字滾動單調、兩端精確", () => {
    expect(countUpAt(0, 1200, 0)).toBe(0)
    expect(countUpAt(0, 1200, 1)).toBe(1200)
    const mid = countUpAt(0, 1200, 0.5)
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(1200)
    expect(countUpAt(0, 1200, 0.5)).toBeGreaterThanOrEqual(countUpAt(0, 1200, 0.3))
  })

  it("欄目彈跳 1→1.07→1", () => {
    expect(barBounce(0)).toBeCloseTo(1)
    expect(barBounce(0.5)).toBeCloseTo(1.07)
    expect(barBounce(1)).toBeCloseTo(1)
  })

  it("時序常數：飛行 620ms、滾動 700ms、彈跳 320ms", () => {
    expect(JUICE_TIMING).toEqual({ flyMs: 620, countMs: 700, bounceMs: 320 })
  })

  it("只有金／暗金才加掃光，漸變含斜角與 rgba", () => {
    expect(isSheenTier("gold")).toBe(true)
    expect(isSheenTier("darkgold")).toBe(true)
    expect(isSheenTier("red")).toBe(false)
    expect(isSheenTier(null)).toBe(false)
    const gradient = sheenGradient(0.5, true)
    expect(gradient.startsWith("linear-gradient(115deg")).toBe(true)
    expect(gradient.includes("rgba(")).toBe(true)
  })

  it("資源目標 id 對應左上資源欄節點", () => {
    expect(resourceTargetId("coin")).toBe("res_coin")
    expect(resourceTargetId("food")).toBe("res_food")
  })
})

describe("WP-42 開關關閉即卸載（零 rAF 殘留）", () => {
  beforeEach(() => resetVfxFlagsForTest())

  it("cityAtmosphereVfx／uiJuiceVfx 關閉後閘門 false", () => {
    expect(vfxOn("cityAtmosphereVfx")).toBe(true)
    expect(vfxOn("uiJuiceVfx")).toBe(true)
    setVfxFlag("cityAtmosphereVfx", false)
    setVfxFlag("uiJuiceVfx", false)
    expect(vfxOn("cityAtmosphereVfx")).toBe(false)
    expect(vfxOn("uiJuiceVfx")).toBe(false)
  })

  it("氛圍層組件有卸載路徑：return null ＋ cancelAnimationFrame", () => {
    const source = readFileSync("src/vfx/CityAtmosphereCanvas.tsx", "utf8")
    expect(source.includes("if (!enabled) return null")).toBe(true)
    expect(source.includes("cancelAnimationFrame(raf)")).toBe(true)
    expect(source.includes("subscribeVfxFlags")).toBe(true)
  })

  it("飛金層卸載時清空隊列並還原欄目 transform", () => {
    const source = readFileSync("src/vfx/JuiceLayer.tsx", "utf8")
    expect(source.includes("flightsRef.current = []")).toBe(true)
    expect(source.includes('element.style.transform = ""')).toBe(true)
    expect(source.indexOf("if (!enabled) return null") >= 0).toBe(true)
  })
})
