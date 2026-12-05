import catalog from "../../data/units.json" with { type: "json" }
import { balance } from "./balance.ts"
import { counterMultiplier } from "./counter.ts"
import type { DamageInput, General, UnitSnapshot } from "./types.ts"

/**
 * 破甲底線：護甲最多吃掉 70% 攻擊力，永遠留 30%。
 * 舊式 `(ATK - DEF)` 在 DEF ≥ ATK 時會歸零，高防兵種就變成「打不死、每下扣 1」。
 */
export const ARMOR_PIERCE_FLOOR = 0.3

/** 每個士兵的實際傷害：先扣防，但不低於攻擊力的 30%。 */
function perUnitDamage(atk: number, def: number): number {
  const blocked = atk - def
  return Math.max(blocked, atk * ARMOR_PIERCE_FLOOR)
}

/** v4.0: floor((ATK * C - DEF) * M), then clamp at minDamage. */
export function calcDamage(a: UnitSnapshot, d: UnitSnapshot, opts?: { morale?: number }): number {
  const morale = opts?.morale ?? catalog.formula.defaultMorale
  const advantage = counterMultiplier(a.id, d.id)
  const raw = perUnitDamage(a.atk * advantage, d.def) * morale
  return Math.max(catalog.formula.minDamage, Math.floor(raw))
}

/** Spec §2.1 writes the aura divisor as /200. It is not a balance.json key. */
const AURA_DIVISOR = 200

function auraFactor(stat: number | undefined): number {
  if (stat == null) return 1
  return 1 + stat / AURA_DIVISOR
}

/**
 * WP-13 手動棋盤普攻：同 v4.0 同源，但乘攻擊方人數（count）同武將光環。
 * 舊版只計單兵，令盾防 14 對所有非神獸兵種恆 0，秦營軟鎖。
 */
export function boardDamage(
  a: UnitSnapshot,
  d: UnitSnapshot,
  opts: { count?: number; morale?: number; attackerAtk?: number; defenderDef?: number } = {},
): number {
  const count = Math.max(1, Math.floor(opts.count ?? 1))
  const morale = opts.morale ?? catalog.formula.defaultMorale
  const atk = a.atk * auraFactor(opts.attackerAtk)
  const def = d.def * auraFactor(opts.defenderDef)
  const advantage = counterMultiplier(a.id, d.id)
  const raw = perUnitDamage(atk * advantage, def) * count * morale
  return Math.max(catalog.formula.minDamage, Math.floor(raw))
}

export function attackPrime(unitAtk: number, general: General | null): number {
  return unitAtk * auraFactor(general?.atk)
}

export function defensePrime(unitDef: number, general: General | null): number {
  return unitDef * auraFactor(general?.def)
}

export function calculateDamage(input: DamageInput): number {
  const atkPrime = attackPrime(input.atk, input.attackerGeneral)
  const defPrime = defensePrime(input.def, input.defenderGeneral)
  const advantage = input.retaliation
    ? 1
    : counterMultiplier(input.attackerType, input.defenderType, false)
  // 逐兵計：護甲最多吃掉 70% 攻擊，避免高防兵種免疫。
  const perUnit = Math.max(atkPrime * advantage - defPrime, atkPrime * advantage * ARMOR_PIERCE_FLOOR)
  const finalDamage = Math.max(perUnit * input.count, balance.DMG_FLOOR * input.count)
  // 與棋盤同一口徑：整數傷害，避免出現 8.4 這種顯示。
  return Math.max(Math.floor(finalDamage), 0)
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
