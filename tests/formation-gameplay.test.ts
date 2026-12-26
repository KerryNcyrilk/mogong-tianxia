/**
 * 方向一「戰果／資源流派陣」完整單元測試：
 * 1. 單一真源：`FORMATION_PREFS` 提示與 `formationEffectsOf(pref)`（含非法／缺省回落 balance）。
 * 2. 鋒矢陣：WP-38 行軍 -20%、主戰首回合我軍移動 +1（第二回合歸位、敵軍不受益）、撤退額外折損 +5%。
 * 3. 守禦陣：戰後 40% 折損轉傷兵返歸兵營池，嚴格守恆（不增不減兵力）。
 * 4. 平衡陣：主戰勝場刀幣／糧草資源／裝備掉率／出戰武將經驗 +20%（敗退／撤退與守城不吃加成）。
 * 5. UI 摘要與提示字樣（零口語字）靜態守衛。
 */

import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import {
  DEFAULT_FORMATION_PREF,
  FORMATION_PREFS,
  formationEffectsOf,
  type FormationPref,
} from "../src/general/formationPref.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createRoster, makeGeneral, setFormation } from "../src/general/engine.ts"
import { createState } from "../src/internal/engine.ts"
import {
  applyCommand,
  applyHpDamage,
  createBoard,
  effectiveMove,
  reachable,
  retreat,
} from "../src/combat/board.ts"
import { STAGE_FILE, stageById } from "../src/demo/stages.ts"
import { buildSquads } from "../src/demo/squads.ts"
import { fieldTroopsOf, settleBattle } from "../src/demo/settle.ts"
import { STAGE_PACING } from "../src/config/economyCurves.ts"
import { WIN_COIN_PER_ENEMY } from "../src/balance/wp13.ts"
import {
  createInitialWorldMapState,
  dispatchWorldOrder,
  effectiveWorldMarchFactor,
} from "../src/worldMap/engine.ts"
import { worldNodeById } from "../src/config/worldMapNodes.ts"
import { rollStageDrops } from "../src/engine/lootTable.ts"
import type { RosterState } from "../src/general/types.ts"

const T0 = 1_700_000_000_000

function rosterWithBlade(count = 400, pref?: FormationPref): RosterState {
  const base = createRoster(GENERAL_CONFIG, T0)
  const formed = setFormation(base, GENERAL_CONFIG, 0, base.generals[0]!.id, "blade", count)
  if (!formed.ok) throw new Error(formed.reason ?? "formation-failed")
  return pref ? { ...formed.state, formationPref: pref } : formed.state
}

function armyTotal(state: RosterState): number {
  const pool = Object.values(state.troops).reduce((sum, v) => sum + Math.max(0, v ?? 0), 0)
  return pool + fieldTroopsOf(state)
}

function makeWorldRoster(pref?: FormationPref): RosterState {
  const base = createRoster(GENERAL_CONFIG, T0)
  const g2 = makeGeneral("g_qinwuyang", GENERAL_CONFIG, T0)
  if (!g2) throw new Error("missing g_qinwuyang")
  return {
    ...base,
    generals: [...base.generals, g2],
    troops: { ...base.troops, blade: 1000, bow: 500 },
    ...(pref ? { formationPref: pref } : {}),
  }
}

describe("方向一：單一真源 formationEffectsOf 與 FORMATION_PREFS", () => {
  it("三套陣勢數值與缺省回落 balance 正確", () => {
    expect(DEFAULT_FORMATION_PREF).toBe("balance")
    expect(FORMATION_PREFS.map((p) => p.id)).toEqual(["balance", "spear", "guard"])

    expect(formationEffectsOf("balance")).toMatchObject({
      id: "balance",
      worldMarchMul: 1,
      turn1AllyMoveBonus: 0,
      retreatExtraLossPct: 0,
      woundedReturnPct: 0,
      victoryLootMul: 1.2,
      victoryExpMul: 1.2,
    })
    expect(formationEffectsOf("spear")).toMatchObject({
      id: "spear",
      worldMarchMul: 0.8,
      turn1AllyMoveBonus: 1,
      retreatExtraLossPct: 0.05,
      woundedReturnPct: 0,
      victoryLootMul: 1,
      victoryExpMul: 1,
    })
    expect(formationEffectsOf("guard")).toMatchObject({
      id: "guard",
      worldMarchMul: 1,
      turn1AllyMoveBonus: 0,
      retreatExtraLossPct: 0,
      woundedReturnPct: 0.4,
      victoryLootMul: 1,
      victoryExpMul: 1,
    })

    expect(formationEffectsOf(undefined).id).toBe("balance")
    expect(formationEffectsOf(null).id).toBe("balance")
    expect(formationEffectsOf("invalid" as unknown as FormationPref).id).toBe("balance")
  })

  it("陣勢提示包含所有核心數值，且無粵語口語字", () => {
    const hints = FORMATION_PREFS.map((p) => p.hint).join(" ")
    expect(hints).toContain("+20%")
    expect(hints).toContain("-20%")
    expect(hints).toContain("+1")
    expect(hints).toContain("+5%")
    expect(hints).toContain("40%")
    const cantoneseTokens = ["嘅", "唔", "佢", "咗", "咁", "喺", "乜", "嘢", "嚟", "係"]
    for (const token of cantoneseTokens) {
      expect(hints.includes(token), `FORMATION_PREFS hint 含口語字「${token}」`).toBe(false)
    }
  })
})

describe("鋒矢陣：WP-38 行軍 -20%／首回合移動 +1／撤退額外折損 +5%", () => {
  it("WP-38 山河卷遠征行軍時間精準 -20%，並可與科技／馬廄加成疊乘至下限 0.4", () => {
    expect(effectiveWorldMarchFactor(1, "spear")).toBeCloseTo(0.8, 6)
    expect(effectiveWorldMarchFactor(0.7, "spear")).toBeCloseTo(0.56, 6)
    expect(effectiveWorldMarchFactor(0.5, "spear")).toBeCloseTo(0.4, 6)
    expect(effectiveWorldMarchFactor(1, "balance")).toBe(1)
    expect(effectiveWorldMarchFactor(1, "guard")).toBe(1)

    const node = worldNodeById("node_xinzheng")!
    const world = createInitialWorldMapState(T0)
    const rBalance = dispatchWorldOrder(world, makeWorldRoster("balance"), {
      nodeId: node.id,
      generalId: "g_qinwuyang",
      troops: { blade: 200 },
      now: T0,
    })
    const rSpear = dispatchWorldOrder(world, makeWorldRoster("spear"), {
      nodeId: node.id,
      generalId: "g_qinwuyang",
      troops: { blade: 200 },
      now: T0,
    })
    expect(rBalance.ok && rSpear.ok).toBe(true)
    const durBalance = (rBalance.order!.arriveAt - rBalance.order!.departAt) / 1000
    const durSpear = (rSpear.order!.arriveAt - rSpear.order!.departAt) / 1000
    expect(durBalance).toBe(node.marchSeconds)
    expect(durSpear).toBe(Math.max(15, Math.round(node.marchSeconds * 0.8)))
  })

  it("主戰首回合我軍全體移動 +1，敵軍不受益；第二回合自動歸位", () => {
    const stage = stageById("s_yecun")!
    const roster = rosterWithBlade(200, "spear")
    const built = buildSquads(roster, GENERAL_CONFIG, stage, STAGE_FILE)
    expect(built.ok).toBe(true)

    const spearBoard = createBoard(built.squads, stage.id, undefined, "spear")
    const balanceBoard = createBoard(built.squads, stage.id, undefined, "balance")
    const guardBoard = createBoard(built.squads, stage.id, undefined, "guard")

    const allySpear = spearBoard.units.find((u) => u.side === "attacker")!
    const foeSpear = spearBoard.units.find((u) => u.side === "defender")!
    const allyBal = balanceBoard.units.find((u) => u.side === "attacker")!
    const allyGuard = guardBoard.units.find((u) => u.side === "attacker")!

    expect(effectiveMove(spearBoard, allySpear)).toBe(allyBal.move + 1)
    expect(effectiveMove(spearBoard, foeSpear)).toBe(foeSpear.move)
    expect(effectiveMove(balanceBoard, allyBal)).toBe(allyBal.move)
    expect(effectiveMove(guardBoard, allyGuard)).toBe(allyGuard.move)

    // reachable 與 effectiveMove 同源
    const reachSpear = reachable(spearBoard, allySpear.id)
    const reachBal = reachable(balanceBoard, allyBal.id)
    const maxDist = (m: Map<string, number>) => Math.max(...m.values())
    expect(maxDist(reachSpear)).toBe(maxDist(reachBal) + 1)

    // 進入第 2 回合後移動力回復基礎值
    const waited = applyCommand(spearBoard, { type: "wait", unitId: allySpear.id })
    expect(waited.ok).toBe(true)
    const turn2 = { ...waited.state, turn: 2, side: "attacker" as const, acted: [] }
    const allyTurn2 = turn2.units.find((u) => u.id === allySpear.id)!
    expect(effectiveMove(turn2, allyTurn2)).toBe(allyTurn2.move)
  })

  it("主動撤退額外折損 +5%（嚴格守恆），未通關撤退保護關卡亦受罰", () => {
    const stage = stageById("s_qinying")!
    const roster = { ...rosterWithBlade(400, "spear"), clearedStages: ["s_qinying"] }
    const internal = createState(INTERNAL_CONFIG, T0)
    const built = buildSquads(roster, GENERAL_CONFIG, stage, STAGE_FILE)
    const board = createBoard(built.squads, stage.id, undefined, "spear")
    const ally = board.units.find((u) => u.side === "attacker")!
    applyHpDamage(ally, Math.round(100 * ally.hpPer)) // 剩 300 兵，原本折損 100
    const retreated = retreat(board)

    const settled = settleBattle({
      board: retreated,
      roster,
      internal,
      config: GENERAL_CONFIG,
      internalConfig: INTERNAL_CONFIG,
      stage,
      file: STAGE_FILE,
      deployed: built.deployed,
    })
    // 額外折損 400 × 5% = 20 人 → 實返 280，總折損 120
    expect(settled.report.outcome).toBe("retreat")
    expect(settled.report.retreatPenaltyLost).toBe(20)
    expect(settled.report.returned).toBe(280)
    expect(settled.report.lost).toBe(120)
    expect(settled.report.returned + settled.report.lost).toBe(400)
    expect(armyTotal(roster) - armyTotal(settled.roster)).toBe(120)

    // S1 未通關撤退（保護原本 100%）：鋒矢陣仍扣 5% = 20
    const s1 = stageById("s_yecun")!
    const rS1 = rosterWithBlade(400, "spear")
    const bS1 = buildSquads(rS1, GENERAL_CONFIG, s1, STAGE_FILE)
    const s1Settled = settleBattle({
      board: retreat(createBoard(bS1.squads, s1.id, undefined, "spear")),
      roster: rS1,
      internal,
      config: GENERAL_CONFIG,
      internalConfig: INTERNAL_CONFIG,
      stage: s1,
      file: STAGE_FILE,
      deployed: bS1.deployed,
    })
    expect(s1Settled.report.retreatPenaltyLost).toBe(20)
    expect(s1Settled.report.returned).toBe(380)
    expect(s1Settled.report.lost).toBe(20)
  })
})

describe("守禦陣：戰後 40% 折損轉傷兵返歸兵營池（嚴格守恆）", () => {
  it("勝場與敗場皆救回 40% 折損返營，總兵力嚴格守恆", () => {
    const stage = stageById("s_shankou")!
    const roster = { ...rosterWithBlade(480, "guard"), clearedStages: ["s_shankou"] }
    const poolBefore = roster.troops.blade ?? 0
    const totalBefore = armyTotal(roster)
    const internal = createState(INTERNAL_CONFIG, T0)
    const built = buildSquads(roster, GENERAL_CONFIG, stage, STAGE_FILE)
    const board = createBoard(built.squads, stage.id, undefined, "guard")
    const ally = board.units.find((u) => u.side === "attacker")!

    // 損 200 兵（剩 280）：40% × 200 = 80 傷兵返兵營，淨損 120
    applyHpDamage(ally, Math.round(200 * ally.hpPer))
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
    expect(settled.report.returned).toBe(280)
    expect(settled.report.woundedReturned).toBe(80)
    expect(settled.report.lost).toBe(120)
    expect(settled.report.returned + (settled.report.woundedReturned ?? 0) + settled.report.lost).toBe(480)
    expect(settled.roster.formation[0]?.count).toBe(280)
    expect((settled.roster.troops.blade ?? 0) - poolBefore).toBe(80)
    expect(totalBefore - armyTotal(settled.roster)).toBe(120)
    expect(settled.internal.eventLog.at(-1)?.label).toContain("傷兵返營 80")
  })

  it("零折損不產生虛假傷兵；全滅敗退時 40% 返營", () => {
    const stage = stageById("s_hangu")!
    const roster = rosterWithBlade(400, "guard")
    const poolBefore = roster.troops.blade ?? 0
    const internal = createState(INTERNAL_CONFIG, T0)
    const built = buildSquads(roster, GENERAL_CONFIG, stage, STAGE_FILE)

    // 零折損
    const flawless = settleBattle({
      board: { ...createBoard(built.squads), over: "attacker" as const },
      roster,
      internal,
      config: GENERAL_CONFIG,
      internalConfig: INTERNAL_CONFIG,
      stage,
      file: STAGE_FILE,
      deployed: built.deployed,
    })
    expect(flawless.report.woundedReturned).toBeUndefined()
    expect(flawless.roster.troops.blade).toBe(poolBefore)

    // 全滅敗退：400 全損 → 160 傷兵返營，淨損 240
    const wipedBoard = createBoard(built.squads)
    const ally = wipedBoard.units.find((u) => u.side === "attacker")!
    applyHpDamage(ally, ally.hp)
    wipedBoard.over = "defender"
    const defeated = settleBattle({
      board: wipedBoard,
      roster,
      internal,
      config: GENERAL_CONFIG,
      internalConfig: INTERNAL_CONFIG,
      stage,
      file: STAGE_FILE,
      deployed: built.deployed,
    })
    expect(defeated.report.returned).toBe(0)
    expect(defeated.report.woundedReturned).toBe(160)
    expect(defeated.report.lost).toBe(240)
    expect((defeated.roster.troops.blade ?? 0) - poolBefore).toBe(160)
    expect(armyTotal(roster) - armyTotal(defeated.roster)).toBe(240)
  })
})

describe("平衡陣：主戰勝場刀幣／糧草／資源／裝備掉率／武將經驗 +20%", () => {
  it("顯式與預設 balance 勝場皆 +20%；敗退／撤退與 applyFormation:false 不吃加成", () => {
    const stage = stageById("s_yecun")!
    const internal = createState(INTERNAL_CONFIG, T0)
    const enemyTotal = stage.enemy.reduce((s, d) => s + d.count, 0)
    const baseCoin = Math.floor(enemyTotal * WIN_COIN_PER_ENEMY)
    const baseExp = enemyTotal * 4
    const basePack = STAGE_PACING.s_yecun.firstClear

    // 預設未設 formationPref → 等同 balance (+20%)
    const defaultRoster = rosterWithBlade(200)
    const builtDefault = buildSquads(defaultRoster, GENERAL_CONFIG, stage, STAGE_FILE)
    const winDefault = settleBattle({
      board: { ...createBoard(builtDefault.squads), over: "attacker" as const },
      roster: defaultRoster,
      internal,
      config: GENERAL_CONFIG,
      internalConfig: INTERNAL_CONFIG,
      stage,
      file: STAGE_FILE,
      deployed: builtDefault.deployed,
    })
    expect(winDefault.report.formationPref).toBe("balance")
    expect(winDefault.report.formationBonusPct).toBe(20)
    expect(winDefault.report.lootCoin).toBe(Math.floor(baseCoin * 1.2))
    expect(winDefault.report.expTotal).toBe(Math.floor(baseExp * 1.2))
    expect(winDefault.report.bonusResources?.coin).toBe(Math.floor((basePack.coin ?? 0) * 1.2))
    expect(winDefault.report.bonusResources?.food).toBe(Math.floor((basePack.food ?? 0) * 1.2))
    expect(winDefault.internal.eventLog.at(-1)?.label).toContain("平衡陣 +20%")

    // 北門守城（applyFormation: false）不吃加成
    const siegeWin = settleBattle({
      board: { ...createBoard(builtDefault.squads), over: "attacker" as const },
      roster: defaultRoster,
      internal,
      config: GENERAL_CONFIG,
      internalConfig: INTERNAL_CONFIG,
      stage,
      file: STAGE_FILE,
      deployed: builtDefault.deployed,
      applyFormation: false,
    })
    expect(siegeWin.report.formationBonusPct).toBeUndefined()
    expect(siegeWin.report.lootCoin).toBe(baseCoin)
    expect(siegeWin.report.expTotal).toBe(baseExp)

    // 敗退不吃加成
    const lose = settleBattle({
      board: { ...createBoard(builtDefault.squads), over: "defender" as const },
      roster: defaultRoster,
      internal,
      config: GENERAL_CONFIG,
      internalConfig: INTERNAL_CONFIG,
      stage,
      file: STAGE_FILE,
      deployed: builtDefault.deployed,
    })
    expect(lose.report.formationBonusPct).toBeUndefined()
    expect(lose.report.lootCoin).toBe(0)
  })

  it("dropRateMult ×1.2 確能提高一般關卡裝備掉落次數", () => {
    let baseHits = 0
    let boostedHits = 0
    for (let i = 0; i < 400; i += 1) {
      const seed = 9001 + i * 37
      if (rollStageDrops({ stageId: "s_yecun", boss: false, pity: 0, counter: i, seed, dropRateMult: 1 }).drops.length > 0) {
        baseHits += 1
      }
      if (rollStageDrops({ stageId: "s_yecun", boss: false, pity: 0, counter: i, seed, dropRateMult: 1.2 }).drops.length > 0) {
        boostedHits += 1
      }
    }
    expect(boostedHits).toBeGreaterThan(baseHits)
  })
})

describe("UI 接線與結算摘要守衛", () => {
  it("NodeOrderModal 與 ExpeditionView 正確掛載陣勢加成摘要", () => {
    const modal = readFileSync("src/worldMap/NodeOrderModal.tsx", "utf8")
    expect(modal).toContain("effectiveWorldMarchFactor")
    expect(modal).toContain("wm_formation_march_bonus")
    expect(modal).toContain("formationEffectsOf")

    const view = readFileSync("src/ui/expedition/ExpeditionView.tsx", "utf8")
    expect(view).toContain("expedition_formation_badge")
    expect(view).toContain("settle_formation_bonus")
    expect(view).toContain("守禦陣救回傷兵")
    expect(view).toContain("平衡陣加成")
    expect(view).toContain("鋒矢陣撤退折損")
    expect(view).toContain("battleFormationFx?.victoryLootMul")
    expect(view).toContain("applyFormation: !siegePlan")
  })
})
