/**
 * WP-49B「北門告急」60–90 秒獨立即時馳援守城戰引擎（純邏輯，零 React／DOM 依賴）。
 *
 * 核心機制：
 * - 左方北門城牆：基礎耐久 `1000 + 北門塔Lv × 350`，疊加 WP-50 冬季 +20% 與 WP-48 城防奇遇增益。
 * - 右方 4 波敵軍（先鋒刀兵、玄甲盾衛、遠程弓手、破門衝車等正式繁中兵種），總節奏約 60–90 秒。
 * - 駐防將兵隨城防參戰；底部「開閘抽兵」真實扣減徵兵營 7 兵種庫存，戰後殘兵全數退返。
 * - 三大城防機關技能：猛火油罐（CD 18s）、滾木礌石（CD 15s）、全軍鼓舞（CD 22s）。
 * - 城門耐久 > 80% 觸發「金湯永固」加碼獎勵；避戰／城破扣除有上限、非負防 NaN 的輕量糧幣。
 */

import type { GeneralConfig, RosterState } from "../general/types.ts"
import type { InternalConfig, InternalState } from "../internal/types.ts"
import { stats2009 } from "../config/generals2009.ts"
import { wallReduction } from "../config/economy.ts"
import { aggregateTech } from "../config/techTree.ts"
import type { Season } from "../config/seasons.ts"
import {
  NORTH_GATE_TROOP_UNITS,
  NORTH_GATE_UNIT_LABELS,
  type NorthGateTroopUnit,
  avoidNorthGateSiege,
  northGateDefenseOf,
  realtimeWallMaxHp,
} from "../config/northGateDefense.ts"
import { arrowTowerVolleyDamage, siegeDefenderDamageTakenMult, siegeWallReductionWithSeason } from "../config/northGateSiege.ts"
import { SANDBOX_UNITS } from "../sandbox/scenario.ts"
import type { UnitType } from "./types.ts"
import {
  createRealtimeSiegeVfxState,
  emitRealtimeSiegeVfx,
  stepRealtimeSiegeVfx,
  type RealtimeSiegeVfxState,
} from "../vfx/realtimeSiegeVfx.ts"

export type SiegeMechanismId = "oil" | "log" | "rally"

export interface SiegeMechanismDef {
  id: SiegeMechanismId
  name: string
  cooldownSec: number
  desc: string
}

export const SIEGE_MECHANISMS: readonly SiegeMechanismDef[] = [
  { id: "oil", name: "猛火油罐", cooldownSec: 18, desc: "傾瀉火油焚燒城門前敵陣，造成範圍火焰傷害並灼燒 3 秒。" },
  { id: "log", name: "滾木礌石", cooldownSec: 15, desc: "自城垛投下滾木礌石，重創全線敵軍並擊退攻勢。" },
  { id: "rally", name: "全軍鼓舞", cooldownSec: 22, desc: "擂鼓振奮守軍，8 秒內全體友軍攻擊 +35%、移動與攻速 +20%。" },
] as const

/** 每次點擊「開閘抽兵」由徵兵營抽調上陣的單批兵數上限。 */
export const REINFORCE_BATCH_SIZE: Readonly<Record<NorthGateTroopUnit, number>> = {
  blade: 24,
  halberd: 20,
  bow: 20,
  shield: 18,
  cavalry: 12,
  scholar: 10,
  beast: 1,
}

export type RealtimeEnemyArchetype = "vanguard_blade" | "iron_shield" | "siege_bow" | "battering_ram" | "elite_halberd"

export interface RealtimeUnitEntity {
  id: string
  side: "ally" | "enemy"
  source: "garrison" | "reinforcement" | "wave"
  unitType: UnitType
  label: string
  lane: 0 | 1 | 2
  /** 正規化 X 座標：`0.08` 為北門城牆線，`0.96` 為右方敵軍出生點。 */
  x: number
  hp: number
  maxHp: number
  hpPer: number
  initialCount: number
  atk: number
  def: number
  speed: number
  range: number
  attackIntervalSec: number
  attackTimerSec: number
  burnSec: number
  siegeMult: number
}

export interface RealtimeWaveEnemySpec {
  archetype: RealtimeEnemyArchetype
  unitType: UnitType
  label: string
  lane: 0 | 1 | 2
  count: number
  hpPer: number
  atk: number
  def: number
  speed: number
  range: number
  siegeMult: number
}

export interface RealtimeWaveDef {
  waveNo: number
  title: string
  spawnAtSec: number
  entries: readonly RealtimeWaveEnemySpec[]
}

export interface RealtimeSiegeInit {
  waveNumber: number
  gateLevel: number
  season: Season | null
  eventDefenseBonus: number
  roster: RosterState
  generalConfig: GeneralConfig
}

export interface RealtimeSiegeState {
  waveNumber: number
  gateLevel: number
  season: Season | null
  eventDefenseBonus: number
  wallHp: number
  wallMaxHp: number
  wallReduce: number
  defenderDamageMult: number
  towerDamage: number
  towerTimerSec: number
  elapsedSec: number
  currentWaveIndex: number
  wavesSpawned: number
  wavesTotal: number
  waves: readonly RealtimeWaveDef[]
  units: RealtimeUnitEntity[]
  seq: number
  /** 徵兵營即時剩餘可抽調兵力（開閘抽兵真實扣減此庫存）。 */
  barrackTroops: Record<string, number>
  /** 本場已自徵兵營抽調出戰的總數。 */
  dispatchedFromBarrack: Record<string, number>
  /** 開戰當下北門駐防兵力基線。 */
  initialGarrisonTroops: Record<string, number>
  garrisonGeneralId: string | null
  garrisonGeneralName: string | null
  /** 機關技能冷卻剩餘秒數。 */
  cooldowns: Record<SiegeMechanismId, number>
  /** 全軍鼓舞剩餘秒數。 */
  rallyActiveSec: number
  status: "fighting" | "victory" | "defeat" | "retreat"
  logs: string[]
  vfx: RealtimeSiegeVfxState
}

function safeNonNeg(value: unknown, fallback = 0): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback
  return Math.max(0, value)
}

function safeInt(value: unknown, fallback = 0): number {
  return Math.floor(safeNonNeg(value, fallback))
}

export { avoidNorthGateSiege, realtimeWallMaxHp }

/** 建立 4 波敵軍配置（總節奏 60–90 秒；先鋒刀兵、玄甲盾衛、遠程弓手、破門衝車等）。 */
export function buildRealtimeWaves(waveNumber: number): RealtimeWaveDef[] {
  const scale = 1 + Math.max(0, waveNumber - 1) * 0.16
  const c = (base: number) => Math.max(1, Math.round(base * scale))
  const s = (base: number) => Math.round(base * (1 + Math.max(0, waveNumber - 1) * 0.08))

  return [
    {
      waveNo: 1,
      title: "第一波 · 先鋒斥候",
      spawnAtSec: 0,
      entries: [
        { archetype: "vanguard_blade", unitType: "blade", label: "先鋒刀兵", lane: 0, count: c(14), hpPer: 42, atk: s(18), def: 8, speed: 0.068, range: 0.075, siegeMult: 1.0 },
        { archetype: "vanguard_blade", unitType: "blade", label: "先鋒刀兵", lane: 1, count: c(16), hpPer: 42, atk: s(18), def: 8, speed: 0.068, range: 0.075, siegeMult: 1.0 },
        { archetype: "siege_bow", unitType: "bow", label: "遠程弓手", lane: 2, count: c(10), hpPer: 34, atk: s(20), def: 6, speed: 0.055, range: 0.30, siegeMult: 0.8 },
      ],
    },
    {
      waveNo: 2,
      title: "第二波 · 盾弩推進",
      spawnAtSec: 16,
      entries: [
        { archetype: "iron_shield", unitType: "shield", label: "玄甲盾衛", lane: 1, count: c(12), hpPer: 64, atk: s(14), def: 18, speed: 0.048, range: 0.07, siegeMult: 1.0 },
        { archetype: "vanguard_blade", unitType: "blade", label: "先鋒刀兵", lane: 0, count: c(16), hpPer: 44, atk: s(20), def: 9, speed: 0.072, range: 0.075, siegeMult: 1.05 },
        { archetype: "siege_bow", unitType: "bow", label: "遠程弓手", lane: 2, count: c(14), hpPer: 36, atk: s(22), def: 7, speed: 0.056, range: 0.31, siegeMult: 0.85 },
      ],
    },
    {
      waveNo: 3,
      title: "第三波 · 衝車叩關",
      spawnAtSec: 36,
      entries: [
        { archetype: "battering_ram", unitType: "beast", label: "破門衝車", lane: 1, count: c(3), hpPer: 260, atk: s(48), def: 16, speed: 0.044, range: 0.075, siegeMult: 2.35 },
        { archetype: "elite_halberd", unitType: "halberd", label: "銳士戟兵", lane: 0, count: c(16), hpPer: 50, atk: s(24), def: 12, speed: 0.065, range: 0.11, siegeMult: 1.1 },
        { archetype: "siege_bow", unitType: "bow", label: "遠程弓手", lane: 2, count: c(16), hpPer: 38, atk: s(24), def: 8, speed: 0.056, range: 0.32, siegeMult: 0.9 },
      ],
    },
    {
      waveNo: 4,
      title: "第四波 · 總攻北門",
      spawnAtSec: 56,
      entries: [
        { archetype: "battering_ram", unitType: "beast", label: "破門衝車", lane: 0, count: c(3), hpPer: 290, atk: s(52), def: 18, speed: 0.046, range: 0.075, siegeMult: 2.5 },
        { archetype: "battering_ram", unitType: "beast", label: "破門衝車", lane: 2, count: c(3), hpPer: 290, atk: s(52), def: 18, speed: 0.046, range: 0.075, siegeMult: 2.5 },
        { archetype: "iron_shield", unitType: "shield", label: "玄甲盾衛", lane: 1, count: c(16), hpPer: 68, atk: s(18), def: 20, speed: 0.05, range: 0.07, siegeMult: 1.1 },
        { archetype: "vanguard_blade", unitType: "blade", label: "先鋒刀兵", lane: 1, count: c(18), hpPer: 46, atk: s(24), def: 10, speed: 0.075, range: 0.075, siegeMult: 1.15 },
      ],
    },
  ]
}

function makeAllySquadStats(
  unitType: UnitType,
  count: number,
  generalAtkBonus = 0,
  generalDefBonus = 0,
): { hpPer: number; atk: number; def: number; speed: number; range: number } {
  const row = SANDBOX_UNITS[unitType] ?? SANDBOX_UNITS.blade
  const hpPer = Math.max(20, Math.round(row.hpPer * 6))
  const atk = Math.round(row.atk * 0.065 + generalAtkBonus)
  const def = Math.round(row.def * 0.04 + generalDefBonus)
  const speed = unitType === "cavalry" ? 0.11 : unitType === "bow" || unitType === "scholar" ? 0.055 : 0.075
  const range = Math.max(0.075, row.range * 0.075)
  void count
  return { hpPer, atk, def, speed, range }
}

/** 計算部隊目前真實存活人數（向上取整，殘血至少 1 人）。 */
export function realtimeAliveCount(entity: Pick<RealtimeUnitEntity, "hp" | "hpPer" | "initialCount">): number {
  if (entity.hp <= 0 || entity.hpPer <= 0) return 0
  return Math.max(1, Math.min(entity.initialCount, Math.ceil(entity.hp / entity.hpPer)))
}

/** 建立即時馳援守城戰初始戰場狀態。 */
export function createRealtimeSiegeState(init: RealtimeSiegeInit): RealtimeSiegeState {
  const lv = Math.max(1, Math.round(init.gateLevel))
  const defense = northGateDefenseOf(init.roster)
  const techWallReduce = aggregateTech(init.roster.tech).wallReduce
  const wallMaxHp = realtimeWallMaxHp(lv, init.season, init.eventDefenseBonus)
  const wallReduce = siegeWallReductionWithSeason(wallReduction(lv) + techWallReduce, init.season, init.eventDefenseBonus)
  const defenderDamageMult = siegeDefenderDamageTakenMult(init.season, init.eventDefenseBonus)
  const towerDamage = Math.round(arrowTowerVolleyDamage(lv) * 0.9)

  const barrackTroops: Record<string, number> = {}
  const dispatchedFromBarrack: Record<string, number> = {}
  const initialGarrisonTroops: Record<string, number> = {}
  for (const unit of NORTH_GATE_TROOP_UNITS) {
    barrackTroops[unit] = safeInt(init.roster.troops[unit], 0)
    dispatchedFromBarrack[unit] = 0
    const gQty = safeInt(defense.garrisonTroops[unit], 0)
    if (gQty > 0) initialGarrisonTroops[unit] = gQty
  }

  const garrisonGeneral = defense.garrisonGeneralId
    ? init.roster.generals.find((g) => g.id === defense.garrisonGeneralId) ?? null
    : null
  const six = garrisonGeneral ? stats2009(garrisonGeneral, init.generalConfig) : null
  const genAtkBonus = six ? Math.round(six.atk * 0.14) : 0
  const genDefBonus = six ? Math.round(six.def * 0.12) : 0

  const units: RealtimeUnitEntity[] = []
  let seq = 0
  let laneCursor = 0

  for (const unit of NORTH_GATE_TROOP_UNITS) {
    const qty = initialGarrisonTroops[unit] ?? 0
    if (qty <= 0) continue
    seq += 1
    const lane = (laneCursor % 3) as 0 | 1 | 2
    laneCursor += 1
    const stats = makeAllySquadStats(unit, qty, genAtkBonus, genDefBonus)
    const maxHp = qty * stats.hpPer
    units.push({
      id: `ally-garrison-${seq}`,
      side: "ally",
      source: "garrison",
      unitType: unit,
      label: `駐防${NORTH_GATE_UNIT_LABELS[unit] ?? unit}`,
      lane,
      x: 0.18 + (lane === 1 ? 0.04 : 0),
      hp: maxHp,
      maxHp,
      hpPer: stats.hpPer,
      initialCount: qty,
      atk: stats.atk,
      def: stats.def,
      speed: stats.speed,
      range: stats.range,
      attackIntervalSec: 1.0,
      attackTimerSec: 0.2,
      burnSec: 0,
      siegeMult: 1,
    })
  }

  const waves = buildRealtimeWaves(init.waveNumber)
  const baseLogs: string[] = [
    `北門告急！敵軍分 4 波壓境，城牆耐久 ${wallMaxHp}。`,
    garrisonGeneral
      ? `駐將【${garrisonGeneral.name}】率駐防軍就位迎敵！`
      : "目前北門無駐防武將，請儘速「開閘抽兵」並善用城防機關！",
  ]

  const initial: RealtimeSiegeState = {
    waveNumber: Math.max(1, Math.round(init.waveNumber)),
    gateLevel: lv,
    season: init.season,
    eventDefenseBonus: Number.isFinite(init.eventDefenseBonus) ? Math.max(0, init.eventDefenseBonus) : 0,
    wallHp: wallMaxHp,
    wallMaxHp,
    wallReduce,
    defenderDamageMult,
    towerDamage,
    towerTimerSec: 2.0,
    elapsedSec: 0,
    currentWaveIndex: 0,
    wavesSpawned: 0,
    wavesTotal: waves.length,
    waves,
    units,
    seq,
    barrackTroops,
    dispatchedFromBarrack,
    initialGarrisonTroops,
    garrisonGeneralId: garrisonGeneral?.id ?? null,
    garrisonGeneralName: garrisonGeneral?.name ?? null,
    cooldowns: { oil: 0, log: 0, rally: 0 },
    rallyActiveSec: 0,
    status: "fighting",
    logs: baseLogs,
    vfx: createRealtimeSiegeVfxState(),
  }

  return spawnDueWaves(initial)
}

function spawnDueWaves(state: RealtimeSiegeState): RealtimeSiegeState {
  let nextUnits = state.units
  let seq = state.seq
  let wavesSpawned = state.wavesSpawned
  let logs = state.logs

  while (wavesSpawned < state.waves.length) {
    const wave = state.waves[wavesSpawned]
    if (!wave || state.elapsedSec + 1e-6 < wave.spawnAtSec) break
    const spawned: RealtimeUnitEntity[] = []
    for (const entry of wave.entries) {
      seq += 1
      const maxHp = entry.count * entry.hpPer
      spawned.push({
        id: `enemy-${wave.waveNo}-${seq}`,
        side: "enemy",
        source: "wave",
        unitType: entry.unitType,
        label: entry.label,
        lane: entry.lane,
        x: 0.94 + (seq % 3) * 0.015,
        hp: maxHp,
        maxHp,
        hpPer: entry.hpPer,
        initialCount: entry.count,
        atk: entry.atk,
        def: entry.def,
        speed: entry.speed,
        range: entry.range,
        attackIntervalSec: 1.05,
        attackTimerSec: 0.3,
        burnSec: 0,
        siegeMult: entry.siegeMult,
      })
    }
    nextUnits = [...nextUnits, ...spawned]
    wavesSpawned += 1
    logs = [...logs.slice(-14), `${wave.title} 逼近北門！`]
  }

  return {
    ...state,
    units: nextUnits,
    seq,
    wavesSpawned,
    currentWaveIndex: Math.max(0, wavesSpawned - 1),
    logs,
  }
}

/** 核心「開閘抽兵」：真實扣減徵兵營 7 兵種庫存，派兵殺出城門並自動索敵。 */
export function dispatchReinforcement(
  state: RealtimeSiegeState,
  unit: string,
  requestedCount?: number,
): { state: RealtimeSiegeState; ok: boolean; dispatched: number; reason?: "not-fighting" | "unknown-unit" | "no-stock" } {
  if (state.status !== "fighting") {
    return { state, ok: false, dispatched: 0, reason: "not-fighting" }
  }
  if (!(NORTH_GATE_TROOP_UNITS as readonly string[]).includes(unit)) {
    return { state, ok: false, dispatched: 0, reason: "unknown-unit" }
  }
  const typedUnit = unit as NorthGateTroopUnit
  const stock = safeInt(state.barrackTroops[typedUnit], 0)
  if (stock <= 0) {
    return { state, ok: false, dispatched: 0, reason: "no-stock" }
  }

  const batchCap = requestedCount && requestedCount > 0 ? Math.floor(requestedCount) : REINFORCE_BATCH_SIZE[typedUnit]
  const dispatched = Math.min(stock, Math.max(1, batchCap))
  const nextSeq = state.seq + 1
  const lane = (nextSeq % 3) as 0 | 1 | 2
  const stats = makeAllySquadStats(typedUnit, dispatched)
  const maxHp = dispatched * stats.hpPer

  const squad: RealtimeUnitEntity = {
    id: `ally-reinforce-${nextSeq}`,
    side: "ally",
    source: "reinforcement",
    unitType: typedUnit,
    label: `援軍${NORTH_GATE_UNIT_LABELS[typedUnit]}`,
    lane,
    x: 0.11,
    hp: maxHp,
    maxHp,
    hpPer: stats.hpPer,
    initialCount: dispatched,
    atk: stats.atk,
    def: stats.def,
    speed: stats.speed,
    range: stats.range,
    attackIntervalSec: 0.95,
    attackTimerSec: 0.1,
    burnSec: 0,
    siegeMult: 1,
  }

  return {
    ok: true,
    dispatched,
    state: {
      ...state,
      seq: nextSeq,
      barrackTroops: { ...state.barrackTroops, [typedUnit]: stock - dispatched },
      dispatchedFromBarrack: {
        ...state.dispatchedFromBarrack,
        [typedUnit]: safeInt(state.dispatchedFromBarrack[typedUnit], 0) + dispatched,
      },
      units: [...state.units, squad],
      logs: [...state.logs.slice(-14), `開閘急調：${NORTH_GATE_UNIT_LABELS[typedUnit]} ×${dispatched} 殺出城門！`],
      vfx: emitRealtimeSiegeVfx(state.vfx, "slash", 0.16, lane),
    },
  }
}

/** 施放城防三大機關技能：猛火油罐（18s）／滾木礌石（15s）／全軍鼓舞（22s）。 */
export function triggerSiegeMechanism(
  state: RealtimeSiegeState,
  mechanismId: SiegeMechanismId,
): { state: RealtimeSiegeState; ok: boolean; reason?: "not-fighting" | "on-cooldown" } {
  if (state.status !== "fighting") {
    return { state, ok: false, reason: "not-fighting" }
  }
  const cd = state.cooldowns[mechanismId] ?? 0
  if (cd > 0.05) {
    return { state, ok: false, reason: "on-cooldown" }
  }

  const def = SIEGE_MECHANISMS.find((item) => item.id === mechanismId)!
  const nextCooldowns = { ...state.cooldowns, [mechanismId]: def.cooldownSec }
  let nextUnits = state.units.map((u) => ({ ...u }))
  let rallyActiveSec = state.rallyActiveSec
  let vfx = state.vfx
  let logText = ""

  if (mechanismId === "oil") {
    const oilDmg = 190 + state.gateLevel * 38
    let hits = 0
    for (const u of nextUnits) {
      if (u.side === "enemy" && u.hp > 0 && u.x <= 0.56) {
        u.hp = Math.max(0, u.hp - oilDmg)
        u.burnSec = 3.0
        hits += 1
      }
    }
    vfx = emitRealtimeSiegeVfx(vfx, "oil_fire", 0.30, 1)
    logText = hits > 0 ? `猛火油罐傾瀉！炙傷門前 ${hits} 隊敵軍！` : "猛火油罐傾瀉，火牆封鎖城門前路！"
  } else if (mechanismId === "log") {
    const logDmg = 155 + state.gateLevel * 32
    let hits = 0
    for (const u of nextUnits) {
      if (u.side === "enemy" && u.hp > 0) {
        u.hp = Math.max(0, u.hp - logDmg)
        u.x = Math.min(0.95, u.x + 0.13)
        hits += 1
      }
    }
    vfx = emitRealtimeSiegeVfx(vfx, "log_rock", 0.42, 1)
    logText = `滾木礌石齊下！震退 ${hits} 隊敵軍！`
  } else {
    rallyActiveSec = 8.0
    for (const u of nextUnits) {
      if (u.side === "ally" && u.hp > 0) {
        u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.08))
      }
    }
    vfx = emitRealtimeSiegeVfx(vfx, "rally_drum", 0.22, 1)
    logText = "全軍鼓舞擂響！守軍攻擊與行軍氣勢大盛！"
  }

  nextUnits = nextUnits.filter((u) => u.hp > 0)

  return {
    ok: true,
    state: {
      ...state,
      units: nextUnits,
      cooldowns: nextCooldowns,
      rallyActiveSec,
      vfx,
      logs: [...state.logs.slice(-14), logText],
    },
  }
}

/** 步進即時守城模擬 `dtSec` 秒（推薦單步 <= 0.1s，支援任意固定步長累積）。 */
export function stepRealtimeSiege(state: RealtimeSiegeState, dtSec: number): RealtimeSiegeState {
  if (state.status !== "fighting") return state
  const dt = Number.isFinite(dtSec) ? Math.max(0, Math.min(0.5, dtSec)) : 0
  if (dt === 0) return state

  let working: RealtimeSiegeState = {
    ...state,
    elapsedSec: state.elapsedSec + dt,
    cooldowns: {
      oil: Math.max(0, state.cooldowns.oil - dt),
      log: Math.max(0, state.cooldowns.log - dt),
      rally: Math.max(0, state.cooldowns.rally - dt),
    },
    rallyActiveSec: Math.max(0, state.rallyActiveSec - dt),
    towerTimerSec: state.towerTimerSec - dt,
    vfx: stepRealtimeSiegeVfx(state.vfx, dt),
  }

  working = spawnDueWaves(working)

  const units = working.units.map((u) => ({ ...u }))
  let wallHp = working.wallHp
  let vfx = working.vfx
  let logs = working.logs
  const rallyAtkMult = working.rallyActiveSec > 0 ? 1.35 : 1.0
  const rallySpdMult = working.rallyActiveSec > 0 ? 1.2 : 1.0

  // 1. 城牆箭塔自動齊射（每 2.4 秒優先射最貼近城門者）。
  if (working.towerTimerSec <= 0) {
    working.towerTimerSec = 2.4
    const inRange = units
      .filter((u) => u.side === "enemy" && u.hp > 0 && u.x <= 0.62)
      .sort((a, b) => a.x - b.x || a.hp - b.hp)
    const target = inRange[0]
    if (target) {
      target.hp = Math.max(0, target.hp - working.towerDamage)
      vfx = emitRealtimeSiegeVfx(vfx, "arrow_volley", target.x, target.lane)
    }
  }

  // 2. 灼燒持續傷害 + 索敵／交鋒／推進。
  for (const unit of units) {
    if (unit.hp <= 0) continue

    if (unit.side === "enemy" && unit.burnSec > 0) {
      unit.burnSec = Math.max(0, unit.burnSec - dt)
      unit.hp = Math.max(0, unit.hp - 48 * dt)
      if (unit.hp <= 0) continue
    }

    unit.attackTimerSec = Math.max(0, unit.attackTimerSec - dt * (unit.side === "ally" ? rallySpdMult : 1))

    // 同線優先索敵，無同線敵軍則支援鄰近線。
    const foes = units.filter((other) => other.side !== unit.side && other.hp > 0)
    const sameLaneFoes = foes.filter((f) => f.lane === unit.lane)
    const pool = sameLaneFoes.length > 0 ? sameLaneFoes : foes
    pool.sort((a, b) => Math.abs(a.x - unit.x) - Math.abs(b.x - unit.x))
    const target = pool[0]

    const distToTarget = target ? Math.abs(target.x - unit.x) : 999
    const canStrikeTarget = target && distToTarget <= unit.range + (target.lane === unit.lane ? 0 : 0.04)

    if (canStrikeTarget && target) {
      if (unit.attackTimerSec <= 0) {
        unit.attackTimerSec = unit.attackIntervalSec
        const aliveRatio = Math.max(0.25, unit.hp / Math.max(1, unit.maxHp))
        const countFactor = Math.max(1, Math.sqrt(Math.max(1, unit.initialCount * aliveRatio)))
        const rawAtk = unit.atk * countFactor * (unit.side === "ally" ? rallyAtkMult : 1)
        const defMit = 100 / (100 + Math.max(0, target.def))
        const sideMult = target.side === "ally" ? working.defenderDamageMult : 1
        const dmg = Math.max(12, Math.round(rawAtk * defMit * sideMult))
        target.hp = Math.max(0, target.hp - dmg)
        vfx = emitRealtimeSiegeVfx(vfx, "slash", target.x, target.lane)
      }
      continue
    }

    if (unit.side === "enemy") {
      // 貼門攻城：x <= 0.14
      if (unit.x <= 0.14) {
        if (unit.attackTimerSec <= 0) {
          unit.attackTimerSec = unit.attackIntervalSec
          const aliveRatio = Math.max(0.2, unit.hp / Math.max(1, unit.maxHp))
          const troops = Math.max(1, Math.round(unit.initialCount * aliveRatio))
          const rawBreach = (24 + troops * (unit.atk * 0.24)) * unit.siegeMult
          const dmg = Math.max(14, Math.round(rawBreach * (1 - working.wallReduce)))
          wallHp = Math.max(0, wallHp - dmg)
          vfx = emitRealtimeSiegeVfx(vfx, "gate_hit", 0.09, unit.lane)
        }
      } else {
        unit.x = Math.max(0.11, unit.x - unit.speed * dt)
      }
    } else {
      // 我方索敵前進（或鎮守城門前 `x = 0.26..0.72`）。
      const desiredX = target ? Math.max(0.12, target.x - unit.range * 0.75) : 0.28
      if (Math.abs(desiredX - unit.x) > 0.015) {
        const dir = desiredX > unit.x ? 1 : -1
        unit.x = Math.max(0.10, Math.min(0.88, unit.x + dir * unit.speed * rallySpdMult * dt))
      }
    }
  }

  const aliveUnits = units.filter((u) => u.hp > 0)
  const enemiesRemaining = aliveUnits.some((u) => u.side === "enemy")
  const allWavesOut = working.wavesSpawned >= working.waves.length

  let status: RealtimeSiegeState["status"] = "fighting"
  if (wallHp <= 0) {
    status = "defeat"
    logs = [...logs.slice(-14), "北門城牆告破，守軍奉令收攏殘部！"]
  } else if (allWavesOut && !enemiesRemaining) {
    status = "victory"
    logs = [...logs.slice(-14), "敵軍四波攻勢悉數擊潰，北門屹立不搖！"]
  }

  return {
    ...working,
    units: aliveUnits,
    wallHp,
    status,
    vfx,
    logs,
  }
}

/** 主動撤退收兵（仍嚴格執行殘存援軍退返與輕量糧幣損耗）。 */
export function retreatRealtimeSiege(state: RealtimeSiegeState): RealtimeSiegeState {
  if (state.status !== "fighting") return state
  return {
    ...state,
    status: "retreat",
    logs: [...state.logs.slice(-14), "主公鳴金收兵，門外殘存援軍依序退入城內。"],
  }
}

export interface RealtimeSiegeSettlement {
  victory: boolean
  bastionBonus: boolean
  wallHp: number
  wallMaxHp: number
  wallPct: number
  medalsEarned: number
  coinEarned: number
  ironEarned: number
  shardsEarned: number
  coinLost: number
  foodLost: number
  returnedReinforcements: Record<string, number>
  returnedTotal: number
  survivingGarrison: Record<string, number>
  garrisonTotal: number
  roster: RosterState
  internal: InternalState
  summaryText: string
}

/**
 * 即時守城戰全鏈路兵力守恆結算：
 * - 場上殘存援軍 100% 退返徵兵營 `roster.troops`（含勝利／敗北／撤退）。
 * - 駐防軍寫回真實存活數至 `northGateDefense.garrisonTroops`。
 * - 勝利且城門耐久 > 80% 觸發「金湯永固」加碼獎勵。
 * - 城破／撤退只扣有上限的輕量糧幣（非負防 NaN）。
 */
export function settleRealtimeSiege(
  state: RealtimeSiegeState,
  roster: RosterState,
  internal: InternalState,
  _internalConfig: InternalConfig,
  nowMs = Date.now(),
): RealtimeSiegeSettlement {
  const victory = state.status === "victory" && state.wallHp > 0
  const wallPct = state.wallMaxHp > 0 ? Math.max(0, Math.min(100, Math.round((state.wallHp / state.wallMaxHp) * 100))) : 0
  const bastionBonus = victory && state.wallHp / Math.max(1, state.wallMaxHp) > 0.8

  // 1. 計算場上殘存援軍與殘存駐防軍
  const returnedReinforcements: Record<string, number> = {}
  const survivingGarrison: Record<string, number> = {}
  for (const unit of state.units) {
    if (unit.side !== "ally") continue
    const alive = realtimeAliveCount(unit)
    if (alive <= 0) continue
    if (unit.source === "reinforcement") {
      returnedReinforcements[unit.unitType] = (returnedReinforcements[unit.unitType] ?? 0) + alive
    } else if (unit.source === "garrison") {
      survivingGarrison[unit.unitType] = (survivingGarrison[unit.unitType] ?? 0) + alive
    }
  }

  // 2. 寫回徵兵營庫存：以「開戰當下未調出的庫存（state.barrackTroops）」＋「場上殘存援軍」為準
  //    註：開戰期間若沒有外部同時徵兵，roster.troops 扣去 state.dispatchedFromBarrack 即為 state.barrackTroops；
  //    為防開戰期間有定時器收兵入營，直接用 `max(0, roster.troops[u] - dispatched[u]) + returned[u]` 嚴格守恆！
  const nextTroops: Record<string, number> = { ...roster.troops }
  let returnedTotal = 0
  let garrisonTotal = 0
  for (const unit of NORTH_GATE_TROOP_UNITS) {
    const before = safeInt(roster.troops[unit], 0)
    const dispatched = safeInt(state.dispatchedFromBarrack[unit], 0)
    const returned = safeInt(returnedReinforcements[unit], 0)
    const remainingUnspent = Math.max(0, before - dispatched)
    nextTroops[unit] = remainingUnspent + returned
    returnedTotal += returned
    garrisonTotal += safeInt(survivingGarrison[unit], 0)
  }

  const prevDefense = northGateDefenseOf(roster)
  let medalsEarned = 0
  let coinEarned = 0
  let ironEarned = 0
  let shardsEarned = 0
  let coinLost = 0
  let foodLost = 0

  if (victory) {
    medalsEarned = 10 + state.waveNumber * 2 + (bastionBonus ? 6 : 0)
    coinEarned = 1200 + state.waveNumber * 350 + (bastionBonus ? 600 : 0)
    ironEarned = 260 + state.waveNumber * 80 + (bastionBonus ? 180 : 0)
    shardsEarned = 4 + (bastionBonus ? 3 : 0)
  } else {
    const curCoin = safeNonNeg(internal.resources.coin, 0)
    const curFood = safeNonNeg(internal.resources.food, 0)
    coinLost = Math.min(800, Math.floor(curCoin * 0.05))
    foodLost = Math.min(1200, Math.floor(curFood * 0.06))
  }

  const nextMedals = prevDefense.defenseMedals + medalsEarned
  const nextDefense = {
    ...prevDefense,
    garrisonTroops: survivingGarrison,
    defenseMedals: nextMedals,
    lastAlertAt: Math.max(prevDefense.lastAlertAt, Math.floor(nowMs)),
    pendingAlert: null,
  }
  const nextRoster: RosterState = {
    ...roster,
    troops: nextTroops,
    shards: safeInt(roster.shards, 0) + shardsEarned,
    defenseMedal: nextMedals,
    northGateDefense: nextDefense,
    siege: victory
      ? {
          clearedWaves: Math.max(safeInt(roster.siege?.clearedWaves, 0), state.waveNumber),
          lastAt: Math.floor(nowMs),
        }
      : roster.siege,
  }

  const nextCoin = Math.max(0, safeNonNeg(internal.resources.coin, 0) + coinEarned - coinLost)
  const nextFood = Math.max(0, safeNonNeg(internal.resources.food, 0) - foodLost)
  const nextIron = Math.max(0, safeNonNeg(internal.resources.iron, 0) + ironEarned)
  const nextInternal: InternalState = {
    ...internal,
    northGateDefense: nextDefense,
    defenseMedal: nextMedals,
    resources: {
      ...internal.resources,
      coin: nextCoin,
      food: nextFood,
      iron: nextIron,
    },
  }

  const summaryText = victory
    ? `${bastionBonus ? "【金湯永固】" : ""}守城勝利！獲墨守勳章 +${medalsEarned}、刀幣 +${coinEarned}、生鐵 +${ironEarned}，殘存援軍 ${returnedTotal} 人悉數歸營。`
    : `北門${state.status === "retreat" ? "撤退" : "失守"}：扣刀幣 ${coinLost}、糧草 ${foodLost}，殘存援軍 ${returnedTotal} 人已退返徵兵營。`

  return {
    victory,
    bastionBonus,
    wallHp: Math.round(state.wallHp),
    wallMaxHp: state.wallMaxHp,
    wallPct,
    medalsEarned,
    coinEarned,
    ironEarned,
    shardsEarned,
    coinLost,
    foodLost,
    returnedReinforcements,
    returnedTotal,
    survivingGarrison,
    garrisonTotal,
    roster: nextRoster,
    internal: nextInternal,
    summaryText,
  }
}

/** 即時守城結算與避戰介面匯出。 */
