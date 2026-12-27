import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createRoster, setFormation } from "../src/general/engine.ts"
import { createState } from "../src/internal/engine.ts"
import { applyHpDamage, createBoard } from "../src/combat/board.ts"
import { STAGE_FILE, stageById } from "../src/demo/stages.ts"
import { SANDBOX_UNITS } from "../src/sandbox/scenario.ts"
import { buildSquads } from "../src/demo/squads.ts"
import { fieldTroopsOf, settleBattle, survivorsOf } from "../src/demo/settle.ts"
import { assignTroops, recallUnit } from "../src/general/camp.ts"
import type { RosterState } from "../src/general/types.ts"

/**
 * P0 全鏈路兵力守恆：出戰 → 戰損 → 結算寫回殘兵 → 再戰只可用殘兵 → 全滅禁再戰。
 * 核心紅線：任何一步都不得憑空複製或蒸發兵；再戰不得重用開戰前快照。
 */

function rosterWithOne(count = 480): RosterState {
  const base = createRoster(GENERAL_CONFIG, 1700000000000)
  const result = setFormation(base, GENERAL_CONFIG, 0, base.generals[0]!.id, "blade", count)
  if (!result.ok) throw new Error(result.reason)
  return result.state
}

function setup(roster: RosterState, stageId = "s_shankou") {
  const stage = stageById(stageId)!
  const internal = createState(INTERNAL_CONFIG, 1700000000000)
  const built = buildSquads(roster, GENERAL_CONFIG, stage, STAGE_FILE)
  if (!built.ok) throw new Error(built.reason)
  return { stage, internal, built, board: createBoard(built.squads) }
}

function armyTotal(state: RosterState): number {
  const pool = Object.values(state.troops).reduce((sum, value) => sum + Math.max(0, value ?? 0), 0)
  return pool + fieldTroopsOf(state)
}

describe("P0 兵力守恆全鏈路", () => {
  it("徵兵營 ↔ 點兵校場：補兵、撤兵前後兵營池＋在陣兵力總和嚴格守恆", () => {
    const base = createRoster(GENERAL_CONFIG, 1700000000000)
    const id = base.activeId!
    const start = { ...base, troops: { ...base.troops, blade: (base.troops.blade ?? 0) + 600 } }
    const total0 = armyTotal(start)

    const assigned = assignTroops(start, GENERAL_CONFIG, id, "blade", 300, 0)
    expect(assigned.ok).toBe(true)
    expect(armyTotal(assigned.state)).toBe(total0)
    expect(assigned.state.troops.blade).toBe((start.troops.blade ?? 0) - 300)

    // 同格改派更多兵：舊兵先回池，只扣增量。
    const topped = assignTroops(assigned.state, GENERAL_CONFIG, id, "blade", 400, 0)
    expect(topped.ok).toBe(true)
    expect(armyTotal(topped.state)).toBe(total0)
    expect(fieldTroopsOf(topped.state)).toBe(400)

    const recalled = recallUnit(topped.state, id, "blade")
    expect(recalled.ok).toBe(true)
    expect(armyTotal(recalled.state)).toBe(total0)
    expect(fieldTroopsOf(recalled.state)).toBe(0)
  })

  it("結算只寫回場上真實存活兵，勝利不再 100% 復活滿編", () => {
    const roster = rosterWithOne(480)
    const { stage, internal, built, board } = setup(roster)
    const attacker = board.units.find((unit) => unit.side === "attacker")!
    // 打掉四成血池：480 兵 → 剩 288 兵。
    const hpPer = SANDBOX_UNITS.blade.hpPer
    applyHpDamage(attacker, (480 - 288) * hpPer)
    expect(attacker.count).toBe(288)

    board.over = "attacker"
    const settled = settleBattle({
      board,
      roster,
      internal,
      config: GENERAL_CONFIG,
      internalConfig: INTERNAL_CONFIG,
      stage,
      file: STAGE_FILE,
      deployed: built.deployed,
    })

    expect(settled.report.outcome).toBe("win")
    expect(settled.report.returned).toBe(288)
    expect(settled.report.lost).toBe(192)
    const cell = settled.roster.formation[0]!
    expect(cell.count).toBe(288)
    expect(fieldTroopsOf(settled.roster)).toBe(288)
  })

  it("再戰沿用戰後殘兵而不再重置滿兵，第二場戰損繼續扣同一血池", () => {
    const roster = rosterWithOne(480)
    const first = setup(roster)
    const attacker = first.board.units.find((unit) => unit.side === "attacker")!
    const hpPer = SANDBOX_UNITS.blade.hpPer
    applyHpDamage(attacker, (480 - 240) * hpPer) // 剩 240 兵
    first.board.over = "attacker"
    const settled = settleBattle({
      board: first.board,
      roster,
      internal: first.internal,
      config: GENERAL_CONFIG,
      internalConfig: INTERNAL_CONFIG,
      stage: first.stage,
      file: STAGE_FILE,
      deployed: first.built.deployed,
    })
    expect(fieldTroopsOf(settled.roster)).toBe(240)

    // 「再戰」以結算後的 roster 重開：入場人數必須是 240，不是 480。
    const second = setup(settled.roster)
    const again = second.board.units.find((unit) => unit.side === "attacker")!
    expect(again.maxHp).toBe(240 * again.hpPer)
    expect(again.count).toBe(240)
    applyHpDamage(again, 120 * hpPer)
    expect(again.count).toBe(120)
    second.board.over = "attacker"
    const settled2 = settleBattle({
      board: second.board,
      roster: settled.roster,
      internal: settled.internal,
      config: GENERAL_CONFIG,
      internalConfig: INTERNAL_CONFIG,
      stage: second.stage,
      file: STAGE_FILE,
      deployed: second.built.deployed,
    })
    expect(settled2.report.returned).toBe(120)
    expect(fieldTroopsOf(settled2.roster)).toBe(120)
  })

  it("全軍覆沒：第二關戰敗保護保留 70%", () => {
    const roster = rosterWithOne(480)
    const { stage, internal, built, board } = setup(roster)
    const attacker = board.units.find((unit) => unit.side === "attacker")!
    applyHpDamage(attacker, attacker.hp)
    expect(attacker.hp).toBe(0)
    board.over = "defender"
    const settled = settleBattle({
      board,
      roster,
      internal,
      config: GENERAL_CONFIG,
      internalConfig: INTERNAL_CONFIG,
      stage,
      file: STAGE_FILE,
      deployed: built.deployed,
    })
    expect(settled.report.outcome).toBe("lose")
    expect(settled.report.returned).toBe(336)
    expect(settled.report.lost).toBe(144)
    expect(settled.report.guardPct).toBe(0.7)
    expect(fieldTroopsOf(settled.roster)).toBe(336)
  })

  it("全軍覆沒：第三關戰敗保護保留 50%", () => {
    const roster = rosterWithOne(480)
    const { stage, internal, built, board } = setup(roster, "s_qinying")
    const attacker = board.units.find((unit) => unit.side === "attacker")!
    applyHpDamage(attacker, attacker.hp)
    board.over = "defender"
    const settled = settleBattle({
      board,
      roster,
      internal,
      config: GENERAL_CONFIG,
      internalConfig: INTERNAL_CONFIG,
      stage,
      file: STAGE_FILE,
      deployed: built.deployed,
    })
    expect(settled.report.outcome).toBe("lose")
    expect(settled.report.returned).toBe(240)
    expect(settled.report.lost).toBe(240)
    expect(settled.report.guardPct).toBe(0.5)
  })

  it("已通關再敗：不再吃戰敗保護，按真實存活結算", () => {
    const roster = { ...rosterWithOne(480), clearedStages: ["s_shankou"] }
    const { stage, internal, built, board } = setup(roster)
    const attacker = board.units.find((unit) => unit.side === "attacker")!
    applyHpDamage(attacker, attacker.hp)
    board.over = "defender"
    const settled = settleBattle({
      board,
      roster,
      internal,
      config: GENERAL_CONFIG,
      internalConfig: INTERNAL_CONFIG,
      stage,
      file: STAGE_FILE,
      deployed: built.deployed,
    })
    expect(settled.report.returned).toBe(0)
    expect(settled.report.lost).toBe(480)
    expect(settled.report.guardPct).toBeUndefined()
  })

  it("撤退：第一關未通關首敗保護保留 100%", () => {
    const roster = rosterWithOne(480)
    const { stage, internal, built, board } = setup(roster)
    const attacker = board.units.find((unit) => unit.side === "attacker")!
    applyHpDamage(attacker, 3_000) // 剩 180 兵
    board.retreated = true
    const settled = settleBattle({
      board,
      roster,
      internal,
      config: GENERAL_CONFIG,
      internalConfig: INTERNAL_CONFIG,
      stage,
      file: STAGE_FILE,
      deployed: built.deployed,
    })
    expect(settled.report.outcome).toBe("retreat")
    expect(settled.report.returned).toBe(480)
    expect(fieldTroopsOf(settled.roster)).toBe(480)
  })

  it("UI 守門：0 兵時再戰按鈕禁用並提示回城補兵，父層接收戰後 roster", () => {
    const view = readFileSync("src/ui/expedition/ExpeditionView.tsx", "utf8")
    expect(view).toContain("fieldTroopsOf(settled.roster)")
    expect(view).toContain("canRetry")
    expect(view).toContain("disabled={!canRetry}")
    expect(view).toContain("麾下已無餘兵，請回城點兵補兵")
    expect(view).toContain("onRetry(settled.roster)")
    const city = readFileSync("src/ui/city/CityScreen.tsx", "utf8")
    expect(city).toContain("onRetry={(freshRoster) => {")
    expect(city).toContain("setRoster(freshRoster)")
    expect(city).toContain("saveRoster(freshRoster)")
  })

  it("survivorsOf 向上取整：殘血至少 1 兵，永不四捨五入吞兵", () => {
    const roster = rosterWithOne(480)
    const { built, board } = setup(roster)
    const attacker = board.units.find((unit) => unit.side === "attacker")!
    attacker.hp = 1
    expect(survivorsOf(attacker, built.deployed, attacker.hpPer)).toBe(1)
    expect(survivorsOf(attacker, built.deployed, attacker.hpPer)).toBeLessThanOrEqual(attacker.count)
  })
})
