import { describe, expect, it } from "vitest"
import { activeUnitId, applyCommand, createBoard, frontlinePendingId, isFrontlineUnit } from "../src/combat/board.ts"
import type { Squad, UnitType } from "../src/combat/types.ts"

function sq(id: string, side: "attacker" | "defender", x: number, y: number, type: UnitType = "blade"): Squad {
  const ranged = type === "bow" || type === "scholar"
  return {
    id,
    side,
    type,
    atk: 11,
    def: 8,
    count: 120,
    hp: 1200,
    maxHp: 1200,
    hpPer: 10,
    range: ranged ? 2 : 1,
    move: 2,
    x,
    y,
    seq: x,
    general: null,
  }
}

describe("WP-61C 前排優先與出手後封行動", () => {
  it("前排（刀兵／盾兵）仍是前線，弓兵／學者／騎兵都算後排", () => {
    expect(isFrontlineUnit({ side: "attacker", type: "blade" })).toBe(true)
    expect(isFrontlineUnit({ side: "attacker", type: "shield" })).toBe(true)
    expect(isFrontlineUnit({ side: "attacker", type: "bow" })).toBe(false)
    expect(isFrontlineUnit({ side: "attacker", type: "scholar" })).toBe(false)
    expect(isFrontlineUnit({ side: "attacker", type: "cavalry" })).toBe(false)
    // 敵方同兵種不受前排規則約束
    expect(isFrontlineUnit({ side: "defender", type: "blade" })).toBe(false)
  })

  it("刀兵未行動時，弓兵移動被拒（frontline-first）", () => {
    const board = createBoard([
      sq("b1", "attacker", 2, 3, "blade"),
      sq("a1", "attacker", 1, 1, "bow"),
      sq("d1", "defender", 6, 2, "blade"),
    ])
    expect(frontlinePendingId(board)).toBe("b1")
    const blocked = applyCommand(board, { type: "move", unitId: "a1", to: { x: 2, y: 1 } })
    expect(blocked.ok).toBe(false)
    expect(blocked.reason).toBe("frontline-first")
  })

  it("前排待機後放行後排；前排全部出手即輪到後排", () => {
    let board = createBoard([
      sq("b1", "attacker", 2, 3, "blade"),
      sq("a1", "attacker", 1, 1, "bow"),
      sq("d1", "defender", 6, 2, "blade"),
    ])
    board = applyCommand(board, { type: "wait", unitId: "b1" }).state
    expect(board.acted).toContain("b1")
    expect(frontlinePendingId(board)).toBeNull()
    expect(activeUnitId(board)).toBe("a1")
    const moved = applyCommand(board, { type: "move", unitId: "a1", to: { x: 2, y: 1 } })
    expect(moved.ok).toBe(true)
  })

    it("前線與後排都在場時，預設焦點先給前排", () => {
    const board = createBoard([
      sq("a1", "attacker", 1, 1, "bow"),
      sq("b1", "attacker", 2, 3, "blade"),
      sq("d1", "defender", 6, 2, "blade"),
    ])
    expect(activeUnitId(board)).toBe("b1")
  })

  it("混亂的前排不再鎖後排（避免前排被定住時全隊卡死）", () => {
    const board = createBoard([
      sq("b1", "attacker", 2, 3, "blade"),
      sq("a1", "attacker", 1, 1, "bow"),
      sq("d1", "defender", 6, 2, "blade"),
    ])
    const conf = {
      ...board,
      units: board.units.map((unit) => (unit.id === "b1" ? { ...unit, confused: 2 } : unit)),
    }
    expect(frontlinePendingId(conf)).toBeNull()
    expect(applyCommand(conf, { type: "move", unitId: "a1", to: { x: 2, y: 1 } }).ok).toBe(true)
  })

  it("弓兵出手後不再可移動（出手即封行動，回歸 WP-53F 兩步制）", () => {
    let board = createBoard([
      sq("b1", "attacker", 2, 4, "blade"),
      sq("a1", "attacker", 3, 2, "bow"),
      sq("a2", "attacker", 1, 4, "scholar"),
      sq("d1", "defender", 4, 2, "blade"),
    ])
    board.units.find((unit) => unit.id === "a1")!.charged = true
    board = applyCommand(board, { type: "wait", unitId: "b1" }).state
    board = applyCommand(board, { type: "move", unitId: "a1", to: { x: 3, y: 2 } }).state
    const hit = applyCommand(board, { type: "attack", unitId: "a1", targetId: "d1" })
    expect(hit.ok).toBe(true)
    // a2 尚未行動，所以回合未結算，acted 仍保留 a1。
    expect(hit.state.acted).toContain("a1")
    const again = applyCommand(hit.state, { type: "move", unitId: "a1", to: { x: 2, y: 2 } })
    expect(again.ok).toBe(false)
    expect(again.reason).toBe("blocked")
  })

  it("敵方回合不受前排規則限制", () => {
    let board = createBoard([
      sq("b1", "attacker", 2, 3, "blade"),
      sq("a1", "attacker", 1, 1, "bow"),
      sq("d1", "defender", 6, 2, "blade"),
      sq("d2", "defender", 7, 1, "bow"),
    ])
    // 我方前排待機後仍留後排封鎖，但交棒到秦軍時守衛不應生效。
    board = applyCommand(board, { type: "wait", unitId: "b1" }).state
    board = applyCommand(board, { type: "wait", unitId: "a1" }).state
    expect(board.side).toBe("defender")
    expect(frontlinePendingId(board)).toBeNull()
    expect(applyCommand(board, { type: "move", unitId: "d2", to: { x: 7, y: 2 } }).ok).toBe(true)
  })
})
