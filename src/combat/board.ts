import boardRules from "../../data/boardMove.json" with { type: "json" }
import { atkTraitMultiplier, piercesDefense, takenTraitMultiplier } from "./traits.ts"
import catalog from "../../data/units.json" with { type: "json" }
import { boardDamage } from "./damage.ts"
import { canonicalUnitId, counterMultiplier } from "./counter.ts"
import { cellKey, inBounds } from "./grid.ts"
import { modifierOf, terrainAt, terrainBlocks, terrainBoostsRanged, type StageModifier } from "../config/stageModifiers.ts"
import { isUnitSkillUnlocked } from "../config/skillUnlock.ts"
import { ARROW_TOWER_MAX_X, WALL_BREACH_MAX_X, siegeGateBreachDamage } from "../config/northGateSiege.ts"
import type { General, Side, SkillRef, Squad, UnitType } from "./types.ts"
import { formationEffectsOf, type FormationPref } from "../general/formationPref.ts"
import { loadMonarchBonus } from "../config/monarch.ts"

/** B2 手動棋盤戰棋（12×8）。規則真源：data/boardMove.json。 */

export interface BoardUnit {
  id: string
  side: Side
  type: UnitType
  atk: number
  def: number
  spd: number
  hp: number
  maxHp: number
  range: number
  move: number
  /**
   * 存活帶兵人數（P0：由血池 `hp / hpPer` 向上取整，每次扣血即同步）。
   * 傷害按此數縮放，故損兵後攻擊力自然下降。
   */
  count: number
  /** 初始出戰兵數（供兼愛非攻等治療回兵封頂）。 */
  initial?: number
  /** 每兵生命。`hp = 初始人數 × hpPer` 是總血池，`count` 只記當前存活兵數。 */
  hpPer: number
  x: number
  y: number
  index: number
  generalAtk: number
  generalDef: number
  /** B6：武將技能（WP-20c 起帶 mp／effect／kind，主動技能由棋盤真實結算）。 */
  skills: SkillRef[]
  /** 技能冷卻剩餘回合，鍵為技能 id。 */
  cd: Record<string, number>
  /** WP-20c：出戰武將完整檔（六維／品階／精神力），無武將為 null。 */
  general?: General | null
  /** 混亂剩餘回合（疑兵惑敵）：混亂者本輪不出手。 */
  confused?: number
  /** 防禦增益剩餘回合（鐵壁固守）：def ×1.5。 */
  defBuff?: number
  /** 降防剩餘回合（連環妙計）：def ×0.8。 */
  defDebuff?: number
  /** 計策傷害加成（墨家謀略 +10%）。 */
  skillBoost?: number
  /** WP-21 寶塔光環：暴擊率（0–1）。 */
  crit?: number
  /** 弓兵拉弓／學者詠唱：完成準備後才可普攻；準備狀態完成一次後永久保持。 */
  charged?: boolean
  /**
   * Phase 2：手動怒氣（0–RAGE_MAX）。只在造成或承受傷害時 +1，滿了才可手動施放既有技能。
   * 託管不讀、不花這個值。
   */
  rage?: number
}

export type BoardReason =
  | "not-your-turn"
  | "out-of-range"
  | "blocked"
  | "no-skill"
  | "cooling"
  | "no-mp"
  | "no-rage"
  | "skill-locked"
  /** WP-61C：前線（刀兵／盾兵）尚未全部行動，後排被鎖。 */
  | "frontline-first"
  /** 弓兵／學者尚未拉弓或詠唱。 */
  | "not-charged"

export type Command =
  | { type: "move"; unitId: string; to: { x: number; y: number } }
  | { type: "attack"; unitId: string; targetId: string }
  | { type: "charge"; unitId: string }
  | { type: "wait"; unitId: string }
  | { type: "undoMove"; unitId: string }
  | { type: "skill"; unitId: string; skillId: string; targetId: string; asUltimate?: boolean; aim?: { x: number; y: number } }
  | { type: "toggleAuto"; enabled: boolean }

export interface BoardLog {
  turn: number
  side: Side
  unitId: string
  kind: "move" | "undo-move" | "attack" | "charge" | "wait" | "auto" | "skill" | "retreat"
  to?: { x: number; y: number }
  targetId?: string
  skillId?: string
  /**
   * 本次**真實扣減的血量**：已經封頂於目標剩餘血池（`hp = count × hpPer`）。
   * 戰報、飄字不得再現未夾減的原始傷害。
   */
  damage?: number
  /**
   * P0：本次**真實損兵數**（血池換算，向上取整）。畫面飄字與戰報的「-N 兵」直接讀這個值，
   * 與 `damage` 同一次結算產生，確保「打幾多、飄幾多、扣幾多」同源。
   */
  loss?: number
  /** WP-21：本次傷害是否暴擊。 */
  crit?: boolean
  /** WP-26B：本次治療量（回血技能預留；無此值即非治療）。 */
  heal?: number
  /** 拉弓／詠唱戰報用。 */
  chargeType?: "bow" | "scholar"
}

/** 北門烽火：箭塔本回合的齊射結果（只保留最後一次，供 UI 播報）。 */
export interface SiegeTowerEvent {
  turn: number
  targetId: string
  targetType: UnitType
  damage: number
  /** P0：齊射實際射殺的兵數（與戰報／飄字同源）。 */
  loss: number
  killed: boolean
}

/** 北門烽火：本回合城門受創匯總（貼門敵軍總數與總傷害）。 */
export interface SiegeBreachEvent {
  turn: number
  attackers: number
  damage: number
}

/** 開局注入的守城參數（由 `northGateSiege` 的戰役計畫提供）。 */
export interface SiegeBoardInit {
  wave: number
  waveName: string
  tierLabel: string
  wallLevel: number
  wallMaxHp: number
  wallReduce?: number
  allyDamageReduce?: number
  arrowZoneMaxX?: number
  breachMaxX?: number
  towerDamage: number
  bossCell?: { x: number; y: number } | null
}

/** 棋盤上的守城狀態（城防耐久、箭塔射界、貼門列）。 */
export interface SiegeBoardState {
  wave: number
  waveName: string
  tierLabel: string
  wallLevel: number
  wallMaxHp: number
  wallHp: number
  wallReduce: number
  allyDamageReduce: number
  arrowZoneMaxX: number
  breachMaxX: number
  towerDamage: number
  lastTowerEvent: SiegeTowerEvent | null
  lastBreachEvent: SiegeBreachEvent | null
}

export interface BoardState {
  units: BoardUnit[]
  turn: number
  side: Side
  auto: boolean
  acted: string[]
  log: BoardLog[]
  over: Side | null
  /** B7 §2.3：主動撤退判負，戰後按 70% 回兵結算。 */
  retreated?: boolean
  /** WP-40：本局關卡 id（決定地形／詞綴／勝利條件）；缺省即標準全殲。 */
  stageId?: string
  /** WP-40：斬首／護盾用的敵主將單位 id（開局按關卡主將格解析）。 */
  bossId?: string | null
  /** WP-40：王師護盾的左右親衛單位 id。 */
  guardIds?: string[]
  /** WP-40：狹道伏兵是否已出。 */
  ambushSpawned?: boolean
  /** 北門烽火：守城戰役狀態（標準戰役為 undefined）。 */
  siege?: SiegeBoardState
  /** 方向一：主戰陣勢偏好（開局寫入；鋒矢陣首回合我軍全體移動 +1）。 */
  formationPref?: FormationPref
  /**
   * WP-53F 兩步制：本回合已移動、尚未出手的部隊與其原格。
   * 有值時同一支部隊仍可 attack／skill／wait，也可 undoMove 退回原位。
   */
  pendingMove?: { unitId: string; x: number; y: number } | null
}

export interface ApplyResult {
  state: BoardState
  ok: boolean
  reason: BoardReason | null
}

export const MOVE_BY_TYPE: Record<UnitType, number> = boardRules.move as Record<UnitType, number>

/**
 * 手動怒氣上限。滿怒要 3 次交鋒，對齊既有技能冷卻 2–3 回合的節奏。
 * 不是新的傷害係數：每次造成或承受傷害只 +1，與傷害數字無關。
 */
export const RAGE_MAX = 3

function bumpRage(unit: BoardUnit): void {
  if (unit.side !== "attacker") return
  unit.rage = Math.min(RAGE_MAX, (unit.rage ?? 0) + 1)
}

const DIRS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
]

/** units.json 的兵種 spd（grid 舊名先映射到 v4.0 id）；神獸等未列兵種回 50。 */
export function speedOf(type: UnitType): number {
  const target = canonicalUnitId(type)
  const row = (catalog.units as ReadonlyArray<{ id: string; spd: number }>).find((unit) => unit.id === target)
  return row ? row.spd : 50
}

export function manhattan(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
}

/* ───────────────────────────── WP-40：關卡差異化 ───────────────────────────── */

function stageRule(state: BoardState): StageModifier | null {
  return state.stageId ? modifierOf(state.stageId) : null
}

/** 某格地形（無關卡或非地形格回 null）。 */
export function cellTerrain(state: BoardState, x: number, y: number) {
  return state.stageId ? terrainAt(state.stageId, x, y) : null
}

/** 遠程＝基礎射程 ≥2（弓／學者）。 */
function isRanged(unit: BoardUnit): boolean {
  return unit.range >= 2
}

/**
 * WP-40 地形①：高地／箭樓的遠程加成——射程 +1；
 * 另加關隘箭雨（首回合敵遠程射程 +1）。
 */
export function effectiveRange(state: BoardState, unit: BoardUnit): number {
  let range = unit.range
  const ground = cellTerrain(state, unit.x, unit.y)
  if (ground && terrainBoostsRanged(ground.kind) && isRanged(unit)) range += 1
  const rule = stageRule(state)
  if (rule?.affix.effect === "arrowRain" && state.turn === 1 && unit.side === "defender" && isRanged(unit)) {
    range += rule.affix.value ?? 1
  }
  return range
}

/** WP-40：移動力——開闊平原騎兵 +1、泥濘水澤騎兵 -1（步弓不受限）；鋒矢陣首回合我軍全體 +1。 */
export function effectiveMove(state: BoardState, unit: BoardUnit): number {
  const rule = stageRule(state)
  let move = unit.move
  if (unit.type === "cavalry" && rule) {
    if (rule.affix.effect === "openPlain") move += rule.affix.value ?? 1
    if (rule.affix.effect === "mud") move -= rule.affix.value ?? 1
  }
  if (state.turn === 1 && unit.side === "attacker" && state.formationPref) {
    move += formationEffectsOf(state.formationPref).turn1AllyMoveBonus
  }
  return Math.max(1, move)
}

/** 攻方地形／詞綴加成：高地遠程 ×1.15；火牛奇陣每 3 回合敵衝鋒 ×1.2。 */
function attackerMul(state: BoardState, unit: BoardUnit): number {
  let mul = 1
  const ground = cellTerrain(state, unit.x, unit.y)
  if (ground && terrainBoostsRanged(ground.kind) && isRanged(unit)) mul *= 1.15
  const rule = stageRule(state)
  if (rule?.affix.effect === "fireOx" && unit.side === "defender" && state.turn % 3 === 0) {
    mul *= 1 + (rule.affix.value ?? 0.2)
  }
  return mul
}

/** 守方受擊地形減傷：密林 ×0.8；守城我方再吃天時冬季守城減傷（-20%）。 */
function takenMul(state: BoardState, unit: BoardUnit): number {
  const ground = cellTerrain(state, unit.x, unit.y)
  let mul = ground?.kind === "forest" ? 0.8 : 1
  if (state.siege && unit.side === "attacker" && state.siege.allyDamageReduce > 0) {
    mul *= Math.max(0.25, 1 - state.siege.allyDamageReduce)
  }
  return mul
}

/** 王師護盾：左右親衛未清前，主將減傷 30%。 */
function shieldMul(state: BoardState, target: BoardUnit): number {
  const rule = stageRule(state)
  if (rule?.affix.effect !== "royalShield") return 1
  if (!state.bossId || target.id !== state.bossId) return 1
  const guardsAlive = (state.guardIds ?? []).some((id) => {
    const guard = state.units.find((item) => item.id === id)
    return guard != null && guard.hp > 0
  })
  return guardsAlive ? 1 - (rule.affix.value ?? 0.3) : 1
}

/** 依關卡主將格／親衛格，把座標解析成開局單位 id。 */
function resolveLeaders(state: BoardState, rule: StageModifier | null): Pick<BoardState, "bossId" | "guardIds"> {
  if (!rule) return { bossId: null, guardIds: [] }
  const idAt = (cell: { x: number; y: number } | undefined): string | null => {
    if (!cell) return null
    const unit = state.units.find((item) => item.side === "defender" && item.x === cell.x && item.y === cell.y)
    return unit ? unit.id : null
  }
  const guardIds = (rule.victory.guards ?? []).map(idAt).filter((id): id is string => id != null)
  return { bossId: idAt(rule.victory.boss), guardIds }
}


/** 真實存活兵數：力竭為 0，否則不超過出戰人數，且按每兵生命向上取整。 */
export function aliveTroops(unit: Pick<BoardUnit, "hp" | "count" | "hpPer">): number {
  if (unit.hp <= 0) return 0
  return Math.min(unit.count, Math.ceil(unit.hp / Math.max(1, unit.hpPer)))
}

/** 一次扣血的結算結果：實際扣血量、實際損兵、是否力竭。 */
export interface HpDamageResult {
  /** 實際扣減的血量（已封頂於剩餘血池）。 */
  hp: number
  /** 實際損兵數（結算前後存活兵數差）。 */
  loss: number
  killed: boolean
}

/**
 * P0 戰鬥血池真源：**全場唯一**扣血入口。
 *
 * - 血池是連續總量 `hp = count × hpPer`，每次只做一次減法，殘餘傷害留在池內，
 *   不存在「逐擊 floor(傷害 ÷ 每兵血) 吞掉尾數」。
 * - 單擊傷害 ≥ 剩餘總血 → `hp` 直接歸 0、`count` 歸 0，整隊陣亡退場。
 * - 回傳的 `hp` 與 `loss` 就是戰報／飄字要顯示的數，呼叫端不得再用未夾減的原值。
 */
export function applyHpDamage(unit: BoardUnit, rawDamage: number): HpDamageResult {
  const before = aliveTroops(unit)
  const hpLoss = Math.min(Math.max(0, unit.hp), Math.max(0, Math.round(rawDamage)))
  unit.hp = Math.max(0, unit.hp - hpLoss)
  // nextCount = ceil(nextHp / unitHp)：每次扣血即同步存活兵數，殘血兵不會被 floor 吞走。
  unit.count = unit.hp <= 0 ? 0 : Math.min(unit.count, Math.max(1, Math.ceil(unit.hp / Math.max(1, unit.hpPer))))
  const loss = Math.max(0, before - unit.count)
  return { hp: hpLoss, loss, killed: unit.hp === 0 }
}

function unitFromSquad(squad: Squad, index: number): BoardUnit {
  const count = Math.max(1, squad.count)
  const hpPer = Math.max(1, squad.hpPer || 1)
  // P0：血池一律以「人數 × 每兵生命」重建，入場資料的 maxHp 不得另開小帳。
  const pool = count * hpPer
  return {
    id: squad.id,
    side: squad.side,
    type: squad.type,
    atk: squad.atk,
    def: squad.def,
    spd: speedOf(squad.type),
    hp: Math.max(0, Math.min(pool, Math.round(squad.hp))),
    maxHp: pool,
    range: squad.range,
    move: MOVE_BY_TYPE[squad.type] ?? 2,
    count,
    initial: count,
    hpPer,
    x: squad.x,
    y: squad.y,
    index,
    generalAtk: squad.general?.atk ?? 0,
    generalDef: squad.general?.def ?? 0,
    crit: squad.crit ?? 0,
    skills: squad.general?.skills ?? [],
    cd: {},
    general: squad.general ? { ...squad.general, skills: (squad.general.skills ?? []).map((skill) => ({ ...skill })) } : null,
  }
}

/**
 * WP-20c 被動：戰魂光環（全軍攻 +8%）／墨家謀略（精神力上限 +15%、計策傷害 +10%）。
 * 只作用於持有該武將的一方，於開局一次性套用。
 */
function applyPassives(units: BoardUnit[]): BoardUnit[] {
  const owners = units.filter((unit) => unit.general?.skills?.some((skill) => skill.kind === "passive"))
  for (const owner of owners) {
    const general = owner.general
    if (!general) continue
    // 被動光環同樣受解鎖門檻管：未達 Lv.15 的戰魂／謀略不得生效。
    const has = (effect: string) =>
      (general.skills ?? []).some((skill) => skill.effect === effect && isUnitSkillUnlocked(general.level, skill.id))
    if (has("zhanhun")) {
      for (const unit of units) {
        if (unit.side !== owner.side) continue
        unit.atk = Math.round(unit.atk * 1.08)
      }
    }
    if (has("mouyi")) {
      const max = Math.round((general.spiritMax ?? 120) * 1.15)
      general.spiritMax = max
      general.spirit = Math.min(max, general.spirit ?? max)
      owner.skillBoost = 1.1
    }
  }
  return units
}

/** WP-40：帶 `stageId` 即套用該關地形／詞綴／勝利條件；缺省與舊版完全一致。 */
export function createBoard(
  squads: readonly Squad[],
  stageId?: string,
  siegeInit?: SiegeBoardInit,
  formationPref?: FormationPref,
): BoardState {
  const units = applyPassives(squads.map(unitFromSquad))
  const seen = new Set<string>()
  for (const unit of units) {
    if (!inBounds(unit.x, unit.y)) throw new Error(`out-of-bounds:${unit.id}`)
    const key = cellKey(unit.x, unit.y)
    if (seen.has(key)) throw new Error(`occupied:${key}`)
    seen.add(key)
  }
  const base: BoardState = {
    units,
    turn: 1,
    side: "attacker",
    auto: false,
    acted: [],
    log: [],
    over: null,
    stageId,
    ...(formationPref ? { formationPref } : {}),
  }
  const rule = stageRule(base)
  const resolved: BoardState = { ...base, ...resolveLeaders(base, rule) }
  if (!siegeInit) return resolved

  // 敵將座標：關卡詞綴已指定主將就不覆寫；否則由攻城編成指定。
  let bossId = resolved.bossId ?? null
  if (bossId == null && siegeInit.bossCell) {
    const cell = siegeInit.bossCell
    const bossUnit = resolved.units.find((unit) => unit.side === "defender" && unit.x === cell.x && unit.y === cell.y)
    bossId = bossUnit ? bossUnit.id : null
  }

  const siege: SiegeBoardState = {
    wave: siegeInit.wave,
    waveName: siegeInit.waveName,
    tierLabel: siegeInit.tierLabel,
    wallLevel: siegeInit.wallLevel,
    wallMaxHp: Math.max(1, Math.round(siegeInit.wallMaxHp)),
    wallHp: Math.max(1, Math.round(siegeInit.wallMaxHp)),
    wallReduce: siegeInit.wallReduce ?? 0,
    allyDamageReduce: Math.max(0, Math.min(0.75, siegeInit.allyDamageReduce ?? 0)),
    arrowZoneMaxX: siegeInit.arrowZoneMaxX ?? ARROW_TOWER_MAX_X,
    breachMaxX: siegeInit.breachMaxX ?? WALL_BREACH_MAX_X,
    towerDamage: siegeInit.towerDamage,
    lastTowerEvent: null,
    lastBreachEvent: null,
  }
  return { ...resolved, bossId, siege }
}

export function alive(units: readonly BoardUnit[], side?: Side): BoardUnit[] {
  return units.filter((unit) => unit.hp > 0 && (side == null || unit.side === side))
}

export function clone(state: BoardState): BoardState {
  return {
    ...state,
    units: state.units.map((unit) => ({
      ...unit,
      cd: { ...unit.cd },
      general: unit.general ? { ...unit.general, skills: (unit.general.skills ?? []).map((skill) => ({ ...skill })) } : null,
    })),
    acted: [...state.acted],
    log: [...state.log],
    siege: state.siege
      ? {
          ...state.siege,
          lastTowerEvent: state.siege.lastTowerEvent ? { ...state.siege.lastTowerEvent } : null,
          lastBreachEvent: state.siege.lastBreachEvent ? { ...state.siege.lastBreachEvent } : null,
        }
      : undefined,
  }
}

/** 四方向一格一步；被佔格不可穿越，可繞行。 */
export function reachable(state: BoardState, unitId: string): Map<string, number> {
  const unit = state.units.find((item) => item.id === unitId)
  const out = new Map<string, number>()
  if (!unit || unit.hp <= 0) return out
  const blocked = new Set<string>()
  for (const other of state.units) {
    if (other.hp > 0 && other.id !== unit.id) blocked.add(cellKey(other.x, other.y))
  }
  const start = cellKey(unit.x, unit.y)
  out.set(start, 0)
  const limit = effectiveMove(state, unit)
  const queue: Array<{ x: number; y: number; steps: number }> = [{ x: unit.x, y: unit.y, steps: 0 }]
  while (queue.length > 0) {
    const current = queue.shift()
    if (!current || current.steps >= limit) continue
    for (const dir of DIRS) {
      const next = { x: current.x + dir.x, y: current.y + dir.y, steps: current.steps + 1 }
      if (!inBounds(next.x, next.y)) continue
      const key = cellKey(next.x, next.y)
      if (blocked.has(key) || out.has(key)) continue
      const ground = cellTerrain(state, next.x, next.y)
      if (ground && terrainBlocks(ground.kind)) continue
      out.set(key, next.steps)
      queue.push(next)
    }
  }
  return out
}

/**
 * WP-26A2：由單位腳底到目標格的最短路徑（同 `reachable` 同一障礙規則）。
 * 回傳由起點到終點（含兩端）嘅格座標；目標不可達或原地回 null。
 */
export function pathTo(
  state: BoardState,
  unitId: string,
  to: { x: number; y: number },
): { x: number; y: number }[] | null {
  const unit = state.units.find((item) => item.id === unitId)
  if (!unit || unit.hp <= 0) return null
  const dist = reachable(state, unitId)
  const target = cellKey(to.x, to.y)
  const steps = dist.get(target)
  if (steps == null || steps <= 0) return null
  const path: { x: number; y: number }[] = [{ x: to.x, y: to.y }]
  let current = { x: to.x, y: to.y }
  for (let guard = 0; guard < steps; guard += 1) {
    const level = dist.get(cellKey(current.x, current.y))
    if (level == null) return null
    const prev = DIRS.map((dir) => ({ x: current.x + dir.x, y: current.y + dir.y })).find(
      (cell) => dist.get(cellKey(cell.x, cell.y)) === level - 1,
    )
    if (!prev) return null
    current = prev
    path.unshift(prev)
  }
  return path
}

/** WP-20c 出手排序：兵種速度 ×4 + 武將神速 ÷2（神速高者全軍先動）。 */
export function initiativeScore(unit: BoardUnit): number {
  return unit.spd * 4 + Math.round((unit.general?.spd ?? 0) / 2)
}

function order(side: Side, units: readonly BoardUnit[]): BoardUnit[] {
  return units
    .filter((unit) => unit.side === side && unit.hp > 0)
    .slice()
    .sort((a, b) => {
      const byScore = initiativeScore(b) - initiativeScore(a)
      if (byScore !== 0) return byScore
      if (a.spd !== b.spd) return b.spd - a.spd
      if (a.index !== b.index) return a.index - b.index
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
    })
}

/** 同速攻方先行（錨點 E）：攻方全部行動完，才輪到守方。 */
export function initiative(state: BoardState): BoardUnit[] {
  return order(state.side, state.units)
}

/** WP-61C：前線兵種＝刀兵、盾兵。玩家回合必須先讓前排全部行動，後排才可出手／移動。 */
export const FRONTLINE_TYPES: readonly UnitType[] = ["blade", "shield"]

export function isFrontlineUnit(unit: Pick<BoardUnit, "side" | "type">): boolean {
  return unit.side === "attacker" && FRONTLINE_TYPES.includes(unit.type)
}

/** 仍有前排未行動（存活、未被混亂）時回傳該部隊 id；否則 null。 */
export function frontlinePendingId(state: BoardState): string | null {
  if (state.side !== "attacker") return null
  const pending = initiative(state).find(
    (unit) => isFrontlineUnit(unit) && !state.acted.includes(unit.id) && (unit.confused ?? 0) <= 0,
  )
  return pending ? pending.id : null
}

/** 弓兵需拉弓、學者需詠唱，完成準備後才可普攻。 */
export function needsCharge(type: UnitType): boolean {
  return type === "bow" || type === "scholar"
}

export function chargeVerb(type: UnitType): "拉弓" | "詠唱" | null {
  if (type === "bow") return "拉弓"
  if (type === "scholar") return "詠唱"
  return null
}

export function activeUnitId(state: BoardState): string | null {
  // WP-61C：預設焦點先給前排（刀兵／盾兵），前排清空後才輪到後排，與命令守衛同一口徑。
  const front = frontlinePendingId(state)
  if (front) return front
  const pending = initiative(state).find((unit) => !state.acted.includes(unit.id) && !(unit.confused && unit.confused > 0))
  return pending ? pending.id : null
}

/** WP-40：勝敗判定（純函數，供 checkOver 與單測共用）。 */
export function outcomeOf(state: BoardState): Side | null {
  const attackers = alive(state.units, "attacker").length
  const defenders = alive(state.units, "defender").length
  if (attackers === 0) return "defender"
  // 北門烽火：城防耐久歸 0 即判敗北（先於斬首／堅守等關卡條件）。
  if (state.siege && state.siege.wallHp <= 0) return "defender"
  const rule = stageRule(state)
  // WP-40 ③：斬首主將——敵主將倒下即勝，不必清光雜兵。
  if (rule?.victory.kind === "decapitate" && state.bossId) {
    const boss = state.units.find((unit) => unit.id === state.bossId)
    if (boss && boss.hp <= 0) return "attacker"
  }
  if (defenders === 0) return "attacker"
  // WP-40 ③：堅守 N 回合——撐過敵軍攻勢即勝。
  if (rule?.victory.kind === "hold" && state.turn > (rule.victory.rounds ?? 6)) return "attacker"
  // WP-40 ②：破釜沉舟——逾限未破城即判敗。
  if (rule?.affix.effect === "turnLimit" && state.turn > (rule.affix.value ?? 12)) return "defender"
  return null
}

function checkOver(state: BoardState): BoardState {
  const over = outcomeOf(state)
  return over ? { ...state, over } : state
}

/**
 * 北門烽火：回合結束城牆箭塔自動齊射。
 * 射界＝城門前 `x = 0..arrowZoneMaxX`；優先射最貼門（x 最小）者，同列補刀殘血，
 * 再以 y／id 穩定排序。擊殺最後一支敵軍即由 checkOver 直接判勝。
 */
export function resolveArrowTowerVolley(state: BoardState): BoardState {
  const siege = state.siege
  if (!siege) return state
  const targets = state.units.filter(
    (unit) => unit.side === "defender" && unit.hp > 0 && unit.x <= siege.arrowZoneMaxX,
  )
  if (targets.length === 0) {
    if (!siege.lastTowerEvent) return state
    return { ...state, siege: { ...siege, lastTowerEvent: null } }
  }
  const target = targets
    .slice()
    .sort((a, b) => a.x - b.x || a.hp - b.hp || a.y - b.y || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))[0]
  if (!target) return state

  const dealt = Math.min(target.hp, Math.max(0, Math.round(siege.towerDamage)))
  // P0：箭塔齊射走同一條血池入口，戰報與飄字讀實際扣血／損兵。
  const shot: BoardUnit = { ...target }
  const applied = applyHpDamage(shot, dealt)
  const units = state.units.map((unit) => (unit.id === target.id ? shot : unit))
  const event: SiegeTowerEvent = { turn: state.turn, targetId: target.id, targetType: target.type, damage: applied.hp, loss: applied.loss, killed: applied.killed }
  const entry: BoardLog = {
    turn: state.turn,
    side: "attacker",
    unitId: "城牆箭塔",
    kind: "skill",
    skillId: "箭塔齊射",
    targetId: target.id,
    damage: applied.hp,
    loss: applied.loss,
  }
  return checkOver({ ...state, units, log: [...state.log, entry], siege: { ...siege, lastTowerEvent: event } })
}

/**
 * 北門烽火：貼門列（`x <= breachMaxX`）敵軍合力破城，扣減城防耐久。
 * 傷害先經 `siegeGateBreachDamage` 計兵種／距離／剩血，再套城牆減傷；城防歸 0 判敗北。
 */
export function resolveWallBreach(state: BoardState): BoardState {
  const siege = state.siege
  if (!siege) return state
  const attackers = state.units.filter(
    (unit) => unit.side === "defender" && unit.hp > 0 && unit.x <= siege.breachMaxX,
  )
  if (attackers.length === 0) {
    if (!siege.lastBreachEvent) return state
    return { ...state, siege: { ...siege, lastBreachEvent: null } }
  }
  const total = attackers.reduce((acc, unit) => acc + siegeGateBreachDamage(unit, siege.wallReduce), 0)
  if (total <= 0) return state

  const wallHp = Math.max(0, siege.wallHp - total)
  const event: SiegeBreachEvent = { turn: state.turn, attackers: attackers.length, damage: total }
  const entry: BoardLog = {
    turn: state.turn,
    side: "defender",
    unitId: "北門城防",
    kind: "skill",
    skillId: "城門受創",
    targetId: "北門城防",
    damage: total,
  }
  return checkOver({ ...state, log: [...state.log, entry], siege: { ...siege, wallHp, lastBreachEvent: event } })
}

/** WP-40 ①：火油陣——停駐該格者每回合結算時損失 8% 兵力。 */
function burnOil(state: BoardState): BoardState {
  if (!state.stageId) return state
  const hits = state.units.filter((unit) => unit.hp > 0 && cellTerrain(state, unit.x, unit.y)?.kind === "oil")
  if (hits.length === 0) return state
  const units: BoardUnit[] = []
  const log: BoardLog[] = []
  for (const unit of state.units) {
    if (!hits.includes(unit)) {
      units.push(unit)
      continue
    }
    const burn: BoardUnit = { ...unit }
    const applied = applyHpDamage(burn, Math.max(1, Math.round(unit.maxHp * 0.08)))
    units.push(burn)
    log.push({
      turn: state.turn,
      side: unit.side,
      unitId: "-",
      kind: "skill",
      skillId: "火油陣",
      targetId: unit.id,
      damage: applied.hp,
      loss: applied.loss,
    })
  }
  return { ...state, units, log: [...state.log, ...log] }
}

/** WP-40 ②：狹道伏兵——第 2 回合敵側翼增援一小隊刀兵。 */
function spawnAmbush(state: BoardState): BoardState {
  const rule = stageRule(state)
  if (rule?.affix.effect !== "ambush" || state.ambushSpawned || state.turn < 2) return state
  const template = state.units.find((unit) => unit.side === "defender" && unit.hp > 0)
  if (!template) return { ...state, ambushSpawned: true }
  const occupied = new Set(state.units.filter((unit) => unit.hp > 0).map((unit) => cellKey(unit.x, unit.y)))
  const spot = [
    { x: 10, y: 7 },
    { x: 9, y: 7 },
    { x: 10, y: 0 },
    { x: 9, y: 0 },
  ].find((cell) => !occupied.has(cellKey(cell.x, cell.y)))
  if (!spot) return { ...state, ambushSpawned: true }
  const per = Math.max(1, Math.round(template.hpPer))
  const count = 20
  const reinforcement: BoardUnit = {
    ...template,
    id: `${template.id}-ambush`,
    type: "blade",
    x: spot.x,
    y: spot.y,
    count,
    initial: count,
    hp: count * per,
    maxHp: count * per,
    hpPer: per,
    index: state.units.length,
    skills: [],
    cd: {},
    general: null,
    generalAtk: 0,
    generalDef: 0,
    confused: undefined,
    defBuff: undefined,
    defDebuff: undefined,
  }
  return {
    ...state,
    units: [...state.units, reinforcement],
    ambushSpawned: true,
    log: [
      ...state.log,
      { turn: state.turn, side: "defender", unitId: reinforcement.id, kind: "auto" },
    ],
  }
}

/** 一方全部行動完 → 換邊；兩邊都完 → 新回合（士氣／增益在 tickTurn 結算）。 */
/**
 * WP-59B：移動完之後仲有冇「值得入 ACT 相」嘅後續？
 * 只認普通攻擊射程（effectiveRange）內有冇存活敵軍。
 * 回歸熱修：唔再把主將主動技（鐵壁／兼愛／陷陣／火攻等）計入後續——
 * 主將升級解鎖被動或帶射程技能後，士兵明明普攻範圍內冇敵人，仍被技能判定留住喺 ACT 相，
 * 形成「移動後冇跳過攻擊」。冇普攻目標就自動跳過攻擊階段，直接交棒下一支行動部隊。
 */
export function hasAttackTarget(state: BoardState, unitId: string): boolean {
  const unit = state.units.find((item) => item.id === unitId)
  if (!unit || unit.hp <= 0) return false
  const range = effectiveRange(state, unit)
  return state.units.some((foe) => foe.hp > 0 && foe.side !== unit.side && manhattan(unit, foe) <= range)
}

export function advance(state: BoardState): BoardState {
  // 混亂單位本輪唔出手，計入「已完成」，否則全員混亂時會卡死。
  const finished = initiative(state).every((unit) => state.acted.includes(unit.id) || (unit.confused ?? 0) > 0)
  if (!finished) return state
  if (state.side === "attacker") return { ...state, side: "defender", acted: [], pendingMove: null }

  // 北門烽火：敵方行動完畢、轉入下一回合前，城牆箭塔齊射＋貼門破城結算。
  let resolved = state
  if (state.siege) {
    resolved = resolveArrowTowerVolley(resolved)
    if (resolved.over) return resolved
    if (alive(resolved.units, "defender").length > 0) resolved = resolveWallBreach(resolved)
    if (resolved.over) return resolved
  }

  const cooled = resolved.units.map((unit) => {
    const cd: Record<string, number> = {}
    for (const [key, value] of Object.entries(unit.cd)) cd[key] = Math.max(0, value - 1)
    const next: BoardUnit = {
      ...unit,
      cd,
      confused: Math.max(0, (unit.confused ?? 0) - 1) || undefined,
      defBuff: Math.max(0, (unit.defBuff ?? 0) - 1) || undefined,
      defDebuff: Math.max(0, (unit.defDebuff ?? 0) - 1) || undefined,
    }
    // 戰魂光環：武將精神力回復 +2/回合（未達 Lv.15 解鎖門檻則不生效）
    if (
      next.general &&
      (next.general.skills ?? []).some(
        (skill) => skill.effect === "zhanhun" && isUnitSkillUnlocked(next.general?.level, skill.id),
      )
    ) {
      const max = next.general.spiritMax ?? 120
      next.general = { ...next.general, spirit: Math.min(max, (next.general.spirit ?? max) + 2) }
    }
    return next
  })
  // 一定要基於 `resolved`（含本回合齊射／破城結果與戰報），否則非致命齊射會被丟失。
  return burnOil(spawnAmbush({ ...resolved, units: cooled, side: "attacker", acted: [], turn: resolved.turn + 1 }))
}

/**
 * WP-20c：若當前輪到的一方已冇可行動單位（全部已動或混亂），即刻轉邊／轉回合。
 * 避免「敵我全部混亂」時棋盤卡死。
 */
export function settleSides(state: BoardState): BoardState {
  let current = state
  for (let guard = 0; guard < 4; guard += 1) {
    if (current.over) return current
    const live = initiative(current)
    const pending = live.find((unit) => !current.acted.includes(unit.id) && (unit.confused ?? 0) <= 0)
    if (pending) return current
    if (!live.every((unit) => current.acted.includes(unit.id) || (unit.confused ?? 0) > 0)) return current
    const next = advance(current)
    if (next === current) return current
    current = checkOver(next)
  }
  return current
}

function moraleFor(state: BoardState, side: Side): number {
  const base = catalog.formula.defaultMorale
  if (state.turn <= 5) return base
  const ratio = alive(state.units, side).length / Math.max(1, state.units.filter((unit) => unit.side === side).length)
  if (ratio <= 0.5) return base * 0.9
  return base
}

/** 攻／防修正：武將光環（/200）＋鐵壁固守 ×1.5＋連環妙計降防 ×0.8。 */
function defenseNow(unit: BoardUnit): number {
  let def = unit.def * (1 + (unit.generalDef ?? 0) / 200)
  if ((unit.defBuff ?? 0) > 0) def *= 1.5
  if ((unit.defDebuff ?? 0) > 0) def *= 0.8
  return def
}

/** 主公加成（禽滑釐部隊攻擊 +3%）：玩家永遠係 attacker 方（出征與北門守城皆然，
 * 敵軍為 defender），故只乘 attacker 方出手，敵軍出手絕不沾光。普攻預覽
 * （computeStrike）與實際扣血、物理技能（hitDamage）同源套用。 */
function monarchAttackMul(attacker: BoardUnit): number {
  return attacker.side === "attacker" ? loadMonarchBonus().troopAttackMul : 1
}

function snapshotOf(state: BoardState, unit: BoardUnit) {
  return { id: unit.type, atk: unit.atk, def: defenseNow(unit), spd: unit.spd, range: effectiveRange(state, unit), hp: unit.hp, side: unit.side }
}

function stateHashRoll(key: string): number {
  let hash = 2166136261
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0) % 10000 / 10000
}

/**
 * WP-21 寶塔光環暴擊：確定性擲骰（回合＋攻守 id＋雙方現血），
 * 同一局面重跑結果一致，方便測試與回放；命中則該次傷害 ×1.5。
 */
export function critRoll(state: BoardState, attacker: BoardUnit, defender: BoardUnit): boolean {
  const rate = attacker.crit ?? 0
  if (rate <= 0) return false
  const key = `${state.turn}:${attacker.id}:${attacker.hp}:${defender.id}:${defender.hp}`
  return stateHashRoll(key) < rate
}

/** WP-Balance：普攻傷害 ±15% 確定性浮動（同一局面重播一致），避免固定傷害形成 0／100 門檻。 */
export const DAMAGE_VARIANCE = 0.15

function damageVarianceRoll(state: BoardState, attacker: BoardUnit, defender: BoardUnit): number {
  const key = `${state.turn}:${attacker.id}:${attacker.hp}:${defender.id}:${defender.hp}:v`
  return 1 - DAMAGE_VARIANCE + 2 * DAMAGE_VARIANCE * stateHashRoll(key)
}

/**
 * WP-20c 技能傷害：
 * - 物理（奮迅／陷陣）：以 `boardDamage` 同一條公式（乘人數、克制、士氣、武將光環）再乘技能倍率；
 * - 計策（火攻／連環）：智力 × 倍率 × 人數 ×0.35，唔食兵種克制，食墨家謀略 +10%。
 */
function hitDamage(state: BoardState, attacker: BoardUnit, defender: BoardUnit, coef: number, magic: boolean, forceCrit = false): number {
  const guard = takenMul(state, defender) * shieldMul(state, defender)
  if (magic) {
    const int = attacker.general?.int ?? 10
    const raw = Math.max(1, Math.round(int * coef * Math.max(1, aliveTroops(attacker)) * 0.35 * (attacker.skillBoost ?? 1)))
    return Math.max(1, Math.round(raw * guard))
  }
  const raw = boardDamage(snapshotOf(state, attacker), snapshotOf(state, defender), {
    count: aliveTroops(attacker),
    morale: moraleFor(state, attacker.side),
    attackerAtk: attacker.generalAtk,
    defenderDef: 0,
    attackerBonusMul: monarchAttackMul(attacker),
  })
  let damage = Math.max(1, Math.round(raw * coef * (attacker.skillBoost ?? 1) * attackerMul(state, attacker) * guard))
  if (forceCrit || critRoll(state, attacker, defender)) damage = Math.round(damage * 1.5)
  return damage
}

function applyDamage(attacker: BoardUnit, unit: BoardUnit, damage: number): HpDamageResult {
  const applied = applyHpDamage(unit, damage)
  if (applied.hp > 0) {
    bumpRage(attacker)
    bumpRage(unit)
  }
  return applied
}

export interface StrikePreview {
  /** 將從目標**血池**扣除的血量（已封頂於現有血量），與 `BoardLog.damage` 同義。 */
  loss: number
  /** P0：換算後**實際會損失的兵數**（與飄字「-N 兵」同源）；血池未跌夠一兵時為 0。 */
  troops: number
  /** 兵種克制倍率。1 表示這對兵種沒有克制。 */
  counter: number
  crit: boolean
  wipe: boolean
}

function formatMultiplier(value: number): string {
  return value.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")
}

/** 玩家可見的預估句：主數字統一講「兵」，不足一兵時改講「血」，不再拿血量冒充兵數。 */
export function formatStrikePreview(preview: StrikePreview): string {
  const parts = [preview.troops > 0 ? `預估損兵 -${preview.troops} 兵` : `預估損血 -${preview.loss}`]
  if (preview.counter > 1) parts.push(`克制 ×${formatMultiplier(preview.counter)}`)
  else if (preview.counter < 1) parts.push(`受制 ×${formatMultiplier(preview.counter)}`)
  if (preview.crit) parts.push("暴擊")
  if (preview.wipe) parts.push("可殲滅！")
  return parts.join(" · ")
}

/**
 * 與 `applyCommand` 的普攻分支同一條算法：boardDamage、兵種特性、地形／護盾、暴擊，再封頂。
 * 不改狀態。射程外或目標不合法時回 null。
 */
export function previewStrike(state: BoardState, attackerId: string, targetId: string): StrikePreview | null {
  const attacker = state.units.find((unit) => unit.id === attackerId)
  const target = state.units.find((unit) => unit.id === targetId)
  if (!attacker || !target) return null
  if (attacker.hp <= 0 || target.hp <= 0 || attacker.side === target.side) return null
  if (manhattan(attacker, target) > effectiveRange(state, attacker)) return null
  return computeStrike(state, attacker, target)
}

function computeStrike(state: BoardState, attacker: BoardUnit, target: BoardUnit): StrikePreview {
  const dist = manhattan(attacker, target)
  const pierce = piercesDefense(attacker.type)
  // 騎兵衝鋒：本回合由 pendingMove 原格走到現格嘅曼哈頓距離（未移動＝0）。
  const movedCells =
    state.pendingMove && state.pendingMove.unitId === attacker.id ? manhattan(state.pendingMove, attacker) : 0
  const traitMul =
    atkTraitMultiplier(attacker.type, target.type, dist, movedCells) *
    takenTraitMultiplier(target.type, dist, effectiveRange(state, attacker))
  let damage = boardDamage(
    { id: attacker.type, atk: attacker.atk, def: attacker.def, spd: attacker.spd, range: effectiveRange(state, attacker), hp: attacker.hp, side: attacker.side },
    { id: target.type, atk: target.atk, def: pierce ? 0 : defenseNow(target), spd: target.spd, range: target.range, hp: target.hp, side: target.side },
    {
      count: aliveTroops(attacker),
      morale: moraleFor(state, attacker.side),
      attackerAtk: attacker.generalAtk,
      defenderDef: 0,
      attackerBonusMul: monarchAttackMul(attacker),
    },
  )
  if (traitMul !== 1) damage = Math.round(damage * traitMul)
  const groundMul = attackerMul(state, attacker) * takenMul(state, target) * shieldMul(state, target)
  if (groundMul !== 1) damage = Math.max(1, Math.round(damage * groundMul))
  damage = Math.max(1, Math.round(damage * damageVarianceRoll(state, attacker, target)))
  const crit = critRoll(state, attacker, target)
  if (crit) damage = Math.round(damage * 1.5)
  const wipe = damage >= target.hp && target.hp > 0
  // 手動棋盤沒有「命中但 0 傷」：只要是合法攻擊且目標仍存活，至少扣 1。
  // 舊版資料表 minDamage=0 令高防單位偶發完全不扣血，預覽與實際扣血在這裡同源封底。
  const loss = target.hp > 0 ? Math.min(target.hp, Math.max(1, Math.round(damage))) : 0
  const hpAfter = Math.max(0, target.hp - loss)
  const troops = Math.max(0, aliveTroops(target) - aliveTroops({ hp: hpAfter, count: hpAfter === 0 ? 0 : target.count, hpPer: target.hpPer }))
  return { loss, troops, counter: counterMultiplier(attacker.type, target.type), crit, wipe }
}

/** WP-53F：出手／待機後清掉該部隊的移動待辦；別的部隊的記錄不動。 */
function clearPending(state: BoardState, unitId: string): void {
  if (state.pendingMove && state.pendingMove.unitId === unitId) state.pendingMove = null
}

export function applyCommand(state: BoardState, command: Command): ApplyResult {
  if (command.type === "toggleAuto") {
    return { state: { ...state, auto: command.enabled, log: [...state.log, { turn: state.turn, side: state.side, unitId: "-", kind: "auto" }] }, ok: true, reason: null }
  }
  if (state.over) return { state, ok: false, reason: "blocked" }
  const unit = state.units.find((item) => item.id === command.unitId)
  if (!unit) return { state, ok: false, reason: "blocked" }
  if (unit.side !== state.side) return { state, ok: false, reason: "not-your-turn" }
  if (unit.hp <= 0) return { state, ok: false, reason: "blocked" }
  if (state.acted.includes(unit.id)) return { state, ok: false, reason: "blocked" }
  // WP-61C：前排優先。前排（刀兵／盾兵）仍有部隊未行動時，後排一律不可先動；
  // 前排全部出手（或混亂／陣亡）後自動放行。
  const frontId = frontlinePendingId(state)
  if (frontId && frontId !== unit.id && !isFrontlineUnit(unit)) return { state, ok: false, reason: "frontline-first" }

  const next = clone(state)
  const moving = next.units.find((item) => item.id === unit.id)
  if (!moving) return { state, ok: false, reason: "blocked" }

  // WP-53F：復原本回合的移動，回到 MOVE 相。只限同一支尚未出手的部隊。
  if (command.type === "undoMove") {
    const pending = next.pendingMove
    if (!pending || pending.unitId !== unit.id) return { state, ok: false, reason: "blocked" }
    moving.x = pending.x
    moving.y = pending.y
    next.pendingMove = null
    next.log.push({ turn: next.turn, side: next.side, unitId: unit.id, kind: "undo-move", to: { x: pending.x, y: pending.y } })
    return { state: checkOver(settleSides(next)), ok: true, reason: null }
  }

  if (command.type === "charge") {
    if (!needsCharge(unit.type)) return { state, ok: false, reason: "blocked" }
    if (moving.charged) return { state, ok: false, reason: "blocked" }
    moving.charged = true
    clearPending(next, unit.id)
    next.acted.push(unit.id)
    next.log.push({
      turn: next.turn,
      side: next.side,
      unitId: unit.id,
      kind: "charge",
      chargeType: unit.type as "bow" | "scholar",
    })
    return { state: checkOver(settleSides(next)), ok: true, reason: null }
  }

  if (command.type === "move") {
    // 兩步制：一支一回合只可移動一次；移動不結束行動，留待 attack／skill／wait 收尾。
    if (next.pendingMove) return { state, ok: false, reason: "blocked" }
    const reach = reachable(next, unit.id)
    const key = cellKey(command.to.x, command.to.y)
    const steps = reach.get(key)
    if (steps == null) return { state, ok: false, reason: "blocked" }
    const from = { x: moving.x, y: moving.y }
    moving.x = command.to.x
    moving.y = command.to.y
    next.pendingMove = { unitId: unit.id, x: from.x, y: from.y }
    next.log.push({ turn: next.turn, side: next.side, unitId: unit.id, kind: "move", to: command.to })
    return { state: checkOver(settleSides(next)), ok: true, reason: null }
  }

  if (command.type === "skill") {
    const skill = moving.skills.find((item) => item.id === command.skillId && (item.kind ?? "active") === "active")
    if (!skill) return { state, ok: false, reason: "no-skill" }
    // 解鎖守衛（最優先）：未達主將等級門檻的招式一律不可施放，
    // 普通施放／熱鍵／滿怒 `asUltimate` 同一條路，不扣精神、不扣怒氣、不入冷卻、不佔行動。
    if (!isUnitSkillUnlocked(moving.general?.level, skill.id)) {
      return { state, ok: false, reason: "skill-locked" }
    }
    // 怒氣技：滿怒才可施放既有技能，不耗精神、可無視冷卻；託管不會帶 asUltimate。
    const ultimate = command.asUltimate === true
    if (ultimate && (moving.rage ?? 0) < RAGE_MAX) return { state, ok: false, reason: "no-rage" }
    if (!ultimate && (moving.cd[skill.id] ?? 0) > 0) return { state, ok: false, reason: "cooling" }
    const mp = skill.mp ?? 0
    const spirit = moving.general?.spirit ?? 0
    if (!ultimate && mp > spirit) return { state, ok: false, reason: "no-mp" }
    const selfCast = skill.effect === "tiebi" || skill.effect === "jianai"
    const aim = ultimate && skill.effect === "huogong" ? command.aim : undefined
    const found = selfCast ? moving : next.units.find((item) => item.id === command.targetId)
    let target: BoardUnit
    if (aim) {
      if (!inBounds(aim.x, aim.y) || manhattan(unit, aim) > (skill.range ?? 1)) {
        return { state, ok: false, reason: "out-of-range" }
      }
      target = found && found.hp > 0 ? found : moving
    } else {
      if (!found || found.hp <= 0) return { state, ok: false, reason: "blocked" }
      if (!selfCast && found.side === unit.side) return { state, ok: false, reason: "blocked" }
      if (!selfCast && manhattan(unit, found) > skill.range) return { state, ok: false, reason: "out-of-range" }
      target = found
    }

    const logs: BoardLog[] = []
    switch (skill.effect) {
      case "fenxun": {
        const damage = hitDamage(next, moving, target, skill.power ?? 1.6, false)
        const applied = applyDamage(moving, target, damage)
        logs.push({ turn: next.turn, side: next.side, unitId: unit.id, kind: "skill", targetId: target.id, skillId: skill.id, damage: applied.hp, loss: applied.loss })
        break
      }
      case "jianai": {
        // WP-34 墨翟「兼愛非攻」：全軍回復 25% 兵力，並自身減傷 1 回合。
        moving.defBuff = 2
        let healed = 0
        for (const ally of next.units) {
          if (ally.side !== moving.side || ally.hp <= 0) continue
          const before = ally.hp
          ally.hp = Math.min(ally.maxHp, ally.hp + Math.round(ally.maxHp * 0.25))
          const cap = ally.initial ?? Math.ceil(ally.maxHp / Math.max(1, ally.hpPer))
          ally.count = Math.max(ally.count, Math.min(cap, Math.ceil(ally.hp / Math.max(1, ally.hpPer))))
          const gain = ally.hp - before
          healed += gain
          logs.push({ turn: next.turn, side: next.side, unitId: unit.id, kind: "skill", targetId: ally.id, skillId: skill.id, damage: 0, heal: gain })
        }
        if (healed === 0) {
          logs.push({ turn: next.turn, side: next.side, unitId: unit.id, kind: "skill", targetId: moving.id, skillId: skill.id, damage: 0, heal: 0 })
        }
        break
      }
      case "shashen": {
        // WP-34 白起「殺神降臨」：物理單體重擊（skill.power ?? 2.8）且必定暴擊（1.5×，避免雙重暴擊）。
        const damage = hitDamage(next, moving, target, skill.power ?? 2.8, false, true)
        const applied = applyDamage(moving, target, damage)
        logs.push({ turn: next.turn, side: next.side, unitId: unit.id, kind: "skill", targetId: target.id, skillId: skill.id, damage: applied.hp, loss: applied.loss, crit: true })
        break
      }
      case "tiebi": {
        moving.defBuff = 2
        logs.push({ turn: next.turn, side: next.side, unitId: unit.id, kind: "skill", targetId: moving.id, skillId: skill.id, damage: 0 })
        break
      }
      case "xianzhen": {
        let pos = { x: moving.x, y: moving.y }
        const occupied = new Set(
          next.units.filter((item) => item.hp > 0 && item.id !== moving.id).map((item) => cellKey(item.x, item.y)),
        )
        for (let step = 0; step < 2; step += 1) {
          if (manhattan(pos, target) <= 1) break
          const dx = Math.sign(target.x - pos.x)
          const dy = dx !== 0 ? 0 : Math.sign(target.y - pos.y)
          const nextCell = { x: pos.x + dx, y: pos.y + dy }
          if (!inBounds(nextCell.x, nextCell.y) || occupied.has(cellKey(nextCell.x, nextCell.y))) break
          pos = nextCell
        }
        if (pos.x !== moving.x || pos.y !== moving.y) {
          moving.x = pos.x
          moving.y = pos.y
        }
        const damage = hitDamage(next, moving, target, 1.3, false)
        const applied = applyDamage(moving, target, damage)
        // 擊退 1 格（目標後方有空格才退）
        const dx = Math.sign(target.x - moving.x)
        const dy = dx !== 0 ? 0 : Math.sign(target.y - moving.y)
        const back = { x: target.x + dx, y: target.y + dy }
        if (
          target.hp > 0 &&
          (dx !== 0 || dy !== 0) &&
          inBounds(back.x, back.y) &&
          !next.units.some((item) => item.hp > 0 && item.id !== target.id && item.x === back.x && item.y === back.y)
        ) {
          target.x = back.x
          target.y = back.y
        }
        logs.push({ turn: next.turn, side: next.side, unitId: unit.id, kind: "skill", targetId: target.id, skillId: skill.id, damage: applied.hp, loss: applied.loss })
        break
      }
      case "huogong": {
        const center = aim ?? { x: target.x, y: target.y }
        const burn = next.units.filter(
          (item) => item.hp > 0 && item.side !== moving.side && Math.abs(item.x - center.x) <= 1 && Math.abs(item.y - center.y) <= 1,
        )
        for (const victim of burn) {
          const damage = hitDamage(next, moving, victim, 1.4, true)
          const applied = applyDamage(moving, victim, damage)
          logs.push({ turn: next.turn, side: next.side, unitId: unit.id, kind: "skill", targetId: victim.id, skillId: skill.id, damage: applied.hp, loss: applied.loss })
        }
        break
      }
      case "yibing": {
        target.confused = 2
        logs.push({ turn: next.turn, side: next.side, unitId: unit.id, kind: "skill", targetId: target.id, skillId: skill.id, damage: 0 })
        break
      }
      case "lianhuan": {
        const victims = next.units
          .filter((item) => item.hp > 0 && item.side !== moving.side)
          .slice()
          .sort((a, b) => manhattan(a, target) - manhattan(b, target) || (a.id < b.id ? -1 : 1))
          .slice(0, 3)
        for (const victim of victims) {
          const damage = hitDamage(next, moving, victim, 0.7, true)
          const applied = applyDamage(moving, victim, damage)
          logs.push({ turn: next.turn, side: next.side, unitId: unit.id, kind: "skill", targetId: victim.id, skillId: skill.id, damage: applied.hp, loss: applied.loss })
        }
        target.defDebuff = 2
        break
      }
      default: {
        const damage = hitDamage(next, moving, target, skill.power, false)
        const applied = applyDamage(moving, target, damage)
        logs.push({ turn: next.turn, side: next.side, unitId: unit.id, kind: "skill", targetId: target.id, skillId: skill.id, damage: applied.hp, loss: applied.loss })
      }
    }

    if (ultimate) moving.rage = 0
    else if (mp > 0 && moving.general) moving.general = { ...moving.general, spirit: Math.max(0, spirit - mp) }
    moving.cd[skill.id] = skill.cooldown
    clearPending(next, unit.id)
    next.acted.push(unit.id)
    next.log.push(...logs)
    return { state: checkOver(settleSides(next)), ok: true, reason: null }
  }

  if (command.type === "attack") {
    const target = next.units.find((item) => item.id === command.targetId)
    if (!target || target.hp <= 0 || target.side === unit.side) return { state, ok: false, reason: "blocked" }
    if (manhattan(unit, target) > effectiveRange(next, unit)) return { state, ok: false, reason: "out-of-range" }
    if (needsCharge(unit.type) && !moving.charged) return { state, ok: false, reason: "not-charged" }
    const striking = next.units.find((item) => item.id === target.id) ?? target
    // 與 previewStrike 同源：特性、地形、護盾、暴擊都在 computeStrike。
    const strike = computeStrike(next, moving, striking)
    // P0：血池扣減、損兵、戰報、飄字全部由同一次 applyDamage 產生。
    const applied = applyDamage(moving, striking, strike.loss)
    clearPending(next, unit.id)
    next.acted.push(unit.id)
    next.log.push({
      turn: next.turn,
      side: next.side,
      unitId: unit.id,
      kind: "attack",
      targetId: target.id,
      damage: applied.hp,
      loss: applied.loss,
      crit: strike.crit,
    })
    return { state: checkOver(settleSides(next)), ok: true, reason: null }
  }

  clearPending(next, unit.id)
  next.acted.push(unit.id)
  next.log.push({ turn: next.turn, side: next.side, unitId: unit.id, kind: "wait" })
  return { state: checkOver(settleSides(next)), ok: true, reason: null }
}

/** B7 §2.3 撤退：本回合持方認負，士氣與經驗按敗仗結算，但不算全滅。 */
export function retreat(state: BoardState): BoardState {
  if (state.over) return state
  const side = state.side
  const winner: Side = side === "attacker" ? "defender" : "attacker"
  return {
    ...state,
    over: winner,
    retreated: true,
    log: [...state.log, { turn: state.turn, side, unitId: "-", kind: "retreat" }],
  }
}

function nearestEnemy(unit: BoardUnit, enemies: readonly BoardUnit[]): BoardUnit | null {
  let best: BoardUnit | null = null
  let bestDist = Number.POSITIVE_INFINITY
  for (const enemy of enemies) {
    const dist = manhattan(unit, enemy)
    if (dist < bestDist || (dist === bestDist && best && enemy.id < best.id)) {
      best = enemy
      bestDist = dist
    }
  }
  return best
}

/** 貪婪 AI：先打射程內血最低；否則向最近敵人走一格；冇敵人就待機。 */
export function autoCommands(state: BoardState): Command[] {
  const commands: Command[] = []
  let working = settleSides(clone(state))
  // WP-53F 兩步制：同一支部隊會連續兩輪（移動→出手），預算放寬。
  const rounds = alive(working.units, working.side).length * 3 + 2
  for (let step = 0; step < rounds; step += 1) {
    const id = activeUnitId(working)
    if (!id) break
    const unit = working.units.find((item) => item.id === id)
    if (!unit) break
    const enemies = alive(working.units).filter((item) => item.side !== unit.side)
    if (enemies.length === 0) {
      const c: Command = { type: "wait", unitId: unit.id }
      commands.push(c)
      working = applyCommand(working, c).state
      continue
    }
    // WP-20c：託管只揀主動技能，且精神足夠（被動冇 mp 亦唔可施放）；未解鎖技能一律唔揀。
    const usable = unit.skills.filter(
      (skill) =>
        (skill.kind ?? "active") === "active" &&
        (unit.cd[skill.id] ?? 0) === 0 &&
        (skill.mp ?? 0) <= (unit.general?.spirit ?? 0) &&
        isUnitSkillUnlocked(unit.general?.level, skill.id),
    )
    if (usable.length > 0) {
      const skill = usable[0]
      if (skill) {
        const target =
          skill.range === 0
            ? unit
            : enemies
                .filter((enemy) => manhattan(unit, enemy) <= skill.range)
                .sort((a, b) => (a.hp !== b.hp ? a.hp - b.hp : a.id < b.id ? -1 : 1))[0]
        if (target) {
          const c: Command = { type: "skill", unitId: unit.id, skillId: skill.id, targetId: target.id }
          commands.push(c)
          working = applyCommand(working, c).state
          continue
        }
      }
    }
    const range = effectiveRange(working, unit)
    const inRange = enemies.filter((enemy) => manhattan(unit, enemy) <= range)
    if (needsCharge(unit.type) && !unit.charged && inRange.length > 0) {
      const c: Command = { type: "charge", unitId: unit.id }
      commands.push(c)
      working = applyCommand(working, c).state
      continue
    }
    if (inRange.length > 0) {
      inRange.sort((a, b) => (a.hp !== b.hp ? a.hp - b.hp : a.id < b.id ? -1 : 1))
      const target = inRange[0]
      if (target) {
        const c: Command = { type: "attack", unitId: unit.id, targetId: target.id }
        commands.push(c)
        working = applyCommand(working, c).state
        continue
      }
    }
    const target = nearestEnemy(unit, enemies)
    const reach = reachable(working, unit.id)
    let bestCell: { x: number; y: number } | null = null
    let bestDist = target ? manhattan(unit, target) : Number.POSITIVE_INFINITY
    for (const [key, steps] of reach) {
      if (steps === 0 || !target) continue
      const [cx, cy] = key.split(",").map(Number)
      if (cx == null || cy == null) continue
      const dist = manhattan({ x: cx, y: cy }, target)
      if (dist < bestDist) {
        bestDist = dist
        bestCell = { x: cx, y: cy }
      }
    }
    const moved = working.pendingMove?.unitId === unit.id
    const c: Command =
      bestCell && !moved
        ? { type: "move", unitId: unit.id, to: bestCell }
        : needsCharge(unit.type) && !unit.charged
          ? { type: "charge", unitId: unit.id }
          : { type: "wait", unitId: unit.id }
    commands.push(c)
    working = applyCommand(working, c).state
  }
  return commands
}

/** 託管模式：一回合（攻守兩邊）全自動，回傳命令序列供 UI／測試重放。 */
export function autoTurn(state: BoardState): { state: BoardState; commands: Command[] } {
  let working = clone(state)
  const commands: Command[] = []
  for (let guard = 0; guard < 4; guard += 1) {
    if (working.over) break
    const batch = autoCommands(working)
    if (batch.length === 0) break
    for (const command of batch) {
      const result = applyCommand(working, command)
      commands.push(command)
      working = result.state
    }
    if (working.side === "attacker" && working.acted.length === 0 && working.turn > state.turn) break
  }
  return { state: working, commands }
}
