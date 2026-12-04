export type Side = "attacker" | "defender"

export type UnitType =
  | "cavalry"
  | "blade"
  | "beast"
  | "bow"
  | "scholar"
  | "halberd"
  | "shield"

export interface SkillRef {
  id: string
  name: string
  range: number
  power: number
  cooldown: number
  /** WP-20c：主動／被動；缺省視為主動。 */
  kind?: "active" | "passive"
  /** 精神力消耗。 */
  mp?: number
  /** 2009 技能效果代號。 */
  effect?: string
  desc?: string
  /** 主將等級解鎖門檻（缺省即按 `skillUnlock.ts` 查表）。 */
  unlockLevel?: number
}

/** WP-20c：2009 武將檔（六維＋品階＋系別＋精神力）。 */
export interface General {
  id: string
  name: string
  atk: number
  def: number
  skills?: SkillRef[]
  int?: number
  spi?: number
  spd?: number
  cmd?: number
  sys?: "brawler" | "strategist"
  tier?: string
  tierLabel?: string
  tierColor?: string
  level?: number
  spirit?: number
  spiritMax?: number
}

export interface Squad {
  id: string
  side: Side
  type: UnitType
  atk: number
  def: number
  count: number
  hp: number
  maxHp: number
  hpPer: number
  range: number
  move: number
  x: number
  y: number
  seq: number
  general: General | null
  /** WP-21 寶塔光環：暴擊率（0–1），只我方部隊帶。 */
  crit?: number
}

/** v4.0 combatant. Extra fields are allowed; these are the required ones. */
export interface UnitSnapshot {
  id: string
  atk: number
  def: number
  spd: number
  range: number
  hp: number
  side: Side
  /** Formation slot. Same side and speed: lower index acts first. */
  index?: number
  x?: number
  y?: number
}

export interface DamageInput {
  atk: number
  def: number
  count: number
  attackerType: UnitType
  defenderType: UnitType
  attackerGeneral: General | null
  defenderGeneral: General | null
  retaliation: boolean
}
