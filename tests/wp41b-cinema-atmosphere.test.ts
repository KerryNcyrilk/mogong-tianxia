import { beforeEach, describe, expect, it } from "vitest"
import {
  CUTIN_SKILLS,
  CUTIN_TIMING,
  CUTIN_TOTAL_MS,
  cinemaEnabled,
  cutinFor,
  cutinPose,
} from "../src/vfx/cinema.ts"
import { CAMERA_PUNCH, CAMERA_TOTAL_MS, cameraPose } from "../src/vfx/camera.ts"
import {
  AMBIENT_COUNT,
  bannerWave,
  emberAt,
  smokeAt,
  terrainFx,
  warFrameAlpha,
} from "../src/vfx/atmosphere.ts"
import {
  DRUM_BEATS,
  DRUM_TIMING,
  DRUM_TOTAL_MS,
  VICTORY_TOTAL_MS,
  drumPose,
  lootBeamOf,
  victoryPose,
  victoryTitle,
} from "../src/vfx/ritual.ts"
import { resetVfxFlagsForTest, setVfxFlag } from "../src/config/vfxFlags.ts"

describe("WP-41B ① 水墨 Cut-in 時間軸", () => {
  it("總時長＝壓暗 600＋筆刷 260＋名 300＋停 420＋淡出 280", () => {
    expect(CUTIN_TIMING).toEqual({ dimMs: 600, sweepMs: 260, nameMs: 300, holdMs: 420, outMs: 280 })
    expect(CUTIN_TOTAL_MS).toBe(1860)
  })

  it("壓暗先到最深 0.62，筆刷與招式名按序展開", () => {
    expect(cutinPose(0).dim).toBe(0)
    expect(cutinPose(600).dim).toBeCloseTo(0.62)
    expect(cutinPose(300).sweep).toBe(-1)
    expect(cutinPose(730).sweep).toBeCloseTo(0.5)
    expect(cutinPose(730).name).toBe(0)
    expect(cutinPose(1160).name).toBeCloseTo(1)
  })

  it("停留段保持全亮，尾段淡出，逾時收掉", () => {
    expect(cutinPose(1400).name).toBe(1)
    expect(cutinPose(1400).fade).toBe(1)
    expect(cutinPose(1859).fade).toBeGreaterThan(0)
    expect(cutinPose(CUTIN_TOTAL_MS).active).toBe(false)
  })

  it("十名暗金專屬技都有切屏文案，普通技不切", () => {
    expect(Object.keys(CUTIN_SKILLS)).toHaveLength(10)
    expect(cutinFor("dg_shashen")?.name).toBe("殺神降臨")
    expect(cutinFor("dg_huoniu")?.name).toBe("火牛破陣")
    expect(cutinFor("sk_huogong")).toBeNull()
    expect(cutinFor(undefined)).toBeNull()
  })
})

describe("WP-41B ② 微運鏡", () => {
  it("推近至 1.05×、微傾 0.8°，再回 1.0×", () => {
    expect(CAMERA_PUNCH.scale).toBe(1.05)
    expect(CAMERA_PUNCH.tiltDeg).toBe(0.8)
    const peak = cameraPose(CAMERA_PUNCH.inMs + 20, 1)
    expect(peak.scale).toBeCloseTo(1.05)
    expect(peak.rotateDeg).toBeCloseTo(0.8)
    const end = cameraPose(CAMERA_TOTAL_MS, 1)
    expect(end.scale).toBe(1)
    expect(end.active).toBe(false)
  })

  it("2× 加速時整段時長減半", () => {
    const half = CAMERA_TOTAL_MS / 2
    expect(cameraPose(half - 1, 2).active).toBe(true)
    expect(cameraPose(half, 2).active).toBe(false)
    expect(cameraPose(half, 1).active).toBe(true)
  })
})

describe("WP-41B ② 沙場氛圍粒子", () => {
  it("火星確定性、透明度與半徑有界", () => {
    const a = emberAt(3, 1200, 600, 400)
    expect(a).toEqual(emberAt(3, 1200, 600, 400))
    expect(a.alpha).toBeGreaterThanOrEqual(0)
    expect(a.alpha).toBeLessThanOrEqual(0.6)
    expect(a.r).toBeGreaterThan(0)
    expect(a.y).toBeLessThanOrEqual(400)
  })

  it("烽煙比火星更大更淡，且數量克制", () => {
    const smoke = smokeAt(1, 3000, 600, 400)
    const ember = emberAt(1, 3000, 600, 400)
    expect(smoke.r).toBeGreaterThan(ember.r * 5)
    expect(smoke.alpha).toBeLessThan(0.2)
    expect(AMBIENT_COUNT.embers).toBeGreaterThan(AMBIENT_COUNT.smoke)
  })

  it("兩側軍旗反相擺動", () => {
    const left = bannerWave(1000, "attacker")
    const right = bannerWave(1000, "defender")
    expect(left.tipX).not.toBeCloseTo(right.tipX, 1)
    expect(Math.abs(left.angleDeg)).toBeLessThanOrEqual(7.001)
  })

  it("地形聯動：火油火舌、水澤波紋、密林落葉各有值，其餘為零", () => {
    expect(terrainFx("oil", 500, 0).b).toBeGreaterThan(0)
    expect(terrainFx("river", 500, 0).b).toBeGreaterThan(0)
    const leaf = terrainFx("forest", 500, 0).b
    expect(leaf).toBeGreaterThanOrEqual(0)
    expect(leaf).toBeLessThan(1)
    expect(terrainFx("highground", 500, 0)).toEqual({ a: 0, b: 0 })
  })

  it("殘血邊框：血越少越深，Boss 更早出現，上限 0.5", () => {
    expect(warFrameAlpha(1)).toBe(0)
    expect(warFrameAlpha(0.1)).toBeGreaterThan(warFrameAlpha(0.6))
    expect(warFrameAlpha(1, true)).toBeGreaterThan(0)
    expect(warFrameAlpha(0)).toBeLessThanOrEqual(0.5)
  })
})

describe("WP-41B ③ 開戰與勝敗儀式", () => {
  it("戰鼓三響後大印砸落，總時長一致", () => {
    expect(DRUM_BEATS).toBe(3)
    expect(DRUM_TOTAL_MS).toBe(
      DRUM_BEATS * DRUM_TIMING.beatMs + (DRUM_BEATS - 1) * DRUM_TIMING.gapMs + DRUM_TIMING.sealMs + DRUM_TIMING.holdMs + DRUM_TIMING.outMs,
    )
    expect(drumPose(0).beats).toBe(1)
    expect(drumPose(700).beats).toBe(3)
    expect(drumPose(700).seal).toBe(-1)
    expect(drumPose(1100).seal).toBeGreaterThan(0)
    expect(drumPose(DRUM_TOTAL_MS).active).toBe(false)
  })

  it("玉璽落下再淡出，全勝／撤退／敗退稱號", () => {
    expect(victoryPose(0).active).toBe(true)
    expect(victoryPose(150).drop).toBeGreaterThan(0.5)
    expect(victoryPose(VICTORY_TOTAL_MS).active).toBe(false)
    expect(victoryTitle("win")).toBe("大獲全勝")
    expect(victoryTitle("retreat")).toBe("全軍撤退")
    expect(victoryTitle("lose")).toBe("鎩羽而歸")
  })

  it("只有金／暗金掉落才開光柱，暗金優先", () => {
    expect(lootBeamOf(["white", "red"])).toBeNull()
    expect(lootBeamOf(["white", "gold"])).toBe("gold")
    expect(lootBeamOf(["gold", "darkgold"])).toBe("darkgold")
  })
})

describe("WP-41B battleCinemaVfx=false 靜默跳過", () => {
  beforeEach(() => resetVfxFlagsForTest())

  it("關閉後閘門 false，overlay 直接卸載（零 rAF）", () => {
    expect(cinemaEnabled()).toBe(true)
    setVfxFlag("battleCinemaVfx", false)
    expect(cinemaEnabled()).toBe(false)
    // 純函數仍可算，但 UI 不再消費，故不會繪製任何層。
    expect(cutinPose(700).active).toBe(true)
  })
})
