import { describe, expect, it } from "vitest"
import { MOVE_BY_TYPE } from "../src/combat/board.ts"
import {
  BEAST_CAP_LOCK,
  BLADE_VS_HALBERD_BONUS,
  CAVALRY_CHARGE_BONUS,
  CAVALRY_CHARGE_MIN_CELLS,
  HALBERD_VS_CAVALRY,
  SHIELD_RANGED_CUT,
  SHIELD_VS_CAVALRY_CHARGE_CUT,
  SHIELD_VS_POLEARM_CUT,
  UNIT_TRAIT_CARDS,
  atkTraitMultiplier,
  beastCap,
  ignoresCounter,
  noRetaliation,
  piercesDefense,
  takenTraitMultiplier,
} from "../src/combat/traits.ts"
import { SANDBOX_UNITS } from "../src/sandbox/scenario.ts"
import { BEAST_CAP } from "../src/balance/wp13.ts"
import catalog from "../data/units.json" with { type: "json" }

describe("WP-36B 七兵種移動力", () => {
  it("棋盤移動力：刀3／戟3／弓2／盾2／騎5／學2／獸4", () => {
    expect(MOVE_BY_TYPE).toEqual({ blade: 3, halberd: 3, bow: 2, shield: 2, cavalry: 5, scholar: 2, beast: 4 })
  })

  it("出戰沙盤與棋盤用同一組移動力", () => {
    expect(SANDBOX_UNITS.blade.move).toBe(3)
    expect(SANDBOX_UNITS.halberd.move).toBe(3)
    expect(SANDBOX_UNITS.bow.move).toBe(2)
    expect(SANDBOX_UNITS.shield.move).toBe(2)
    expect(SANDBOX_UNITS.cavalry.move).toBe(5)
    expect(SANDBOX_UNITS.scholar.move).toBe(2)
    expect(SANDBOX_UNITS.beast.move).toBe(4)
  })
})

describe("WP-36B 七兵種射程", () => {
  it("沙盤射程：刀1／戟2／弓4／盾1／騎1／學4／獸2", () => {
    expect(SANDBOX_UNITS.blade.range).toBe(1)
    expect(SANDBOX_UNITS.halberd.range).toBe(2)
    expect(SANDBOX_UNITS.bow.range).toBe(4)
    expect(SANDBOX_UNITS.shield.range).toBe(1)
    expect(SANDBOX_UNITS.cavalry.range).toBe(1)
    expect(SANDBOX_UNITS.scholar.range).toBe(4)
    expect(SANDBOX_UNITS.beast.range).toBe(2)
  })

  it("units.json 七基礎兵射程同源（弓 5、騎 1、學者 3）", () => {
    const byId = new Map(catalog.units.map((row) => [row.id, row.range]))
    expect(byId.get("dao")).toBe(1)
    expect(byId.get("ji")).toBe(2)
    expect(byId.get("gong")).toBe(5)
    expect(byId.get("dun")).toBe(1)
    expect(byId.get("qi")).toBe(1)
    expect(byId.get("xuezhe")).toBe(3)
  })
})

describe("WP-36B 兵種特性", () => {
  it("戟兵打騎兵額外 +50%（乘在既有克制之上）", () => {
    expect(HALBERD_VS_CAVALRY).toBe(0.5)
    expect(atkTraitMultiplier("halberd", "cavalry", 1)).toBeCloseTo(1 + HALBERD_VS_CAVALRY, 5)
    expect(atkTraitMultiplier("chang-ji", "zhong-qi", 1)).toBeCloseTo(1.5, 5)
    expect(atkTraitMultiplier("halberd", "blade", 1)).toBe(1)
  })

  it("刀兵破陣：對戟兵額外 +4%，疊在 1.25 克制之上", () => {
    expect(BLADE_VS_HALBERD_BONUS).toBe(0.04)
    expect(atkTraitMultiplier("blade", "halberd", 1)).toBeCloseTo(1 + BLADE_VS_HALBERD_BONUS, 5)
    expect(atkTraitMultiplier("dao", "ji", 1)).toBeCloseTo(1.04, 5)
    expect(atkTraitMultiplier("blade", "shield", 1)).toBe(1)
  })

  it("騎兵衝鋒：本回合移動 ≥2 格 +15%，未移動或只走 1 格無加成", () => {
    expect(CAVALRY_CHARGE_MIN_CELLS).toBe(2)
    expect(CAVALRY_CHARGE_BONUS).toBe(0.15)
    expect(atkTraitMultiplier("cavalry", "bow", 1, 0)).toBe(1)
    expect(atkTraitMultiplier("cavalry", "bow", 1, 1)).toBe(1)
    expect(atkTraitMultiplier("cavalry", "bow", 1, 2)).toBeCloseTo(1 + CAVALRY_CHARGE_BONUS, 5)
    expect(atkTraitMultiplier("cavalry", "bow", 1, 4)).toBeCloseTo(1 + CAVALRY_CHARGE_BONUS, 5)
  })

  it("盾兵遠程減 40%、長柄減 31%、抗騎兵衝鋒減 50%", () => {
    expect(SHIELD_RANGED_CUT).toBe(0.4)
    expect(SHIELD_VS_POLEARM_CUT).toBe(0.31)
    expect(SHIELD_VS_CAVALRY_CHARGE_CUT).toBe(0.5)
    expect(takenTraitMultiplier("shield", 3, 4)).toBeCloseTo(1 - SHIELD_RANGED_CUT, 5)
    expect(takenTraitMultiplier("shield", 3, 3)).toBeCloseTo(1 - SHIELD_RANGED_CUT, 5)
    expect(takenTraitMultiplier("shield", 2, 2)).toBeCloseTo(1 - SHIELD_VS_POLEARM_CUT, 5)
    expect(takenTraitMultiplier("shield", 1, 1)).toBe(1)
    expect(takenTraitMultiplier("blade", 3, 4)).toBe(1)
    // 騎兵衝鋒打盾：先 +15%，再抗衝鋒減半 → 1.15 × 0.5 = 0.575。
    expect(atkTraitMultiplier("cavalry", "shield", 1, 2)).toBeCloseTo((1 + CAVALRY_CHARGE_BONUS) * (1 - SHIELD_VS_CAVALRY_CHARGE_CUT), 5)
    expect(atkTraitMultiplier("cavalry", "bow", 1, 2)).toBeCloseTo(1 + CAVALRY_CHARGE_BONUS, 5)
    expect(atkTraitMultiplier("cavalry", "shield", 1, 1)).toBe(1)
  })

  it("學者普攻穿甲", () => {
    expect(piercesDefense("scholar")).toBe(true)
    expect(piercesDefense("xuezhe")).toBe(true)
    expect(piercesDefense("blade")).toBe(false)
  })

  it("戟兵隔格刺擊標記為不受反擊，貼身則會吃反擊", () => {
    expect(noRetaliation("halberd", 2)).toBe(true)
    expect(noRetaliation("halberd", 1)).toBe(false)
    expect(noRetaliation("blade", 2)).toBe(false)
  })

  it("神獸不受兵種克制，上限鎖 20", () => {
    expect(ignoresCounter("beast")).toBe(true)
    expect(ignoresCounter("blade")).toBe(false)
    expect(beastCap()).toBe(20)
    expect(BEAST_CAP_LOCK).toBe(BEAST_CAP)
  })

  it("特性卡七條齊全且移動／射程與表一致", () => {
    expect(UNIT_TRAIT_CARDS).toHaveLength(7)
    expect(UNIT_TRAIT_CARDS.map((row) => row.id)).toEqual(["blade", "halberd", "bow", "shield", "cavalry", "scholar", "beast"])
    const bow = UNIT_TRAIT_CARDS.find((row) => row.id === "bow")
    expect(bow?.range).toBe("4")
    expect(bow?.move).toBe("2")
  })
})
