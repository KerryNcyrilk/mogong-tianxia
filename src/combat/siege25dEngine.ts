/**
 * 北門告急 2.5D 等距輕量 RTS 守城戰核心引擎（純邏輯，零 React／DOM／Pixi 依賴）。
 *
 * - 同場可控 3–6 支小隊方陣：點選小隊 → 點等距地面移位／點敵軍或衝車集火。
 * - 一鍵巨集：`allAttack`（全軍出擊）／`allRecall`（全軍回城）。
 * - 3 大城防機關冷卻鈕：`猛火油罐`（18s）／`滾木礌石`（15s）／`全軍鼓舞`（22s）＋雙角樓箭塔自動齊射。
 * - 開閘急調援軍實扣 `roster.troops` 徵兵營庫存（未滿 6 隊開新隊、滿 6 隊原地補編）。
 * - 單場最高 30% 永久真損保護上限：超出部分自動轉為傷兵退回徵兵營，全鏈路兵力嚴格守恆。
 * - 支援 `stepSiege25dInPlace` 零拷貝 60fps 熱路徑，並保留純函式 `stepSiege25d` 相容既有呼叫端。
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
  type Siege25dAnimState,
  type Siege25dCasualtySummary,
  type Siege25dParticle,
  type Siege25dSettlementView,
  type Siege25dSfxEvent,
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

/** 三橋中心線（左木橋、中石橋、右木橋）與護城河帶範圍。 */
const BRIDGE_LANES: readonly { center: number; min: number; max: number }[] = [
  { center: 0.95, min: 0.55, max: 1.35 },
  { center: 3.15, min: 2.6, max: 3.7 },
  { center: 5.3, min: 4.8, max: 5.75 },
]

const MOAT_GX_MIN = 1.2
const MOAT_GX_MAX = 4.6

/**
 * 檢查等距座標是否落在可行走區域（北門石坪、三座橋面、南岸夯土大腹地），嚴格避開護城河水面與底欄。
 */
export function isWalkableSiege25d(gx: number, gy: number): boolean {
  if (gx < 0.55 || gx > SIEGE_25D_COLS - 0.55 || gy < 0.22 || gy > SIEGE_25D_ROWS - 0.22) return false
  // 北門城牆石坪（北岸）
  if (gx <= MOAT_GX_MIN) return gy >= 1.35 && gy <= 4.65
  // 南岸夯土戰場大腹地
  if (gx >= MOAT_GX_MAX) return true
  // 護城河帶：僅允許通過左木橋、中石橋、右木橋三座橋面
  return BRIDGE_LANES.some((b) => gy >= b.min && gy <= b.max)
}

/**
 * 將任意等距目標座標校正至最近可行走點（若點到護城河水面則自動導向最近橋面）。
 */
export function clampToWalkableSiege25d(gx: number, gy: number): { gx: number; gy: number } {
  const cx = clamp(gx, 0.65, SIEGE_25D_COLS - 0.6)
  let cy = clamp(gy, 0.28, SIEGE_25D_ROWS - 0.28)
  if (cx <= MOAT_GX_MIN) {
    cy = clamp(cy, 1.45, 4.55)
    return { gx: cx, gy: cy }
  }
  if (cx < MOAT_GX_MAX) {
    let bestLane = BRIDGE_LANES[1]!
    let bestDist = Infinity
    for (const lane of BRIDGE_LANES) {
      const d = Math.abs(cy - lane.center)
      if (d < bestDist) {
        bestDist = d
        bestLane = lane
      }
    }
    cy = clamp(cy, bestLane.min, bestLane.max)
  }
  return { gx: cx, gy: cy }
}

function nearestBridgeCenter(gy: number): number {
  let best = BRIDGE_LANES[1]!.center
  let bestD = Infinity
  for (const lane of BRIDGE_LANES) {
    const d = Math.abs(gy - lane.center)
    if (d < bestD) {
      bestD = d
      best = lane.center
    }
  }
  return best
}

/** 四波秦軍進攻表：全數波次座標嚴格落在南岸可見畫面內（0 單位於畫面外出生）。 */
export const SIEGE_25D_WAVES: readonly Siege25dWaveDef[] = [
  {
    no: 1,
    title: "先鋒試探",
    atSec: 0.2,
    entries: [
      { kind: "eBlade", gx: 8.3, gy: 1.15, count: 18 },
      { kind: "eBlade", gx: 8.5, gy: 3.25, count: 18 },
      { kind: "eLadder", gx: 8.2, gy: 5.05, count: 12 },
    ],
  },
  {
    no: 2,
    title: "衝車壓境",
    atSec: 17,
    entries: [
      { kind: "eShield", gx: 8.35, gy: 2.35, count: 18 },
      { kind: "eRam", gx: 8.75, gy: 3.0, count: 1 },
      { kind: "eBow", gx: 8.55, gy: 4.55, count: 14 },
    ],
  },
  {
    no: 3,
    title: "鐵騎抄翼",
    atSec: 35,
    entries: [
      { kind: "eCav", gx: 8.45, gy: 0.85, count: 12 },
      { kind: "eHalberd", gx: 8.55, gy: 3.05, count: 16 },
      { kind: "eLadder", gx: 8.35, gy: 5.05, count: 14 },
      { kind: "eBow", gx: 8.7, gy: 1.85, count: 12 },
    ],
  },
  {
    no: 4,
    title: "秦軍總攻",
    atSec: 53,
    entries: [
      { kind: "eRam", gx: 8.75, gy: 2.95, count: 1 },
      { kind: "eBoss", gx: 8.35, gy: 3.3, count: 10 },
      { kind: "eShield", gx: 8.25, gy: 1.4, count: 18 },
      { kind: "eHalberd", gx: 8.45, gy: 4.6, count: 16 },
    ],
  },
] as const

/** 駐軍部署槽位：覆蓋北門石坪與三座橋頭南口夯土地面（嚴格避開護城河水面與名牌疊壓）。 */
const GARRISON_SLOTS: readonly (readonly [number, number])[] = [
  [0.85, 2.95],
  [5.2, 1.05],
  [5.4, 3.25],
  [3.9, 5.25],
  [6.3, 2.15],
  [5.8, 4.35],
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

export function siege25dSquadFigureCap(kind: Siege25dUnitKind): number {
  switch (kind) {
    case "blade":
    case "shield":
    case "eBlade":
    case "eShield":
      return 4
    case "halberd":
    case "bow":
    case "cavalry":
    case "scholar":
    case "eBow":
    case "eHalberd":
    case "eCav":
      return 3
    default:
      return 1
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
  const figCap = siege25dSquadFigureCap(kind)
  const visibleSoldiers = Math.min(figCap, Math.max(1, count))
  return {
    id: seq,
    side,
    kind,
    source,
    troopUnit,
    label: labelOverride ?? meta.name,
    gx,
    gy,
    prevGx: gx,
    prevGy: gy,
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
    anim: "idle",
    animTime: (seq * 0.17) % 1.2,
    attackAnimSec: 0,
    recoilX: 0,
    memberDieTtl: [0, 0, 0, 0],
    visibleSoldiers,
  }
}

function setUnitAnim(u: Siege25dUnit, nextAnim: Siege25dAnimState, dt: number): void {
  if (u.anim !== nextAnim) {
    u.anim = nextAnim
    u.animTime = 0
  } else {
    u.animTime += dt
  }
}

function pushLog(logs: readonly string[], text: string): string[] {
  return [...logs.slice(-3), text]
}

function pushSfxInPlace(state: Siege25dState, ev: Siege25dSfxEvent): void {
  state.sfxEvents.push(ev)
  if (state.sfxEvents.length > 32) {
    state.sfxEvents.splice(0, state.sfxEvents.length - 32)
  }
}

function withSfx(events: readonly Siege25dSfxEvent[], ev: Siege25dSfxEvent): Siege25dSfxEvent[] {
  return [...events.slice(-31), ev]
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
    units.push(makeUnit(seq, "ally", "shield", "militia", 5.35, 3.2, 18, null, "守城義勇"))
    seq += 1
    units.push(makeUnit(seq, "ally", "bow", "militia", 0.9, 2.95, 12, null, "城頭箭卒"))
  }

  // 預演遠端斥候與破門衝車，開頁即有對峙張力（不扣血、不計入結算）。
  seq += 1
  units.push(makeUnit(seq, "enemy", "eBlade", "preview", 7.6, 1.45, 16, null))
  seq += 1
  units.push(makeUnit(seq, "enemy", "eRam", "preview", 8.2, 3.0, 1, null))
  seq += 1
  units.push(makeUnit(seq, "enemy", "eBow", "preview", 8.0, 4.6, 12, null))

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
    corpses: [],
    slashes: [],
    projectiles: [],
    fireZones: [],
    rollers: [],
    particles: [],
    floats: [],
    pings: [],
    sfxEvents: [],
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
  return { ...state, selectedId: found.id, sfxEvents: withSfx(state.sfxEvents, { kind: "select" }) }
}

export function orderSiege25dMove(state: Siege25dState, gx: number, gy: number): Siege25dState {
  if (state.status === "victory" || state.status === "defeat" || state.status === "retreat") return state
  const sel = state.units.find((u) => u.id === state.selectedId && u.side === "ally" && u.hp > 0)
  if (!sel) return state
  const dest = clampToWalkableSiege25d(gx, gy)
  return {
    ...state,
    units: state.units.map((u) => (u.id === sel.id ? { ...u, order: "move", targetId: null, tx: dest.gx, ty: dest.gy } : u)),
    pings: [...state.pings.slice(-10), { gx: dest.gx, gy: dest.gy, r: 0.1, maxR: 0.95, tint: "gold", ttl: 0.55, maxTtl: 0.55 }],
    sfxEvents: withSfx(state.sfxEvents, { kind: "move" }),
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
    sfxEvents: withSfx(state.sfxEvents, { kind: "focus" }),
    logs: pushLog(state.logs, `${sel.label}集火「${enemy.label}」！`),
  }
}

export function orderSiege25dMacro(state: Siege25dState, mode: "attackAll" | "recallAll"): Siege25dState {
  if (state.status === "victory" || state.status === "defeat" || state.status === "retreat") return state
  const slots = [
    [0.85, 2.95],
    [5.1, 1.0],
    [5.3, 3.2],
    [3.9, 5.25],
    [1.05, 2.15],
    [1.05, 3.75],
  ]
  let allyIdx = 0
  const units = state.units.map((u) => {
    if (u.side !== "ally" || u.hp <= 0) return u
    if (mode === "attackAll") return { ...u, order: "attackAll" as const, targetId: null }
    const s = slots[allyIdx % slots.length]!
    allyIdx += 1
    return { ...u, order: "recall" as const, targetId: null, tx: s[0]!, ty: s[1]! }
  })
  return {
    ...state,
    units,
    pings: [
      ...state.pings.slice(-10),
      mode === "attackAll"
        ? { gx: 6.2, gy: 3.0, r: 0.2, maxR: 2.2, tint: "danger", ttl: 0.75, maxTtl: 0.75 }
        : { gx: 2.4, gy: 2.95, r: 0.2, maxR: 2.0, tint: "gold", ttl: 0.75, maxTtl: 0.75 },
    ],
    sfxEvents: withSfx(state.sfxEvents, { kind: "macro", mode }),
    logs: pushLog(
      state.logs,
      mode === "attackAll" ? "號令：全軍出擊！攔截敵陣與攻城衝車。" : "號令：全軍回城！收縮三橋防線。",
    ),
  }
}

function spawnWaveInPlace(state: Siege25dState, idx: number, emitWarn: boolean): void {
  const wave = SIEGE_25D_WAVES[idx]
  if (!wave) return
  for (const e of wave.entries) {
    state.seq += 1
    state.units.push(makeUnit(state.seq, "enemy", e.kind, "wave", e.gx, e.gy, e.count, null))
  }
  state.wavesSpawned = idx + 1
  state.pings.push({ gx: 8.4, gy: 3.0, r: 0.1, maxR: 2.0, tint: "danger", ttl: 1.0, maxTtl: 1.0 })
  if (state.pings.length > 14) state.pings.splice(0, state.pings.length - 14)
  state.logs = pushLog(state.logs, `第 ${wave.no} 波「${wave.title}」抵近南岸外郭！`)
  if (emitWarn) pushSfxInPlace(state, { kind: "wave_warn", waveNo: wave.no })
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
    units: state.units.filter((u) => u.source !== "preview").map((u) => ({ ...u, memberDieTtl: [...u.memberDieTtl] as [number, number, number, number] })),
    pings: [...state.pings.slice(-10), { gx: 1.1, gy: 2.95, r: 0.2, maxR: 4.5, tint: "gold", ttl: 0.9, maxTtl: 0.9 }],
    sfxEvents: withSfx(state.sfxEvents, { kind: "battle_start" }),
  }
  spawnWaveInPlace(cleaned, 0, false)
  return cleaned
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
  const nextUnits = state.units.map((u) => ({ ...u, memberDieTtl: [...u.memberDieTtl] as [number, number, number, number] }))
  let logText = ""
  let fxGx = 1.15
  let fxGy = 2.95

  if (livingAllies.length < SIEGE_25D_MAX_ALLIES) {
    seq += 1
    const lane = BRIDGE_LANES[seq % BRIDGE_LANES.length]!
    const gy = clamp(lane.center + ((seq % 3) - 1) * 0.14, 1.55, 4.45)
    const sq = makeUnit(seq, "ally", kind, "reinforce", 1.05, 2.95, dispatched, unit)
    const dest = clampToWalkableSiege25d(4.1 + (seq % 3) * 0.3, gy)
    sq.tx = dest.gx
    sq.ty = dest.gy
    sq.order = "move"
    nextUnits.push(sq)
    selectedId = sq.id
    fxGy = sq.gy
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
      const capFig = siege25dSquadFigureCap(target.kind)
      target.visibleSoldiers = Math.min(capFig, Math.max(1, Math.ceil((target.hp / Math.max(1, target.maxHp)) * capFig)))
      target.memberDieTtl = [0, 0, 0, 0]
      fxGx = target.gx
      fxGy = target.gy
      logText = `已滿 6 隊，${target.label}原地補編 +${dispatched} 人。`
    } else if (militiaIdx >= 0) {
      const prev = nextUnits[militiaIdx]!
      seq += 1
      const sq = makeUnit(seq, "ally", kind, "reinforce", prev.gx, prev.gy, dispatched, unit)
      const dest = clampToWalkableSiege25d(prev.gx + 0.45, prev.gy)
      sq.tx = dest.gx
      sq.ty = dest.gy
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
          logs: pushLog(state.logs, "場上已滿 6 隊且無同兵種援軍方陣，請優先補編既有兵種。"),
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
      pings: [...state.pings.slice(-10), { gx: 1.05, gy: 2.95, r: 0.1, maxR: 1.4, tint: "safe", ttl: 0.75, maxTtl: 0.75 }],
      sfxEvents: withSfx(state.sfxEvents, { kind: "reinforce" }),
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
    const target = ram ?? front ?? { gx: 5.2, gy: 2.95 }
    return {
      ok: true,
      state: {
        ...active,
        cooldowns,
        projectiles: [
          ...active.projectiles,
          { kind: "oilJar", fx: 0.55, fy: 2.95, tx: target.gx, ty: target.gy, t: 0, dur: 0.58, dmg: 165 + active.gateLevel * 22, arc: 115, side: "ally" },
        ],
        sfxEvents: withSfx(active.sfxEvents, { kind: "trap", trapId: "oil" }),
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
          { gx: 0.85, gy: 0.85, vx: 4.4, ttl: 1.75, hitIds: {} },
          { gx: 0.85, gy: 2.95, vx: 4.4, ttl: 1.75, hitIds: {} },
          { gx: 0.85, gy: 5.05, vx: 4.4, ttl: 1.75, hitIds: {} },
        ],
        sfxEvents: withSfx(active.sfxEvents, { kind: "trap", trapId: "log" }),
        logs: pushLog(active.logs, "滾木礌石沿三橋齊墜，重創並震退來敵！"),
      },
    }
  }
  return {
    ok: true,
    state: {
      ...active,
      cooldowns,
      rallySec: 8.0,
      pings: [...active.pings.slice(-10), { gx: 1.1, gy: 2.95, r: 0.2, maxR: 5.8, tint: "gold", ttl: 1.15, maxTtl: 1.15 }],
      floats: [...active.floats.slice(-24), { gx: 2.4, gy: 2.95, elev: 42, text: "全軍鼓舞 +35% 攻", tint: "gold", ttl: 1.0, maxTtl: 1.0 }],
      sfxEvents: withSfx(active.sfxEvents, { kind: "trap", trapId: "rally" }),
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

/** 池化飄字寫入（控制上限避免 60fps 戰鬥畫面雜訊）。 */
function pushFloatInPlace(
  state: Siege25dState,
  gx: number,
  gy: number,
  elev: number,
  text: string,
  tint: "gold" | "danger" | "safe" | "fire",
  ttl = 0.78,
): void {
  state.floats.push({ gx, gy, elev, text, tint, ttl, maxTtl: ttl })
  if (state.floats.length > 26) state.floats.splice(0, state.floats.length - 26)
}

/**
 * 60fps 熱路徑就地步進（零深拷貝 GC，供單一 RAF 迴圈直接呼叫）。
 */
export function stepSiege25dInPlace(state: Siege25dState, rawDt: number): Siege25dState {
  if (state.status === "paused" || state.status === "victory" || state.status === "defeat" || state.status === "retreat") {
    return state
  }
  const baseDt = Number.isFinite(rawDt) ? clamp(rawDt, 0, 0.05) : 0
  if (baseDt <= 0) return state
  const dt = baseDt * (state.status === "fighting" ? state.speed : 1)

  state.shakeSec = Math.max(0, state.shakeSec - baseDt)

  // 記錄上一固定步座標供渲染層做 60fps 插值
  for (let i = 0; i < state.units.length; i += 1) {
    const u = state.units[i]!
    u.prevGx = u.gx
    u.prevGy = u.gy
    u.recoilX *= Math.max(0, 1 - dt * 10)
    if (Math.abs(u.recoilX) < 0.05) u.recoilX = 0
    for (let s = 0; s < 4; s += 1) {
      if (u.memberDieTtl[s]! > 0) {
        u.memberDieTtl[s] = Math.max(0, u.memberDieTtl[s]! - dt)
      }
    }
  }

  const burst = (gx: number, gy: number, tint: Siege25dParticle["tint"], n: number, elev = 12, spd = 1.5) => {
    for (let i = 0; i < n; i += 1) {
      const ang = (i * 2.39996 + state.elapsedSec * 7.1) % (Math.PI * 2)
      const v = (0.35 + ((i * 37) % 10) * 0.07) * spd
      state.particles.push({
        gx,
        gy,
        elev,
        vx: Math.cos(ang) * v * 0.65,
        vy: Math.sin(ang) * v * 0.65,
        vz: 22 + (i % 5) * 6,
        size: 2.5 + (i % 3),
        tint,
        ttl: 0.45,
        maxTtl: 0.6,
      })
    }
    if (state.particles.length > 140) state.particles.splice(0, state.particles.length - 140)
  }

  const dmgUnit = (
    u: Siege25dUnit,
    raw: number,
    opts?: { srcLabel?: string; showFloat?: boolean; floatTint?: "gold" | "danger" | "fire"; knockDir?: number; sfx?: boolean },
  ) => {
    if (u.hp <= 0) return
    const amount = Math.max(1, raw)
    const prev = siege25dAliveCount(u)
    u.hp = Math.max(0, u.hp - amount)
    u.hitFlash = 0.16
    if (opts?.knockDir) {
      u.recoilX = clamp(u.recoilX + opts.knockDir * 5.5, -8, 8)
    }

    // 計算微型方陣剩餘小兵數，逐員觸發倒下動畫
    const figCap = siege25dSquadFigureCap(u.kind)
    if (figCap > 1) {
      const nextVis = u.hp <= 0 ? 0 : Math.max(1, Math.min(figCap, Math.ceil((u.hp / Math.max(1, u.maxHp)) * figCap)))
      if (nextVis < u.visibleSoldiers) {
        for (let slot = nextVis; slot < u.visibleSoldiers; slot += 1) {
          if (slot >= 0 && slot < 4) u.memberDieTtl[slot] = 1.15
        }
        u.visibleSoldiers = nextVis
      }
    }

    if (opts?.showFloat && amount >= 10) {
      const tint = opts.floatTint ?? (u.side === "enemy" ? "gold" : "danger")
      pushFloatInPlace(state, u.gx + ((u.id % 3) - 1) * 0.12, u.gy, 28, `-${Math.round(amount)}`, tint, 0.72)
    }
    if (opts?.sfx) {
      pushSfxInPlace(state, { kind: "hit", unitKind: u.kind, heavy: amount >= 85 })
    }

    const after = siege25dAliveCount(u)
    if (u.side === "ally" && after < prev) {
      recordAllyLoss(u, prev - after, state.rawDeadGarrison, state.rawDeadReinforce)
    }
    if (u.hp <= 0) {
      burst(u.gx, u.gy, u.side === "enemy" ? "crimson" : "gold", 10, 14, 1.7)
      state.corpses.push({
        id: u.id,
        side: u.side,
        kind: u.kind,
        gx: u.gx,
        gy: u.gy,
        faceLeft: u.faceLeft,
        ttl: 1.8,
        maxTtl: 1.8,
        phase: u.phase,
      })
      if (state.corpses.length > 24) state.corpses.splice(0, state.corpses.length - 24)
      pushSfxInPlace(state, { kind: "unit_down", side: u.side })
      if (opts?.srcLabel && u.side === "enemy") state.logs = pushLog(state.logs, `${u.label}已被殲滅！`)
    }
  }

  if (state.status === "fighting") {
    state.elapsedSec += dt
    state.rallySec = Math.max(0, state.rallySec - dt)
    state.cooldowns.oil = Math.max(0, state.cooldowns.oil - dt)
    state.cooldowns.log = Math.max(0, state.cooldowns.log - dt)
    state.cooldowns.rally = Math.max(0, state.cooldowns.rally - dt)

    while (state.wavesSpawned < SIEGE_25D_WAVES.length && state.elapsedSec >= SIEGE_25D_WAVES[state.wavesSpawned]!.atSec) {
      spawnWaveInPlace(state, state.wavesSpawned, state.wavesSpawned > 0)
    }

    state.towerTimer -= dt
    if (state.towerTimer <= 0) {
      const targets = state.units.filter((u) => u.side === "enemy" && u.hp > 0 && u.gx <= 6.2).sort((a, b) => a.gx - b.gx)
      if (targets.length > 0) {
        for (let i = 0; i < Math.min(2, targets.length); i += 1) {
          const tgt = targets[i]!
          state.projectiles.push({
            kind: "arrow",
            fx: 0.35,
            fy: i === 0 ? 0.65 : 5.2,
            tx: tgt.gx,
            ty: tgt.gy,
            t: 0,
            dur: 0.48,
            dmg: Math.max(38, Math.round(state.towerDamage * 0.45)),
            arc: 68,
            side: "ally",
            tid: tgt.id,
            tower: true,
          })
        }
        pushSfxInPlace(state, { kind: "attack", unitKind: "bow", side: "ally" })
        state.towerTimer = 3.1
      } else {
        state.towerTimer = 0.6
      }
    }

    const living = state.units.filter((u) => u.hp > 0)
    for (let i = 0; i < living.length; i += 1) {
      const u = living[i]!
      const m = SIEGE_25D_UNIT_META[u.kind]
      u.hitFlash = Math.max(0, u.hitFlash - dt)
      u.atkTimer = Math.max(0, u.atkTimer - dt)
      u.attackAnimSec = Math.max(0, u.attackAnimSec - dt)
      if (u.burnSec > 0) {
        u.burnSec = Math.max(0, u.burnSec - dt)
        dmgUnit(u, 36 * dt)
      }
      if (u.stunSec > 0) {
        u.stunSec = Math.max(0, u.stunSec - dt)
        setUnitAnim(u, "hit", dt)
        continue
      }
      if (u.hp <= 0) continue

      const isAlly = u.side === "ally"
      const rally = isAlly && state.rallySec > 0
      const moveSpd = m.speed * (rally ? 1.2 : 1)

      let target: Siege25dUnit | null = null
      if (u.targetId !== null) {
        for (let j = 0; j < living.length; j += 1) {
          const cand = living[j]!
          if (cand.id === u.targetId && cand.side !== u.side && cand.hp > 0) {
            target = cand
            break
          }
        }
      }
      if (!target && u.order !== "recall") {
        let bestD = Infinity
        const aggro = isAlly ? (u.order === "attackAll" ? 12 : m.range > 1.5 ? 4.4 : 2.4) : 2.4
        for (let j = 0; j < living.length; j += 1) {
          const e = living[j]!
          if (e.side === u.side || e.hp <= 0) continue
          const d = Math.hypot(e.gx - u.gx, e.gy - u.gy)
          if (d < bestD && (d <= aggro || (!isAlly && !m.isRam && d <= 2.0))) {
            bestD = d
            target = e
          }
        }
      }

      let goalX = u.tx
      let goalY = u.ty
      let attackingWall = false
      if (isAlly) {
        if (u.order === "move" || u.order === "recall") {
          if (Math.hypot(u.tx - u.gx, u.ty - u.gy) < 0.16) {
            u.order = "hold"
            goalX = u.gx
            goalY = u.gy
          } else if (u.order === "recall") {
            target = null
          }
        } else if (target) {
          goalX = target.gx
          goalY = target.gy
        }
      } else if (m.isRam) {
        if (u.gx <= 1.25) {
          target = null
          attackingWall = true
        } else {
          let blocker: Siege25dUnit | null = null
          for (let j = 0; j < living.length; j += 1) {
            const e = living[j]!
            if (e.side === "ally" && e.hp > 0 && Math.hypot(e.gx - u.gx, e.gy - u.gy) < 0.85) {
              blocker = e
              break
            }
          }
          target = blocker
        }
        goalX = 0.85
        goalY = 2.95
      } else if (target && Math.hypot(target.gx - u.gx, target.gy - u.gy) <= m.range + 1.35) {
        goalX = target.gx
        goalY = target.gy
      } else {
        goalX = 0.88
        // 敵軍跨河時沿最近橋頭推進，過橋後向北門匯聚
        goalY = u.gx > MOAT_GX_MIN ? nearestBridgeCenter(u.gy) : 2.95
        if (u.gx <= 1.15) attackingWall = true
      }

      if (attackingWall) {
        u.faceLeft = true
        if (u.atkTimer <= 0) {
          const reduced = Math.max(
            4,
            Math.round(
              m.siegeDmg * (1 - Math.min(0.65, state.wallReduce)) * (m.isRam ? 1 : Math.max(0.35, u.hp / Math.max(1, u.maxHp))),
            ),
          )
          state.wallHp = Math.max(0, state.wallHp - reduced)
          u.atkTimer = m.rateSec
          u.attackAnimSec = Math.min(0.55, m.rateSec * 0.72)
          state.shakeSec = Math.max(state.shakeSec, m.isRam ? 0.34 : 0.1)
          pushFloatInPlace(state, 0.7, u.gy, 42, `-${reduced} 城牆`, "danger", 0.9)
          burst(0.75, u.gy, m.isRam ? "dust" : "gold", m.isRam ? 11 : 4, 18, 1.5)
          if (m.isRam) burst(0.75, u.gy, "gold", 5, 20, 1.4)
          pushSfxInPlace(state, { kind: "wall_hit", isRam: Boolean(m.isRam) })
        }
        setUnitAnim(u, u.attackAnimSec > 0 ? "attack" : u.hitFlash > 0.06 ? "hit" : "idle", dt)
      } else if (target && Math.hypot(target.gx - u.gx, target.gy - u.gy) <= m.range && u.order !== "recall") {
        u.faceLeft = target.gx < u.gx
        if (u.atkTimer <= 0) {
          const cntFactor = m.isRam ? 1 : Math.max(0.32, siege25dAliveCount(u) / Math.max(1, u.initCount))
          const tm = SIEGE_25D_UNIT_META[target.kind]
          const bonus = isAlly && tm.isRam ? m.antiRam : 1
          const dmg = m.atk * cntFactor * bonus * (rally ? 1.35 : 1) * (1 - Math.min(0.45, tm.def * 0.022))
          u.atkTimer = m.rateSec / (rally ? 1.2 : 1)
          u.attackAnimSec = Math.min(0.48, u.atkTimer * 0.75)
          pushSfxInPlace(state, { kind: "attack", unitKind: u.kind, side: u.side })
          if (m.range > 1.5) {
            state.projectiles.push({
              kind: "arrow",
              fx: u.gx,
              fy: u.gy,
              tx: target.gx,
              ty: target.gy,
              t: 0,
              dur: 0.36,
              dmg: Math.max(6, dmg * 2.1),
              arc: 46,
              side: u.side,
              tid: target.id,
            })
          } else {
            const dealt = Math.max(6, dmg * 2.3)
            const knockDir = target.gx >= u.gx ? 1 : -1
            dmgUnit(target, dealt, { srcLabel: u.label, showFloat: true, knockDir, sfx: true })
            burst((u.gx + target.gx) * 0.5, (u.gy + target.gy) * 0.5, "gold", 3, 14, 0.95)
            state.slashes.push({
              gx: u.gx,
              gy: u.gy,
              targetGx: target.gx,
              targetGy: target.gy,
              side: u.side,
              heavy: Boolean(m.isBoss || u.kind === "hero" || u.kind === "halberd" || u.kind === "beast"),
              ttl: 0.24,
              maxTtl: 0.24,
            })
            if (state.slashes.length > 24) state.slashes.splice(0, state.slashes.length - 24)
          }
        }
        setUnitAnim(u, u.attackAnimSec > 0 ? "attack" : u.hitFlash > 0.06 ? "hit" : "idle", dt)
      } else {
        // 過橋引導：跨越護城河帶時自動靠攏最近橋心，避免走入水面
        let stepGoalX = goalX
        let stepGoalY = goalY
        const crossingMoat =
          (u.gx >= MOAT_GX_MAX && goalX < MOAT_GX_MAX) ||
          (u.gx <= MOAT_GX_MIN && goalX > MOAT_GX_MIN) ||
          (u.gx > MOAT_GX_MIN && u.gx < MOAT_GX_MAX)
        if (crossingMoat) {
          const bridgeY = nearestBridgeCenter(u.gx > MOAT_GX_MIN && u.gx < MOAT_GX_MAX ? u.gy : goalY)
          if (Math.abs(u.gy - bridgeY) > 0.38 && (u.gx <= MOAT_GX_MIN || u.gx >= MOAT_GX_MAX)) {
            stepGoalX = u.gx
            stepGoalY = bridgeY
          } else if (u.gx > MOAT_GX_MIN && u.gx < MOAT_GX_MAX) {
            stepGoalY = clamp(goalY, bridgeY - 0.35, bridgeY + 0.35)
          }
        }

        const dx = stepGoalX - u.gx
        const dy = stepGoalY - u.gy
        const dist = Math.hypot(dx, dy)
        let mx = dist > 0.08 ? dx / dist : 0
        let my = dist > 0.08 ? dy / dist : 0
        for (let j = 0; j < living.length; j += 1) {
          const o = living[j]!
          if (o.id === u.id || o.hp <= 0) continue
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
          const step = moveSpd * dt * (dist > 0.08 ? 1 : 0.45)
          const rawX = u.gx + (mx / ml) * step
          const rawY = u.gy + (my / ml) * step
          const nextPos = clampToWalkableSiege25d(rawX, rawY)
          const moved = Math.hypot(nextPos.gx - u.gx, nextPos.gy - u.gy)
          u.gx = nextPos.gx
          u.gy = nextPos.gy
          u.faceLeft = mx < -0.05
          setUnitAnim(u, u.attackAnimSec > 0 ? "attack" : u.hitFlash > 0.06 ? "hit" : moved > 0.0005 ? "move" : "idle", dt)
        } else {
          setUnitAnim(u, u.attackAnimSec > 0 ? "attack" : u.hitFlash > 0.06 ? "hit" : "idle", dt)
        }
      }
    }
    state.units = state.units.filter((u) => u.hp > 0)
  } else if (state.status === "prep") {
    for (let i = 0; i < state.units.length; i += 1) {
      const u = state.units[i]!
      if (u.side === "ally" && u.order === "move") {
        const dx = u.tx - u.gx
        const dy = u.ty - u.gy
        const d = Math.hypot(dx, dy)
        if (d > 0.08) {
          const step = SIEGE_25D_UNIT_META[u.kind].speed * 1.3 * dt
          const nextPos = clampToWalkableSiege25d(u.gx + (dx / d) * step, u.gy + (dy / d) * step)
          u.gx = nextPos.gx
          u.gy = nextPos.gy
          u.faceLeft = dx < 0
          setUnitAnim(u, "move", dt)
        } else {
          u.order = "hold"
          setUnitAnim(u, "idle", dt)
        }
      } else {
        setUnitAnim(u, "idle", dt)
      }
    }
  }

  // 投射物
  for (let i = state.projectiles.length - 1; i >= 0; i -= 1) {
    const p = state.projectiles[i]!
    p.t += dt
    if (p.t >= p.dur) {
      if (p.kind === "oilJar") {
        state.fireZones.push({ gx: p.tx, gy: p.ty, r: 1.55, ttl: 4.2, maxTtl: 4.2 })
        state.shakeSec = Math.max(state.shakeSec, 0.28)
        burst(p.tx, p.ty, "fire", 20, 12, 2.3)
        pushFloatInPlace(state, p.tx, p.ty, 36, "烈火焚陣！", "fire", 0.95)
        pushSfxInPlace(state, { kind: "oil_impact" })
        for (const e of state.units) {
          if (e.side === "enemy" && Math.hypot(e.gx - p.tx, e.gy - p.ty) <= 1.8) {
            dmgUnit(e, p.dmg, { srcLabel: "猛火油罐", showFloat: true, floatTint: "fire" })
            e.burnSec = 3.6
          }
        }
      } else {
        const tgt = state.units.find((u) => u.id === p.tid && u.hp > 0)
        if (tgt) {
          dmgUnit(tgt, p.dmg, { srcLabel: p.tower ? "箭塔" : undefined, showFloat: true, sfx: true })
          burst(tgt.gx, tgt.gy, "gold", 3, 14, 0.85)
        }
      }
      state.projectiles.splice(i, 1)
    }
  }
  state.units = state.units.filter((u) => u.hp > 0)

  // 火區持續灼燒
  for (let i = state.fireZones.length - 1; i >= 0; i -= 1) {
    const f = state.fireZones[i]!
    f.ttl -= dt
    if (state.status === "fighting") {
      for (const e of state.units) {
        if (e.side === "enemy" && Math.hypot(e.gx - f.gx, e.gy - f.gy) <= f.r) {
          dmgUnit(e, 48 * dt)
          e.burnSec = Math.max(e.burnSec, 0.6)
        }
      }
    }
    if (f.ttl <= 0) state.fireZones.splice(i, 1)
  }

  // 滾木礌石擊退暈眩
  for (let i = state.rollers.length - 1; i >= 0; i -= 1) {
    const r = state.rollers[i]!
    r.gx += r.vx * dt
    r.ttl -= dt
    if (Math.floor(state.elapsedSec * 15) % 2 === 0 && state.particles.length < 120) {
      state.particles.push({
        gx: r.gx - 0.15,
        gy: r.gy + ((i - 1) * 0.08),
        elev: 4,
        vx: -0.4,
        vy: 0,
        vz: 14,
        size: 3,
        tint: "dust",
        ttl: 0.32,
        maxTtl: 0.32,
      })
    }
    for (const e of state.units) {
      if (e.side === "enemy" && !r.hitIds[e.id] && Math.abs(e.gx - r.gx) < 0.78 && Math.abs(e.gy - r.gy) < 1.05) {
        r.hitIds[e.id] = 1
        const hitDmg = SIEGE_25D_UNIT_META[e.kind].isRam ? 95 : 130
        dmgUnit(e, hitDmg, { srcLabel: "滾木礌石", showFloat: true, knockDir: 1 })
        e.gx = Math.min(9.2, e.gx + (SIEGE_25D_UNIT_META[e.kind].isRam ? 0.35 : 0.95))
        e.stunSec = 0.95
        pushFloatInPlace(state, e.gx, e.gy, 34, "暈眩擊退！", "gold", 0.78)
        pushSfxInPlace(state, { kind: "log_hit" })
        burst(e.gx, e.gy, "dust", 6, 10, 1.4)
      }
    }
    if (r.ttl <= 0 || r.gx > 9.3) state.rollers.splice(i, 1)
  }
  state.units = state.units.filter((u) => u.hp > 0)

  // 死亡漸隱屍體與刀光弧線更新
  for (let i = state.corpses.length - 1; i >= 0; i -= 1) {
    state.corpses[i]!.ttl -= dt
    if (state.corpses[i]!.ttl <= 0) state.corpses.splice(i, 1)
  }
  for (let i = state.slashes.length - 1; i >= 0; i -= 1) {
    state.slashes[i]!.ttl -= dt
    if (state.slashes[i]!.ttl <= 0) state.slashes.splice(i, 1)
  }

  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const pt = state.particles[i]!
    pt.ttl -= dt
    pt.gx += pt.vx * dt
    pt.gy += pt.vy * dt
    pt.elev = Math.max(0, pt.elev + pt.vz * dt)
    pt.vz -= 78 * dt
    if (pt.ttl <= 0) state.particles.splice(i, 1)
  }
  for (let i = state.floats.length - 1; i >= 0; i -= 1) {
    const fl = state.floats[i]!
    fl.ttl -= dt
    fl.elev += 26 * dt
    if (fl.ttl <= 0) state.floats.splice(i, 1)
  }
  for (let i = state.pings.length - 1; i >= 0; i -= 1) {
    const pg = state.pings[i]!
    pg.ttl -= dt
    pg.r = (1 - pg.ttl / pg.maxTtl) * pg.maxR
    if (pg.ttl <= 0) state.pings.splice(i, 1)
  }

  if (state.status === "fighting") {
    if (state.wallHp <= 0) {
      state.status = "defeat"
      state.logs = pushLog(state.logs, "北門城防告破！30% 永久真損上限已生效。")
    } else if (state.wavesSpawned >= SIEGE_25D_WAVES.length && !state.units.some((u) => u.side === "enemy" && u.hp > 0)) {
      state.status = "victory"
      state.logs = pushLog(state.logs, "四波秦軍全數擊退，北門守城大捷！")
    }
  }
  return state
}

/** 純函式步進（相容既有單元測試與不可變狀態呼叫端）。 */
export function stepSiege25d(state: Siege25dState, rawDt: number): Siege25dState {
  if (state.status === "paused" || state.status === "victory" || state.status === "defeat" || state.status === "retreat") {
    return state
  }
  const baseDt = Number.isFinite(rawDt) ? clamp(rawDt, 0, 0.05) : 0
  if (baseDt <= 0) return state
  const cloned: Siege25dState = {
    ...state,
    cooldowns: { ...state.cooldowns },
    units: state.units.map((u) => ({ ...u, memberDieTtl: [...u.memberDieTtl] as [number, number, number, number] })),
    corpses: state.corpses.map((c) => ({ ...c })),
    slashes: state.slashes.map((s) => ({ ...s })),
    projectiles: state.projectiles.map((p) => ({ ...p })),
    fireZones: state.fireZones.map((f) => ({ ...f })),
    rollers: state.rollers.map((r) => ({ ...r, hitIds: { ...r.hitIds } })),
    particles: state.particles.map((p) => ({ ...p })),
    floats: state.floats.map((f) => ({ ...f })),
    pings: state.pings.map((p) => ({ ...p })),
    sfxEvents: state.sfxEvents.slice(),
    rawDeadGarrison: { ...state.rawDeadGarrison },
    rawDeadReinforce: { ...state.rawDeadReinforce },
    logs: state.logs.slice(),
  }
  return stepSiege25dInPlace(cloned, rawDt)
}

/** 修正 QA 反饋：近戰密集交鋒時動態避讓單位短名牌，消除文字重疊。 */
export function siege25dDeconflictLabels(anchors: readonly LabelAnchor[]): LabelAnchor[] {
  const placed = anchors.map((a) => ({ ...a })).sort((a, b) => a.y - b.y || a.x - b.x)
  for (let i = 0; i < placed.length; i += 1) {
    const cur = placed[i]!
    for (let pass = 0; pass < 4; pass += 1) {
      let moved = false
      for (let j = 0; j < i; j += 1) {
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
