import { beforeEach, describe, expect, it } from "vitest"
import layout from "../data/cityLayoutV3.json"
import { V3_LAYOUT } from "../src/demo/cityV3.ts"
import { zonesWithCalibration, type CalSnapshotLike } from "../src/ui/city/v3ZonesWithCalibration.ts"
import { readCalibrator, resetCalibrator, setBadge, setPolygon } from "../src/dev/v2b/layoutCalibrator.ts"

/** 內存 localStorage，令 persist 唔會炸。 */
function fakeWindow() {
  const data = new Map<string, string>()
  ;(globalThis as unknown as { window: unknown }).window = {
    localStorage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    },
  }
}

describe("WP-12 校準多邊形接去主城", () => {
  beforeEach(() => {
    fakeWindow()
    resetCalibrator()
  })

  it("冇校準覆寫時同原檔一模一樣（15 區）", () => {
    const zones = zonesWithCalibration(V3_LAYOUT.zones, readCalibrator() as CalSnapshotLike)
    expect(zones.length).toBe(15)
    zones.forEach((zone, index) => {
      expect(zone.polygon).toEqual(layout.zones[index].polygon)
      expect(zone.badge).toEqual(layout.zones[index].badge)
    })
  })

  it("手繪換咗 forest 多邊形，主城讀到新版；舊位置唔再入 polygon", () => {
    const drawn: [number, number][] = [
      [120, 900],
      [420, 900],
      [420, 1180],
      [120, 1180],
    ]
    expect(setPolygon("forest", drawn)).toBe(true)
    const zones = zonesWithCalibration(V3_LAYOUT.zones, readCalibrator() as CalSnapshotLike)
    const forest = zones.find((zone) => zone.id === "forest")
    expect(forest?.polygon).toEqual(drawn)
    // 原本 badge 348,314 落唔落新矩形？唔落 → 名牌隨 polygon 見唔到係正常；但 polygon 一定唔再包舊位 (348,314)。
    const inside = (poly: [number, number][], x: number, y: number) => {
      let hit = false
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i]
        const [xj, yj] = poly[j]
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
      }
      return hit
    }
    expect(inside(forest ? (forest.polygon as [number, number][]) : [], 348, 314)).toBe(false)
    expect(inside(forest ? (forest.polygon as [number, number][]) : [], 270, 1040)).toBe(true)
  })

  it("名牌拖動跟住走；還原全部回預設", () => {
    fakeWindow()
    resetCalibrator()
    expect(setBadge("forest", 700, 1000)).toBe(true)
    let forest = zonesWithCalibration(V3_LAYOUT.zones, readCalibrator() as CalSnapshotLike).find((zone) => zone.id === "forest")
    expect(forest?.badge).toEqual([700, 1000])
    resetCalibrator()
    forest = zonesWithCalibration(V3_LAYOUT.zones, readCalibrator() as CalSnapshotLike).find((zone) => zone.id === "forest")
    expect(forest?.badge).toEqual([348, 314])
  })
})
