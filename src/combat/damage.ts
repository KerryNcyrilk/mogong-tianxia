import catalog from "../../data/units.json" with { type: "json" }
import { counterMultiplier } from "./counter.ts"
import type { DamageInput, General, UnitSnapshot } from "./types.ts"

/**
 * P0 平滑減傷常數：單兵有效傷害 = atk × K / (K + def)。
 *
 * 舊版線性 `(atk − def)` 在 def ≥ atk 時硬歸 0，形成 0 傷斷層（打不死的高防軟鎖）；
 * 除法曲線單調、無斷點、永遠大於 0，護甲只能把傷害壓細，不能歸零。
 */
export const DAMAGE_K = 20

/** 每個士兵的實際傷害：平滑除法減傷，永不回 0；先算比例再乘 atk，保大數精度。 */
function perUnitDamage(atk: number, def: number): number {
  const safeDef = Math.max(0, def)
  return atk * (DAMAGE_K / (DAMAGE_K + safeDef))
}

/** v4.0 單兵傷害（不含人數）：同一條除法曲線，供舊沙盤／對數沿用。 */
export function calcDamage(a: UnitSnapshot, d: UnitSnapshot, opts?: { morale?: number }): number {
  const morale = opts?.morale ?? catalog.formula.defaultMorale
  const advantage = counterMultiplier(a.id, d.id)
  if (a.atk <= 0) return 0
  const raw = perUnitDamage(a.atk * advantage, d.def) * morale
  return Math.max(1, Math.round(raw))
}

/** Spec §2.1 writes the aura divisor as /200. It is not a balance.json key. */
const AURA_DIVISOR = 200

function auraFactor(stat: number | undefined): number {
  if (stat == null) return 1
  return 1 + stat / AURA_DIVISOR
}

/**
 * WP-13 手動棋盤普攻：平滑除法曲線，乘**攻方存活人數**同武將光環。
 *
 * 單兵有效傷害 = atk × 光環 × 克制 × 士氣 × K / (K + def × 守方光環)
 * 總血池傷害 = max(1, round(單兵有效傷害 × 存活人數))
 *
 * 人數只在這裡乘一次；外層不得再按人數加乘（見 dev/boardTune 的停用說明）。
 */
export function boardDamage(
  a: UnitSnapshot,
  d: UnitSnapshot,
  opts: { count?: number; morale?: number; attackerAtk?: number; defenderDef?: number; attackerBonusMul?: number } = {},
): number {
  const count = Math.max(1, Math.floor(opts.count ?? 1))
  const morale = opts.morale ?? catalog.formula.defaultMorale
  const atk = a.atk * auraFactor(opts.attackerAtk) * (opts.attackerBonusMul ?? 1)
  if (atk <= 0) return 0
  const def = d.def * auraFactor(opts.defenderDef)
  const advantage = counterMultiplier(a.id, d.id)
  const perUnit = perUnitDamage(atk * advantage, def) * morale
  return Math.max(1, Math.round(perUnit * count))
}

export function attackPrime(unitAtk: number, general: General | null): number {
  return unitAtk * auraFactor(general?.atk)
}

export function defensePrime(unitDef: number, general: General | null): number {
  return unitDef * auraFactor(general?.def)
}

export function calculateDamage(input: DamageInput): number {
  const atkPrime = attackPrime(input.atk, input.attackerGeneral)
  if (atkPrime <= 0) return 0
  const defPrime = defensePrime(input.def, input.defenderGeneral)
  const advantage = input.retaliation ? 1 : counterMultiplier(input.attackerType, input.defenderType, false)
  const perUnit = perUnitDamage(atkPrime * advantage, defPrime)
  const finalDamage = Math.max(1, Math.round(perUnit * Math.max(1, input.count)))
  return Math.floor(finalDamage)
}

export function lossesFromDamage(finalDamage: number, defenderHpPerUnit: number): number {
  if (defenderHpPerUnit <= 0) return 0
  return Math.max(0, Math.floor(finalDamage / defenderHpPerUnit))
}

export function skillDamage(skillCoef: number, skillAttr: number, general: General | null): number {
  return skillCoef * skillAttr * auraFactor(general?.atk)
}

export function skillLosses(
  skillDmg: number,
  defenderGeneral: General | null,
  defenderHpPerUnit: number,
): number {
  if (defenderHpPerUnit <= 0) return 0
  return Math.floor(skillDmg / auraFactor(defenderGeneral?.def) / defenderHpPerUnit)
}

export function stackTotalHp(count: number, hpPerUnit: number): number {
  return count * hpPerUnit
}

export function turnsToClear(totalHp: number, damagePerTurn: number): number {
  if (damagePerTurn <= 0) return Number.POSITIVE_INFINITY
  let remaining = totalHp
  let turns = 0
  while (remaining > 0) {
    remaining -= damagePerTurn
    turns += 1
  }
  return turns
}
