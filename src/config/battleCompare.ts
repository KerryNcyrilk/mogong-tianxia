/**
 * WP-35A-A：戰前敵我戰力對比＋兵種克制提示。
 * 純計算：不讀存檔以外狀態，UI 只負責排版。
 * 戰力口徑與棋盤同一張兵種數值表（SANDBOX_UNITS），武將攻防按 0.35 權重併入。
 */
import { SANDBOX_UNITS } from "../sandbox/scenario.ts"
import { battleGeneral } from "../general/engine.ts"
import { COUNTER_TARGET, canonicalUnitId } from "../combat/counter.ts"
import type { GeneralConfig, RosterState } from "../general/types.ts"
import type { Stage } from "../demo/types.ts"

export type CompareTone = "win" | "even" | "lose"

export const COMPARE_WIN_RATIO = 1.25
export const COMPARE_LOSE_RATIO = 0.85

/** 六兵種中文短名（與選關卡同口徑）。 */
export const UNIT_SHORT: Readonly<Record<string, string>> = {
  dao: "刀",
  ji: "戟",
  gong: "弓",
  dun: "盾",
  qi: "騎",
  xuezhe: "學",
  beast: "獸",
  blade: "刀",
  halberd: "戟",
  bow: "弓",
  shield: "盾",
  cavalry: "騎",
  scholar: "學",
}

/** 單格戰力：人數 ×（攻×1.15＋防×0.85＋每兵血×0.2）。 */
export function cellPower(unit: string, count: number, atkAdd = 0, defAdd = 0): number {
  const row = SANDBOX_UNITS[unit as keyof typeof SANDBOX_UNITS]
  if (!row || count <= 0) return 0
  return Math.round(count * ((row.atk + atkAdd) * 1.15 + (row.def + defAdd) * 0.85 + row.hpPer * 0.2))
}

/** 敵軍戰力：只按關卡編制。 */
export function enemyPower(stage: Stage): number {
  return stage.enemy.reduce((sum, draft) => sum + cellPower(draft.type, draft.count), 0)
}

/** 我方戰力：只計已編隊的格（武將＋兵種＋兵數齊）。 */
export function ourPower(roster: RosterState, config: GeneralConfig): number {
  let total = 0
  for (const slot of roster.formation) {
    if (!slot?.generalId || !slot.unit || slot.count <= 0) continue
    const general = battleGeneral(roster, slot.generalId, config)
    total += cellPower(slot.unit, slot.count, (general?.atk ?? 0) * 0.35, (general?.def ?? 0) * 0.35)
  }
  return total
}

/** 戰力對比：≥1.25 勝券在握、≥0.85 勢均力敵、其餘敵強我弱。 */
export function comparePower(ours: number, theirs: number): { tone: CompareTone; label: string; ratio: number } {
  if (theirs <= 0) return { tone: "win", label: "勝券在握", ratio: ours > 0 ? 99 : 0 }
  const ratio = ours / theirs
  if (ratio >= COMPARE_WIN_RATIO) return { tone: "win", label: "勝券在握", ratio }
  if (ratio >= COMPARE_LOSE_RATIO) return { tone: "even", label: "勢均力敵", ratio }
  return { tone: "lose", label: "敵強我弱", ratio }
}

/** 敵方主力兵種（兵數最多；同數取編制較前）。 */
export function mainEnemyUnit(stage: Stage): { type: string; count: number } | null {
  let best: { type: string; count: number } | null = null
  for (const draft of stage.enemy) {
    if (!best || draft.count > best.count) best = { type: draft.type, count: draft.count }
  }
  return best
}

const ADVANTAGE_OVER: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(COUNTER_TARGET).map(([attacker, defender]) => [defender, attacker]),
)

export interface CounterHint {
  /** 敵主力兵種 canonical id（dao/ji/gong/dun/qi/xuezhe）。 */
  main: string
  mainName: string
  /** 推薦克制兵種 canonical id；野獸等不在環內回 null。 */
  counter: string | null
  counterName: string
  note: string
}

/**
 * WP-60B：`unlocked` 傳入當前已解鎖兵種（canonical id）時，克制建議只推可用的兵；
 * 理想克制兵尚未解鎖則只提示敵主力與正面打法，避免 S1 一味推「學兵」（學者要書院 Lv.1）。
 */
export function counterHint(stage: Stage, unlocked?: ReadonlySet<string>): CounterHint | null {
  const main = mainEnemyUnit(stage)
  if (!main) return null
  const canon = canonicalUnitId(main.type)
  const mainName = UNIT_SHORT[canon] ?? canon
  const ideal = ADVANTAGE_OVER[canon] ?? null
  const counter = ideal && unlocked && !unlocked.has(ideal) ? null : ideal
  if (ideal && !counter) {
    return {
      main: canon,
      mainName,
      counter: null,
      counterName: UNIT_SHORT[ideal] ?? ideal,
      note: `敵主力 ${mainName}（${main.count}）· 克制兵種${UNIT_SHORT[ideal] ?? ideal}兵尚未解鎖，先以刀兵正面推進`,
    }
  }
  if (!counter) {
    return { main: canon, mainName, counter: null, counterName: "", note: `敵主力 ${mainName}（${main.count}）· 獸兵不受兵種克制左右，備足兵力硬撼` }
  }
  const counterName = UNIT_SHORT[counter] ?? counter
  return {
    main: canon,
    mainName,
    counter,
    counterName,
    note: `敵主力 ${mainName}（${main.count}）· 推薦 ${counterName}兵克制（×1.25）`,
  }
}

/** UI 一次取齊：我方、敵方、判定、克制。 */
export function stageCompare(
  stage: Stage,
  roster: RosterState | null,
  config: GeneralConfig | null,
  unlocked?: ReadonlySet<string>,
) {
  const ours = roster && config ? ourPower(roster, config) : 0
  const theirs = enemyPower(stage)
  return { ours, theirs, verdict: comparePower(ours, theirs), hint: counterHint(stage, unlocked) }
}

/** P1 推薦兵力：以當前編隊每兵平均戰力推算打平所需人數；未編隊以刀兵戰力估。 */
export function recommendedTroops(stage: Stage, roster: RosterState | null, config: GeneralConfig | null): number {
  const theirs = enemyPower(stage)
  const ours = roster && config ? ourPower(roster, config) : 0
  const troops = roster
    ? roster.formation.reduce((sum, slot) => (slot?.generalId ? sum + Math.max(0, slot.count) : sum), 0)
    : 0
  const perTroop = ours > 0 && troops > 0 ? ours / troops : cellPower("blade", 1)
  return Math.max(1, Math.ceil(theirs / Math.max(1, perTroop)))
}

/**
 * 出戰「兵馬未足」防呆判定：
 * 僅在 ① 無兵 ② 有已編隊武將帶 0 兵 ③ 兵數低於推薦兵力且戰力低於敵軍 時才提醒。
 */
export function isArmyUnderstrength({
  ours,
  idleCount,
  recTroops,
  enemyTotal,
  ourPower: ourPwr,
  enemyPower: enemyPwr,
}: {
  ours: number
  idleCount: number
  recTroops: number
  enemyTotal: number
  ourPower: number
  enemyPower: number
}): boolean {
  if (ours <= 0 || idleCount > 0) return true
  const target = recTroops > 0 ? recTroops : enemyTotal
  return ours < target && ourPwr < enemyPwr
}
