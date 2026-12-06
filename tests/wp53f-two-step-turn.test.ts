import { describe, expect, it } from "vitest"
import { applyCommand, autoTurn, createBoard } from "../src/combat/board.ts"
import type { Squad } from "../src/combat/types.ts"

function sq(id: string, side: "attacker" | "defender", x: number, y: number, move = 2): Squad {
  return {
    id,
    side,
    type: "blade",
    atk: 11,
    def: 8,
    count: 120,
    hp: 1200,
    maxHp: 1200,
    hpPer: 10,
    range: 1,
    move,
    x,
    y,
    seq: x,
    general: null,
  }
}

describe("WP-53F 戰棋兩步制 MOVE→ACT", () => {
  it("移動不再結束行動：同一支部隊可接住攻擊", () => {
    let board = createBoard([sq("a1", "attacker", 1, 2), sq("d1", "defender", 4, 2)])
    const moved = applyCommand(board, { type: "move", unitId: "a1", to: { x: 3, y: 2 } })
    expect(moved.ok).toBe(true)
    board = moved.state
    expect(board.acted).not.toContain("a1")
    expect(board.pendingMove).toEqual({ unitId: "a1", x: 1, y: 2 })
    const hit = applyCommand(board, { type: "attack", unitId: "a1", targetId: "d1" })
    expect(hit.ok).toBe(true)
    // 我方最後一支出手後整邊結算，交棒秦軍；日誌要見到同一回合的移動＋攻擊。
    expect(hit.state.log.some((entry) => entry.kind === "attack" && entry.unitId === "a1")).toBe(true)
    expect(hit.state.pendingMove ?? null).toBeNull()
    expect(hit.state.units.find((unit) => unit.id === "d1")!.hp).toBeLessThan(1200)
  })

  it("原地開火：點自身格進入 ACT 相，之後可攻擊", () => {
    let board = createBoard([sq("a1", "attacker", 3, 2), sq("d1", "defender", 4, 2)])
    const stayed = applyCommand(board, { type: "move", unitId: "a1", to: { x: 3, y: 2 } })
    expect(stayed.ok).toBe(true)
    board = stayed.state
    expect(board.pendingMove).toEqual({ unitId: "a1", x: 3, y: 2 })
    expect(board.units.find((unit) => unit.id === "a1")!.x).toBe(3)
    expect(applyCommand(board, { type: "attack", unitId: "a1", targetId: "d1" }).ok).toBe(true)
  })

  it("一回合只可移動一次", () => {
    let board = createBoard([sq("a1", "attacker", 1, 2), sq("d1", "defender", 8, 1)])
    board = applyCommand(board, { type: "move", unitId: "a1", to: { x: 2, y: 2 } }).state
    const again = applyCommand(board, { type: "move", unitId: "a1", to: { x: 3, y: 2 } })
    expect(again.ok).toBe(false)
    expect(again.reason).toBe("blocked")
  })

  it("復原移動：回到原格並保留行動權", () => {
    let board = createBoard([sq("a1", "attacker", 1, 2), sq("d1", "defender", 8, 1)])
    board = applyCommand(board, { type: "move", unitId: "a1", to: { x: 3, y: 2 } }).state
    const undone = applyCommand(board, { type: "undoMove", unitId: "a1" })
    expect(undone.ok).toBe(true)
    const unit = undone.state.units.find((item) => item.id === "a1")!
    expect({ x: unit.x, y: unit.y }).toEqual({ x: 1, y: 2 })
    expect(undone.state.pendingMove ?? null).toBeNull()
    expect(undone.state.acted).not.toContain("a1")
    // 復原後可以再行一次
    expect(applyCommand(undone.state, { type: "move", unitId: "a1", to: { x: 2, y: 2 } }).ok).toBe(true)
  })

  it("移動後待機會收尾並清掉待辦", () => {
    let board = createBoard([sq("a1", "attacker", 1, 2), sq("d1", "defender", 8, 1)])
    board = applyCommand(board, { type: "move", unitId: "a1", to: { x: 2, y: 2 } }).state
    const waited = applyCommand(board, { type: "wait", unitId: "a1" })
    expect(waited.ok).toBe(true)
    // 我方唯一部隊待機後整邊結算，交棒秦軍（acted 清空），日誌要留下待機紀錄。
    expect(waited.state.log.some((entry) => entry.kind === "wait" && entry.unitId === "a1")).toBe(true)
    expect(waited.state.pendingMove ?? null).toBeNull()
  })

  it("未移動時復原指令不成立", () => {
    const board = createBoard([sq("a1", "attacker", 1, 2), sq("d1", "defender", 8, 1)])
    expect(applyCommand(board, { type: "undoMove", unitId: "a1" }).reason).toBe("blocked")
  })

  it("託管同一回合內先移動後攻擊", () => {
    const board = createBoard([sq("a1", "attacker", 1, 2, 3), sq("d1", "defender", 5, 2)])
    const { commands, state } = autoTurn(board)
    const mine = commands.filter((command): command is Extract<typeof command, { unitId: string }> => "unitId" in command && command.unitId === "a1")
    expect(mine[0]?.type).toBe("move")
    expect(mine.some((command) => command.type === "attack")).toBe(true)
    expect(state.log.some((entry) => entry.kind === "attack")).toBe(true)
  })
})
