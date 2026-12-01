import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { defendPower } from "../src/config/questsAndSiege.ts"
import { aggregateTech } from "../src/config/techTree.ts"
import { wallReduction } from "../src/config/economy.ts"

/** WP-40B：科技「墨守城垣」減傷正式接入北門烽火守城戰力。 */
describe("WP-40B 城牆科技接入守城結算", () => {
  it("城牆與科技同口徑相加：兵力×1.6＋牆×60 再乘 (1＋合計減傷)", () => {
    const base = 1000 * 1.6 + 4 * 60
    expect(defendPower(1000, 4, 0)).toBe(Math.round(base))
    expect(defendPower(1000, 4, 0.2)).toBe(Math.round(base * 1.2))
    expect(defendPower(1000, 4, 0.4)).toBe(Math.round(base * 1.4))
  })

  it("牆 Lv.4 = 10%、科技 5 級 = 10%，合計 20%", () => {
    const wall = wallReduction(4)
    const tech = aggregateTech({ wall: 5 }).wallReduce
    expect(wall).toBeCloseTo(0.1)
    expect(tech).toBeCloseTo(0.1)
    expect(defendPower(1000, 4, wall + tech)).toBe(Math.round((1600 + 240) * 1.2))
  })

  it("科技減傷受 TECH_MAX_LEVEL=5 級封頂 = 10%；未研為 0", () => {
    expect(aggregateTech({ wall: 3 }).wallReduce).toBeCloseTo(0.06)
    expect(aggregateTech({ wall: 5 }).wallReduce).toBeCloseTo(0.1)
    expect(aggregateTech({ wall: 10 }).wallReduce).toBeCloseTo(0.1)
    expect(aggregateTech({}).wallReduce).toBe(0)
  })

  it("CityScreen 兩處守城戰力都把科技減傷加進 wallReduce", () => {
    const src = readFileSync(new URL("../src/ui/city/CityScreen.tsx", import.meta.url), "utf8")
    const levelHit = src.match(/wallReduction\(level\) \+ aggregateTech\(rosterRef\.current\.tech\)\.wallReduce/g) ?? []
    const panelHit = src.match(/wallReduction\(facilityLevel\(internal\.levels, "gate_n"\)\) \+ aggregateTech\(roster\.tech\)\.wallReduce/g) ?? []
    expect(levelHit.length).toBe(1)
    expect(panelHit.length).toBe(1)
  })

  it("SectPanel 顯示的守城戰力與自動迎擊同一算式", () => {
    const src = readFileSync(new URL("../src/ui/city/CityScreen.tsx", import.meta.url), "utf8")
    expect(src).toContain('aggregateTech(rosterRef.current.tech).wallReduce')
    expect(src).toContain("aggregateTech(roster.tech).wallReduce")
  })
})
