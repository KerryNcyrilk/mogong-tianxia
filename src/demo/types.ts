import type { UnitType } from "../combat/types.ts"

/** B7 可玩 Demo 閉環的唯一資料契約：data/stages.json。 */

export interface EnemyDraft {
  type: UnitType
  count: number
  x: number
  y: number
}

export interface Stage {
  id: string
  name: string
  level: number
  note: string
  enemy: EnemyDraft[]
  /** WP-27A：戰前古風對白（逐行，出征頁顯示）。 */
  briefing?: string[]
  /** WP-27A：首通聲望獎勵（未接資源前只作顯示與結算上報）。 */
  prestige?: number
}

export interface SettleRules {
  winExpPerEnemy: number
  winCoinPerEnemy: number
  loseExpPerEnemy: number
  woundPctOnLose: number
  retreatKeepPct: number
  moraleWin: number
  moraleLose: number
}

export interface StageFile {
  schemaVersion: string
  source: string
  grid: { cols: number; rows: number }
  attacker: { positions: { x: number; y: number }[] }
  stages: Stage[]
  settle: SettleRules
}

export interface DeployedSlot {
  slotIndex: number
  generalId: string
  unit: string
  count: number
  squadId: string
  hpPer: number
}

export type ExpeditionReason = "empty-formation" | "unknown-unit" | "unknown-stage"

export type SettleOutcome = "win" | "lose" | "retreat"

export interface SettleReport {
  outcome: SettleOutcome
  enemyDeployed: number
  enemyKilled: number
  expTotal: number
  expPerGeneral: number
  levels: { generalId: string; name: string; from: number; to: number }[]
  lootCoin: number
  /** WP-62A：S1–S3 首通禮包或重打／掃蕩資源掉落（已入賬；可突破倉容）。 */
  bonusResources?: Partial<Record<"coin" | "food" | "wood" | "iron" | "stone", number>>
  /** WP-62A：本次是否發放首通資源禮包。 */
  firstClearReward?: boolean
  returned: number
  lost: number
  /** 陣勢流派 ID（balance／spear／guard）；未套用主戰陣勢時為 undefined。 */
  formationPref?: "balance" | "spear" | "guard"
  /** 守禦陣：自折損兵力救回並歸入兵營池的傷兵數。 */
  woundedReturned?: number
  /** item:56 醫館：自剩餘折損兵力搶救入醫館傷兵床的人數。 */
  hospitalized?: number
  /** item:56 醫館：因病床已滿而轉為永久陣亡的溢出傷兵數。 */
  infirmaryOverflow?: number
  /** 鋒矢陣：主動撤退額外扣除的折損兵數。 */
  retreatPenaltyLost?: number
  /** 平衡陣：勝場戰利品／資源／掉率／經驗加成百分比（如 20）。 */
  formationBonusPct?: number
  /** 戰敗保護生效時的返還比例（0.9／0.7／0.5）；未生效為 undefined。 */
  guardPct?: number
  moraleFrom: number
  moraleTo: number
}
