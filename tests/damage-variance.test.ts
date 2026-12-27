import { describe, expect, it } from "vitest"
import { applyCommand, createBoard, DAMAGE_VARIANCE, previewStrike } from "../src/combat/board.ts"
import type { Squad } from "../src/combat/types.ts"
import { SANDBOX_UNITS } from "../src/sandbox/scenario.ts"

function makeSquad(id: string, side: "attacker" | "defender", type: "blade" | "bow", x: number, y: number): Squad {
  const row = SANDBOX_UNITS[type]
  return { id, side, type, atk: row.atk, def: row.def, count: 50, hp: 50 * row.hpPer, maxHp: 50 * row.hpPer, hpPer: row.hpPer, range: row.range, move: row.move, x, y, seq: 1, general: null }
}

function board() {
  return createBoard([makeSquad("a", "attacker", "blade", 0, 0), makeSquad("d", "defender", "bow", 1, 0)])
}

describe("WP-Balance 普攻 ±15% 確定性浮動", () => {
  it("同一局面重跑傷害一致，且 previewStrike 同源", () => {
    expect(DAMAGE_VARIANCE).toBe(0.15)
    const preview = previewStrike(board(), "a", "d")
    const first = applyCommand(board(), { type: "attack", unitId: "a", targetId: "d" })
    const second = applyCommand(board(), { type: "attack", unitId: "a", targetId: "d" })
    expect(first.ok).toBe(true)
    expect(preview).not.toBeNull()
    expect(first.state.log.at(-1)?.damage).toBe(preview!.loss)
    expect(second.state.log.at(-1)?.damage).toBe(first.state.log.at(-1)?.damage)
  })
})
