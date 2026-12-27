import type { BoardState, BoardUnit } from "../combat/board.ts"
import { SANDBOX_UNITS } from "../sandbox/scenario.ts"
import type { GeneralConfig, RosterState } from "../general/types.ts"
import type { InternalConfig, InternalState } from "../internal/types.ts"
import { EMPTY_SLOT, gainExp } from "../general/engine.ts"
import { formationEffectsOf, type FormationPref } from "../general/formationPref.ts"
import {
  INFIRMARY,
  computeInfirmaryRescue,
  infirmaryLevelOf,
  infirmaryOccupiedBeds,
  infirmaryWoundedOf,
} from "../config/infirmary.ts"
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
  /** 方向一：主戰陣勢覆寫（缺省讀 roster.formationPref，再回落 balance）。 */
  formationPref?: FormationPref
  /** 是否套用主戰陣勢加成（預設 true；北門守城傳 false）。 */
  applyFormation?: boolean
}): { roster: RosterState; internal: InternalState; report: SettleReport } {
  const { board, roster, internal, config, internalConfig, stage, file, deployed } = input
  const rules = file.settle
  const outcome = outcomeOf(board)
  const formationFx = input.applyFormation === false ? null : formationEffectsOf(input.formationPref ?? roster.formationPref)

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
  const baseExpTotal = Math.floor(outcome === "win" ? enemyDeployed * winPer : enemyKilled * rules.loseExpPerEnemy)
  const expMul = outcome === "win" && formationFx ? formationFx.victoryExpMul : 1
  const expTotal = Math.floor(baseExpTotal * expMul)
  // P0：勝場戰利品每敵刀幣 2 → 6（平衡層覆寫，唔改紅線 stages.json），令戰鬥成正循環。
  const baseLootCoin = outcome === "win" ? Math.floor(enemyDeployed * WIN_COIN_PER_ENEMY) : 0
  const lootMul = outcome === "win" && formationFx ? formationFx.victoryLootMul : 1
  const lootCoin = outcome === "win" ? Math.floor(baseLootCoin * lootMul) : 0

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
  let woundedReturned = 0
  let hospitalized = 0
  let infirmaryOverflow = 0
  let retreatPenaltyLost = 0
  let lost = 0
  const retreatExtraLossPct = formationFx?.retreatExtraLossPct ?? 0
  const woundedReturnPct = formationFx?.woundedReturnPct ?? 0
  const infLevel = infirmaryLevelOf(internal)
  const nextInfWounded = infirmaryWoundedOf(internal)
  let occupiedBeds = infirmaryOccupiedBeds(internal)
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
    const baseBack = Math.min(slot.count, Math.max(0, survivors, protectedBack))
    // 鋒矢陣：主動撤退額外折損 +5%（按出戰兵數計，夾於 0..baseBack）。
    const retreatPenalty =
      outcome === "retreat" && retreatExtraLossPct > 0 && baseBack > 0
        ? Math.min(baseBack, Math.round(slot.count * retreatExtraLossPct))
        : 0
    const back = Math.max(0, baseBack - retreatPenalty)
    const rawLost = Math.max(0, slot.count - back)
    // 守禦陣：戰後 40% 折損轉為傷兵直返兵營池。
    const savedWounded =
      woundedReturnPct > 0 && rawLost > 0 ? Math.min(rawLost, Math.floor(rawLost * woundedReturnPct)) : 0
    // item:56 醫館：對守禦陣後剩餘之折損兵力再搶救 30% 入傷兵床（受床位上限限制，嚴格守恆）。
    const remainAfterGuard = Math.max(0, rawLost - savedWounded)
    const potentialRescue = infLevel > 0 ? Math.floor(remainAfterGuard * INFIRMARY.rescueRate) : 0
    const savedHospital = infLevel > 0 ? computeInfirmaryRescue(remainAfterGuard, infLevel, occupiedBeds) : 0
    if (savedHospital > 0) {
      nextInfWounded[slot.unit] = (nextInfWounded[slot.unit] ?? 0) + savedHospital
      occupiedBeds += savedHospital
    }
    const bedOverflow = Math.max(0, potentialRescue - savedHospital)
    const cell = formation[slot.slotIndex]
    if (cell && cell.generalId === slot.generalId) {
      // 麾下編隊格：存活者續留（全滅才空格），未出征的格與其他武將的格原樣不動。
      if (back > 0) {
        cell.unit = slot.unit
        cell.count = back
      } else {
        Object.assign(cell, EMPTY_SLOT)
      }
      if (savedWounded > 0) troops[slot.unit] = (troops[slot.unit] ?? 0) + savedWounded
    } else {
      // 兼容：格位已對不上（例如舊存檔／中途改隊）→ 退回兵營池，唔會蒸發。
      troops[slot.unit] = (troops[slot.unit] ?? 0) + back + savedWounded
    }
    returned += back
    woundedReturned += savedWounded
    hospitalized += savedHospital
    infirmaryOverflow += bedOverflow
    retreatPenaltyLost += retreatPenalty
    lost += remainAfterGuard - savedHospital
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
  const rawBonus = outcome === "win" ? (firstClearReward ? stageFirstClearPack(stage.id) : stageRepeatDrop(stage.id)) : null
  const formationBonusPct =
    outcome === "win" && formationFx && formationFx.victoryLootMul > 1
      ? Math.round((formationFx.victoryLootMul - 1) * 100)
      : undefined
  let bonus: SettleReport["bonusResources"] | undefined
  let resourcesAfterBonus = withLoot.resources
  if (rawBonus) {
    bonus = {}
    resourcesAfterBonus = { ...withLoot.resources }
    for (const key of ["coin", "food", "wood", "iron", "stone"] as const) {
      const amount = rawBonus[key] ?? 0
      if (amount > 0) {
        const scaled = Math.floor(amount * lootMul)
        bonus[key] = scaled
        resourcesAfterBonus[key] = (resourcesAfterBonus[key] ?? 0) + scaled
      }
    }
  }
  const formationLogTag = [
    formationBonusPct ? `平衡陣 +${formationBonusPct}%` : "",
    woundedReturned > 0 ? `傷兵返營 ${woundedReturned}` : "",
    hospitalized > 0 ? `入醫館 ${hospitalized}` : "",
    infirmaryOverflow > 0 ? `床滿溢出 ${infirmaryOverflow}` : "",
    retreatPenaltyLost > 0 ? `鋒矢撤損 ${retreatPenaltyLost}` : "",
  ]
    .filter(Boolean)
    .join("　")
  const nextInternal: InternalState = {
    ...withLoot,
    resources: resourcesAfterBonus,
    morale: moraleTo,
    ...(infLevel > 0 || hospitalized > 0 ? { infirmaryWounded: nextInfWounded } : {}),
    eventLog: [
      ...(withLoot.eventLog ?? []),
      {
        at: withLoot.clock,
        id: "battle",
        label: `${stage.name} ${outcome === "win" ? "大勝" : outcome === "retreat" ? "撤退" : "敗退"}　殲敵 ${enemyKilled}　回兵 ${returned}${formationLogTag ? `　${formationLogTag}` : ""}`,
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
      bonusResources: bonus,
      firstClearReward: bonus !== undefined && firstClearReward,
      returned,
      lost,
      formationPref: formationFx?.id,
      ...(woundedReturned > 0 ? { woundedReturned } : {}),
      ...(hospitalized > 0 ? { hospitalized } : {}),
      ...(infirmaryOverflow > 0 ? { infirmaryOverflow } : {}),
      ...(retreatPenaltyLost > 0 ? { retreatPenaltyLost } : {}),
      ...(formationBonusPct ? { formationBonusPct } : {}),
      guardPct: outcome === "lose" && guardActive && (DEFEAT_GUARD[stage.id] ?? 0) > 0 ? DEFEAT_GUARD[stage.id] : undefined,
      moraleFrom,
      moraleTo,
    },
  }
}
