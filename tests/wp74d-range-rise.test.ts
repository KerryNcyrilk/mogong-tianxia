/**
 * WP-74d：範圍格「單格浮起」（逐格淡入＋鼓起，由部隊向外擴散）＋路徑去蛇行守衛。
 */
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import {
  RANGE_RISE,
  rangeCoreRing,
  rangeRing,
  rangeRise,
  rangeWaveCells,
} from "../src/ui/battle/rangeWave.ts"
import { straightPathD } from "../src/ui/battle/pathWave.ts"

const canvasSource = readFileSync(new URL("../src/ui/BattleCanvas.tsx", import.meta.url), "utf8")

describe("WP-74d 逐格出場：由部隊為中心一格格浮起", () => {
  it("未到延遲時仍在地面以下：alpha 0、縮到 0.86、下沉 10px", () => {
    const far = rangeRise(0, 3)
    expect(far.a).toBe(0)
    expect(far.s).toBeCloseTo(RANGE_RISE.startScale, 5)
    expect(far.y).toBeCloseTo(RANGE_RISE.startLiftY, 5)
  })

  it("越遠越遲起：第 3 格比第 1 格遲約兩格延遲", () => {
    // 第 3 格剛剛到延遲點時仍未起步，第 1 格已經浮起一大半。
    const t = RANGE_RISE.staggerMs * 3
    expect(rangeRise(t, 3).a).toBe(0)
    expect(rangeRise(t, 1).a).toBeGreaterThan(0.7)
  })

  it("浮滿後一定是 1／1／0，不會過衝", () => {
    const done = rangeRise(RANGE_RISE.staggerMs * 9 + RANGE_RISE.riseMs + 1, 9)
    expect(done.a).toBe(1)
    expect(done.s).toBe(1)
    expect(done.y).toBe(0)
  })

  it("攻擊格整段比移動格再遲 attackDelayMs", () => {
    const at = RANGE_RISE.attackDelayMs / 2
    expect(rangeRise(at, 0, false).a).toBeGreaterThan(0)
    expect(rangeRise(at, 0, true).a).toBe(0)
  })

  it("出場環與大環都單向收斂在 0–1", () => {
    for (const t of [0, 120, 480, 1200]) {
      const ring = rangeRing(t, 2)
      expect(ring).toBeGreaterThanOrEqual(0)
      expect(ring).toBeLessThanOrEqual(1)
      const core = rangeCoreRing(t)
      expect(core).toBeGreaterThanOrEqual(0)
      expect(core).toBeLessThanOrEqual(1)
    }
  })

  it("格距仍由部隊原點計，排序由近到遠", () => {
    const cells = rangeWaveCells(["2,2", "1,2", "4,2", "2,4"], { x: 2, y: 2 })
    expect(cells.map((cell) => cell.distance)).toEqual([0, 1, 2, 2])
  })
})

describe("WP-74d 畫布接線與路徑去蛇行", () => {
  it("每格用 rangeRise 控制 alpha／scale／y，並各自帶出場環", () => {
    expect(canvasSource).toContain("rangeRise(age, cell.distance, cell.attack)")
    expect(canvasSource).toContain("child.alpha = rise.a")
    expect(canvasSource).toContain("cell.ring")
    expect(canvasSource).toContain("rangeCoreRing(age)")
  })

  it("不再用整層統一大呼吸蓋住出場（幅度收至 0.03 以內）", () => {
    expect(canvasSource).toContain("0.93 + 0.03 * (0.5 + 0.5 * Math.sin(now / 470))")
  })

  it("路徑提示已改直線：畫布只調用 straightPathD，不再調 wavePathD", () => {
    expect(canvasSource).toContain("straightPathD(previewPath)")
    expect(canvasSource).not.toContain("wavePathD(previewPath")
  })

  it("直線路徑穿過所有格中心，且不需要振幅參數", () => {
    const d = straightPathD([
      { x: 2, y: 3 },
      { x: 3, y: 3 },
      { x: 3, y: 4 },
    ])
    expect(d.startsWith("M 2.500 3.500")).toBe(true)
    expect(d).toContain("L 3.500 3.500")
    expect(d).toContain("L 3.500 4.500")
  })
})
