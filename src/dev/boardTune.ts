/**
 * 棋盤傷害的執行期係數。公式仍在 src/combat，這裡只在結果上回補。
 *
 * P0 熱修：舊版「人數傷害權重」會在 `boardDamage` 已乘人數之後**再乘一次人數**
 * （1000 兵＝×1000），造成千兵打出十萬級傷害、敵方一擊打穿我方整條血池。
 * 該權重已停用：`troopDamageWeight` 只保留存檔相容，任何值都不再參與結算。
 * 現時只剩士氣門檻（最高 0.5）：調低時把棋盤已套上的 0.9 懲罰還原（回合 ≤5 仍不懲罰）。
 */
import { applyCommand, applyHpDamage, autoCommands, autoTurn } from "../combat/board.ts"
import type { ApplyResult, BoardState } from "../combat/board.ts"
import type { Side } from "../combat/types.ts"
import { moraleThresholdOf } from "./devOverrides.ts"

/**
 * @deprecated P0 起固定回 1。人數縮放只由 `combat/damage.boardDamage` 負責一次，
 * 這裡再乘會變成「人數 × 人數」。保留匯出只為舊測試／舊存檔相容。
 */
export function troopDamageFactor(_count: number): number {
  return 1
}

function aliveRatio(state: BoardState, side: Side): number {
  let total = 0
  let living = 0
  for (const unit of state.units) {
    if (unit.side !== side) continue
    total += 1
    if (unit.hp > 0) living += 1
  }
  return living / Math.max(1, total)
}

function withOver(state: BoardState): BoardState {
  if (state.over) return state
  let attackers = false
  let defenders = false
  for (const unit of state.units) {
    if (unit.hp <= 0) continue
    if (unit.side === "attacker") attackers = true
    else defenders = true
  }
  if (!attackers) return { ...state, over: "defender" }
  if (!defenders) return { ...state, over: "attacker" }
  return state
}

export function adjustBoardHit(before: BoardState, result: ApplyResult): BoardState {
  if (!result.ok) return result.state
  const threshold = moraleThresholdOf()
  if (threshold >= 0.5) return result.state
  const entry = result.state.log[result.state.log.length - 1]
  if (!entry || (entry.kind !== "attack" && entry.kind !== "skill") || entry.damage == null || !entry.targetId) {
    return result.state
  }
  const dealt = entry.damage
  if (dealt <= 0 || before.turn <= 5) return result.state
  const ratio = aliveRatio(before, entry.side)
  if (!(ratio > threshold && ratio <= 0.5)) return result.state
  const target = result.state.units.find((unit) => unit.id === entry.targetId)
  if (!target) return result.state
  // 士氣 0.9 已印在已扣的傷害上；把差額補回，仍走同一條血池入口，戰報與損兵同步。
  const restored = Math.round(dealt / 0.9)
  const applied = applyHpDamage(target, restored - dealt)
  if (applied.hp <= 0) return result.state
  entry.damage = dealt + applied.hp
  if (entry.loss != null) entry.loss += applied.loss
  return target.hp === 0 ? withOver(result.state) : result.state
}

/** 係數在預設時走原本的 autoTurn；否則逐手重算，讓士氣門檻吃到實際扣血。 */
export function stepAutoBoard(current: BoardState): BoardState {
  if (moraleThresholdOf() >= 0.5) {
    return autoTurn({ ...current, auto: true }).state
  }
  let working: BoardState = { ...current, auto: true }
  const started = working.turn
  for (let guard = 0; guard < 64; guard += 1) {
    if (working.over) break
    const command = autoCommands(working)[0]
    if (!command) break
    const result = applyCommand(working, command)
    if (!result.ok) break
    working = adjustBoardHit(working, result)
    if (working.side === "attacker" && working.acted.length === 0 && working.turn > started) break
  }
  return working
}
