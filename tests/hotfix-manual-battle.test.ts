import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, test } from "vitest"
import { activeUnitId, applyCommand, autoCommands, createBoard, settleSides } from "../src/combat/board.ts"
import { createScenario } from "../src/sandbox/scenario.ts"

const VIEW = readFileSync(join(process.cwd(), "src/ui/BattleView.tsx"), "utf8")
const CANVAS = readFileSync(join(process.cwd(), "src/ui/BattleCanvas.tsx"), "utf8")

/** 把墨方部隊全部「待機」，重現舊版卡死前的狀態：side 已交到 defender。 */
function handOverToFoe() {
  let state = createBoard(createScenario())
  for (let guard = 0; guard < 24; guard += 1) {
    if (state.over || state.side !== "attacker") break
    const id = activeUnitId(state)
    if (!id) break
    const result = applyCommand(state, { type: "wait", unitId: id })
    if (!result.ok) break
    state = result.state
  }
  return state
}

/** 模擬修復後的 UI effect：逐手替秦軍出手，直到交回墨方或戰畢。 */
function drainFoeTurn(state: ReturnType<typeof handOverToFoe>) {
  let current = state
  for (let guard = 0; guard < 64; guard += 1) {
    if (current.over || current.side !== "defender") break
    const command = autoCommands(current)[0]
    if (!command) {
      current = settleSides(current)
      break
    }
    const result = applyCommand(current, command)
    current = result.ok ? result.state : settleSides(current)
  }
  return current
}

describe("HOTFIX-MANUAL-FOE／CLICK：手動戰鬥唔識郁", () => {
  test("舊版卡死前提：墨方全動完後 side 變 defender，而秦方冇人代打", () => {
    const state = handOverToFoe()
    expect(state.side).toBe("defender")
    // 此時玩家點自己的部隊只會得到 not-your-turn —— 就是「點咩都唔郁」。
    const ally = state.units.find((unit) => unit.side === "attacker" && unit.hp > 0)
    if (!ally) throw new Error("場景缺我方部隊")
    const blocked = applyCommand(state, { type: "wait", unitId: ally.id })
    expect(blocked.ok).toBe(false)
    expect(blocked.reason).toBe("not-your-turn")
  })

  test("逐手代打秦軍後會交回墨方，回合 +1", () => {
    const handed = handOverToFoe()
    const after = drainFoeTurn(handed)
    if (!after.over) {
      expect(after.side).toBe("attacker")
      expect(after.turn).toBe(handed.turn + 1)
      expect(after.acted).toHaveLength(0)
    }
    // 交回後玩家再落手一定成立（不再卡死）
    const ally = after.units.find((unit) => unit.side === "attacker" && unit.hp > 0)
    if (ally && !after.over) {
      expect(after.side).toBe("attacker")
      expect(activeUnitId(after)).not.toBeNull()
    }
  })

  test("代打期間秦軍真的有出手紀錄（不是空轉）", () => {
    const handed = handOverToFoe()
    const before = handed.log.length
    const after = drainFoeTurn(handed)
    const foeLogs = after.log.slice(before).filter((entry) => entry.side === "defender")
    expect(foeLogs.length).toBeGreaterThan(0)
    for (const entry of foeLogs) expect(["move", "attack", "wait", "skill"]).toContain(entry.kind)
  })

  test("源碼：敵方回合有自動代打、提示橫幅、結束回合與打法教程", () => {
    expect(VIEW).toContain("autoCommands")
    expect(VIEW).toContain("foeTurn")
    expect(VIEW).toContain("foe_turn_banner")
    expect(VIEW).toContain("battle_end_turn")
    expect(VIEW).toContain("battle_coach")
    expect(VIEW).toContain("battle_coach_open")
    expect(VIEW).toContain("mogong.battle.coach.v1")
  })

  test("源碼：一入場自動鎖定本回合應行動的我軍（不用盲點）", () => {
    expect(VIEW).toContain("activeAllyId")
    expect(VIEW).toContain("const mine = picked ??")
    expect(VIEW).toContain("highlightId={mine?.id ?? null}")
  })

  test("源碼：點擊層改為 12×8 HTML 格層，不再靠 canvas 反算座標", () => {
    expect(CANVAS).toContain("battle_cell_layer")
    expect(CANVAS).toContain("battle_cell_")
    expect(CANVAS).not.toContain("canvas.getBoundingClientRect")
  })
})
