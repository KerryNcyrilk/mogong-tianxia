import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { MARCH_FACTOR_FLOOR, marchSeconds } from "../src/config/worldMap.ts"
import { stableAura, STABLE_MARCH_CUT_CAP } from "../src/config/stable.ts"

/** WP-40A：馬廄行軍減時正式接上世界地圖行軍秒數。 */
describe("WP-40A 馬廄行軍減時接入 marchSeconds", () => {
  it("Lv.1 無減時；Lv.11 −20%；Lv.16 起封頂 30%", () => {
    expect(stableAura(1).marchCut).toBe(0)
    expect(stableAura(11).marchCut).toBeCloseTo(0.2)
    expect(stableAura(16).marchCut).toBeCloseTo(STABLE_MARCH_CUT_CAP)
    expect(stableAura(30).marchCut).toBeCloseTo(0.3)
  })

  it("科技與馬廄相乘：0.68 × (1−0.2) = 0.544", () => {
    const factor = 0.68 * (1 - stableAura(11).marchCut)
    expect(factor).toBeCloseTo(0.544)
    // d=6 → 72 × 0.544 = 39.168 → 39
    expect(marchSeconds(20, 26, factor)).toBe(39)
  })

  it("純馬廄：Lv.11 走 6 格 = 58 秒（72×0.8=57.6）", () => {
    expect(marchSeconds(20, 26, 1 - stableAura(11).marchCut)).toBe(58)
  })

  it("總減時硬下限 50%：再低也只按 0.5 算", () => {
    expect(MARCH_FACTOR_FLOOR).toBe(0.5)
    expect(marchSeconds(20, 26, 0.1)).toBe(36)
    expect(marchSeconds(20, 26, 0.5)).toBe(36)
  })

  it("舊行為不變：無加成時 6 格 72 秒、1 格保底 15 秒", () => {
    expect(marchSeconds(20, 26, 1)).toBe(72)
    expect(marchSeconds(20, 20, 1)).toBe(15)
    expect(marchSeconds(20, 26, 0.68)).toBe(49)
  })

  it("CityScreen 把馬廄減時乘進 supplyFactor", () => {
    const src = readFileSync(new URL("../src/ui/city/CityScreen.tsx", import.meta.url), "utf8")
    expect(src).toContain("stableAura")
    expect(src).toMatch(/supplyFactor=\{aggregateTech\(roster\.tech\)\.marchFactor \* \(1 - stableAura\(facilityLevel\(internal\.levels, "stable"\)\)\.marchCut\)\}/)
  })

  it("StablePanel 文案與實際同源（同一 stableAura）", () => {
    const src = readFileSync(new URL("../src/ui/city/StablePanel.tsx", import.meta.url), "utf8")
    expect(src).toContain("stableAura(")
    expect(src).toMatch(/marchCut/)
  })
})
