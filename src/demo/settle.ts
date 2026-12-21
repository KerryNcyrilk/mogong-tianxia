import type { BoardState, BoardUnit } from "../combat/board.ts"
import { SANDBOX_UNITS } from "../sandbox/scenario.ts"
import type { GeneralConfig, RosterState } from "../general/types.ts"
import type { InternalConfig, InternalState } from "../internal/types.ts"
import { EMPTY_SLOT, gainExp } from "../general/engine.ts"
import { addResourceClamped } from "../internal/engine.ts"
import { overridesIdle, winExpPerEnemyOf } from "../dev/devOverrides.ts"
import { WIN_COIN_PER_ENEMY, WIN_EXP_PER_ENEMY_BY_STAGE } from "../balance/wp13.ts"
import { stageFirstClearPack, stageRepeatDrop } from "../config/economyCurves.ts"
import type { DeployedSlot, SettleOutcome, SettleReport, StageFile } from "./types.ts"
import type { Stage } from "./types.ts"

/**
 * 存活數＝hp／每兵 hp，向上取整後夾在 0..出戰數。
 * 與戰鬥中的 `aliveTroops` 同一口徑：血池仍有殘血就至少有 1 兵，不能四捨五入吞掉。
 */
/**
 * 戰敗保護（僅未通關生效）：返還比例＝戰後存活至少保留多少兵力。
 * 第一關 90%（教學）、第二關 70%、第三關 50%；第四關起無保護。
 */
export const DEFEAT_GUARD: Record<string, number> = { s_yecun: 0.9, s_shankou: 0.7, s_qinying: 0.5 }

/** 撤退保護：只有第一、二關未通關時全員歸營。 */
const RETREAT_GUARD_STAGES = new Set(["s_yecun", "s_shankou"])

export function survivorsOf(unit: BoardUnit, deployed: readonly DeployedSlot[], hpPer: number): number {
  const slot = deployed.find((entry) => entry.squadId === unit.id)
  const cap = slot ? slot.count : Math.max(1, Math.round(unit.maxHp / Math.max(1, hpPer)))
  if (unit.hp <= 0) return 0
  return Math.max(0, Math.min(cap, Math.ceil(unit.hp / Math.max(1, hpPer))))
}

export function outcomeOf(board: BoardState): SettleOutcome {
  if (board.retreated) return "retreat"
  return board.over === "attacker" ? "win" : "lose"
}

/**
 * 麾下現時真實可出戰兵力＝編隊格內的兵數總和（兵營池未入陣者不計）。
 * 結算後用它判斷「再戰」是否仍有兵；為 0 即必須禁用再戰。
 */
export function fieldTroopsOf(roster: RosterState): number {
  return (roster.formation ?? []).reduce((sum, cell) => sum + (cell?.generalId ? Math.max(0, Math.floor(cell.count)) : 0), 0)
}

export function settleBattle(input: {
  board: BoardState
  roster: RosterState
  internal: InternalState
  config: GeneralConfig
  internalConfig: InternalConfig
  stage: Stage
  file: StageFile
  deployed: readonly DeployedSlot[]
}): { roster: RosterState; internal: InternalState; report: SettleReport } {
  const { board, roster, internal, config, internalConfig, stage, file, deployed } = input
  const rules = file.settle
  const outcome = outcomeOf(board)

  const enemyUnits = board.units.filter((unit) => unit.side === "defender")
  const enemyDeployed = stage.enemy.reduce((total, draft) => total + draft.count, 0)
  let enemyKilled = 0
  for (const unit of enemyUnits) {
    const hpPer = Math.max(1, SANDBOX_UNITS[unit.type].hpPer)
    const count = Math.max(1, Math.round(unit.maxHp / hpPer))
    const alive = unit.hp <= 0 ? 0 : Math.min(count, Math.ceil(unit.hp / hpPer))
    enemyKilled += count - alive
  }

  // WP-13：S1–S3 勝場經驗由平衡層按關卡覆寫（data/stages.json 係紅線，不改）。
  const stageWinPer = WIN_EXP_PER_ENEMY_BY_STAGE[stage.id] ?? rules.winExpPerEnemy
  const winPer = overridesIdle() ? stageWinPer : winExpPerEnemyOf(stageWinPer)
  const expTotal = Math.floor(outcome === "win" ? enemyDeployed * winPer : enemyKilled * rules.loseExpPerEnemy)
  // P0：勝場戰利品每敵刀幣 2 → 6（平衡層覆寫，唔改紅線 stages.json），令戰鬥成正循環。
  const lootCoin = outcome === "win" ? Math.floor(enemyDeployed * WIN_COIN_PER_ENEMY) : 0

  const generalIds: string[] = []
  for (const slot of deployed) if (!generalIds.includes(slot.generalId)) generalIds.push(slot.generalId)
  const share = generalIds.length > 0 ? Math.floor(expTotal / generalIds.length) : 0

  let nextRoster: RosterState = roster
  const levels: SettleReport["levels"] = []
  generalIds.forEach((id, index) => {
    const amount = share + (index === 0 ? expTotal - share * generalIds.length : 0)
    const before = nextRoster.generals.find((item) => item.id === id)
    const grown = gainExp(nextRoster, id, amount, config)
    nextRoster = grown.state
    const after = nextRoster.generals.find((item) => item.id === id)
    levels.push({
      generalId: id,
      name: after?.name ?? id,
      from: before?.level ?? 1,
      to: after?.level ?? (before?.level ?? 1),
    })
  })

  // P0 兵力守恆：戰損永久扣除，只保留場上真實存活兵數寫回麾下。
  // 舊版按 `keepPct`（勝利 100%／撤退 70%／敗退 40%）托底，等於把死兵復活；
  // 再戰時讀到滿編快照，就是「再戰復活兵」的根因。
  const troops: Record<string, number> = { ...nextRoster.troops }
  const formation = (nextRoster.formation ?? []).map((cell) => ({ ...cell }))
  let returned = 0
  let lost = 0
  // P1 戰敗保護（未通關才生效，通關後回復真實存活，不容無限刷）：
  // 第一關 90%、第二關 70%、第三關 50%；第一、二關撤退仍全員歸營，第三關起撤退只帶回存活者。
  const guardActive = !(roster.clearedStages ?? []).includes(stage.id)
  const guardedLoss = DEFEAT_GUARD[stage.id] ?? 0
  for (const slot of deployed) {
    const unit = board.units.find((item) => item.id === slot.squadId)
    const survivors = unit ? survivorsOf(unit, deployed, slot.hpPer) : 0
    const protectedBack = !guardActive
      ? 0
      : outcome === "retreat"
        ? (RETREAT_GUARD_STAGES.has(stage.id) ? slot.count : 0)
        : outcome === "lose"
          ? (guardedLoss > 0 ? Math.ceil(slot.count * guardedLoss) : 0)
          : 0
    const back = Math.min(slot.count, Math.max(0, survivors, protectedBack))
    const cell = formation[slot.slotIndex]
    if (cell && cell.generalId === slot.generalId) {
      // 麾下編隊格：存活者續留（全滅才空格），未出征的格與其他武將的格原樣不動。
      if (back > 0) {
        cell.unit = slot.unit
        cell.count = back
      } else {
        Object.assign(cell, EMPTY_SLOT)
      }
    } else {
      // 兼容：格位已對不上（例如舊存檔／中途改隊）→ 退回兵營池，唔會蒸發。
      troops[slot.unit] = (troops[slot.unit] ?? 0) + back
    }
    returned += back
    lost += slot.count - back
  }

  nextRoster = {
    ...nextRoster,
    troops,
    formation,
    clock: internal.clock,
  }

  const moraleFrom = internal.morale
  const moraleTo = Math.round(
    Math.max(
      internalConfig.morale.min,
      Math.min(internalConfig.morale.max, moraleFrom + (outcome === "win" ? rules.moraleWin : rules.moraleLose)),
    ),
  )
  const withLoot = addResourceClamped(internal, { coin: lootCoin }, internalConfig)
  // WP-62A：S1–S3 首通資源禮包（首通一次）／重打・一鍵掃蕩資源掉落（保證淨賺 ≥ 戰損補兵 × 1.8）。
  // 禮包允許暫時突破倉容上限，直接入賬不浪費；S4+ 未列關卡維持原結算。
  const firstClearReward = outcome === "win" && !(roster.clearedStages ?? []).includes(stage.id)
  const bonus = outcome === "win" ? (firstClearReward ? stageFirstClearPack(stage.id) : stageRepeatDrop(stage.id)) : null
  let resourcesAfterBonus = withLoot.resources
  if (bonus) {
    resourcesAfterBonus = { ...withLoot.resources }
    for (const key of ["coin", "food", "wood", "iron", "stone"] as const) {
      const amount = bonus[key] ?? 0
      if (amount > 0) resourcesAfterBonus[key] = (resourcesAfterBonus[key] ?? 0) + amount
    }
  }
  const nextInternal: InternalState = {
    ...withLoot,
    resources: resourcesAfterBonus,
    morale: moraleTo,
    eventLog: [
      ...(withLoot.eventLog ?? []),
      {
        at: withLoot.clock,
        id: "battle",
        label: `${stage.name} ${outcome === "win" ? "大勝" : outcome === "retreat" ? "撤退" : "敗退"}　殲敵 ${enemyKilled}　回兵 ${returned}`,
      },
    ].slice(-50),
  }

  return {
    roster: nextRoster,
    internal: nextInternal,
    report: {
      outcome,
      enemyDeployed,
      enemyKilled,
      expTotal,
      expPerGeneral: share,
      levels,
      lootCoin,
      bonusResources: bonus ? { ...bonus } : undefined,
      firstClearReward: bonus !== null && firstClearReward,
      returned,
      lost,
      guardPct: outcome === "lose" && guardActive && (DEFEAT_GUARD[stage.id] ?? 0) > 0 ? DEFEAT_GUARD[stage.id] : undefined,
      moraleFrom,
      moraleTo,
    },
  }
}
