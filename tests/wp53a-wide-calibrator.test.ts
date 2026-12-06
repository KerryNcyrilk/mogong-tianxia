import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { V3_ART_SIZE, WIDE_WORLD, v3WideScreenFrame } from "../src/ui/city/rects.ts"
import { CALIBRATOR_STORE_KEY } from "../src/dev/v2b/layoutCalibrator.ts"

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8")

describe("WP-53A 擴圖熱區覆蓋 4096×2000 全景", () => {
  it("pano 方框與 CityScreen 的 v3_world_wide 同一算式（3060×1440 實測）", () => {
    const core = { x: 808, y: 104, w: 1969, h: 1136 }
    const wide = v3WideScreenFrame(core)
    const k = core.w / V3_ART_SIZE.w
    expect(wide.x).toBeCloseTo(core.x - WIDE_WORLD.margin * k, 5)
    expect(wide.y).toBeCloseTo(core.y - WIDE_WORLD.padTop * k, 5)
    expect(wide.w).toBeCloseTo(WIDE_WORLD.w * k, 5)
    expect(wide.h).toBeCloseTo(WIDE_WORLD.h * k, 5)
    // 核心框一定被 pano 完整覆蓋
    expect(wide.x).toBeLessThan(core.x)
    expect(wide.x + wide.w).toBeGreaterThan(core.x + core.w)
  })

  it("校準器畫布改用 4096×2000 世界座標，唔再被 2496×1440 截斷", () => {
    const view = src("src/ui/dev/v2b/CalibratorView.tsx")
    expect(view).toContain("v3WideScreenFrame")
    expect(view).toContain("viewBox={`0 0 ${WORLD.w} ${WORLD.h}`}")
    const cal = src("src/dev/v2b/layoutCalibrator.ts")
    expect(cal).toContain("CALIBRATOR_STORE_KEY")
  })

  it("手繪點位存同一儲存鍵，正式版（無 ?dev=1）與開發版共用", () => {
    expect(CALIBRATOR_STORE_KEY).toBe("mogong.calibrator.v1")
    // 世界層（正式版都跑）同樣讀校準器 store
    const layer = src("src/ui/city/V3WorldLayer.tsx")
    expect(layer).toContain("readCalibrator")
    expect(layer).toContain("subscribeCalibrator")
  })

  it("有「一鍵複製 JSON」方便貼回 repo 永久固化", () => {
    expect(src("src/ui/dev/v2b/CalibratorView.tsx")).toContain("一鍵複製 JSON")
  })

  it("礦山在世界層有高對比標示，且唔改 public/art", () => {
    const layer = src("src/ui/city/V3WorldLayer.tsx")
    expect(layer).toContain('data-ui-id="v3_mine_marker"')
    expect(layer).toContain('data-ui-id="v3_mine_glow"')
    expect(layer).toContain("礦山 · 可採")
  })
})
