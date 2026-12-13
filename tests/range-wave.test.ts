import { describe, expect, it } from "vitest"
import { RANGE_WAVE, rangeDrift, rangeLift, rangeWaveCells } from "../src/ui/battle/rangeWave.ts"

describe("WP-62A 範圍波紋節奏", () => {
  it("由部隊所在格向外擴散：距離越遠越遲起波", () => {
    const cells = rangeWaveCells(["4,4", "3,4", "6,4", "4,6"], { x: 4, y: 4 })
    expect(cells.map((c) => c.distance)).toEqual([0, 1, 2, 2])
    expect(cells[0].key).toBe("4,4")
  })

  it("浮起包絡單峰：起波前與落地後都為 0，中段最大", () => {
    const delay = 2 * RANGE_WAVE.staggerMs
    expect(rangeLift(0, 2)).toBe(0)
    expect(rangeLift(delay + 1, 2)).toBeLessThan(0.03)
    expect(rangeLift(delay + RANGE_WAVE.liftMs / 2, 2)).toBeGreaterThan(0.99)
    expect(rangeLift(delay + RANGE_WAVE.liftMs, 2)).toBe(0)
  })

  it("緩流只橫移、不會跳格：位移永遠落在 0–64 像素", () => {
    for (const t of [0, 1234, 98765]) {
      const d = rangeDrift(t, 17)
      expect(d).toBeGreaterThanOrEqual(0)
      expect(d).toBeLessThan(64)
    }
  })

  it("無觸發原點時全部同距離，仍可逐格給相位", () => {
    const cells = rangeWaveCells(["1,1", "2,3"], null)
    expect(cells.every((c) => c.distance === 0)).toBe(true)
    expect(new Set(cells.map((c) => c.phase)).size).toBe(2)
  })
})
