import { describe, expect, it } from "vitest"
import {
  TECH_TREE,
  TECH_MAX_LEVEL,
  aggregateTech,
  applyTech,
  techByGroup,
  techCost,
  techLevelOf,
  techProgress,
  techSeconds,
} from "../src/config/techTree.ts"
import {
  FORGE_MAX,
  forgeChance,
  forgeCost,
  forgeOnce,
  forgeStatsFactor,
  rollTargeted,
} from "../src/config/forge.ts"

describe("WP-28A 書院科技樹", () => {
  it("12 項：內政 4／軍事 5／城防 3", () => {
    expect(TECH_TREE.length).toBe(12)
    expect(techByGroup("domestic").length).toBe(4)
    expect(techByGroup("military").length).toBe(5)
    expect(techByGroup("defence").length).toBe(3)
  })

  it("成本按 1.65 遞增、時間按 2 遞增", () => {
    const def = TECH_TREE[0]
    const l1 = techCost(def, 0)
    const l2 = techCost(def, 1)
    expect(l2.coin).toBe(Math.round(l1.coin * 1.65))
    expect(techSeconds(0)).toBe(180)
    expect(techSeconds(1)).toBe(360)
    expect(techSeconds(0, true)).toBe(18)
  })

  it("等級封頂 5，applyTech 不再加", () => {
    let tech: Record<string, number> = {}
    for (let i = 0; i < 7; i += 1) tech = applyTech(tech, "wall")
    expect(techLevelOf(tech, "wall")).toBe(TECH_MAX_LEVEL)
    expect(techProgress(tech).learned).toBe(1)
  })

  it("效果表只計已研等級", () => {
    expect(aggregateTech({}).farm).toBe(1)
    const t = aggregateTech({ irrigate: 5, supply: 4, wall: 5 })
    expect(t.farm).toBeCloseTo(1.3)
    expect(t.marchFactor).toBeCloseTo(0.68)
    expect(t.wallReduce).toBeCloseTo(0.1)
  })
})

describe("WP-28A 工坊強化與定向鍛造", () => {
  it("+1~+5 必成，+6 起 55% 遞減", () => {
    expect(forgeChance(4, 0)).toBe(1)
    expect(forgeChance(5, 0)).toBeCloseTo(0.55)
    expect(forgeChance(9, 0)).toBeCloseTo(0.22)
  })

  it("祝福滿 100 必成；祝福一半補 25 點百分點", () => {
    expect(forgeChance(9, 100)).toBe(1)
    expect(forgeChance(5, 50)).toBeCloseTo(0.55 + 0.25)
  })

  it("失敗不碎不降，祝福 +20；成功清零", () => {
    const fail = forgeOnce(7, 20, () => 0.99)
    expect(fail.ok).toBe(false)
    expect(fail.level).toBe(7)
    expect(fail.bless).toBe(40)
    const ok = forgeOnce(7, 20, () => 0.01)
    expect(ok.level).toBe(8)
    expect(ok.bless).toBe(0)
    expect(forgeOnce(FORGE_MAX, 0, () => 0).message).toContain("+10")
  })

  it("每級 +10% 六維，+10 為 2.0 倍", () => {
    expect(forgeStatsFactor(0)).toBe(1)
    expect(forgeStatsFactor(10)).toBe(2)
    expect(forgeStatsFactor(3)).toBeCloseTo(1.3)
  })

  it("成本隨目標級上升", () => {
    expect(forgeCost(0).shard).toBe(2)
    expect(forgeCost(9).shard).toBe(20)
  })

  it("暗金定向不重複已擁有款，池空回 null", () => {
    expect(rollTargeted("darkgold", ["E30", "E29"], new Set(["E30"]), () => 0)).toBe("E29")
    expect(rollTargeted("darkgold", ["E30"], new Set(["E30"]), () => 0)).toBeNull()
    expect(rollTargeted("red", ["E19"], new Set(["E19"]), () => 0)).toBe("E19")
  })
})
