import { describe, expect, it } from "vitest"
import { applyCommand, autoCommands, createBoard, needsCharge, type BoardState } from "../src/combat/board.ts"
import type { Squad, UnitType } from "../src/combat/types.ts"
import { SANDBOX_UNITS } from "../src/sandbox/scenario.ts"

function squad(id: string, side: "attacker" | "defender", type: UnitType, x: number, y: number, count = 20): Squad {
  const row = SANDBOX_UNITS[type]
  return { id, side, type, atk: row.atk, def: row.def, count, hp: count * row.hpPer, maxHp: count * row.hpPer, hpPer: row.hpPer, range: row.range, move: row.move, x, y, seq: 1, general: null }
}

describe("弓兵拉弓／學者詠唱", () => {
  it("弓兵未拉弓不可普攻，要先 charge；完成後下一回合可射擊，且準備狀態保持", () => {
    let board: BoardState = createBoard([squad("b1", "attacker", "bow", 0, 0), squad("e1", "defender", "blade", 3, 0)])
    expect(needsCharge("bow")).toBe(true)
    expect(applyCommand(board, { type: "attack", unitId: "b1", targetId: "e1" }).reason).toBe("not-charged")

    const prepared = applyCommand(board, { type: "charge", unitId: "b1" })
    expect(prepared.ok).toBe(true)
    board = prepared.state
    expect(board.units.find((unit) => unit.id === "b1")?.charged).toBe(true)
    expect(board.log.at(-1)?.kind).toBe("charge")
    expect(board.log.at(-1)?.chargeType).toBe("bow")
    expect(board.side).toBe("defender")

    const back = applyCommand(board, { type: "wait", unitId: "e1" }).state
    expect(back.side).toBe("attacker")
    expect(back.turn).toBe(2)
    const shot = applyCommand(back, { type: "attack", unitId: "b1", targetId: "e1" })
    expect(shot.ok).toBe(true)
    expect(shot.state.units.find((unit) => unit.id === "b1")?.charged).toBe(true)
    expect(shot.state.units.find((unit) => unit.id === "e1")!.hp).toBeLessThan(shot.state.units.find((unit) => unit.id === "e1")!.maxHp)
  })

  it("準備狀態會保持：射擊後再過一回合可直接攻擊，不用重新拉弓", () => {
    let board: BoardState = createBoard([squad("b1", "attacker", "bow", 0, 0), squad("e1", "defender", "blade", 3, 0, 99)])
    board = applyCommand(board, { type: "charge", unitId: "b1" }).state
    board = applyCommand(board, { type: "wait", unitId: "e1" }).state
    const first = applyCommand(board, { type: "attack", unitId: "b1", targetId: "e1" })
    expect(first.ok).toBe(true)
    expect(first.state.units.find((unit) => unit.id === "b1")?.charged).toBe(true)
    board = applyCommand(first.state, { type: "wait", unitId: "e1" }).state
    const second = applyCommand(board, { type: "attack", unitId: "b1", targetId: "e1" })
    expect(second.ok).toBe(true)
    expect(second.state.units.find((unit) => unit.id === "b1")?.charged).toBe(true)
  })

  it("移動後同回合可以拉弓／詠唱，下一回合再攻擊", () => {
    const board = createBoard([squad("b1", "attacker", "bow", 0, 0), squad("e1", "defender", "blade", 5, 0)])
    const moved = applyCommand(board, { type: "move", unitId: "b1", to: { x: 1, y: 0 } })
    expect(moved.ok).toBe(true)
    expect(moved.state.pendingMove?.unitId).toBe("b1")
    const prepared = applyCommand(moved.state, { type: "charge", unitId: "b1" })
    expect(prepared.ok).toBe(true)
    expect(prepared.state.units.find((unit) => unit.id === "b1")?.charged).toBe(true)
    expect(prepared.state.pendingMove).toBeNull()
    const back = applyCommand(prepared.state, { type: "wait", unitId: "e1" }).state
    expect(back.side).toBe("attacker")
    const shot = applyCommand(back, { type: "attack", unitId: "b1", targetId: "e1" })
    expect(shot.ok).toBe(true)
  })

  it("學者要用詠唱；非弓兵／學者不可 charge", () => {
    const board = createBoard([squad("s1", "attacker", "scholar", 0, 0), squad("e1", "defender", "blade", 3, 0)])
    const charged = applyCommand(board, { type: "charge", unitId: "s1" })
    expect(charged.ok).toBe(true)
    expect(charged.state.log.at(-1)?.chargeType).toBe("scholar")

    const melee = createBoard([squad("d1", "attacker", "blade", 0, 0), squad("e1", "defender", "blade", 3, 0)])
    expect(applyCommand(melee, { type: "charge", unitId: "d1" }).ok).toBe(false)
  })

  it("託管：未準備先 charge，已準備即 attack", () => {
    const board = createBoard([squad("b1", "attacker", "bow", 0, 0), squad("e1", "defender", "blade", 3, 0)])
    expect(autoCommands(board)[0]?.type).toBe("charge")
    board.units.find((unit) => unit.id === "b1")!.charged = true
    expect(autoCommands(board)[0]?.type).toBe("attack")
  })
})
