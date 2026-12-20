/**
 * DEV-CONSOLE-V1 執行期覆寫。
 * 只活在記憶體與 localStorage（mg_dev_overrides_v1）。
 * 沒有覆寫時 getter 在第一次讀檔之後只做一次布林判斷，原值原樣返回。
 * 不寫 data/cityLayout.json、data/units.json，也不改 src/combat、src/m0。
 */
import { INTERNAL_CONFIG } from "../internal/config.ts"
import { claim, resourceCapFor } from "../internal/engine.ts"
import type { InternalConfig, InternalState, ResourceKey } from "../internal/types.ts"
import { getSeasonAt, getSeasonModifiers, isSeason, shiftSeason, type Season } from "../config/seasons.ts"

export const STORAGE_KEY = "mg_dev_overrides_v1"

export const RESOURCE_KEYS = ["pop", "jade", "coin", "food", "wood", "iron", "stone"] as const

export const TROOP_IDS = ["blade", "halberd", "bow", "shield", "cavalry", "scholar", "beast"] as const
export type TroopId = (typeof TROOP_IDS)[number]

import { RECRUIT_PRICE } from "../balance/wp13.ts"

/** 刀兵基準價；其餘兵種見 src/balance/wp13.ts 的 RECRUIT_PRICE（WP-13 差異化造價）。 */
export const RECRUIT_BASE = { coin: 300, food: 120, pop: 1 } as const

/**
 * 每百人生鐵消耗：WP-53E 起戟兵、盾兵、騎兵、神獸全部食鐵（其餘兵種 0）。
 * 數值一律由 `RECRUIT_PRICE` 單一真相導出，唔另外重複寫一次。
 */
export const IRON_PER_100: Readonly<Record<string, number>> = {
  halberd: RECRUIT_PRICE.halberd.iron,
  shield: RECRUIT_PRICE.shield.iron,
  cavalry: RECRUIT_PRICE.cavalry.iron,
  beast: RECRUIT_PRICE.beast.iron,
}

const PHASE3_TECH_MAX = 999
const PHASE3_AFFIX_MAX = 8
const PHASE3_AFFIX_PATTERN = /^[A-Za-z0-9_-]{1,32}$/
const EMPTY_AFFIXES: readonly string[] = []

const DEFAULT_TIMESCALE = 1
const DEFAULT_DRILL_EXP = 12
const DEFAULT_WIN_EXP_MULTIPLIER = 1
const DEFAULT_TROOP_WEIGHT = 0
const DEFAULT_MORALE_THRESHOLD = 0.5
const DEFAULT_IRON_RATIO = 1

export interface IronOverride {
  on: boolean
  ratio: number
}

/** WP-20c：出戰武將六維／品階／精神力即時注入（只影響出征隊伍，不改 data/generals.json）。 */
export interface GeneralOverride {
  tier?: "white" | "red" | "gold" | "darkgold"
  atk?: number
  def?: number
  int?: number
  spi?: number
  spd?: number
  cmd?: number
  spirit?: number
}

export interface DevOverrideBag {
  v: 1
  general?: GeneralOverride
  timescale?: number
  start?: Partial<Record<ResourceKey, number>>
  iron?: IronOverride
  unitCost?: Partial<Record<TroopId, number>>
  /** 點兵校場每 60 分鐘（1 小時）發的經驗。預設 12，對齊 B6 規格。 */
  drillExp?: number
  /** 乘在 stages.json winExpPerEnemy 上。預設 1。 */
  winExpMultiplier?: number
  /** 0＝棋盤不乘人數；1＝傷害再乘攻擊方人數。 */
  troopDamageWeight?: number
  /** 存活比例低於此值才吃士氣懲罰。最高 0.5，與棋盤硬編碼一致。 */
  moraleThreshold?: number
  /** WP-50：開發者覆寫天時季節（null/缺省為自動輪換）。 */
  season?: Season
  /**
   * Phase 3 預留。官方內政、左欄、戰鬥都未讀。
   * 缺省時不進存檔；銅不是 ResourceKey。
   */
  phase3?: Phase3Reserve
}

/** 科技等級、裝備詞條、銅。只活在覆寫袋，不改官方資源鍵。 */
export interface Phase3Reserve {
  techLevel?: number
  equipAffixes?: string[]
  copper?: number
}

/** null 表示清掉該欄。空詞條陣列也會清掉。 */
export interface Phase3Patch {
  techLevel?: number | null
  equipAffixes?: string[] | null
  copper?: number | null
}

export interface DiffEntry {
  from: number | boolean
  to: number | boolean
}

export interface RecruitJob {
  id: string
  unit: string
  amount: number
}

export interface CityBridge {
  resources: () => Record<ResourceKey, number>
  slots: () => readonly { id: string; label: string; status: string; remaining: number; kind: string }[]
  setResource: (key: ResourceKey, value: number) => void
  addResource: (key: ResourceKey, delta: number) => void
  finishBuild: () => void
  finishRecruit: () => void
  simulateOffline: (seconds: number) => void
  newGame: () => void
  notify: (text: string) => void
  previewUpgrade: (mode: "resource" | "pop" | "queue") => void
  triggerCityEvent?: () => { ok: boolean; title?: string; reason?: string }
  resetCityEventCooldown?: () => void
  cityEventStatus?: () => {
    cooldownRemainMs: number
    activeBuffCount: number
    recentIds: readonly string[]
    pavilionLevel: number
    pavilionReady: boolean
  }
  triggerNorthGateSiege?: () => { ok: boolean; reason?: string }
  triggerNorthGatePatrol?: () => { ok: boolean; title?: string; reason?: string }
  resetNorthGateCooldown?: () => void
  northGateStatus?: () => {
    cooldownRemainMs: number
    tierLabel: string
    garrisonTotal: number
    medals: number
    hasPending: boolean
  }
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">

let memory: Store | null = null
let loaded = false
let fast = false
let current: DevOverrideBag | null = null
let jobSeq = 0
let jobs: RecruitJob[] = []
let cityRev = 0
let bridge: CityBridge | null = null

const listeners = new Set<() => void>()
const cityListeners = new Set<() => void>()

function backing(): Store | null {
  if (memory) return memory
  try {
    if (typeof localStorage === "undefined") return null
    return localStorage
  } catch {
    return null
  }
}

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const number = typeof value === "number" ? value : Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.min(max, Math.max(min, number))
}

function isTroop(unit: string): unit is TroopId {
  return (TROOP_IDS as readonly string[]).includes(unit)
}

function sanitizePhase3(raw: unknown): Phase3Reserve | undefined {
  if (!raw || typeof raw !== "object") return undefined
  const source = raw as Phase3Patch
  const next: Phase3Reserve = {}
  if (typeof source.techLevel === "number") {
    next.techLevel = Math.round(clampNum(source.techLevel, 0, PHASE3_TECH_MAX, 0))
  }
  if (typeof source.copper === "number") {
    next.copper = clampNum(source.copper, 0, 1e12, 0)
  }
  if (Array.isArray(source.equipAffixes)) {
    const affixes: string[] = []
    for (const item of source.equipAffixes) {
      if (typeof item !== "string") continue
      const id = item.trim()
      if (!PHASE3_AFFIX_PATTERN.test(id) || affixes.includes(id)) continue
      affixes.push(id)
      if (affixes.length >= PHASE3_AFFIX_MAX) break
    }
    if (affixes.length > 0) next.equipAffixes = affixes
  }
  if (next.techLevel === undefined && next.copper === undefined && next.equipAffixes === undefined) return undefined
  return next
}

function sanitizeGeneral(raw: unknown): GeneralOverride | undefined {
  if (!raw || typeof raw !== "object") return undefined
  const source = raw as Partial<GeneralOverride>
  const next: GeneralOverride = {}
  const stat = (value: unknown, max: number) =>
    typeof value === "number" && Number.isFinite(value) ? Math.round(Math.min(max, Math.max(0, value))) : undefined
  if (source.tier === "white" || source.tier === "red" || source.tier === "gold" || source.tier === "darkgold") next.tier = source.tier
  for (const key of ["atk", "def", "int", "spi", "spd", "cmd"] as const) {
    const value = stat(source[key], 999)
    if (value !== undefined) next[key] = value
  }
  const spirit = stat(source.spirit, 9999)
  if (spirit !== undefined) next.spirit = spirit
  return Object.keys(next).length > 0 ? next : undefined
}

function normalize(raw: Partial<DevOverrideBag> | null | undefined): DevOverrideBag {
  const bag: DevOverrideBag = { v: 1 }
  if (!raw || typeof raw !== "object") return bag
  const general = sanitizeGeneral(raw.general)
  if (general) bag.general = general
  if (raw.timescale !== undefined) bag.timescale = Math.round(clampNum(raw.timescale, 1, 100, DEFAULT_TIMESCALE))
  if (raw.drillExp !== undefined) bag.drillExp = clampNum(raw.drillExp, 0, 1_000_000, DEFAULT_DRILL_EXP)
  if (raw.winExpMultiplier !== undefined) {
    bag.winExpMultiplier = clampNum(raw.winExpMultiplier, 0, 1000, DEFAULT_WIN_EXP_MULTIPLIER)
  }
  if (raw.troopDamageWeight !== undefined) {
    bag.troopDamageWeight = clampNum(raw.troopDamageWeight, 0, 1, DEFAULT_TROOP_WEIGHT)
  }
  if (raw.moraleThreshold !== undefined) {
    bag.moraleThreshold = clampNum(raw.moraleThreshold, 0, DEFAULT_MORALE_THRESHOLD, DEFAULT_MORALE_THRESHOLD)
  }
  if (isSeason(raw.season)) bag.season = raw.season
  if (raw.iron && typeof raw.iron === "object") {
    bag.iron = {
      on: Boolean(raw.iron.on),
      ratio: clampNum(raw.iron.ratio, 0, 100, DEFAULT_IRON_RATIO),
    }
  }
  if (raw.start && typeof raw.start === "object") {
    const start: Partial<Record<ResourceKey, number>> = {}
    for (const key of RESOURCE_KEYS) {
      const value = raw.start[key]
      if (value === undefined) continue
      start[key] = clampNum(value, 0, 1e12, INTERNAL_CONFIG.start[key])
    }
    bag.start = start
  }
  if (raw.unitCost && typeof raw.unitCost === "object") {
    const unitCost: Partial<Record<TroopId, number>> = {}
    for (const id of TROOP_IDS) {
      const value = raw.unitCost[id]
      if (value === undefined) continue
      unitCost[id] = clampNum(value, 0, 100, 1)
    }
    bag.unitCost = unitCost
  }
  const phase3 = sanitizePhase3(raw.phase3)
  if (phase3) bag.phase3 = phase3
  return bag
}

function strip(bag: DevOverrideBag): DevOverrideBag | null {
  const next: DevOverrideBag = { v: 1 }
  let any = false
  if (bag.timescale !== undefined && bag.timescale !== DEFAULT_TIMESCALE) {
    next.timescale = bag.timescale
    any = true
  }
  if (bag.drillExp !== undefined && bag.drillExp !== DEFAULT_DRILL_EXP) {
    next.drillExp = bag.drillExp
    any = true
  }
  if (bag.winExpMultiplier !== undefined && bag.winExpMultiplier !== DEFAULT_WIN_EXP_MULTIPLIER) {
    next.winExpMultiplier = bag.winExpMultiplier
    any = true
  }
  if (bag.troopDamageWeight !== undefined && bag.troopDamageWeight !== DEFAULT_TROOP_WEIGHT) {
    next.troopDamageWeight = bag.troopDamageWeight
    any = true
  }
  if (bag.moraleThreshold !== undefined && bag.moraleThreshold !== DEFAULT_MORALE_THRESHOLD) {
    next.moraleThreshold = bag.moraleThreshold
    any = true
  }
  if (isSeason(bag.season)) {
    next.season = bag.season
    any = true
  }
  if (bag.iron && (bag.iron.on || bag.iron.ratio !== DEFAULT_IRON_RATIO)) {
    next.iron = { on: bag.iron.on, ratio: bag.iron.ratio }
    any = true
  }
  if (bag.start) {
    const start: Partial<Record<ResourceKey, number>> = {}
    for (const key of RESOURCE_KEYS) {
      const value = bag.start[key]
      if (value === undefined || value === INTERNAL_CONFIG.start[key]) continue
      start[key] = value
      any = true
    }
    if (Object.keys(start).length > 0) next.start = start
  }
  if (bag.unitCost) {
    const unitCost: Partial<Record<TroopId, number>> = {}
    for (const id of TROOP_IDS) {
      const value = bag.unitCost[id]
      if (value === undefined || value === 1) continue
      unitCost[id] = value
      any = true
    }
    if (Object.keys(unitCost).length > 0) next.unitCost = unitCost
  }
  if (bag.general) {
    next.general = bag.general
    any = true
  }
  if (bag.phase3) {
    next.phase3 = bag.phase3
    any = true
  }
  return any ? next : null
}

function hydrate(): void {
  loaded = true
  current = null
  fast = true
  const store = backing()
  if (!store) return
  let raw: string | null = null
  try {
    raw = store.getItem(STORAGE_KEY)
  } catch {
    return
  }
  if (!raw) return
  try {
    const parsed = JSON.parse(raw) as Partial<DevOverrideBag>
    current = strip(normalize(parsed))
    fast = current === null
  } catch {
    current = null
    fast = true
  }
}

function touch(): DevOverrideBag | null {
  if (fast) return null
  if (!loaded) hydrate()
  return current
}

function emit(): void {
  for (const listener of listeners) listener()
}

function persist(): void {
  const store = backing()
  if (!store) return
  try {
    if (current === null) store.removeItem(STORAGE_KEY)
    else store.setItem(STORAGE_KEY, JSON.stringify(current))
  } catch {
    // 私隱模式只留記憶體
  }
}

function commit(raw: Partial<DevOverrideBag>): void {
  current = strip(normalize({ v: 1, ...raw }))
  fast = current === null
  loaded = true
  persist()
  emit()
}

/** 測試用：把存檔換成記憶體，並清掉已讀快取。 */
export function attachOverrideStorage(next: Store | null): void {
  memory = next
  current = null
  loaded = false
  fast = false
  jobs = []
  jobSeq = 0
}

export function reloadOverrides(): void {
  loaded = false
  fast = false
  current = null
  touch()
}

export function readOverrides(): DevOverrideBag | null {
  return touch()
}

export function subscribeOverrides(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function overridesIdle(): boolean {
  if (fast) return true
  touch()
  return fast
}

export function updateOverrides(patch: Partial<Omit<DevOverrideBag, "v">>): void {
  const base = touch() ?? { v: 1 as const }
  const next: DevOverrideBag = {
    ...base,
    ...patch,
    v: 1,
    start: patch.start ? { ...base.start, ...patch.start } : base.start,
    unitCost: patch.unitCost ? { ...base.unitCost, ...patch.unitCost } : base.unitCost,
    iron: patch.iron ? { ...(base.iron ?? { on: false, ratio: DEFAULT_IRON_RATIO }), ...patch.iron } : base.iron,
  }
  const phase3 = patch.phase3 !== undefined ? sanitizePhase3({ ...base.phase3, ...patch.phase3 }) : base.phase3
  if (phase3) next.phase3 = phase3
  else delete next.phase3
  commit(next)
}

export function updatePhase3(patch: Phase3Patch): void {
  const base = touch() ?? { v: 1 as const }
  const phase3 = sanitizePhase3({
    techLevel: patch.techLevel === null ? undefined : patch.techLevel !== undefined ? patch.techLevel : base.phase3?.techLevel,
    copper: patch.copper === null ? undefined : patch.copper !== undefined ? patch.copper : base.phase3?.copper,
    equipAffixes: patch.equipAffixes === null ? undefined : patch.equipAffixes !== undefined ? patch.equipAffixes : base.phase3?.equipAffixes,
  })
  const next: DevOverrideBag = { ...base, v: 1 }
  if (phase3) next.phase3 = phase3
  else delete next.phase3
  commit(next)
}

export function phase3TechLevel(base = 0): number {
  if (fast) return base
  const value = touch()?.phase3?.techLevel
  return value === undefined ? base : value
}

/** 未覆寫回 null。0 是明確覆寫，不是官方存量。 */
export function phase3Copper(): number | null {
  if (fast) return null
  const value = touch()?.phase3?.copper
  return value === undefined ? null : value
}

export function phase3EquipAffixes(): readonly string[] {
  if (fast) return EMPTY_AFFIXES
  return touch()?.phase3?.equipAffixes ?? EMPTY_AFFIXES
}

/** WP-20c：出征武將覆寫（未設回 null）。 */
export function generalOverride(): GeneralOverride | null {
  if (fast) return null
  const value = touch()?.general
  return value === undefined ? null : value
}

/** WP-50：讀取開發者天時覆寫（未覆寫回 null）。 */
export function seasonOverride(): Season | null {
  if (fast) return null
  const value = touch()?.season
  return isSeason(value) ? value : null
}

/** WP-50：切換或清除天時覆寫，持久化並通知主城即時刷新。 */
export function setSeasonOverride(season: Season | null): void {
  const base = touch() ?? { v: 1 as const }
  const next: DevOverrideBag = { ...base, v: 1 }
  if (isSeason(season)) next.season = season
  else delete next.season
  commit(next)
  bumpCity()
}

/** WP-50：依目前時刻與覆寫取得即時天時。 */
export function currentSeason(nowMs = Date.now()): Season {
  // WP-57B：祈天轉季後天時往後推 N 季。
  return shiftSeason(getSeasonAt(nowMs, seasonOverride()))
}

export function resetOverrides(): void {
  jobs = []
  jobSeq = 0
  commit({ v: 1 })
  bumpCity()
}

export function scaledTickSeconds(base: number): number {
  if (fast) return base
  const scale = touch()?.timescale
  if (scale === undefined || scale === DEFAULT_TIMESCALE) return base
  return base * scale
}

export function drillExpOf(base: number): number {
  if (fast) return base
  const value = touch()?.drillExp
  return value === undefined ? base : value
}

export function winExpPerEnemyOf(base: number): number {
  if (fast) return base
  const multiplier = touch()?.winExpMultiplier
  if (multiplier === undefined || multiplier === DEFAULT_WIN_EXP_MULTIPLIER) return base
  return base * multiplier
}

export function troopDamageWeight(): number {
  if (fast) return DEFAULT_TROOP_WEIGHT
  return touch()?.troopDamageWeight ?? DEFAULT_TROOP_WEIGHT
}

export function moraleThresholdOf(base = DEFAULT_MORALE_THRESHOLD): number {
  if (fast) return base
  const value = touch()?.moraleThreshold
  return value === undefined ? base : value
}

export function applyStartResources<T extends { resources: Record<ResourceKey, number> }>(state: T): T {
  if (fast) return state
  const start = touch()?.start
  if (!start) return state
  let changed = false
  const resources = { ...state.resources }
  for (const key of RESOURCE_KEYS) {
    const value = start[key]
    if (value === undefined || value === resources[key]) continue
    resources[key] = value
    changed = true
  }
  if (!changed) return state
  return { ...state, resources }
}

export function withResource(state: InternalState, config: InternalConfig, key: ResourceKey, value: number): InternalState {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0
  // WP-52：獎勵／退款／市集入庫同樣受倉庫上限約束；舊版會按溢出值反抬等級鏡像
  // 撐高上限，現改為直接封頂，絕不寫入膨脹後的等級。
  const cap = resourceCapFor(state, config, key)
  const clamped = Number.isFinite(cap) ? Math.min(cap, safe) : safe
  return { ...state, resources: { ...state.resources, [key]: clamped } }
}

export function finishBuildQueue(state: InternalState): { state: InternalState; finished: number } {
  const ids = state.slots.filter((slot) => slot.kind).map((slot) => slot.id)
  if (ids.length === 0) return { state, finished: 0 }
  let working: InternalState = {
    ...state,
    slots: state.slots.map((slot) =>
      slot.kind ? { ...slot, remaining: 0, elapsed: slot.seconds, status: "done" } : slot,
    ),
  }
  let finished = 0
  for (const id of ids) {
    const result = claim(working, id)
    if (!result.ok) continue
    working = result.state
    finished += 1
  }
  return { state: working, finished }
}

function unitMultiplier(unit: string): number {
  if (fast) return 1
  if (!isTroop(unit)) return 1
  const value = touch()?.unitCost?.[unit]
  return value === undefined ? 1 : value
}

export function ironPerBatch(unit: string): number {
  const base = IRON_PER_100[unit] ?? 0
  if (base === 0) return 0
  if (fast) return base
  const iron = touch()?.iron
  if (!iron) return base
  if (!iron.on) return 0
  return base * iron.ratio
}

export function priceRecruit(unit: string, batches: number): { coin: number; food: number; pop: number; iron: number } {
  return priceForMen(unit, Math.max(0, Math.floor(batches)) * 100)
}

/** 按人頭報價：神獸上限 20，最後一批不足 100 都要按比例計；冬季徵兵耗糧 +15%。 */
export function priceForMen(
  unit: string,
  men: number,
  season?: Season | null,
): { coin: number; food: number; pop: number; iron: number; wood: number; stone: number; jade: number } {
  const count = Math.max(0, Math.floor(men))
  const price = RECRUIT_PRICE[unit] ?? RECRUIT_BASE
  const multiplier = unitMultiplier(unit)
  const foodMult = isSeason(season) ? getSeasonModifiers(season).recruitFoodCostMult : 1
  const food =
    count > 0 && price.food > 0 && multiplier > 0
      ? Math.max(1, Math.round((price.food * count * multiplier * foodMult) / 100))
      : 0
  // WP-53E：木材／石頭／玉石按「每百人」定價，同生鐵一樣按人頭比例計。
  const per100 = (value?: number) => (value && value > 0 ? Math.round((value * count) / 100) : 0)
  return {
    coin: Math.round((price.coin * count * multiplier) / 100),
    food,
    pop: count / 100,
    iron: Math.round((ironPerBatch(unit) * count) / 100),
    wood: per100(price.wood),
    stone: per100(price.stone),
    jade: per100(price.jade),
  }
}

export function overrideDiff(): Record<string, DiffEntry> {
  const bag = touch()
  const diff: Record<string, DiffEntry> = {}
  if (!bag) return diff
  if (bag.timescale !== undefined) diff.timescale = { from: DEFAULT_TIMESCALE, to: bag.timescale }
  if (bag.drillExp !== undefined) diff.drillExp = { from: DEFAULT_DRILL_EXP, to: bag.drillExp }
  if (bag.winExpMultiplier !== undefined) diff.winExpMultiplier = { from: DEFAULT_WIN_EXP_MULTIPLIER, to: bag.winExpMultiplier }
  if (bag.troopDamageWeight !== undefined) diff.troopDamageWeight = { from: DEFAULT_TROOP_WEIGHT, to: bag.troopDamageWeight }
  if (bag.moraleThreshold !== undefined) diff.moraleThreshold = { from: DEFAULT_MORALE_THRESHOLD, to: bag.moraleThreshold }
  if (bag.iron?.on) diff["iron.on"] = { from: false, to: true }
  if (bag.iron && bag.iron.ratio !== DEFAULT_IRON_RATIO) diff["iron.ratio"] = { from: DEFAULT_IRON_RATIO, to: bag.iron.ratio }
  if (bag.start) {
    for (const key of RESOURCE_KEYS) {
      const value = bag.start[key]
      if (value === undefined) continue
      diff[`start.${key}`] = { from: INTERNAL_CONFIG.start[key], to: value }
    }
  }
  if (bag.unitCost) {
    for (const id of TROOP_IDS) {
      const value = bag.unitCost[id]
      if (value === undefined) continue
      diff[`unitCost.${id}`] = { from: 1, to: value }
    }
  }
  if (bag.phase3?.techLevel !== undefined) diff["phase3.techLevel"] = { from: 0, to: bag.phase3.techLevel }
  if (bag.phase3?.copper !== undefined) diff["phase3.copper"] = { from: 0, to: bag.phase3.copper }
  if (bag.phase3?.equipAffixes) diff["phase3.equipAffixes"] = { from: 0, to: bag.phase3.equipAffixes.length }
  if (bag.general?.tier) diff["general.tier"] = { from: 0, to: 1 }
  return diff
}

export function balanceOverrideJson(): string {
  const bag = touch()
  const unitCost: Record<string, number> = {}
  for (const id of TROOP_IDS) unitCost[id] = bag?.unitCost?.[id] ?? 1
  return JSON.stringify(
    {
      schema: "balance-override.v1",
      start: bag?.start ?? {},
      iron: {
        on: bag?.iron?.on ?? false,
        ratio: bag?.iron?.ratio ?? DEFAULT_IRON_RATIO,
        per100: IRON_PER_100,
      },
      unitCost,
      drillExpPerMinute: bag?.drillExp ?? DEFAULT_DRILL_EXP,
      winExpMultiplier: bag?.winExpMultiplier ?? DEFAULT_WIN_EXP_MULTIPLIER,
      troopDamageWeight: bag?.troopDamageWeight ?? DEFAULT_TROOP_WEIGHT,
      moraleThreshold: bag?.moraleThreshold ?? DEFAULT_MORALE_THRESHOLD,
    },
    null,
    2,
  )
}

export function listRecruitJobs(): readonly RecruitJob[] {
  return jobs
}

export function pushRecruitJob(unit: string, amount: number): RecruitJob {
  jobSeq += 1
  const job = { id: `rq_${jobSeq}`, unit, amount: Math.max(0, Math.floor(amount)) }
  jobs = [...jobs, job]
  bumpCity()
  return job
}

export function takeRecruitJobs(): RecruitJob[] {
  const taken = jobs
  jobs = []
  bumpCity()
  return taken
}

export function bindCity(next: CityBridge): () => void {
  bridge = next
  bumpCity()
  return () => {
    if (bridge === next) bridge = null
    bumpCity()
  }
}

export function cityBridge(): CityBridge | null {
  return bridge
}

export function subscribeCity(listener: () => void): () => void {
  cityListeners.add(listener)
  return () => cityListeners.delete(listener)
}

export function readCityRev(): number {
  return cityRev
}

export function cityHasListeners(): boolean {
  return cityListeners.size > 0
}

export function bumpCity(): void {
  cityRev += 1
  for (const listener of cityListeners) listener()
}

export function consoleRequested(search: string): boolean {
  return new URLSearchParams(search).get("dev") === "1"
}

export function hotkeyAction(input: {
  ctrlKey: boolean
  shiftKey: boolean
  key: string
  code?: string
  targetTag?: string
}): "toggle" | "ignore" {
  const chord = input.ctrlKey && input.shiftKey && input.key.toLowerCase() === "d"
  const tick = input.key === "`" || input.code === "Backquote"
  if (!chord && !tick) return "ignore"
  if (tick && !chord && (input.targetTag === "INPUT" || input.targetTag === "TEXTAREA")) return "ignore"
  return "toggle"
}
