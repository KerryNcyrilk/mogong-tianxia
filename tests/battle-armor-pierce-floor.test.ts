import { describe, expect, it } from "vitest"
import { ARMOR_PIERCE_FLOOR, boardDamage, calcDamage } from "../src/combat/damage.ts"
import type { UnitSnapshot } from "../src/combat/types.ts"

function unit(id: string, atk: number, def: number): UnitSnapshot {
  return { id, atk, def, spd: 50, range: 1, hp: 1, side: "attacker" }
}

/**
 * 回歸：DEF ≥ ATK 時舊公式 `(ATK − DEF)` 會歸零，被 clamp 成每下扣 1，
 * 高防兵種（盾兵／鐵盾／北門守軍）因此變成打不死。改為逐兵保留 30% 破甲。
 */
describe("破甲底線：高防兵種不再無敵", () => {
  it("真實數值：刀兵打鐵盾唔會再只扣 1", () => {
    // data/units.json：刀兵 atk 420、鐵盾 def 625、刀被盾克 ×0.8。
    const hit = boardDamage(unit("dao", 420, 260), { ...unit("tie-dun", 360, 625), side: "defender" }, { count: 400 })
    const perUnit = 420 * 0.8 * ARMOR_PIERCE_FLOOR
    expect(hit).toBe(Math.floor(perUnit * 400))
    expect(hit).toBeGreaterThan(400)
  })

  it("刀兵打盾兵（def 480）亦保留破甲傷害，且低於弓兵打盾", () => {
    const dao = boardDamage(unit("dao", 420, 260), { ...unit("dun", 240, 480), side: "defender" }, { count: 100 })
    const gong = boardDamage(unit("gong", 460, 180), { ...unit("dun", 240, 480), side: "defender" }, { count: 100 })
    expect(dao).toBeGreaterThan(0)
    expect(dao).toBeLessThan(gong)
  })

  it("攻方攻擊力為 0 時仍然 0，不會無中生有", () => {
    expect(boardDamage(unit("dao", 0, 260), { ...unit("dun", 240, 480), side: "defender" }, { count: 100 })).toBe(0)
    expect(calcDamage(unit("dao", 0, 260), { ...unit("dun", 240, 480), side: "defender" })).toBe(0)
  })

  it("破甲底線不會反超正常傷害：atk 遠高於 def 時照舊計差額", () => {
    const strong = boardDamage(unit("qi", 900, 300), { ...unit("gong", 460, 180), side: "defender" }, { count: 1 })
    expect(strong).toBe(720)
  })
})
