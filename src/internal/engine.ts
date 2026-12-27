import type {
  BuildingDef,
  EventDef,
  InternalConfig,
  InternalState,
  QueueSlot,
  ResourceKey,
  TaxRate,
} from "./types.ts"
import { INTERNAL_CONFIG } from "./config.ts"
import { buildCostForLevel } from "../balance/wp13.ts"
import { applyBuildSeconds, applyWoodCost, loadMonarchBonus } from "../config/monarch.ts"
import { FACILITIES, capForKind, facilityLevel, isUnlocked, popCapacity, productionPerHour } from "../config/facilities.ts"
import {
  fieldProductKey,
  govFieldPrereqMet,
  govFieldPrereqNotice,
  instantHarvestFor,
} from "../config/facilities.ts"
import { ALTAR, ALTAR_MAX_LEVEL, altarLevelOf, altarLockNotice, altarUnlocked, altarUpgradeSpec, syncAltarSeasonCache } from "../config/altar.ts"
import {
  INFIRMARY,
  infirmaryLevelOf,
  infirmaryLockNotice,
  infirmaryUnlocked,
  infirmaryUpgradeSpec,
  normalizeInfirmaryFields,
} from "../config/infirmary.ts"
import { facilityUnlockInfo, type ProgressionInput } from "../config/progression.ts"
import { tutorialBuildSpec } from "../config/tutorial.ts"
import { coinCapFor, RESOURCE_FACILITY as STORAGE_FACILITY, resourceStorageCap } from "../config/economy.ts"
import { buildSecondsAt, coinRateAt } from "../config/economyCurves.ts"
import { pondFarmBonus } from "../config/scenic.ts"
import { getSeasonModifiers, isSeason, syncSeasonBoost, type Season } from "../config/seasons.ts"
import {
  NEUTRAL_CITY_EVENT_BUFF_MODS,
  aggregateCityEventBuffs,
  emptyCityEventState,
  normalizeCityEventState,
  type CityEventBuffModifiers,
} from "../config/cityEvents20.ts"
import { emptyNorthGateDefense, normalizeNorthGateDefense } from "../config/northGateDefense.ts"
import { weatherEffectsActive } from "../config/godAltar.ts"

const SAVE_KEY = "mogong.internal.v1"
const SAVE_VERSION = 1

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function nextRandom(source: number): { value: number; seed: number } {
  const seed = (source * 1103515245 + 12345) % 2147483648
  return { value: seed / 2147483648, seed }
}

export function capOf(def: InternalConfig["resources"][number], state?: InternalState): number {
  if (state) return resourceCapFor(state, INTERNAL_CONFIG, def.key)
  if (!def.cap) return Number.POSITIVE_INFINITY
  return def.cap.base + def.cap.unit * def.cap.levels
}

/**
 * WP-52 / WP-60C：統一資源入帳封頂（以 `resourceCapFor` 為單一真相）。
 * 既有存量已高於上限時保留原值（不增不減、不截斷舊存檔）；正增量夾至上限，負扣除不低於 0。
 */
export function addResourceClamped(
  state: InternalState,
  delta: Partial<Record<ResourceKey, number>>,
  config: InternalConfig = INTERNAL_CONFIG,
): InternalState {
  const resources = { ...state.resources }
  for (const [rawKey, rawAmount] of Object.entries(delta)) {
    const key = rawKey as ResourceKey
    const amount = typeof rawAmount === "number" && Number.isFinite(rawAmount) ? rawAmount : 0
    if (amount === 0) continue
    const before = typeof resources[key] === "number" && Number.isFinite(resources[key]) ? resources[key] : 0
    if (amount > 0) {
      const cap = resourceCapFor(state, config, key)
      if (!Number.isFinite(cap)) {
        resources[key] = Math.max(0, before + amount)
      } else {
        resources[key] = before > cap ? before : Math.min(cap, Math.max(0, before + amount))
      }
    } else {
      resources[key] = Math.max(0, before + amount)
    }
  }
  return { ...state, resources }
}

/**
 * 人口上限（四階段版）：有官府／民居等級的存檔，採 `popCapacity(官府, 民居)`
 * （Lv.1＋Lv.1 = 330，民居 +180/級、官府 +150/級）；舊格式存檔（兩者皆缺）維持 `capOf`。
 */
export function popCapForState(state: InternalState, config: InternalConfig): number {
  const levels = state.levels ?? {}
  if (levels.house !== undefined || levels.gov !== undefined) {
    return popCapacity(facilityLevel(levels, "gov"), facilityLevel(levels, "house"))
  }
  const def = config.resources.find((item) => item.key === "pop")
  if (!def) return Number.POSITIVE_INFINITY
  return capOf({ ...def, cap: def.cap ? { ...def.cap, levels: levels.pop ?? def.cap.levels } : null })
}

/**
 * WP-52：單一真相的資源上限查詢。
 * 人口走官府／民居上限；刀幣走民居刀幣庫上限；其餘資源走資源定義的 base＋unit×等級鏡像。
 * 無上限定義（玉石）回 `Number.POSITIVE_INFINITY`。
 */
export function resourceCapFor(state: InternalState, config: InternalConfig, key: ResourceKey): number {
  if (key === "pop") return popCapForState(state, config)
  // WP-60C：刀幣倉容改跟官府等級（民居只影響刀幣產速加成，不再單獨擴倉）。
  if (key === "coin") return coinCapFor(facilityLevel(state.levels ?? {}, "gov"))
  // WP-60C：四項基礎資源倉容只看官府等級（Lv.1 2,000），升資源田只提速、不擴倉。
  if (key in STORAGE_FACILITY) return resourceStorageCap(key, state.levels ?? {})
  const def = config.resources.find((item) => item.key === key)
  if (!def?.cap) return Number.POSITIVE_INFINITY
  return capOf({ ...def, cap: { ...def.cap, levels: state.levels[key] ?? def.cap.levels } })
}

/**
 * WP-60C：單一資源每小時產速（tick 與 HUD 同一真相）。
 * - 糧／木／鐵／石：按各自資源田等級走 RATE_CURVE（Lv.1 600/時 → Lv.10 30,000/時）。
 * - 刀幣：按官府等級走 COIN_RATE_CURVE，民居每級再 +10%。
 * - 人口／玉石：沿用 `data/internal.json` 的固定 rate（紅線檔零改）。
 */
export function resourceRateFor(state: InternalState, config: InternalConfig, key: ResourceKey): number {
  const levels = state.levels ?? {}
  if (key === "coin") {
    const gov = facilityLevel(levels, "gov")
    const house = facilityLevel(levels, "house")
    // WP-76：官府未建（Lv.0）不產刀幣。
    if (gov <= 0) return 0
    return Math.round(coinRateAt(gov) * (1 + 0.1 * Math.max(0, house - 1)))
  }
  const facility = STORAGE_FACILITY[key]
  if (facility) return productionPerHour(facility, facilityLevel(levels, facility))
  const def = config.resources.find((item) => item.key === key)
  return def?.rate ?? 0
}

export function moraleMultiplier(state: InternalState, config: InternalConfig): number {
  if (state.morale < config.morale.lowGate) return config.morale.lowPenalty
  if (state.morale >= config.morale.highGate) return config.morale.highBonus
  return 1
}

export function taxRate(state: InternalState, config: InternalConfig): TaxRate {
  return config.tax.rates.find((rate) => rate.id === state.tax) ?? config.tax.rates[0]
}

export function createState(config: InternalConfig, now = Date.now(), seed = 20261124): InternalState {
  const resources = clone(config.start)
  const levels: Record<string, number> = {}
  for (const def of config.resources) levels[def.key] = def.cap?.levels ?? 1
  const slots: QueueSlot[] = Array.from({ length: config.queue.slots }, (_, index) => ({
    id: `slot_${index + 1}`,
    kind: "",
    label: "待建",
    levelAtStart: 0,
    seconds: 0,
    remaining: 0,
    elapsed: 0,
    status: "queued",
    paid: {},
  }))
  return {
    schema: SAVE_VERSION,
    createdAt: now,
    clock: 0,
    resources,
    levels,
    morale: config.morale.start,
    tax: config.tax.default,
    slots,
    rng: seed,
    seed,
    eventLog: [],
    // WP-39C：建造佇列上限，預設 1 條；寶庫以 100 玉永久增開至 2 條。
    buildQueueCap: 1,
    // WP-48A：主城隨機奇遇預設狀態。
    cityEventState: emptyCityEventState(),
    // WP-49A：北門駐防狀態預設值。
    northGateDefense: emptyNorthGateDefense(0),
    defenseMedal: 0,
    altarBuilt: false,
    // WP-57B：神壇等級／祈天轉季／香火／祝福預設值（舊存檔反序列化會覆蓋）。
    altarLevel: 0,
    altarSeasonShift: 0,
    altarIncense: 0,
    // item:56：墨城醫館預設值（舊存檔反序列化會安全補齊）。
    infirmaryLevel: 0,
    infirmaryWounded: {},
    infirmaryHealJobs: [],
  }
}

/** WP-34：書院科技帶入的時產乘數（未研習時全為 1）。 */
export interface TechYieldMods {
  farm: number
  forest: number
  mine: number
  tax: number
}

export const NEUTRAL_TECH_YIELD: TechYieldMods = { farm: 1, forest: 1, mine: 1, tax: 1 }

/** 資源鍵 → 對應科技乘數（石與鐵同吃「鼓風冶礦」，刀幣吃「均輸稅法」）。 */
export function techYieldOf(key: ResourceKey, tech: TechYieldMods = NEUTRAL_TECH_YIELD): number {
  if (key === "food") return tech.farm
  if (key === "wood") return tech.forest
  if (key === "iron" || key === "stone") return tech.mine
  if (key === "coin") return tech.tax
  return 1
}

/** 資源鍵 → 對應產出建築（未解鎖時產率歸 0）。 */
const RESOURCE_FACILITY: Partial<Record<ResourceKey, string>> = {
  food: "farm",
  wood: "forest",
  iron: "mine",
  stone: "quarry",
}

/**
 * 傳入 progression 時的產出閘門：對應建築未解鎖 → 0；玉石自然產率恆為 0。
 * 未傳 progression（舊呼叫／舊測試）→ 全部回 1，行為 100% 不變。
 */
function resourceYieldGate(key: ResourceKey, progression: ProgressionInput | undefined): number {
  if (!progression) return 1
  if (key === "jade") return 0
  const id = RESOURCE_FACILITY[key]
  if (!id) return 1
  return facilityUnlockInfo(id, progression).unlocked ? 1 : 0
}

/** WP-50：天時季節對資源產出的倍率（春農田糧 +30%、春民居人口 +20%、秋刀幣稅收 +15%）。 */
export function seasonYieldOf(key: ResourceKey, season?: Season | null, active = true): number {
  // WP-55B：起神壇未建時季節數值一律中性（與 UI 隱藏加成同步）。
  if (!active || !isSeason(season)) return 1
  const mods = getSeasonModifiers(season)
  if (key === "food") return mods.foodProdMult
  if (key === "pop") return mods.popGrowthMult
  if (key === "coin") return mods.coinTaxMult
  return 1
}

/** WP-48A：奇遇限時增益對資源產出的倍率。 */
export function eventYieldOf(key: ResourceKey, buffs?: CityEventBuffModifiers | null): number {
  if (!buffs) return 1
  const safe = (v: number) => (Number.isFinite(v) && v > 0 ? v : 1)
  if (key === "food") return safe(buffs.foodProdMult)
  if (key === "wood") return safe(buffs.woodProdMult)
  if (key === "iron" || key === "stone") return safe(buffs.ironStoneProdMult)
  if (key === "pop") return safe(buffs.popGrowthMult)
  if (key === "coin") return safe(buffs.coinTaxMult)
  return 1
}

export function tick(
  state: InternalState,
  config: InternalConfig,
  seconds: number,
  tech: TechYieldMods = NEUTRAL_TECH_YIELD,
  progression?: ProgressionInput,
  season?: Season | null,
  eventBuffs?: CityEventBuffModifiers,
): InternalState {
  const next = clone(state)
  // WP-55B：每次結算先按神壇狀態同步季節加成開關（未建＝全中性）。
  syncSeasonBoost(weatherEffectsActive(next))
  // WP-57B：神壇等級放大四季幅度、祈天轉季偏移天時。
  syncAltarSeasonCache(next)
  next.clock += seconds
  const multiplier = moraleMultiplier(next, config)
  const rate = taxRate(next, config)
  const resolvedEventBuffs =
    eventBuffs ??
    (next.cityEventState?.activeBuffs?.length
      ? aggregateCityEventBuffs(next.cityEventState.activeBuffs)
      : NEUTRAL_CITY_EVENT_BUFF_MODS)

  // WP-21 池塘（水韻聚福）：每級農田糧產 +2.5%（只作用於糧）。
  const pondBonus = 1 + pondFarmBonus(next.levels.pond ?? 1)
  for (const def of config.resources) {
    const gate = resourceYieldGate(def.key, progression)
    // WP-60C：產速不再寫死於 data/internal.json，四資源按資源田等級、刀幣按官府／民居等級。
    const baseRate = resourceRateFor(next, config, def.key)
    const income =
      ((baseRate * seconds) / 3600) *
      (def.key === "food" ? pondBonus : 1) *
      techYieldOf(def.key, tech) *
      seasonYieldOf(def.key, season, weatherEffectsActive(next)) *
      eventYieldOf(def.key, resolvedEventBuffs) *
      gate
    const gross = income * multiplier * (def.taxable ? rate.tax * 5 : 1)
    // WP-52：新進產出一律以上限封頂（Math.min(cap, cur + gain)）；
    // 舊存檔既有庫存若已高於上限，保留原值（不增不減），唔向下截斷蒸發。
    const hardCap = resourceCapFor(next, config, def.key)
    const before = next.resources[def.key]
    const merged = before + gross
    const gainCapped = Number.isFinite(hardCap)
      ? Math.min(hardCap, Math.max(0, merged))
      : Math.max(0, merged)
    next.resources[def.key] = Number.isFinite(hardCap) && before > hardCap ? before : gainCapped
  }

  const hours = seconds / 3600
  next.morale = Math.max(config.morale.min, Math.min(config.morale.max, next.morale + rate.moralePerHour * hours))

  const progressing = next.slots.filter((slot) => slot.status === "building")
  for (const slot of progressing) {
    slot.remaining = Math.max(0, slot.remaining - seconds)
    slot.elapsed += seconds
    if (slot.remaining === 0) slot.status = "done"
  }
  // WP-39C：建造佇列上限（buildQueueCap，預設 1）——補滿同時動工的工程數，其餘留在 queued。
  const buildCap = Math.max(1, Math.floor(next.buildQueueCap ?? 1))
  let active = next.slots.filter((slot) => slot.status === "building").length
  if (active < buildCap) {
    // 派工順序固定：先來先開，避免同一檔每次 tick 換手。
    for (const slot of next.slots) {
      if (active >= buildCap) break
      if (slot.status === "queued" && slot.kind) {
        slot.status = "building"
        slot.endsAt = Date.now() + slot.remaining * 1000
        active += 1
      }
    }
  }
  return next
}

export function setTax(state: InternalState, id: TaxRate["id"]): InternalState {
  const next = clone(state)
  next.tax = id
  return next
}

export function canPay(state: InternalState, cost: Partial<Record<ResourceKey, number>>): boolean {
  return Object.entries(cost).every(([key, amount]) => state.resources[key as ResourceKey] >= (amount ?? 0))
}

export function duration(building: BuildingDef, level: number, speed = 1): number {
  // WP-62A：Lv.2–4 走前期建造快曲線（economyCurves.buildSecondsAt），Lv.5+ 平滑接回原公式。
  return buildSecondsAt(building.kind, level, building.seconds, speed)
}

export function enqueue(
  state: InternalState,
  config: InternalConfig,
  kind: string,
  progression?: ProgressionInput,
): { state: InternalState; ok: boolean; reason?: string; lockText?: string } {
  const next = clone(state)
  // WP-55B：起神壇唔入設施登記表（17 棟同 17 熱區一對一），用獨立配置。
  const isAltar = kind === ALTAR.id
  // item:56：醫館同樣唔入設施登記表（零紅線疊層），獨立解鎖（徵兵營 Lv.3）與升級曲線。
  const isInfirmary = kind === INFIRMARY.id
  // WP-57B：神壇可由 Lv.1 逐級升至 Lv.5，造價與建造工時按等級查表。
  const altarSpec = isAltar ? altarUpgradeSpec(altarLevelOf(next) + 1) : null
  const infSpec = isInfirmary ? infirmaryUpgradeSpec(infirmaryLevelOf(next) + 1) : null
  const building = isAltar
    ? ({ kind: ALTAR.id, label: ALTAR.label, cost: altarSpec?.cost ?? ALTAR.cost, seconds: altarSpec?.seconds ?? ALTAR.seconds } as BuildingDef)
    : isInfirmary
      ? ({ kind: INFIRMARY.id, label: INFIRMARY.label, cost: infSpec?.cost ?? {}, seconds: infSpec?.seconds ?? 90 } as BuildingDef)
      : config.buildings.find((item) => item.kind === kind)
  if (!building) return { state, ok: false, reason: "unknown-building" }
  const free = next.slots.find((slot) => slot.kind === "")
  if (!free) return { state, ok: false, reason: "queue-full" }
  // WP-55B：起神壇未建時由 0 級起建（唔可以當已建 Lv.1）。
  // WP-76：未列等級＝未建（Lv.0），由零建起；舊存檔已列者照舊。
  const level = isAltar ? altarLevelOf(next) : isInfirmary ? infirmaryLevelOf(next) : (next.levels[kind] ?? 0)
  // WP-18／四階段：官府未解鎖（或未達里程碑）一律唔准入隊，零扣資源、零入隊。
  const gov = next.levels.gov ?? 0
  if (isAltar) {
    if (!altarUnlocked(progression, gov)) {
      return { state, ok: false, reason: "locked", lockText: altarLockNotice(progression, gov) }
    }
    if (altarLevelOf(next) >= ALTAR_MAX_LEVEL) return { state, ok: false, reason: "max-level" }
  } else if (isInfirmary) {
    const barrackLv = facilityLevel(next.levels, "barrack")
    if (!infirmaryUnlocked(progression, barrackLv)) {
      return { state, ok: false, reason: "locked", lockText: infirmaryLockNotice(barrackLv) }
    }
    if (infirmaryLevelOf(next) >= INFIRMARY.maxLevel) return { state, ok: false, reason: "max-level" }
  } else if (!isUnlocked(kind, gov, progression)) {
    const lockText = progression
      ? `🔒 ${facilityUnlockInfo(kind, progression).reason}`
      : `🔒 需官府 Lv.${FACILITIES.find((item) => item.id === kind)?.unlockGov ?? 1}`
    return { state, ok: false, reason: "locked", lockText }
  }
  if (!isAltar && !isInfirmary && level >= capForKind(kind, gov)) return { state, ok: false, reason: "max-level" }
  // WP-62C：官府軟前置——Lv.1→2 無前置（保 S1→S2 零空窗），Lv.2→3 需四田皆 Lv.2，Lv.3→4 需四田皆 Lv.3。
  if (!isAltar && !isInfirmary && kind === "gov" && !govFieldPrereqMet(next.levels, level + 1)) {
    return { state, ok: false, reason: "gov-prereq", lockText: govFieldPrereqNotice(next.levels, level + 1) }
  }
  // WP-13：第 2 次起加價並加生鐵出口（官方表 × 倍率，見 balance/wp13.ts）。
  // 新手引導：目標建築升 Lv.2 時改用特惠造價與快速建造工時（引導結束／升 Lv.3+ 回復標準曲線）。
  const tutorialSpec = progression
    ? tutorialBuildSpec(kind, level + 1, { step: progression.tutorialStep, completed: progression.tutorialCompleted })
    : null
  const monarchBonus = loadMonarchBonus()
  const rawCost = (isAltar
    ? (altarSpec?.cost ?? ALTAR.cost)
    : isInfirmary
      ? (infSpec?.cost ?? {})
      : (tutorialSpec?.cost ?? buildCostForLevel(building.cost as Record<string, number>, level + 1, building.kind, gov))) as Partial<Record<ResourceKey, number>>
  // 主公加成（公輸般）：木材消耗 -3%。
  const cost: Partial<Record<ResourceKey, number>> = { ...rawCost }
  if (cost.wood) cost.wood = applyWoodCost(cost.wood, monarchBonus)
  if (!canPay(next, cost)) return { state, ok: false, reason: "not-enough-resource" }

  for (const [key, amount] of Object.entries(cost)) {
    next.resources[key as ResourceKey] -= amount ?? 0
  }
  // 主公加成（公輸般）：建造速度 +5%。
  const seconds = applyBuildSeconds(
    isAltar
      ? (altarSpec?.seconds ?? ALTAR.seconds)
      : isInfirmary
        ? (infSpec?.seconds ?? 90)
        : (tutorialSpec?.seconds ?? duration(building, level + 1)),
    monarchBonus,
  )
  // WP-39C：已有工程數未達佇列上限即時動工，否則排隊。
  const buildCap = Math.max(1, Math.floor(next.buildQueueCap ?? 1))
  const builders = next.slots.filter((slot) => slot.status === "building").length
  free.kind = kind
  free.label = building.label
  free.levelAtStart = level
  free.seconds = seconds
  free.remaining = seconds
  free.elapsed = 0
  free.status = builders < buildCap ? "building" : "queued"
  free.paid = clone(cost)
  // WP-55A：僅動工中的工程記下牆鐘完工時間，排隊中工程待輪替開工時再啟動倒數。
  free.endsAt = free.status === "building" ? Date.now() + seconds * 1000 : undefined
  return { state: next, ok: true }
}

export interface ClaimReward {
  kind: string
  label: string
  level: number
  key: "food" | "wood" | "iron" | "stone"
  amount: number
}

export interface ClaimResult {
  state: InternalState
  ok: boolean
  /** WP-62C：四田完工即時收成（已直接入賬；不受倉容上限截斷）。 */
  reward?: ClaimReward
}

/**
 * WP-62C：四田完工「15 分鐘即時收成」入賬。
 * 只計真正的升級（Lv.n→Lv.n+1，n ≥ 1）：首次營建（Lv.0→1）屬開局起步，唔派收成，
 * 以免同「收窄 S1–S3 首通建材」互相抵銷。
 * overflow-safe：直接疊加、不夾倉容上限，避免倉庫接近上限時獎勵被吃掉；
 * 非四田或無產出回 undefined（不會無中生有送資源）。
 */
function grantInstantHarvest(
  state: InternalState,
  kind: string,
  label: string,
  levelAtStart: number,
  level: number,
): ClaimReward | undefined {
  if (levelAtStart < 1) return undefined
  const amount = instantHarvestFor(kind, level)
  const key = fieldProductKey(kind)
  if (amount <= 0 || !key) return undefined
  const before = state.resources[key]
  state.resources[key] = Math.max(0, (Number.isFinite(before) ? before : 0) + amount)
  return { kind, label, level, key, amount }
}

export function claim(state: InternalState, slotId: string): ClaimResult {
  const next = clone(state)
  const slot = next.slots.find((item) => item.id === slotId)
  if (!slot || slot.status !== "done") return { state, ok: false }
  const nextLevel = slot.levelAtStart + 1
  let reward: ClaimReward | undefined
  if (slot.kind === "altar") {
    // WP-57B：神壇落成／升級只動神壇等級，不污染 17 棟設施登記表。
    next.altarLevel = Math.min(ALTAR_MAX_LEVEL, slot.levelAtStart + 1)
    next.altarBuilt = true
  } else if (slot.kind === INFIRMARY.id) {
    // item:56：醫館落成／升級只動獨立欄位，不污染 17 棟設施登記表。
    next.infirmaryLevel = Math.min(INFIRMARY.maxLevel, slot.levelAtStart + 1)
  } else {
    next.levels[slot.kind] = nextLevel
    // WP-62C：四田（農田／森林／石窟／礦山）升級完工即時收成，在線與離線完工同一路徑。
    reward = grantInstantHarvest(next, slot.kind, slot.label, slot.levelAtStart, nextLevel)
  }
  slot.kind = ""
  slot.label = "待建"
  slot.status = "queued"
  slot.paid = {}
  slot.seconds = 0
  slot.remaining = 0
  slot.elapsed = 0
  slot.endsAt = undefined
  return reward ? { state: next, ok: true, reward } : { state: next, ok: true }
}

export function cancel(state: InternalState, config: InternalConfig, slotId: string): { state: InternalState; ok: boolean; refunded: Partial<Record<ResourceKey, number>> } {
  const next = clone(state)
  const slot = next.slots.find((item) => item.id === slotId)
  if (!slot || !slot.kind) return { state, ok: false, refunded: {} }
  const refunded: Partial<Record<ResourceKey, number>> = {}
  for (const [key, amount] of Object.entries(slot.paid)) {
    if (key === "coin") continue
    const value = Math.floor((amount ?? 0) * config.refundPct)
    refunded[key as ResourceKey] = value
    // WP-52：退款入庫同樣封頂；既有存量已超上限則保留原值，唔向下截斷。
    const refundCap = resourceCapFor(next, config, key as ResourceKey)
    const refundBefore = next.resources[key as ResourceKey]
    const refundMerged = refundBefore + value
    next.resources[key as ResourceKey] = Number.isFinite(refundCap) && refundBefore > refundCap
      ? refundBefore
      : Number.isFinite(refundCap)
        ? Math.min(refundCap, Math.max(0, refundMerged))
        : Math.max(0, refundMerged)
  }
  slot.kind = ""
  slot.label = "待建"
  slot.paid = {}
  slot.seconds = 0
  slot.remaining = 0
  slot.elapsed = 0
  slot.status = "queued"
  slot.endsAt = undefined
  return { state: next, ok: true, refunded }
}

export function isProtected(state: InternalState, config: InternalConfig): boolean {
  const windowMs = config.newbieProtectHours * 3600 * 1000
  return state.createdAt + windowMs > Date.now()
}

export function rollEvents(
  state: InternalState,
  config: InternalConfig,
  hours: number,
): { state: InternalState; events: { id: string; label: string; at: number }[] } {
  const next = clone(state)
  const fired: { id: string; label: string; at: number }[] = []
  if (hours <= 0) return { state: next, events: fired }
  for (const event of config.events) {
    const negative = event.effect.levelDown !== undefined || (event.effect.coin ?? 0) < 0
    if (negative && isProtected(next, config)) continue
    const expected = event.perHour * hours
    const whole = Math.floor(expected)
    const rest = expected - whole
    for (let index = 0; index < whole; index += 1) fire(event)
    if (rest > 0) {
      const random = nextRandom(next.rng)
      next.rng = random.seed
      if (random.value < rest) fire(event)
    }
  }
  return { state: next, events: fired }

  function fire(event: EventDef): void {
    const at = next.clock
    // 成長封頂：既有存量已高於上限時保留原值，新進增量先夾在 0–上限。
    const clampGain = (key: ResourceKey, current: number, nextValue: number): number => {
      const cap = resourceCapFor(next, config, key)
      if (!Number.isFinite(cap)) return Math.max(0, nextValue)
      return current > cap ? current : Math.min(cap, Math.max(0, nextValue))
    }
    if (event.effect.foodPct) {
      // WP-52：豐收百分比加成後仍以糧食上限封頂，唔會越滾越溢出倉庫。
      const grown = Math.round(next.resources.food * (1 + event.effect.foodPct))
      next.resources.food = clampGain("food", next.resources.food, grown)
    }
    if (event.effect.levelDown) {
      const keys = Object.keys(next.levels)
      const random = nextRandom(next.rng)
      next.rng = random.seed
      const key = keys[Math.floor(random.value * keys.length)] ?? keys[0]
      next.levels[key] = Math.max(1, (next.levels[key] ?? 1) - event.effect.levelDown)
    }
    if (event.effect.pop) {
      // WP-52：流民增丁同樣受人口上限約束。
      next.resources.pop = clampGain("pop", next.resources.pop, next.resources.pop + event.effect.pop)
    }
    if (event.effect.coin) {
      const pending = next.resources.coin + event.effect.coin
      if (pending < 0) return
      next.resources.coin = clampGain("coin", next.resources.coin, pending)
    }
    fired.push({ id: event.id, label: event.label, at })
    next.eventLog.push({ at, id: event.id, label: event.label })
    next.eventLog = next.eventLog.slice(-50)
  }
}

export function formatResource(state: InternalState, config: InternalConfig, key: ResourceKey): string {
  const def = config.resources.find((item) => item.key === key)
  const value = Math.floor(state.resources[key])
  const cap = resourceCapFor(state, config, key)
  if (!def?.cap && key !== "coin") return String(value)
  return Number.isFinite(cap) && value >= cap ? `${value}/${cap} 滿` : `${value}/${Number.isFinite(cap) ? cap : "—"}`
}

export function serialize(state: InternalState): string {
  return JSON.stringify({ version: SAVE_VERSION, state })
}

export function deserialize(raw: string | null, config: InternalConfig): InternalState | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as { version?: number; state?: InternalState }
    if (!parsed?.version || !parsed.state) return null
    if (parsed.version !== SAVE_VERSION) return null
    const merged = createState(config)
    const state: InternalState = { ...merged, ...parsed.state, schema: SAVE_VERSION }
    // WP-36B：舊存檔缺 buildings.academy 時補 1 級（書院為獨立第 17 區，開局即可用）。
    // 四階段：舊存檔缺任何資源／等級鍵時沿用預設，既有數值一律原封保留，不崩潰、不清空。
    const rawLevels = state.levels && typeof state.levels === "object" && !Array.isArray(state.levels) ? state.levels : {}
    const levels: Record<string, number> = { ...merged.levels }
    for (const [key, value] of Object.entries(rawLevels)) {
      if (typeof value === "number" && Number.isFinite(value)) levels[key] = Math.max(0, Math.floor(value))
    }
    if (levels.academy === undefined) levels.academy = 1
    const rawResources: Partial<Record<ResourceKey, unknown>> =
      state.resources && typeof state.resources === "object" && !Array.isArray(state.resources) ? state.resources : {}
    const resources = { ...merged.resources }
    for (const def of config.resources) {
      if (!(def.key in rawResources)) continue
      const val = rawResources[def.key]
      resources[def.key] = typeof val === "number" && Number.isFinite(val) ? Math.max(0, val) : 0
    }
    // WP-52 舊存檔回壓：舊版 withResource 曾按溢出庫存反抬資源等級鏡像，
    // 令倉庫上限被撐高；這裡先把異常膨脹的資源等級鏡像還原至定義預設，
    // 再把超出糧食上限兩倍以上的異常庫存安全回壓到上限（正常遊玩的庫存唔會受影響）。
    for (const def of config.resources) {
      if (def.cap && (levels[def.key] ?? 0) > def.cap.levels) levels[def.key] = def.cap.levels
    }
    // WP-55A：以存檔內的牆鐘完工時間重算營造倒數；離線期間已到期者即時完工待領。
    const nowMs = Date.now()
    const rawSlots = Array.isArray(state.slots) ? state.slots : merged.slots
    const slots = rawSlots.map((slot) => {
      if (!slot || typeof slot !== "object") return slot
      const safeSeconds = typeof slot.seconds === "number" && Number.isFinite(slot.seconds) ? Math.max(0, slot.seconds) : 0
      const safeRemaining = typeof slot.remaining === "number" && Number.isFinite(slot.remaining) ? Math.max(0, slot.remaining) : 0
      const safeElapsed = typeof slot.elapsed === "number" && Number.isFinite(slot.elapsed) ? Math.max(0, slot.elapsed) : 0
      const cleanSlot = { ...slot, seconds: safeSeconds, remaining: safeRemaining, elapsed: safeElapsed }
      if (cleanSlot.status !== "building") return cleanSlot
      if (!Number.isFinite(cleanSlot.endsAt)) {
        // 舊存檔無 endsAt：以下次讀檔時間為起點接續剩餘秒，避免突然完成或歸零。
        return { ...cleanSlot, endsAt: nowMs + cleanSlot.remaining * 1000 }
      }
      const remaining = Math.max(0, Math.ceil(((cleanSlot.endsAt as number) - nowMs) / 1000))
      return {
        ...cleanSlot,
        remaining,
        elapsed: Math.max(0, cleanSlot.seconds - remaining),
        status: remaining === 0 ? ("done" as const) : cleanSlot.status,
      }
    })
    // WP-57A：回壓門檻沿用舊版定義上限（capOf），避免新公式（Lv.1 = 12,000）把正常舊存檔的
    // 既有庫存當成異常蒸發；新公式只約束「新增產出」與顯示上限。
    const foodDef = config.resources.find((item) => item.key === "food")
    const legacyFoodCap = foodDef ? capOf(foodDef) : Number.POSITIVE_INFINITY
    if (Number.isFinite(legacyFoodCap) && resources.food > legacyFoodCap * 2) resources.food = legacyFoodCap
    const normalizedNorthGate = normalizeNorthGateDefense(state.northGateDefense, undefined, state.defenseMedal)
    const safeMorale = typeof state.morale === "number" && Number.isFinite(state.morale)
      ? Math.max(config.morale.min, Math.min(config.morale.max, state.morale))
      : config.morale.start
    const safeClock = typeof state.clock === "number" && Number.isFinite(state.clock) && state.clock >= 0 ? state.clock : 0
    const safeQueueCap = typeof state.buildQueueCap === "number" && Number.isFinite(state.buildQueueCap) && state.buildQueueCap >= 1
      ? Math.floor(state.buildQueueCap)
      : 1
    const safeTax = config.tax.rates.some((rate) => rate.id === state.tax) ? state.tax : config.tax.default
    const safeAltarLevel = typeof state.altarLevel === "number" && Number.isFinite(state.altarLevel)
      ? Math.min(ALTAR_MAX_LEVEL, Math.max(0, Math.floor(state.altarLevel)))
      : (state.altarBuilt === true ? 1 : 0)
    const safeAltarShift = typeof state.altarSeasonShift === "number" && Number.isFinite(state.altarSeasonShift)
      ? Math.max(0, Math.floor(state.altarSeasonShift))
      : 0
    const safeAltarIncense = typeof state.altarIncense === "number" && Number.isFinite(state.altarIncense)
      ? Math.max(0, Math.floor(state.altarIncense))
      : 0
    const normalizedInfirmary = normalizeInfirmaryFields({ ...state, levels }, nowMs)
    return {
      ...state,
      clock: safeClock,
      morale: safeMorale,
      tax: safeTax,
      buildQueueCap: safeQueueCap,
      altarLevel: safeAltarLevel,
      altarSeasonShift: safeAltarShift,
      altarIncense: safeAltarIncense,
      infirmaryLevel: normalizedInfirmary.infirmaryLevel,
      infirmaryWounded: normalizedInfirmary.infirmaryWounded,
      infirmaryHealJobs: normalizedInfirmary.infirmaryHealJobs,
      levels,
      resources,
      slots,
      cityEventState: normalizeCityEventState(state.cityEventState),
      northGateDefense: normalizedNorthGate,
      defenseMedal: normalizedNorthGate.defenseMedals,
    }
  } catch {
    return null
  }
}

export function save(state: InternalState, storage: Pick<Storage, "setItem"> = localStorage): void {
  storage.setItem(SAVE_KEY, serialize(state))
}

export function load(config: InternalConfig, storage: Pick<Storage, "getItem"> = localStorage): InternalState | null {
  return deserialize(storage.getItem(SAVE_KEY), config)
}

export { SAVE_KEY, SAVE_VERSION }
