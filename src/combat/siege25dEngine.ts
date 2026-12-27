/**
 * 北門告急 2.5D 等距輕量 RTS 守城戰核心引擎（純邏輯，零 React／DOM／Pixi 依賴）。
 *
 * - 同場可控 3–6 支小隊方陣：點選小隊 → 點等距地面移位／點敵軍或衝車集火。
 * - 一鍵巨集：`allAttack`（全軍出擊）／`allRecall`（全軍回城）。
 * - 3 大城防機關冷卻鈕：`猛火油罐`（18s）／`滾木礌石`（15s）／`全軍鼓舞`（22s）＋雙角樓箭塔自動齊射。
 * - 開閘急調援軍實扣 `roster.troops` 徵兵營庫存（未滿 6 隊開新隊、滿 6 隊原地補編）。
 * - 單場最高 30% 永久真損保護上限：超出部分自動轉為傷兵退回徵兵營，全鏈路兵力嚴格守恆。
 */

import type { GeneralConfig, RosterState } from "../general/types.ts"
import type { InternalConfig, InternalState } from "../internal/types.ts"
import { stats2009 } from "../config/generals2009.ts"
import type { Season } from "../config/seasons.ts"
import {
  NORTH_GATE_TROOP_UNITS,
  NORTH_GATE_UNIT_LABELS,
  northGateDefenseOf,
  realtimeWallMaxHp,
  type NorthGateTroopUnit,
} from "../config/northGateDefense.ts"
import { arrowTowerVolleyDamage, siegeWallReductionWithSeason } from "../config/northGateSiege.ts"
import {
  SIEGE_25D_BATCH_SIZE,
  SIEGE_25D_COLS,
  SIEGE_25D_LOSS_CAP_RATIO,
  SIEGE_25D_MAX_ALLIES,
  SIEGE_25D_ROWS,
  SIEGE_25D_TRAPS,
  SIEGE_25D_UNIT_META,
  type LabelAnchor,
  type Siege25dCasualtySummary,
  type Siege25dParticle,
  type Siege25dSettlementView,
  type Siege25dState,
  type Siege25dTrapId,
  type Siege25dUnit,
  type Siege25dUnitKind,
  type Siege25dWaveDef,
} from "../config/siege25dTypes.ts"

export interface Siege25dInit {
  waveNumber: number
  gateLevel: number
  season: Season | null
  eventDefenseBonus: number
  roster: RosterState
  generalConfig: GeneralConfig
}

export interface Siege25dSettlement extends Siege25dSettlementView {
  roster: RosterState
  internal: InternalState
  returnedReinforcements: Record<string, number>
  survivingGarrison: Record<string, number>
  woundedToBarrack: Record<string, number>
}

export const SIEGE_25D_WAVES: readonly Siege25dWaveDef[] = [
  {
    no: 1,
    title: "先鋒試探",
    atSec: 0.2,
    entries: [
      { kind: "eBlade", gx: 8.8, gy: 1.5, count: 18 },
      { kind: "eBlade", gx: 9.0, gy: 3.7, count: 18 },
      { kind: "eLadder", gx: 9.2, gy: 0.7, count: 12 },
    ],
  },
  {
    no: 2,
    title: "衝車壓境",
    atSec: 17,
    entries: [
      { kind: "eShield", gx: 8.8, gy: 2.2, count: 18 },
      { kind: "eRam", gx: 9.4, gy: 2.6, count: 1 },
      { kind: "eBow", gx: 9.3, gy: 4.3, count: 14 },
    ],
  },
  {
    no: 3,
    title: "鐵騎抄翼",
    atSec: 35,
    entries: [
      { kind: "eCav", gx: 9.0, gy: 0.6, count: 12 },
      { kind: "eHalberd", gx: 9.0, gy: 3.0, count: 16 },
      { kind: "eLadder", gx: 9.1, gy: 4.9, count: 14 },
      { kind: "eBow", gx: 9.4, gy: 1.6, count: 12 },
    ],
  },
  {
    no: 4,
    title: "秦軍總攻",
    atSec: 53,
    entries: [
      { kind: "eRam", gx: 9.4, gy: 2.5, count: 1 },
      { kind: "eBoss", gx: 8.9, gy: 2.8, count: 10 },
      { kind: "eShield", gx: 8.7, gy: 1.4, count: 18 },
      { kind: "eHalberd", gx: 8.9, gy: 4.3, count: 16 },
    ],
  },
] as const

const GARRISON_SLOTS: readonly (readonly [number, number])[] = [
  [1.85, 2.55],
  [2.95, 2.15],
  [3.15, 3.35],
  [2.75, 4.35],
  [1.55, 1.35],
  [2.45, 0.9],
]

function safeInt(value: unknown, fallback = 0): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback
  return Math.max(0, Math.floor(value))
}

function safeNonNeg(value: unknown, fallback = 0): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback
  return Math.max(0, value)
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

function mapTroopToKind(unit: NorthGateTroopUnit, isHeroLead: boolean): Siege25dUnitKind {
  if (isHeroLead && unit === "blade") return "hero"
  switch (unit) {
    case "shield": return "shield"
    case "halberd": return "halberd"
    case "bow": return "bow"
    case "cavalry": return "cavalry"
    case "scholar": return "scholar"
    case "beast": return "beast"
    default: return "blade"
  }
}

export function siege25dAliveCount(u: Pick<Siege25dUnit, "hp" | "maxHp" | "initCount" | "kind">): number {
  if (u.hp <= 0) return 0
  if (SIEGE_25D_UNIT_META[u.kind].isRam) return 1
  return Math.max(1, Math.min(u.initCount, Math.ceil((u.hp / Math.max(1, u.maxHp)) * u.initCount)))
}

function makeUnit(
  seq: number,
  side: "ally" | "enemy",
  kind: Siege25dUnitKind,
  source: Siege25dUnit["source"],
  gx: number,
  gy: number,
  count: number,
  troopUnit: NorthGateTroopUnit | null,
  labelOverride?: string,
): Siege25dUnit {
  const meta = SIEGE_25D_UNIT_META[kind]
  const maxHp = meta.isRam ? meta.hpPer : count * meta.hpPer
  return {
    id: seq,
    side,
    kind,
    source,
    troopUnit,
    label: labelOverride ?? meta.name,
    gx,
    gy,
    tx: gx,
    ty: gy,
    order: "hold",
    targetId: null,
    initCount: count,
    hp: maxHp,
    maxHp,
    hpPer: meta.hpPer,
    atkTimer: (seq % 5) * 0.08,
    burnSec: 0,
    stunSec: 0,
    hitFlash: 0,
    phase: (seq * 1.13) % (Math.PI * 2),
    faceLeft: side === "enemy",
  }
}

function pushLog(logs: readonly string[], text: string): string[] {
  return [...logs.slice(-3), text]
}

export function createSiege25dState(init: Siege25dInit): Siege25dState {
  const waveNumber = Math.max(1, Math.floor(init.waveNumber))
  const gateLevel = Math.max(1, Math.floor(init.gateLevel))
  const eventDefenseBonus = Number.isFinite(init.eventDefenseBonus) ? Math.max(0, init.eventDefenseBonus) : 0
  const wallMaxHp = realtimeWallMaxHp(gateLevel, init.season, eventDefenseBonus)
  const wallReduce = siegeWallReductionWithSeason(gateLevel, init.season, eventDefenseBonus)
  const towerDamage = arrowTowerVolleyDamage(gateLevel)

  const defense = northGateDefenseOf(init.roster)
  const garrisonGeneral = defense.garrisonGeneralId
    ? init.roster.generals.find((g) => g.id === defense.garrisonGeneralId) ?? null
    : null
  const genSix = garrisonGeneral ? stats2009(garrisonGeneral, init.generalConfig) : null
  const heroBonus = genSix ? Math.min(0.45, (genSix.cmd + genSix.atk) / 500) : 0

  const barrackTroops: Record<string, number> = {}
  const initialGarrisonTroops: Record<string, number> = {}
  for (const unit of NORTH_GATE_TROOP_UNITS) {
    barrackTroops[unit] = safeInt(init.roster.troops[unit], 0)
    const gCnt = safeInt(defense.garrisonTroops[unit], 0)
    if (gCnt > 0) initialGarrisonTroops[unit] = gCnt
  }

  let seq = 0
  let garrisonDeployedTotal = 0
  const units: Siege25dUnit[] = []
  const entries = NORTH_GATE_TROOP_UNITS
    .map((u) => ({ unit: u, count: safeInt(initialGarrisonTroops[u], 0) }))
    .filter((e) => e.count > 0)

  // 自動部署北門駐軍（最多 5 支駐防方陣，留 1 格給開閘援軍快速開新隊；超過 5 種併入先頭）。
  if (entries.length > 0) {
    entries.slice(0, 5).forEach((entry, idx) => {
      const slot = GARRISON_SLOTS[idx % GARRISON_SLOTS.length]!
      const isHero = idx === 0 && Boolean(garrisonGeneral)
      const kind = isHero ? "hero" : mapTroopToKind(entry.unit, false)
      seq += 1
      const sq = makeUnit(
        seq,
        "ally",
        kind,
        "garrison",
        slot[0],
        slot[1],
        entry.count,
        entry.unit,
        isHero && garrisonGeneral ? `${garrisonGeneral.name}親衛` : undefined,
      )
      if (isHero && heroBonus > 0) {
        sq.hp = Math.round(sq.hp * (1 + heroBonus))
        sq.maxHp = sq.hp
      }
      units.push(sq)
      garrisonDeployedTotal += entry.count
    })
    for (const overflow of entries.slice(5)) {
      const first = units[0]!
      const addHp = overflow.count * first.hpPer
      first.initCount += overflow.count
      first.maxHp += addHp
      first.hp += addHp
      garrisonDeployedTotal += overflow.count
    }
  } else {
    // 若北門空門，派出少量不計入存檔駐軍的「守城義勇」維持即時微操體驗。
    seq += 1
    units.push(makeUnit(seq, "ally", "shield", "militia", 2.4, 2.3, 18, null, "守城義勇"))
    seq += 1
    units.push(makeUnit(seq, "ally", "bow", "militia", 1.55, 1.45, 12, null, "城頭箭卒"))
  }

  // 預演遠端斥候與破門衝車，開頁即有對峙張力（不扣血、不計入結算）。
  seq += 1
  units.push(makeUnit(seq, "enemy", "eBlade", "preview", 7.8, 1.7, 16, null))
  seq += 1
  units.push(makeUnit(seq, "enemy", "eRam", "preview", 8.6, 2.6, 1, null))
  seq += 1
  units.push(makeUnit(seq, "enemy", "eBow", "preview", 8.4, 4.2, 12, null))

  return {
    status: "prep",
    waveNumber,
    gateLevel,
    season: init.season,
    eventDefenseBonus,
    elapsedSec: 0,
    speed: 1,
    seq,
    wallHp: wallMaxHp,
    wallMaxHp,
    wallReduce,
    towerDamage,
    towerTimer: 2.2,
    wavesSpawned: 0,
    wavesTotal: SIEGE_25D_WAVES.length,
    rallySec: 0,
    shakeSec: 0,
    selectedId: units[0]?.id ?? null,
    cooldowns: { oil: 0, log: 0, rally: 0 },
    barrackTroops,
    dispatchedFromBarrack: {},
    initialGarrisonTroops,
    rawDeadGarrison: {},
    rawDeadReinforce: {},
    garrisonGeneralId: garrisonGeneral?.id ?? null,
    garrisonGeneralName: garrisonGeneral?.name ?? null,
    garrisonDeployedTotal,
    dispatchedTotal: 0,
    units,
    projectiles: [],
    fireZones: [],
    rollers: [],
    particles: [],
    floats: [],
    pings: [],
    logs: [
      garrisonDeployedTotal > 0
        ? `北門駐軍已自動列陣（${garrisonDeployedTotal} 人），按「擂鼓開戰」迎敵。`
        : "北門空門，守城義勇暫駐橋頭；可開閘急調援軍或按「擂鼓開戰」。",
    ],
  }
}

export function selectSiege25dSquad(state: Siege25dState, id: number): Siege25dState {
  const found = state.units.find((u) => u.id === id && u.side === "ally" && u.hp > 0)
  if (!found) return state
  return { ...state, selectedId: found.id }
}

export function orderSiege25dMove(state: Siege25dState, gx: number, gy: number): Siege25dState {
  if (state.status === "victory" || state.status === "defeat" || state.status === "retreat") return state
  const sel = state.units.find((u) => u.id === state.selectedId && u.side === "ally" && u.hp > 0)
  if (!sel) return state
  const tx = clamp(gx, 0.75, SIEGE_25D_COLS - 0.8)
  const ty = clamp(gy, 0.3, SIEGE_25D_ROWS - 0.75)
  return {
    ...state,
    units: state.units.map((u) => (u.id === sel.id ? { ...u, order: "move", targetId: null, tx, ty } : u)),
    pings: [...state.pings.slice(-10), { gx: tx, gy: ty, r: 0.1, maxR: 0.95, tint: "gold", ttl: 0.55, maxTtl: 0.55 }],
  }
}

export function orderSiege25dFocus(state: Siege25dState, enemyId: number): Siege25dState {
  if (state.status === "victory" || state.status === "defeat" || state.status === "retreat") return state
  const sel = state.units.find((u) => u.id === state.selectedId && u.side === "ally" && u.hp > 0)
  const enemy = state.units.find((u) => u.id === enemyId && u.side === "enemy" && u.hp > 0)
  if (!sel || !enemy) return state
  return {
    ...state,
    units: state.units.map((u) => (u.id === sel.id ? { ...u, order: "focus", targetId: enemy.id } : u)),
    pings: [...state.pings.slice(-10), { gx: enemy.gx, gy: enemy.gy, r: 0.1, maxR: 1.25, tint: "danger", ttl: 0.65, maxTtl: 0.65 }],
    logs: pushLog(state.logs, `${sel.label}集火「${enemy.label}」！`),
  }
}

export function orderSiege25dMacro(state: Siege25dState, mode: "attackAll" | "recallAll"): Siege25dState {
  if (state.status === "victory" || state.status === "defeat" || state.status === "retreat") return state
  const slots = [[1.55, 2.55], [2.35, 1.95], [2.35, 3.15], [1.95, 3.95], [1.45, 1.35], [2.8, 2.55]]
  let allyIdx = 0
  const units = state.units.map((u) => {
    if (u.side !== "ally" || u.hp <= 0) return u
    if (mode === "attackAll") return { ...u, order: "attackAll" as const, targetId: null }
    const s = slots[allyIdx % slots.length]!
    allyIdx += 1
    return { ...u, order: "recall" as const, targetId: null, tx: s[0], ty: s[1] }
  })
  return {
    ...state,
    units,
    pings: [
      ...state.pings.slice(-10),
      mode === "attackAll"
        ? { gx: 6.2, gy: 2.6, r: 0.2, maxR: 2.2, tint: "danger", ttl: 0.75, maxTtl: 0.75 }
        : { gx: 1.9, gy: 2.5, r: 0.2, maxR: 2.0, tint: "gold", ttl: 0.75, maxTtl: 0.75 },
    ],
    logs: pushLog(
      state.logs,
      mode === "attackAll" ? "號令：全軍出擊！攔截敵陣與攻城衝車。" : "號令：全軍回城！收縮護橋陣線。",
    ),
  }
}

function spawnWave(state: Siege25dState, idx: number): Siege25dState {
  const wave = SIEGE_25D_WAVES[idx]
  if (!wave) return state
  let seq = state.seq
  const added: Siege25dUnit[] = []
  for (const e of wave.entries) {
    seq += 1
    added.push(makeUnit(seq, "enemy", e.kind, "wave", e.gx, e.gy, e.count, null))
  }
  return {
    ...state,
    seq,
    wavesSpawned: idx + 1,
    units: [...state.units, ...added],
    pings: [...state.pings.slice(-10), { gx: 8.8, gy: 2.6, r: 0.1, maxR: 2.0, tint: "danger", ttl: 1.0, maxTtl: 1.0 }],
    logs: pushLog(state.logs, `第 ${wave.no} 波「${wave.title}」抵近外郭！`),
  }
}

export function startSiege25d(state: Siege25dState): Siege25dState {
  if (state.status === "fighting") return state
  if (state.status === "paused") return { ...state, status: "fighting" }
  if (state.status !== "prep") return state
  const cleaned: Siege25dState = {
    ...state,
    status: "fighting",
    elapsedSec: 0,
    wavesSpawned: 0,
    shakeSec: 0.22,
    units: state.units.filter((u) => u.source !== "preview"),
    pings: [...state.pings.slice(-10), { gx: 0.65, gy: 2.55, r: 0.2, maxR: 4.5, tint: "gold", ttl: 0.9, maxTtl: 0.9 }],
  }
  return spawnWave(cleaned, 0)
}

export function pauseSiege25d(state: Siege25dState): Siege25dState {
  if (state.status !== "fighting") return state
  return { ...state, status: "paused" }
}

export function toggleSiege25dSpeed(state: Siege25dState): Siege25dState {
  return { ...state, speed: state.speed === 1 ? 2 : 1 }
}

export function retreatSiege25d(state: Siege25dState): Siege25dState {
  if (state.status !== "fighting" && state.status !== "paused" && state.status !== "prep") return state
  return {
    ...state,
    status: "retreat",
    logs: pushLog(state.logs, "鳴金撤退！保全殘餘兵力退入北門。"),
  }
}

export function deploySiege25dReinforcement(
  state: Siege25dState,
  unit: NorthGateTroopUnit,
  requestedCount?: number,
): { state: Siege25dState; ok: boolean; dispatched: number } {
  if (state.status === "victory" || state.status === "defeat" || state.status === "retreat") {
    return { state, ok: false, dispatched: 0 }
  }
  const stock = safeInt(state.barrackTroops[unit], 0)
  if (stock <= 0) return { state, ok: false, dispatched: 0 }
  const cap = requestedCount && requestedCount > 0 ? Math.floor(requestedCount) : SIEGE_25D_BATCH_SIZE[unit]
  const dispatched = Math.min(stock, Math.max(1, cap))
  const kind = mapTroopToKind(unit, false)

  const livingAllies = state.units.filter((u) => u.side === "ally" && u.hp > 0)
  let seq = state.seq
  let selectedId = state.selectedId
  let nextUnits = state.units.map((u) => ({ ...u }))
  let logText = ""
  let fxGx = 1.0
  let fxGy = 2.5

  if (livingAllies.length < SIEGE_25D_MAX_ALLIES) {
    seq += 1
    const gy = 1.85 + ((seq % 4) * 0.48)
    const sq = makeUnit(seq, "ally", kind, "reinforce", 0.9, gy, dispatched, unit)
    sq.tx = 2.3 + ((seq % 3) * 0.25)
    sq.ty = gy
    sq.order = "move"
    nextUnits.push(sq)
    selectedId = sq.id
    fxGy = gy
    logText = `開閘急調：${NORTH_GATE_UNIT_LABELS[unit]} +${dispatched}（營存 ${stock - dispatched}）。`
  } else {
    const militiaIdx = nextUnits.findIndex((u) => u.side === "ally" && u.source === "militia")
    const sameType = nextUnits.filter((u) => u.side === "ally" && u.hp > 0 && u.source === "reinforce" && u.troopUnit === unit)
    if (sameType.length > 0) {
      const target = sameType.sort((a, b) => a.hp / Math.max(1, a.maxHp) - b.hp / Math.max(1, b.maxHp))[0]!
      const addHp = dispatched * target.hpPer
      target.initCount += dispatched
      target.maxHp += addHp
      target.hp += addHp
      fxGx = target.gx
      fxGy = target.gy
      logText = `已滿 6 隊，${target.label}原地補編 +${dispatched} 人。`
    } else if (militiaIdx >= 0) {
      const prev = nextUnits[militiaIdx]!
      seq += 1
      const sq = makeUnit(seq, "ally", kind, "reinforce", prev.gx, prev.gy, dispatched, unit)
      sq.tx = prev.gx + 0.5
      sq.ty = prev.gy
      sq.order = "move"
      nextUnits[militiaIdx] = sq
      selectedId = sq.id
      fxGx = sq.gx
      fxGy = sq.gy
      logText = `開閘急調：${NORTH_GATE_UNIT_LABELS[unit]} +${dispatched} 接防義勇陣位！`
    } else {
      return {
        state: {
          ...state,
          logs: pushLog(state.logs, `場上已滿 6 隊且無同兵種援軍方陣，請優先補編既有兵種。`),
        },
        ok: false,
        dispatched: 0,
      }
    }
  }

  return {
    ok: true,
    dispatched,
    state: {
      ...state,
      seq,
      selectedId,
      barrackTroops: { ...state.barrackTroops, [unit]: stock - dispatched },
      dispatchedFromBarrack: {
        ...state.dispatchedFromBarrack,
        [unit]: safeInt(state.dispatchedFromBarrack[unit], 0) + dispatched,
      },
      dispatchedTotal: state.dispatchedTotal + dispatched,
      units: nextUnits,
      floats: [...state.floats.slice(-24), { gx: fxGx, gy: fxGy, elev: 32, text: `援軍 +${dispatched}`, tint: "safe", ttl: 0.9, maxTtl: 0.9 }],
      pings: [...state.pings.slice(-10), { gx: 0.95, gy: 2.5, r: 0.1, maxR: 1.4, tint: "safe", ttl: 0.75, maxTtl: 0.75 }],
      logs: pushLog(state.logs, logText),
    },
  }
}

export function triggerSiege25dTrap(state: Siege25dState, trapId: Siege25dTrapId): { state: Siege25dState; ok: boolean } {
  if (state.status === "victory" || state.status === "defeat" || state.status === "retreat") {
    return { state, ok: false }
  }
  const active = state.status === "prep" ? startSiege25d(state) : state
  if (active.cooldowns[trapId] > 0.05) return { state: active, ok: false }
  const def = SIEGE_25D_TRAPS.find((t) => t.id === trapId)!
  const cooldowns = { ...active.cooldowns, [trapId]: def.cooldownSec }
  const enemies = active.units.filter((u) => u.side === "enemy" && u.hp > 0)

  if (trapId === "oil") {
    const ram = enemies.find((e) => SIEGE_25D_UNIT_META[e.kind].isRam)
    const front = enemies.slice().sort((a, b) => a.gx - b.gx)[0]
    const target = ram ?? front ?? { gx: 4.5, gy: 2.6 }
    return {
      ok: true,
      state: {
        ...active,
        cooldowns,
        projectiles: [
          ...active.projectiles,
          { kind: "oilJar", fx: 0.1, fy: 2.4, tx: target.gx, ty: target.gy, t: 0, dur: 0.62, dmg: 165 + active.gateLevel * 22, arc: 115, side: "ally" },
        ],
        logs: pushLog(active.logs, "城垛傾瀉猛火油罐，焚燒敵陣！"),
      },
    }
  }
  if (trapId === "log") {
    return {
      ok: true,
      state: {
        ...active,
        cooldowns,
        shakeSec: Math.max(active.shakeSec, 0.36),
        rollers: [
          ...active.rollers,
          { gx: 0.45, gy: 1.1, vx: 4.2, ttl: 1.5, hitIds: {} },
          { gx: 0.45, gy: 2.6, vx: 4.2, ttl: 1.5, hitIds: {} },
          { gx: 0.45, gy: 4.3, vx: 4.2, ttl: 1.5, hitIds: {} },
        ],
        logs: pushLog(active.logs, "滾木礌石齊墜，重創並震退來敵！"),
      },
    }
  }
  return {
    ok: true,
    state: {
      ...active,
      cooldowns,
      rallySec: 8.0,
      pings: [...active.pings.slice(-10), { gx: 0.6, gy: 2.5, r: 0.2, maxR: 5.8, tint: "gold", ttl: 1.15, maxTtl: 1.15 }],
      floats: [...active.floats.slice(-24), { gx: 1.8, gy: 2.5, elev: 42, text: "全軍鼓舞 +35% 攻", tint: "gold", ttl: 1.0, maxTtl: 1.0 }],
      logs: pushLog(active.logs, "戰鼓雷動！全體守軍攻擊 +35%、移速 +20%。"),
    },
  }
}

function recordAllyLoss(
  unit: Siege25dUnit,
  dead: number,
  rawDeadGarrison: Record<string, number>,
  rawDeadReinforce: Record<string, number>,
) {
  if (dead <= 0 || !unit.troopUnit) return
  if (unit.source === "garrison") {
    rawDeadGarrison[unit.troopUnit] = safeInt(rawDeadGarrison[unit.troopUnit], 0) + dead
  } else if (unit.source === "reinforce") {
    rawDeadReinforce[unit.troopUnit] = safeInt(rawDeadReinforce[unit.troopUnit], 0) + dead
  }
}

/** 計算即時與結算共用的「30% 永久真損保護上限」與兵力守恆明細。 */
export function computeSiege25dCasualties(state: Siege25dState): Siege25dCasualtySummary {
  const deployedTotal = state.garrisonDeployedTotal + state.dispatchedTotal
  const permCap = Math.floor(deployedTotal * SIEGE_25D_LOSS_CAP_RATIO)

  const survivingGarrison: Record<string, number> = {}
  const returnedReinforce: Record<string, number> = {}
  for (const unit of state.units) {
    if (unit.side !== "ally" || !unit.troopUnit) continue
    const alive = siege25dAliveCount(unit)
    if (alive <= 0) continue
    if (unit.source === "garrison") {
      survivingGarrison[unit.troopUnit] = safeInt(survivingGarrison[unit.troopUnit], 0) + alive
    } else if (unit.source === "reinforce") {
      returnedReinforce[unit.troopUnit] = safeInt(returnedReinforce[unit.troopUnit], 0) + alive
    }
  }

  // 嚴格差額核對：以「投入基線 - 現存」作為真實陣亡總數，防止補編溢出誤差。
  let rawDeadTotal = 0
  const deadGarrisonByUnit: Record<string, number> = {}
  const deadReinforceByUnit: Record<string, number> = {}
  for (const u of NORTH_GATE_TROOP_UNITS) {
    const dG = Math.max(0, safeInt(state.initialGarrisonTroops[u], 0) - safeInt(survivingGarrison[u], 0))
    const dR = Math.max(0, safeInt(state.dispatchedFromBarrack[u], 0) - safeInt(returnedReinforce[u], 0))
    if (dG > 0) deadGarrisonByUnit[u] = dG
    if (dR > 0) deadReinforceByUnit[u] = dR
    rawDeadTotal += dG + dR
  }

  const permLostTotal = Math.min(rawDeadTotal, permCap)
  let woundedRemaining = Math.max(0, rawDeadTotal - permLostTotal)
  const woundedSavedTotal = woundedRemaining
  const woundedToBarrack: Record<string, number> = {}

  // 超出 30% 的折損依序轉傷兵退回徵兵營（先補援軍折損，再補駐軍折損）。
  for (const u of NORTH_GATE_TROOP_UNITS) {
    if (woundedRemaining <= 0) break
    const take = Math.min(woundedRemaining, safeInt(deadReinforceByUnit[u], 0))
    if (take > 0) {
      woundedToBarrack[u] = safeInt(woundedToBarrack[u], 0) + take
      woundedRemaining -= take
    }
  }
  for (const u of NORTH_GATE_TROOP_UNITS) {
    if (woundedRemaining <= 0) break
    const take = Math.min(woundedRemaining, safeInt(deadGarrisonByUnit[u], 0))
    if (take > 0) {
      woundedToBarrack[u] = safeInt(woundedToBarrack[u], 0) + take
      woundedRemaining -= take
    }
  }

  const aliveTotal = Math.max(0, deployedTotal - rawDeadTotal)
  return {
    deployedTotal,
    aliveTotal,
    rawDeadTotal,
    permCap,
    permLostTotal,
    woundedSavedTotal,
    woundedToBarrack,
    survivingGarrison,
    returnedReinforce,
  }
}

export function stepSiege25d(state: Siege25dState, rawDt: number): Siege25dState {
  if (state.status === "paused" || state.status === "victory" || state.status === "defeat" || state.status === "retreat") {
    return state
  }
  const baseDt = Number.isFinite(rawDt) ? clamp(rawDt, 0, 0.05) : 0
  if (baseDt <= 0) return state
  const dt = baseDt * (state.status === "fighting" ? state.speed : 1)

  let next: Siege25dState = {
    ...state,
    shakeSec: Math.max(0, state.shakeSec - baseDt),
    units: state.units.map((u) => ({ ...u })),
    projectiles: state.projectiles.map((p) => ({ ...p })),
    fireZones: state.fireZones.map((f) => ({ ...f })),
    rollers: state.rollers.map((r) => ({ ...r, hitIds: { ...r.hitIds } })),
    particles: state.particles.map((p) => ({ ...p })),
    floats: state.floats.map((f) => ({ ...f })),
    pings: state.pings.map((p) => ({ ...p })),
    rawDeadGarrison: { ...state.rawDeadGarrison },
    rawDeadReinforce: { ...state.rawDeadReinforce },
    logs: state.logs,
  }

  const burst = (gx: number, gy: number, tint: Siege25dParticle["tint"], n: number, elev = 12, spd = 1.5) => {
    for (let i = 0; i < n; i++) {
      const ang = ((i * 2.39996 + next.elapsedSec * 7.1) % (Math.PI * 2))
      const v = (0.35 + ((i * 37) % 10) * 0.07) * spd
      next.particles.push({ gx, gy, elev, vx: Math.cos(ang) * v * 0.65, vy: Math.sin(ang) * v * 0.65, vz: 22 + (i % 5) * 6, size: 2.5 + (i % 3), tint, ttl: 0.45, maxTtl: 0.6 })
    }
    if (next.particles.length > 140) next.particles.splice(0, next.particles.length - 140)
  }

  const dmgUnit = (u: Siege25dUnit, raw: number, srcLabel?: string) => {
    if (u.hp <= 0) return
    const prev = siege25dAliveCount(u)
    u.hp = Math.max(0, u.hp - Math.max(1, raw))
    u.hitFlash = 0.16
    const after = siege25dAliveCount(u)
    if (u.side === "ally" && after < prev) {
      recordAllyLoss(u, prev - after, next.rawDeadGarrison, next.rawDeadReinforce)
    }
    if (u.hp <= 0) {
      burst(u.gx, u.gy, u.side === "enemy" ? "crimson" : "gold", 10, 14, 1.7)
      if (srcLabel && u.side === "enemy") next.logs = pushLog(next.logs, `${u.label}已被殲滅！`)
    }
  }

  if (next.status === "fighting") {
    next.elapsedSec += dt
    next.rallySec = Math.max(0, next.rallySec - dt)
    next.cooldowns = {
      oil: Math.max(0, next.cooldowns.oil - dt),
      log: Math.max(0, next.cooldowns.log - dt),
      rally: Math.max(0, next.cooldowns.rally - dt),
    }

    while (next.wavesSpawned < SIEGE_25D_WAVES.length && next.elapsedSec >= SIEGE_25D_WAVES[next.wavesSpawned]!.atSec) {
      next = spawnWave(next, next.wavesSpawned)
    }

    next.towerTimer -= dt
    if (next.towerTimer <= 0) {
      const targets = next.units.filter((u) => u.side === "enemy" && u.hp > 0 && u.gx <= 5.8).sort((a, b) => a.gx - b.gx)
      if (targets.length > 0) {
        for (let i = 0; i < Math.min(2, targets.length); i++) {
          const tgt = targets[i]!
          next.projectiles.push({ kind: "arrow", fx: 0, fy: i === 0 ? 0.25 : 4.85, tx: tgt.gx, ty: tgt.gy, t: 0, dur: 0.48, dmg: Math.max(38, Math.round(next.towerDamage * 0.45)), arc: 62, side: "ally", tid: tgt.id, tower: true })
        }
        next.towerTimer = 3.1
      } else next.towerTimer = 0.6
    }

    const living = next.units.filter((u) => u.hp > 0)
    for (const u of living) {
      const m = SIEGE_25D_UNIT_META[u.kind]
      u.hitFlash = Math.max(0, u.hitFlash - dt)
      u.atkTimer = Math.max(0, u.atkTimer - dt)
      if (u.burnSec > 0) {
        u.burnSec -= dt
        dmgUnit(u, 36 * dt)
      }
      if (u.stunSec > 0) { u.stunSec -= dt; continue }
      if (u.hp <= 0) continue

      const isAlly = u.side === "ally"
      const rally = isAlly && next.rallySec > 0
      const moveSpd = m.speed * (rally ? 1.2 : 1)
      const enemies = living.filter((o) => o.side !== u.side && o.hp > 0)
      let target = u.targetId ? enemies.find((e) => e.id === u.targetId) ?? null : null
      if (!target && u.order !== "recall") {
        let bestD = Infinity
        for (const e of enemies) {
          const d = Math.hypot(e.gx - u.gx, e.gy - u.gy)
          const aggro = isAlly ? (u.order === "attackAll" ? 12 : m.range > 1.5 ? 4.3 : 2.3) : 2.3
          if (d < bestD && (d <= aggro || (!isAlly && !m.isRam && d <= 1.9))) { bestD = d; target = e }
        }
      }

      let goalX = u.tx
      let goalY = u.ty
      let attackingWall = false
      if (isAlly) {
        if (u.order === "move" || u.order === "recall") {
          if (Math.hypot(u.tx - u.gx, u.ty - u.gy) < 0.16) { u.order = "hold"; goalX = u.gx; goalY = u.gy }
          else if (u.order === "recall") target = null
        } else if (target) {
          goalX = target.gx; goalY = target.gy
        }
      } else if (m.isRam) {
        target = u.gx <= 1.15 ? null : enemies.find((e) => Math.hypot(e.gx - u.gx, e.gy - u.gy) < 0.85) ?? null
        goalX = 0.65; goalY = 2.55
        if (u.gx <= 1.12) attackingWall = true
      } else if (target && Math.hypot(target.gx - u.gx, target.gy - u.gy) <= m.range + 1.3) {
        goalX = target.gx; goalY = target.gy
      } else {
        goalX = 0.72; goalY = clamp(u.gy * 0.72 + 2.55 * 0.28, 0.7, 4.8)
        if (u.gx <= 1.05) attackingWall = true
      }

      if (attackingWall) {
        if (u.atkTimer <= 0) {
          const reduced = Math.max(4, Math.round(m.siegeDmg * (1 - Math.min(0.65, next.wallReduce)) * (m.isRam ? 1 : Math.max(0.35, u.hp / Math.max(1, u.maxHp)))))
          next.wallHp = Math.max(0, next.wallHp - reduced)
          u.atkTimer = m.rateSec
          next.shakeSec = Math.max(next.shakeSec, m.isRam ? 0.3 : 0.1)
          next.floats.push({ gx: 0.3, gy: u.gy, elev: 42, text: `-${reduced} 城牆`, tint: "danger", ttl: 0.9, maxTtl: 0.9 })
          burst(0.35, u.gy, "gold", m.isRam ? 8 : 3, 18, 1.3)
        }
      } else if (target && Math.hypot(target.gx - u.gx, target.gy - u.gy) <= m.range && u.order !== "recall") {
        u.faceLeft = target.gx < u.gx
        if (u.atkTimer <= 0) {
          const cntFactor = m.isRam ? 1 : Math.max(0.32, siege25dAliveCount(u) / Math.max(1, u.initCount))
          const tm = SIEGE_25D_UNIT_META[target.kind]
          const bonus = isAlly && tm.isRam ? m.antiRam : 1
          const dmg = m.atk * cntFactor * bonus * (rally ? 1.35 : 1) * (1 - Math.min(0.45, tm.def * 0.022))
          u.atkTimer = m.rateSec / (rally ? 1.2 : 1)
          if (m.range > 1.5) {
            next.projectiles.push({ kind: "arrow", fx: u.gx, fy: u.gy, tx: target.gx, ty: target.gy, t: 0, dur: 0.38, dmg: Math.max(6, dmg * 2.1), arc: 44, side: u.side, tid: target.id })
          } else {
            dmgUnit(target, Math.max(6, dmg * 2.3), u.label)
            burst((u.gx + target.gx) * 0.5, (u.gy + target.gy) * 0.5, "gold", 3, 14, 0.9)
          }
        }
      } else {
        const dx = goalX - u.gx
        const dy = goalY - u.gy
        const dist = Math.hypot(dx, dy)
        let mx = dist > 0.08 ? dx / dist : 0
        let my = dist > 0.08 ? dy / dist : 0
        for (const o of living) {
          if (o.id === u.id) continue
          const sx = u.gx - o.gx
          const sy = u.gy - o.gy
          const sd = Math.hypot(sx, sy)
          if (sd > 0.001 && sd < 0.72) {
            const push = (0.72 - sd) * 1.45
            mx += (sx / sd) * push
            my += (sy / sd) * push
          }
        }
        const ml = Math.hypot(mx, my)
        if (ml > 0.01) {
          u.gx = clamp(u.gx + (mx / ml) * moveSpd * dt * (dist > 0.08 ? 1 : 0.45), 0.65, 9.5)
          u.gy = clamp(u.gy + (my / ml) * moveSpd * dt * (dist > 0.08 ? 1 : 0.45), 0.25, 5.25)
          u.faceLeft = mx < -0.05
        }
      }
    }
    next.units = next.units.filter((u) => u.hp > 0)
  } else if (next.status === "prep") {
    for (const u of next.units) {
      if (u.side !== "ally" || u.order !== "move") continue
      const dx = u.tx - u.gx
      const dy = u.ty - u.gy
      const d = Math.hypot(dx, dy)
      if (d > 0.08) {
        u.gx += (dx / d) * SIEGE_25D_UNIT_META[u.kind].speed * 1.3 * dt
        u.gy += (dy / d) * SIEGE_25D_UNIT_META[u.kind].speed * 1.3 * dt
        u.faceLeft = dx < 0
      } else u.order = "hold"
    }
  }

  // 投射物
  for (let i = next.projectiles.length - 1; i >= 0; i--) {
    const p = next.projectiles[i]!
    p.t += dt
    if (p.t >= p.dur) {
      if (p.kind === "oilJar") {
        next.fireZones.push({ gx: p.tx, gy: p.ty, r: 1.55, ttl: 4.0, maxTtl: 4.0 })
        next.shakeSec = Math.max(next.shakeSec, 0.28)
        burst(p.tx, p.ty, "fire", 18, 12, 2.2)
        next.floats.push({ gx: p.tx, gy: p.ty, elev: 36, text: "烈火焚陣！", tint: "fire", ttl: 0.9, maxTtl: 0.9 })
        for (const e of next.units) {
          if (e.side === "enemy" && Math.hypot(e.gx - p.tx, e.gy - p.ty) <= 1.75) {
            dmgUnit(e, p.dmg, "猛火油罐")
            e.burnSec = 3.2
          }
        }
      } else {
        const tgt = next.units.find((u) => u.id === p.tid && u.hp > 0)
        if (tgt) {
          dmgUnit(tgt, p.dmg, p.tower ? "箭塔" : undefined)
          burst(tgt.gx, tgt.gy, "gold", 2, 14, 0.8)
        }
      }
      next.projectiles.splice(i, 1)
    }
  }
  next.units = next.units.filter((u) => u.hp > 0)

  // 火區持續灼燒
  for (let i = next.fireZones.length - 1; i >= 0; i--) {
    const f = next.fireZones[i]!
    f.ttl -= dt
    if (next.status === "fighting") {
      for (const e of next.units) {
        if (e.side === "enemy" && Math.hypot(e.gx - f.gx, e.gy - f.gy) <= f.r) dmgUnit(e, 48 * dt)
      }
    }
    if (f.ttl <= 0) next.fireZones.splice(i, 1)
  }

  // 滾木礌石擊退暈眩
  for (let i = next.rollers.length - 1; i >= 0; i--) {
    const r = next.rollers[i]!
    r.gx += r.vx * dt
    r.ttl -= dt
    for (const e of next.units) {
      if (e.side === "enemy" && !r.hitIds[e.id] && Math.abs(e.gx - r.gx) < 0.72 && Math.abs(e.gy - r.gy) < 0.95) {
        r.hitIds[e.id] = 1
        dmgUnit(e, SIEGE_25D_UNIT_META[e.kind].isRam ? 95 : 130, "滾木礌石")
        e.gx = Math.min(9.4, e.gx + (SIEGE_25D_UNIT_META[e.kind].isRam ? 0.35 : 0.95))
        e.stunSec = 0.85
        next.floats.push({ gx: e.gx, gy: e.gy, elev: 30, text: "擊退！", tint: "gold", ttl: 0.75, maxTtl: 0.75 })
      }
    }
    if (r.ttl <= 0 || r.gx > 9.4) next.rollers.splice(i, 1)
  }
  next.units = next.units.filter((u) => u.hp > 0)

  for (let i = next.particles.length - 1; i >= 0; i--) {
    const pt = next.particles[i]!
    pt.ttl -= dt; pt.gx += pt.vx * dt; pt.gy += pt.vy * dt; pt.elev = Math.max(0, pt.elev + pt.vz * dt); pt.vz -= 78 * dt
    if (pt.ttl <= 0) next.particles.splice(i, 1)
  }
  for (let i = next.floats.length - 1; i >= 0; i--) {
    const fl = next.floats[i]!
    fl.ttl -= dt; fl.elev += 26 * dt
    if (fl.ttl <= 0) next.floats.splice(i, 1)
  }
  for (let i = next.pings.length - 1; i >= 0; i--) {
    const pg = next.pings[i]!
    pg.ttl -= dt; pg.r = (1 - pg.ttl / pg.maxTtl) * pg.maxR
    if (pg.ttl <= 0) next.pings.splice(i, 1)
  }

  if (next.status === "fighting") {
    if (next.wallHp <= 0) {
      next.status = "defeat"
      next.logs = pushLog(next.logs, "北門城防告破！30% 永久真損上限已生效。")
    } else if (next.wavesSpawned >= SIEGE_25D_WAVES.length && !next.units.some((u) => u.side === "enemy" && u.hp > 0)) {
      next.status = "victory"
      next.logs = pushLog(next.logs, "四波秦軍全數擊退，北門守城大捷！")
    }
  }
  return next
}

/** 修正 QA 反饋：近戰密集交鋒時動態避讓單位短名牌，消除文字重疊。 */
export function siege25dDeconflictLabels(anchors: readonly LabelAnchor[]): LabelAnchor[] {
  const placed = anchors.map((a) => ({ ...a })).sort((a, b) => a.y - b.y || a.x - b.x)
  for (let i = 0; i < placed.length; i++) {
    const cur = placed[i]!
    for (let pass = 0; pass < 4; pass++) {
      let moved = false
      for (let j = 0; j < i; j++) {
        const prev = placed[j]!
        const dx = Math.abs(cur.x - prev.x)
        const dy = Math.abs(cur.y - prev.y)
        const minX = (cur.w + prev.w) * 0.5 + 3
        const minY = (cur.h + prev.h) * 0.5 + 2
        if (dx < minX && dy < minY) {
          cur.y = prev.y - minY
          moved = true
        }
      }
      if (!moved) break
    }
    if (cur.y < 14) cur.y = 14
  }
  return placed
}

/** 全鏈路兵力守恆與 30% 永久真損保護上限結算。 */
export function settleSiege25d(
  state: Siege25dState,
  roster: RosterState,
  internal: InternalState,
  _internalConfig: InternalConfig,
  nowMs = Date.now(),
): Siege25dSettlement {
  const victory = state.status === "victory" && state.wallHp > 0
  const wallPct = state.wallMaxHp > 0 ? Math.max(0, Math.min(100, Math.round((state.wallHp / state.wallMaxHp) * 100))) : 0
  const bastionBonus = victory && state.wallHp / Math.max(1, state.wallMaxHp) > 0.8
  const cas = computeSiege25dCasualties(state)

  // 寫回徵兵營庫存：未調出庫存 + 殘存援軍 + 超出 30% 轉為傷兵歸營之兵力
  const nextTroops: Record<string, number> = { ...roster.troops }
  let returnedTotal = 0
  let garrisonTotal = 0
  for (const unit of NORTH_GATE_TROOP_UNITS) {
    const before = safeInt(roster.troops[unit], 0)
    const dispatched = safeInt(state.dispatchedFromBarrack[unit], 0)
    const returned = safeInt(cas.returnedReinforce[unit], 0)
    const wounded = safeInt(cas.woundedToBarrack[unit], 0)
    nextTroops[unit] = Math.max(0, before - dispatched) + returned + wounded
    returnedTotal += returned
    garrisonTotal += safeInt(cas.survivingGarrison[unit], 0)
  }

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
    coinLost = Math.min(800, Math.floor(safeNonNeg(internal.resources.coin, 0) * 0.05))
    foodLost = Math.min(1200, Math.floor(safeNonNeg(internal.resources.food, 0) * 0.06))
  }

  const prevDefense = northGateDefenseOf(roster)
  const nextMedals = prevDefense.defenseMedals + medalsEarned
  const nextDefense = {
    ...prevDefense,
    garrisonTroops: cas.survivingGarrison,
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
      ? { clearedWaves: Math.max(safeInt(roster.siege?.clearedWaves, 0), state.waveNumber), lastAt: Math.floor(nowMs) }
      : roster.siege,
  }
  const nextInternal: InternalState = {
    ...internal,
    northGateDefense: nextDefense,
    defenseMedal: nextMedals,
    resources: {
      ...internal.resources,
      coin: Math.max(0, safeNonNeg(internal.resources.coin, 0) + coinEarned - coinLost),
      food: Math.max(0, safeNonNeg(internal.resources.food, 0) - foodLost),
      iron: Math.max(0, safeNonNeg(internal.resources.iron, 0) + ironEarned),
    },
  }

  const summaryText = victory
    ? `${bastionBonus ? "【金湯永固】" : ""}北門守城大捷！永久真損 ${cas.permLostTotal}、傷兵轉營 ${cas.woundedSavedTotal}，獲墨守勳章 +${medalsEarned}、刀幣 +${coinEarned}。`
    : `北門${state.status === "retreat" ? "鳴金撤退" : "城防告破"}：永久真損 ${cas.permLostTotal}（上限 ${cas.permCap}）、傷兵轉營 ${cas.woundedSavedTotal}，扣刀幣 ${coinLost}、糧草 ${foodLost}。`

  return {
    victory,
    bastionBonus,
    wallHp: Math.round(state.wallHp),
    wallMaxHp: state.wallMaxHp,
    wallPct,
    deployedTotal: cas.deployedTotal,
    aliveTotal: cas.aliveTotal,
    permCap: cas.permCap,
    permLostTotal: cas.permLostTotal,
    woundedSavedTotal: cas.woundedSavedTotal,
    returnedTotal,
    garrisonTotal,
    medalsEarned,
    coinEarned,
    ironEarned,
    shardsEarned,
    coinLost,
    foodLost,
    returnedReinforcements: cas.returnedReinforce,
    survivingGarrison: cas.survivingGarrison,
    woundedToBarrack: cas.woundedToBarrack,
    roster: nextRoster,
    internal: nextInternal,
    summaryText,
  }
}
