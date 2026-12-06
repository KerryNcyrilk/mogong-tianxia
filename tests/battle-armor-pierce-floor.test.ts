import { describe, expect, it } from "vitest"
import { DAMAGE_K, boardDamage, calcDamage } from "../src/combat/damage.ts"
import type { UnitSnapshot } from "../src/combat/types.ts"

function unit(id: string, atk: number, def: number): UnitSnapshot {
  return { id, atk, def, spd: 50, range: 1, hp: 1, side: "attacker" }
}

function perUnit(atk: number, def: number, counter = 1): number {
  return ((atk * counter * DAMAGE_K) / (DAMAGE_K + def))
}

/**
 * 回歸（P0 平滑除法）：舊線性 `(ATK − DEF)` 在 DEF ≥ ATK 時歸零，
 * 高防兵種變成打不死；改為 atk × K/(K+def) 後，護甲只壓細傷害，永遠不會 0。
 */
describe("平滑除法減傷：高防兵種不再無敵、亦無 0 傷斷層", () => {
  it("真實數值：刀兵打鐵盾有可觀傷害，不再是每下 0／1", () => {
    // data/units.json：刀兵 atk 420、鐵盾 def 625、刀被盾克 ×0.8。
    const hit = boardDamage(unit("dao", 420, 260), { ...unit("tie-dun", 360, 625), side: "defender" }, { count: 400 })
    expect(hit).toBe(Math.max(1, Math.round(perUnit(420, 625, 0.8) * 400)))
    expect(hit).toBeGreaterThan(400)
  })

  it("刀兵打盾兵（def 480）有傷，且低於弓兵打盾（弓剋盾）", () => {
    const dao = boardDamage(unit("dao", 420, 260), { ...unit("dun", 240, 480), side: "defender" }, { count: 100 })
    const gong = boardDamage(unit("gong", 460, 180), { ...unit("dun", 240, 480), side: "defender" }, { count: 100 })
    expect(dao).toBeGreaterThan(0)
    expect(gong).toBeGreaterThan(dao)
  })

  it("極端護甲（def 2000）仍不會出 0 傷", () => {
    const hit = boardDamage(unit("dao", 100, 10), { ...unit("dun", 10, 2000), side: "defender" }, { count: 1 })
    expect(hit).toBeGreaterThan(0)
    expect(calcDamage(unit("dao", 100, 10), { ...unit("dun", 10, 2000), side: "defender" })).toBeGreaterThan(0)
  })

  it("攻擊力為 0 不會無中生有", () => {
    expect(boardDamage(unit("dao", 0, 260), { ...unit("dun", 240, 480), side: "defender" }, { count: 100 })).toBe(0)
    expect(calcDamage(unit("dao", 0, 260), { ...unit("dun", 240, 480), side: "defender" })).toBe(0)
  })

  it("人數只按一次線性縮放：1000 兵對 100 兵同目標，傷害剛好 10 倍", () => {
    const small = boardDamage(unit("dao", 420, 260), { ...unit("dun", 240, 480), side: "defender" }, { count: 100 })
    const large = boardDamage(unit("dao", 420, 260), { ...unit("dun", 240, 480), side: "defender" }, { count: 1000 })
    expect(large / small).toBeCloseTo(10, 0)
    expect(large).toBeLessThan(30_000)
  })
})
