import { describe, expect, it } from "vitest"
import { applyCommand, createBoard, hasAttackTarget } from "../src/combat/board.ts"
import type { General, Squad } from "../src/combat/types.ts"

function sq(id: string, x: number, y: number, general: General | null): Squad {
  return {
    id,
    side: "attacker",
    type: "blade",
    atk: 120,
    def: 40,
    count: 100,
    hp: 1000,
    maxHp: 1000,
    hpPer: 10,
    range: 1,
    move: 2,
    x,
    y,
    seq: 1,
    general,
  }
}

function foe(id: string, x: number, y: number): Squad {
  return {
    id,
    side: "defender",
    type: "blade",
    atk: 100,
    def: 30,
    count: 100,
    hp: 1000,
    maxHp: 1000,
    hpPer: 10,
    range: 1,
    move: 2,
    x,
    y,
    seq: 2,
    general: null,
  }
}

const brawler: General = {
  id: "g_test",
  name: "測試猛將",
  atk: 60,
  def: 40,
  level: 20,
  spirit: 200,
  spiritMax: 200,
  skills: [
    { id: "sk_fenxun", name: "奮迅強擊", kind: "active", mp: 30, effect: "fenxun", range: 1, power: 1.6, cooldown: 2 },
    { id: "sk_tiebi", name: "鐵壁固守", kind: "active", mp: 25, effect: "tiebi", range: 0, power: 1, cooldown: 2 },
    { id: "sk_xianzhen", name: "陷陣衝鋒", kind: "active", mp: 45, effect: "xianzhen", range: 3, power: 1.3, cooldown: 3 },
  ],
}

describe("戰鬥：移動後普攻射程內冇敵人必須自動跳過攻擊階段（主將技能回歸）", () => {
  it("主將已解鎖鐵壁／陷陣，但普攻射程外 → hasAttackTarget 為 false", () => {
    const board = createBoard([sq("mo", 1, 1, brawler), foe("qin", 4, 1)])
    // 1..4 = 3 格：陷陣 skill.range 3 可及，但刀兵普攻射程只有 1。
    expect(hasAttackTarget(board, "mo")).toBe(false)
  })

  it("場上完全冇敵軍，主將有可施放鐵壁 → 仍判冇攻擊目標", () => {
    const board = createBoard([sq("mo", 1, 1, brawler)])
    expect(hasAttackTarget(board, "mo")).toBe(false)
  })

  it("移動後普攻射程外：接住 wait 可成功收尾，唔會卡在 ACT 相", () => {
    const start = createBoard([sq("mo", 0, 1, brawler), foe("qin", 7, 1)])
    const moved = applyCommand(start, { type: "move", unitId: "mo", to: { x: 2, y: 1 } })
    expect(moved.ok).toBe(true)
    expect(moved.state.pendingMove?.unitId).toBe("mo")
    expect(hasAttackTarget(moved.state, "mo")).toBe(false)
    const skipped = applyCommand(moved.state, { type: "wait", unitId: "mo" })
    expect(skipped.ok).toBe(true)
    expect(skipped.state.pendingMove ?? null).toBeNull()
    expect(skipped.state.log.some((entry) => entry.kind === "wait" && entry.unitId === "mo")).toBe(true)
  })

  it("貼到普攻射程 1 格內 → 仍有攻擊目標，唔會誤跳過", () => {
    const board = createBoard([sq("mo", 1, 1, brawler), foe("qin", 2, 1)])
    expect(hasAttackTarget(board, "mo")).toBe(true)
  })
})
