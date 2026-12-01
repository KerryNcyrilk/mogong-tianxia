import { describe, expect, it } from "vitest"
import layout from "../data/cityLayoutV3.json"
import { cityFrame } from "../src/ui/city/rects.ts"
import { mapFrames } from "../src/dev/v2b/mapFrame.ts"
import { layoutV3Json, readCalibrator, setPolygon, setStyle } from "../src/dev/v2b/layoutCalibrator.ts"

/** WP-09：底圖拉大後 HUD 偏差、森林移位、手繪匯出。 */
describe("WP-09 HUD 貼邊", () => {
  it("橫向版按高度等比縮放，左欄與底欄貼滿 viewport", () => {
    for (const [vw, vh] of [
      [1920, 1080],
      [1440, 900],
      [1366, 768],
    ] as const) {
      const frame = cityFrame(vw, vh)
      expect(frame.compact).toBe(false)
      expect(Math.round(frame.leftW / frame.scale)).toBe(276)
      // WP-39A：底欄 160（720 基準）
      expect(Math.round(frame.barH / frame.scale)).toBe(160)
      expect(Math.round(720 * frame.scale)).toBe(vh)
      expect(Math.round(frame.barH + frame.mapH)).toBe(vh)
      expect(Math.round(frame.leftW + frame.mapW)).toBe(vw)
    }
  })

  it("1440×900 唔再因為取寬度而留 90px 底邊", () => {
    const frame = cityFrame(1440, 900)
    expect(frame.scale).toBeCloseTo(1.25, 5)
    expect(frame.leftW).toBe(345)
  })

  it("Debug 疊加層同主城用同一組 frame", () => {
    const frames = mapFrames(1920, 1080)
    const frame = cityFrame(1920, 1080)
    expect(frames.scale).toBe(frame.scale)
    expect(frames.leftW).toBe(frame.leftW)
    expect(frames.barH).toBe(frame.barH)
  })
})

describe("WP-09 森林熱區", () => {
  const forest = layout.zones.find((zone) => zone.id === "forest")!

  it("唔再浮喺頂部灰山／雲霧（y 由 20 起）", () => {
    const ys = forest.polygon.map((point) => point[1])
    expect(Math.min(...ys)).toBeGreaterThan(200)
  })

  it("名牌仍落在 polygon 內、十七區照舊", () => {
    const xs = forest.polygon.map((point) => point[0])
    expect(forest.badge[0]).toBeGreaterThan(Math.min(...xs))
    expect(forest.badge[0]).toBeLessThan(Math.max(...xs))
    expect(layout.zones).toHaveLength(17)
  })
})

describe("WP-09 手繪 Outline", () => {
  it("少於三點唔收", () => {
    expect(setPolygon("forest", [[10, 10], [20, 20]])).toBe(false)
  })

  it("寫入後整份 cityLayoutV3.json 帶新座標，可還原", () => {
    const points: [number, number][] = [
      [300, 300],
      [400, 300],
      [400, 380],
    ]
    expect(setPolygon("forest", points)).toBe(true)
    const file = JSON.parse(layoutV3Json())
    const zone = file.zones.find((item: { id: string }) => item.id === "forest")
    expect(zone.polygon).toHaveLength(3)
    expect(file.zones).toHaveLength(17)
    expect(readCalibrator().zones.find((item) => item.id === "forest")?.polygon[0]).toEqual([300, 300])
  })

  it("半透明度夾在 0–1", () => {
    setStyle("fillOpacity", 1.6)
    expect(readCalibrator().style.fillOpacity).toBe(1)
    setStyle("strokeOpacity", -0.2)
    expect(readCalibrator().style.strokeOpacity).toBe(0)
  })
})
