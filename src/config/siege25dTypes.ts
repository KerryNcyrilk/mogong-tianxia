/**
 * 北門告急 2.5D 等距輕量 RTS 守城戰 — 共用純資料型別與資產規格（零 DOM／React／戰鬥層依賴）。
 *
 * 對齊 2026-12-23 `/grill-me` 定稿：
 * - 棄用自走棋，採 2.5D 等距輕量 RTS 小隊方陣制（同場可控 3–6 隊）。
 * - 開戰自動部署北門駐軍，戰中「開閘急調援軍」實扣徵兵營 7 兵種庫存。
 * - 單場最高 30% 永久真損保護上限，超出部分自動轉為傷兵退回徵兵營。
 */

import type { NorthGateTroopUnit } from "./northGateDefense.ts"
import type { Season } from "./seasons.ts"

export const SIEGE_25D_COLS = 10
export const SIEGE_25D_ROWS = 6
export const SIEGE_25D_MAX_ALLIES = 6
/** 單場永久真損上限：超過開戰與援軍總投入 30% 的折損轉為傷兵回營。 */
export const SIEGE_25D_LOSS_CAP_RATIO = 0.3

export type Siege25dTrapId = "oil" | "log" | "rally"
export type Siege25dOrderKind = "hold" | "move" | "focus" | "attackAll" | "recall"
export type Siege25dStatus = "prep" | "fighting" | "paused" | "victory" | "defeat" | "retreat"

export interface Siege25dTrapDef {
  id: Siege25dTrapId
  name: string
  hotkey: "Q" | "W" | "E"
  cooldownSec: number
  desc: string
}

export const SIEGE_25D_TRAPS: readonly Siege25dTrapDef[] = [
  { id: "oil", name: "猛火油罐", hotkey: "Q", cooldownSec: 18, desc: "傾瀉火油焚燒城門前敵陣與衝車，並留火區持續灼燒。" },
  { id: "log", name: "滾木礌石", hotkey: "W", cooldownSec: 15, desc: "自城垛投下滾木礌石，重創並震退來敵。" },
  { id: "rally", name: "全軍鼓舞", hotkey: "E", cooldownSec: 22, desc: "擂鼓振奮守軍，8 秒內全體友軍攻 +35%、移速與攻速 +20%。" },
] as const

export const SIEGE_25D_BATCH_SIZE: Readonly<Record<NorthGateTroopUnit, number>> = {
  blade: 24,
  halberd: 20,
  bow: 20,
  shield: 18,
  cavalry: 12,
  scholar: 10,
  beast: 1,
}

export type Siege25dUnitKind =
  | "hero"
  | "shield"
  | "blade"
  | "halberd"
  | "bow"
  | "cavalry"
  | "scholar"
  | "beast"
  | "eBlade"
  | "eShield"
  | "eBow"
  | "eHalberd"
  | "eCav"
  | "eLadder"
  | "eRam"
  | "eBoss"

export interface Siege25dUnitSpec {
  name: string
  short: string
  role: string
  troopUnit?: NorthGateTroopUnit
  hpPer: number
  atk: number
  def: number
  speed: number
  range: number
  rateSec: number
  antiRam: number
  siegeDmg: number
  isRam?: boolean
  isBoss?: boolean
  spriteKey?: Siege25dSpriteKey
  shape: "hero" | "shield" | "blade" | "halberd" | "bow" | "cav" | "ladder" | "ram"
}

export type Siege25dSpriteKey = "ram" | "ladder" | "boss_qin" | "ally_guard"

export interface Siege25dAssetSpec {
  key: "bg" | Siege25dSpriteKey
  filename: string
  width: number
  height: number
  /** 精靈腳底錨點正規化座標（用於等距地面對齊）。 */
  anchorX: number
  anchorY: number
  /** 畫布參考寬度（相對於 1440px 基準）。 */
  drawWidthRatio: number
  note: string
}

/** 豆包繪製 5 張美術素材落槽規範（置於 src/ui/city/skins/siege25d/assets/）。 */
export const SIEGE_25D_ASSET_SPECS: readonly Siege25dAssetSpec[] = [
  {
    key: "bg",
    filename: "north-gate-25d-bg.webp",
    width: 2048,
    height: 1152,
    anchorX: 0.5,
    anchorY: 0.5,
    drawWidthRatio: 1,
    note: "16:9 無兵 2.5D 等距北門城牆／護城河／石橋／夯土古道底圖",
  },
  {
    key: "ram",
    filename: "unit-ram-25d.webp",
    width: 512,
    height: 512,
    anchorX: 0.5,
    anchorY: 0.84,
    drawWidthRatio: 0.095,
    note: "破門衝車 RGBA 透明底立繪，撞槌朝左上北門",
  },
  {
    key: "ladder",
    filename: "unit-ladder-25d.webp",
    width: 512,
    height: 512,
    anchorX: 0.5,
    anchorY: 0.86,
    drawWidthRatio: 0.072,
    note: "雲梯先鋒 RGBA 透明底立繪，朝左上推進",
  },
  {
    key: "boss_qin",
    filename: "unit-boss-qin-25d.webp",
    width: 512,
    height: 512,
    anchorX: 0.5,
    anchorY: 0.9,
    drawWidthRatio: 0.082,
    note: "秦軍主將 RGBA 透明底立繪，玄甲披風戰戟",
  },
  {
    key: "ally_guard",
    filename: "unit-ally-guard-25d.webp",
    width: 512,
    height: 512,
    anchorX: 0.5,
    anchorY: 0.9,
    drawWidthRatio: 0.068,
    note: "守將親衛 RGBA 透明底立繪，墨家盾甲旗陣朝右下",
  },
] as const

export const SIEGE_25D_UNIT_META: Readonly<Record<Siege25dUnitKind, Siege25dUnitSpec>> = {
  hero: { name: "玄甲親衛長", short: "親衛", role: "駐將", troopUnit: "blade", hpPer: 64, atk: 24, def: 13, speed: 1.55, range: 0.98, rateSec: 0.86, antiRam: 1.3, siegeDmg: 0, spriteKey: "ally_guard", shape: "hero" },
  shield: { name: "玄甲盾衛", short: "盾衛", role: "前排", troopUnit: "shield", hpPer: 68, atk: 12, def: 15, speed: 1.2, range: 0.84, rateSec: 1.04, antiRam: 1.0, siegeDmg: 0, shape: "shield" },
  blade: { name: "百戰刀兵", short: "刀兵", role: "突襲", troopUnit: "blade", hpPer: 48, atk: 17, def: 8, speed: 1.58, range: 0.84, rateSec: 0.86, antiRam: 1.0, siegeDmg: 0, shape: "blade" },
  halberd: { name: "長戟銳士", short: "長戟", role: "破車", troopUnit: "halberd", hpPer: 50, atk: 16, def: 9, speed: 1.38, range: 1.15, rateSec: 0.98, antiRam: 2.15, siegeDmg: 0, shape: "halberd" },
  bow: { name: "勁弩弓手", short: "弓弩", role: "遠程", troopUnit: "bow", hpPer: 34, atk: 14, def: 5, speed: 1.32, range: 3.9, rateSec: 1.22, antiRam: 0.85, siegeDmg: 0, shape: "bow" },
  cavalry: { name: "輕騎遊卒", short: "騎兵", role: "機動", troopUnit: "cavalry", hpPer: 58, atk: 20, def: 8, speed: 2.05, range: 0.9, rateSec: 0.84, antiRam: 1.15, siegeDmg: 0, shape: "cav" },
  scholar: { name: "墨家學者", short: "學者", role: "輔射", troopUnit: "scholar", hpPer: 38, atk: 16, def: 6, speed: 1.25, range: 3.6, rateSec: 1.18, antiRam: 1.45, siegeDmg: 0, shape: "bow" },
  beast: { name: "機關異獸", short: "神獸", role: "重甲", troopUnit: "beast", hpPer: 320, atk: 62, def: 18, speed: 1.45, range: 1.1, rateSec: 1.0, antiRam: 2.4, siegeDmg: 0, shape: "hero" },
  eBlade: { name: "秦軍銳刀", short: "秦刀", role: "敵軍", hpPer: 56, atk: 15, def: 6, speed: 1.1, range: 0.78, rateSec: 0.98, antiRam: 1, siegeDmg: 18, shape: "blade" },
  eShield: { name: "鐵甲盾衛", short: "秦盾", role: "敵軍", hpPer: 80, atk: 13, def: 13, speed: 0.86, range: 0.78, rateSec: 1.08, antiRam: 1, siegeDmg: 22, shape: "shield" },
  eBow: { name: "秦弩斥候", short: "秦弩", role: "敵軍", hpPer: 38, atk: 14, def: 4, speed: 0.95, range: 3.45, rateSec: 1.35, antiRam: 1, siegeDmg: 10, shape: "bow" },
  eHalberd: { name: "黑甲長戟", short: "秦戟", role: "敵軍", hpPer: 64, atk: 17, def: 8, speed: 1.0, range: 1.05, rateSec: 1.02, antiRam: 1, siegeDmg: 24, shape: "halberd" },
  eCav: { name: "邊軍鐵騎", short: "鐵騎", role: "敵軍", hpPer: 66, atk: 19, def: 7, speed: 1.65, range: 0.88, rateSec: 0.9, antiRam: 1, siegeDmg: 26, shape: "cav" },
  eLadder: { name: "雲梯先鋒", short: "雲梯", role: "攻城", hpPer: 56, atk: 12, def: 7, speed: 1.02, range: 0.85, rateSec: 1.22, antiRam: 1, siegeDmg: 36, spriteKey: "ladder", shape: "ladder" },
  eRam: { name: "破門衝車", short: "衝車", role: "重器", hpPer: 620, atk: 26, def: 16, speed: 0.62, range: 0.92, rateSec: 1.85, antiRam: 1, siegeDmg: 120, isRam: true, spriteKey: "ram", shape: "ram" },
  eBoss: { name: "秦軍校尉", short: "校尉", role: "主將", hpPer: 135, atk: 26, def: 13, speed: 1.06, range: 1.0, rateSec: 0.92, antiRam: 1, siegeDmg: 44, isBoss: true, spriteKey: "boss_qin", shape: "hero" },
}

export type Siege25dAnimState = "idle" | "move" | "attack" | "hit" | "die"

export interface Siege25dUnit {
  id: number
  side: "ally" | "enemy"
  kind: Siege25dUnitKind
  source: "garrison" | "reinforce" | "militia" | "wave" | "preview"
  troopUnit: NorthGateTroopUnit | null
  label: string
  gx: number
  gy: number
  /** 上一固定步座標，供 60fps 渲染插值平滑過渡。 */
  prevGx: number
  prevGy: number
  tx: number
  ty: number
  order: Siege25dOrderKind
  targetId: number | null
  initCount: number
  hp: number
  maxHp: number
  hpPer: number
  atkTimer: number
  burnSec: number
  stunSec: number
  hitFlash: number
  phase: number
  faceLeft: boolean
  anim: Siege25dAnimState
  animTime: number
  attackAnimSec: number
  recoilX: number
  /** 微型方陣逐員倒下動畫倒數（最多 4 名小兵，>0 播放 die 並漸隱）。 */
  memberDieTtl: [number, number, number, number]
  visibleSoldiers: number
}

export interface Siege25dCorpse {
  id: number
  side: "ally" | "enemy"
  kind: Siege25dUnitKind
  gx: number
  gy: number
  faceLeft: boolean
  ttl: number
  maxTtl: number
  phase: number
}

export interface Siege25dSlash {
  gx: number
  gy: number
  targetGx: number
  targetGy: number
  side: "ally" | "enemy"
  heavy: boolean
  ttl: number
  maxTtl: number
}

export type Siege25dSfxEvent =
  | { kind: "battle_start" }
  | { kind: "wave_warn"; waveNo: number }
  | { kind: "select" }
  | { kind: "move" }
  | { kind: "focus" }
  | { kind: "macro"; mode: "attackAll" | "recallAll" }
  | { kind: "trap"; trapId: Siege25dTrapId }
  | { kind: "oil_impact" }
  | { kind: "log_hit" }
  | { kind: "reinforce" }
  | { kind: "attack"; unitKind: Siege25dUnitKind; side: "ally" | "enemy" }
  | { kind: "hit"; unitKind: Siege25dUnitKind; heavy?: boolean }
  | { kind: "wall_hit"; isRam: boolean }
  | { kind: "unit_down"; side: "ally" | "enemy" }

export interface Siege25dProjectile {
  kind: "arrow" | "oilJar"
  fx: number
  fy: number
  tx: number
  ty: number
  t: number
  dur: number
  dmg: number
  arc: number
  side: "ally" | "enemy"
  tid?: number
  tower?: boolean
}

export interface Siege25dFireZone {
  gx: number
  gy: number
  r: number
  ttl: number
  maxTtl: number
}

export interface Siege25dRoller {
  gx: number
  gy: number
  vx: number
  ttl: number
  hitIds: Record<number, number>
}

export interface Siege25dParticle {
  gx: number
  gy: number
  elev: number
  vx: number
  vy: number
  vz: number
  size: number
  tint: "fire" | "gold" | "crimson" | "dust"
  ttl: number
  maxTtl: number
}

export interface Siege25dFloat {
  gx: number
  gy: number
  elev: number
  text: string
  tint: "gold" | "danger" | "safe" | "fire"
  ttl: number
  maxTtl: number
}

export interface Siege25dPing {
  gx: number
  gy: number
  r: number
  maxR: number
  tint: "gold" | "danger" | "safe"
  ttl: number
  maxTtl: number
}

export interface Siege25dWaveEntry {
  kind: Siege25dUnitKind
  gx: number
  gy: number
  count: number
}

export interface Siege25dWaveDef {
  no: number
  title: string
  atSec: number
  entries: readonly Siege25dWaveEntry[]
}

export interface Siege25dCasualtySummary {
  deployedTotal: number
  aliveTotal: number
  rawDeadTotal: number
  permCap: number
  permLostTotal: number
  woundedSavedTotal: number
  woundedToBarrack: Record<string, number>
  survivingGarrison: Record<string, number>
  returnedReinforce: Record<string, number>
}

export interface Siege25dState {
  status: Siege25dStatus
  waveNumber: number
  gateLevel: number
  season: Season | null
  eventDefenseBonus: number
  elapsedSec: number
  speed: 1 | 2
  seq: number
  wallHp: number
  wallMaxHp: number
  wallReduce: number
  towerDamage: number
  towerTimer: number
  wavesSpawned: number
  wavesTotal: number
  rallySec: number
  shakeSec: number
  selectedId: number | null
  cooldowns: Record<Siege25dTrapId, number>
  /** 徵兵營實時剩餘可調兵力。 */
  barrackTroops: Record<string, number>
  /** 本場已由徵兵營抽調上陣兵力（以兵種計）。 */
  dispatchedFromBarrack: Record<string, number>
  /** 開戰當下北門駐軍基線（以兵種計）。 */
  initialGarrisonTroops: Record<string, number>
  /** 陣亡明細（用於 30% 永久真損保護上限精算）。 */
  rawDeadGarrison: Record<string, number>
  rawDeadReinforce: Record<string, number>
  garrisonGeneralId: string | null
  garrisonGeneralName: string | null
  garrisonDeployedTotal: number
  dispatchedTotal: number
  units: Siege25dUnit[]
  corpses: Siege25dCorpse[]
  slashes: Siege25dSlash[]
  projectiles: Siege25dProjectile[]
  fireZones: Siege25dFireZone[]
  rollers: Siege25dRoller[]
  particles: Siege25dParticle[]
  floats: Siege25dFloat[]
  pings: Siege25dPing[]
  sfxEvents: Siege25dSfxEvent[]
  logs: string[]
}

export interface Siege25dSettlementView {
  victory: boolean
  bastionBonus: boolean
  wallHp: number
  wallMaxHp: number
  wallPct: number
  deployedTotal: number
  aliveTotal: number
  permCap: number
  permLostTotal: number
  woundedSavedTotal: number
  returnedTotal: number
  garrisonTotal: number
  medalsEarned: number
  coinEarned: number
  ironEarned: number
  shardsEarned: number
  coinLost: number
  foodLost: number
  summaryText: string
}

export interface LabelAnchor {
  id: number
  x: number
  y: number
  w: number
  h: number
}
