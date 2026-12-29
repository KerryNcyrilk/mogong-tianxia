/**
 * WP-49A 北門駐防、動態四檔警戒機率與兵力守恆模組。
 *
 * 純邏輯層：不碰 React／Pixi／DOM，所有狀態更新皆不可變並通過全鏈路兵力守恆與防 NaN／非負保護。
 */

import type { GeneralConfig, RosterState } from "../general/types.ts"
import type { InternalState } from "../internal/types.ts"
import { lineupCapOf } from "./generalSlots.ts"
import { facilityUnlockInfo, type ProgressionInput } from "./progression.ts"
import { stats2009 } from "./generals2009.ts"
import { getSeasonModifiers, isSeason, type Season } from "./seasons.ts"
import { wallReduction } from "./economy.ts"
import { loadMonarchBonus, type MonarchBonus } from "./monarch.ts"
import { SIEGE_WALL_REDUCE_CAP } from "./northGateSiege.ts"
import { recallGeneral } from "../general/recall.ts"
import { LINEUP_SLOT_COUNT, rawLineupSlots, visibleLineupSlots } from "../general/lineupState.ts"

/** 北門動態警戒冷卻時間：120 分鐘（毫秒）。 */
export const NORTH_GATE_ALERT_COOLDOWN_MS = 120 * 60 * 1000

/** 七大正規兵種（與徵兵營／點兵校場同一順序）。 */
export const NORTH_GATE_TROOP_UNITS = [
  "blade",
  "halberd",
  "bow",
  "shield",
  "cavalry",
  "scholar",
  "beast",
] as const

export type NorthGateTroopUnit = (typeof NORTH_GATE_TROOP_UNITS)[number]

/** 兵種正式書面語繁體中文名稱。 */
export const NORTH_GATE_UNIT_LABELS: Readonly<Record<string, string>> = {
  blade: "刀兵",
  halberd: "戟兵",
  bow: "弓兵",
  shield: "盾兵",
  cavalry: "騎兵",
  scholar: "學者",
  beast: "神獸",
}

export type NorthGateAlertTierId = "empty" | "weak" | "steady" | "fortified"
export type NorthGateRollOutcome = "siege" | "patrol" | "peace"

export interface NorthGateAlertTierInfo {
  id: NorthGateAlertTierId
  label: string
  condition: string
  garrisonTotal: number
  hasGeneral: boolean
  siegePct: number
  patrolPct: number
  peacePct: number
}

export type NorthGatePendingAlert =
  | { kind: "patrol"; eventId: string; triggeredAt: number }
  | { kind: "siege"; wave: number; triggeredAt: number }

export interface NorthGateDefenseState {
  garrisonGeneralId: string | null
  garrisonTroops: Record<string, number>
  defenseMedals: number
  lastAlertAt: number
  pendingAlert: NorthGatePendingAlert | null
}

/** 四檔警戒機率定義（單一真相）。 */
export const NORTH_GATE_ALERT_TIERS: Readonly<
  Record<NorthGateAlertTierId, Omit<NorthGateAlertTierInfo, "garrisonTotal" | "hasGeneral">>
> = {
  empty: {
    id: "empty",
    label: "空虛告警",
    condition: "無將領或駐兵為零",
    siegePct: 70,
    patrolPct: 10,
    peacePct: 20,
  },
  weak: {
    id: "weak",
    label: "防務薄弱",
    condition: "有駐將且 1–49 兵",
    siegePct: 45,
    patrolPct: 40,
    peacePct: 15,
  },
  steady: {
    id: "steady",
    label: "戒備森嚴",
    condition: "有駐將且 50–149 兵",
    siegePct: 25,
    patrolPct: 60,
    peacePct: 15,
  },
  fortified: {
    id: "fortified",
    label: "固若金湯",
    condition: "有駐將且 ≥ 150 兵",
    siegePct: 10,
    patrolPct: 75,
    peacePct: 15,
  },
} as const

function safeNonNegInt(value: unknown, fallback = 0): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback
  return Math.max(0, Math.floor(value))
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

/** 預設北門駐防存檔結構。 */
export function emptyNorthGateDefense(lastAlertAt = 0): NorthGateDefenseState {
  return {
    garrisonGeneralId: null,
    garrisonTroops: {},
    defenseMedals: 0,
    lastAlertAt: safeNonNegInt(lastAlertAt, 0),
    pendingAlert: null,
  }
}

/** 舊存檔／異常欄位安全正規化（零拋錯、非負防 NaN）。 */
export function normalizeNorthGateDefense(
  raw: unknown,
  validGeneralIds?: ReadonlySet<string>,
  fallbackMedal?: unknown,
): NorthGateDefenseState {
  const row = asRecord(raw)
  const rawGen = typeof row?.garrisonGeneralId === "string" && row.garrisonGeneralId.trim().length > 0
    ? row.garrisonGeneralId.trim()
    : null
  const garrisonGeneralId =
    rawGen && (!validGeneralIds || validGeneralIds.has(rawGen)) ? rawGen : null

  const rawTroops = asRecord(row?.garrisonTroops) ?? {}
  const garrisonTroops: Record<string, number> = {}
  for (const unit of NORTH_GATE_TROOP_UNITS) {
    const count = safeNonNegInt(rawTroops[unit], 0)
    if (count > 0) garrisonTroops[unit] = count
  }

  const medalCandidate = row?.defenseMedals !== undefined ? row.defenseMedals : fallbackMedal
  const defenseMedals = safeNonNegInt(medalCandidate, 0)
  const lastAlertAt = safeNonNegInt(row?.lastAlertAt, 0)

  const rawPending = asRecord(row?.pendingAlert)
  let pendingAlert: NorthGatePendingAlert | null = null
  if (rawPending?.kind === "patrol" && typeof rawPending.eventId === "string" && rawPending.eventId.length > 0) {
    pendingAlert = {
      kind: "patrol",
      eventId: rawPending.eventId,
      triggeredAt: safeNonNegInt(rawPending.triggeredAt, 0),
    }
  } else if (rawPending?.kind === "siege") {
    const wave = Math.max(1, safeNonNegInt(rawPending.wave, 1))
    pendingAlert = {
      kind: "siege",
      wave,
      triggeredAt: safeNonNegInt(rawPending.triggeredAt, 0),
    }
  }

  return {
    garrisonGeneralId,
    garrisonTroops,
    defenseMedals,
    lastAlertAt,
    pendingAlert,
  }
}

/** 駐防兵力合計。 */
export function garrisonTroopsTotal(garrisonTroops: Readonly<Record<string, number>> | null | undefined): number {
  if (!garrisonTroops) return 0
  let total = 0
  for (const unit of NORTH_GATE_TROOP_UNITS) {
    total += safeNonNegInt(garrisonTroops[unit], 0)
  }
  return total
}

/** 取得目前北門駐防狀態（保證回傳完整結構）。 */
export function northGateDefenseOf(state: Pick<RosterState, "northGateDefense" | "defenseMedal">): NorthGateDefenseState {
  return normalizeNorthGateDefense(state.northGateDefense, undefined, state.defenseMedal)
}

/** 依駐防將領與兵力計算 4 檔城防警戒狀態與機率。 */
export function getNorthGateAlertTier(
  garrisonGeneralId: string | null | undefined,
  garrisonTroops: Readonly<Record<string, number>> | null | undefined,
): NorthGateAlertTierInfo {
  const total = garrisonTroopsTotal(garrisonTroops)
  const hasGeneral = typeof garrisonGeneralId === "string" && garrisonGeneralId.length > 0
  let tierKey: NorthGateAlertTierId
  if (!hasGeneral || total <= 0) tierKey = "empty"
  else if (total < 50) tierKey = "weak"
  else if (total < 150) tierKey = "steady"
  else tierKey = "fortified"

  const spec = NORTH_GATE_ALERT_TIERS[tierKey]
  return {
    ...spec,
    garrisonTotal: total,
    hasGeneral,
  }
}

/** 計算目前實際佔用左下出征格之武將清單（嚴格排除駐防武將與山河卷遠征武將）。 */
function expeditionSlotGeneralIds(
  state: RosterState,
  prestige = 0,
  progression?: ProgressionInput,
  tavernLevel?: number,
): string[] {
  const limit = Math.max(1, Math.min(LINEUP_SLOT_COUNT, lineupCapOf(prestige, progression, tavernLevel)))
  return visibleLineupSlots(state, limit).filter((id): id is string => Boolean(id))
}

/** 判斷該武將是否已佔用左下 4 出征格或點兵校場編隊。 */
export function isGeneralInExpeditionSlots(
  state: RosterState,
  generalId: string,
  prestige = 0,
  progression?: ProgressionInput,
  tavernLevel?: number,
): boolean {
  const slots = expeditionSlotGeneralIds(state, prestige, progression, tavernLevel)
  if (slots.includes(generalId)) return true
  return (state.formation ?? []).some((slot) => slot?.generalId === generalId && safeNonNegInt(slot.count, 0) > 0)
}

export interface GarrisonGeneralResult {
  state: RosterState
  ok: boolean
  reason?: "unknown-general" | "in-expedition" | "in-training" | "world-march" | "not-garrisoned"
  /** WP-63C：調離出戰格時，該將殘兵無損退回徵兵營的實際數量。 */
  returned?: number
}

/**
 * 指派武將駐防北門（WP-63C 三態切換）：
 * - 出戰中：准許一鍵「調離並駐守」——自動移出出戰格、殘兵無損退回徵兵營、即時指派。
 * - 閒置：直接指派。
 * - 原守將（如有）轉為閒置，不自動回出戰位。
 * 世界遠征／修煉中仍拒絕，避免多系統重疊。
 */
export function assignGarrisonGeneral(
  state: RosterState,
  generalId: string,
  prestige = 0,
  progression?: ProgressionInput,
  tavernLevel?: number,
): GarrisonGeneralResult {
  if (!state.generals.some((row) => row.id === generalId)) {
    return { state, ok: false, reason: "unknown-general" }
  }
  if (state.busyReasons?.[generalId] === "world_march") {
    return { state, ok: false, reason: "world-march" }
  }
  if (state.training?.[generalId]) {
    return { state, ok: false, reason: "in-training" }
  }
  const current = northGateDefenseOf(state)
  if (current.garrisonGeneralId === generalId) return { state, ok: true, returned: 0 }
  const recalled = recallGeneral(state, generalId)
  const working = recalled.ok ? recalled.state : state
  const raw = rawLineupSlots(state).map((id) => (id === generalId ? null : id))
  const nextDefense: NorthGateDefenseState = {
    ...current,
    garrisonGeneralId: generalId,
  }
  const limit = Math.max(1, Math.min(LINEUP_SLOT_COUNT, lineupCapOf(prestige, progression, tavernLevel)))
  const fallbackActive = visibleLineupSlots({ ...working, lineup: raw, northGateDefense: nextDefense }, limit)
    .find((id): id is string => Boolean(id))
  const nextActiveId =
    state.activeId === generalId
      ? (fallbackActive ?? state.generals.find((g) => g.id !== generalId)?.id ?? null)
      : state.activeId
  return {
    state: {
      ...working,
      activeId: nextActiveId,
      lineup: raw,
      northGateDefense: nextDefense,
      defenseMedal: nextDefense.defenseMedals,
    },
    ok: true,
    returned: recalled.returned ?? 0,
  }
}

/** 撤回北門駐防武將（僅卸下駐防將領，駐防兵力可選擇一併退回或保留調整；UI 可搭配一鍵全撤）。 */
export function withdrawGarrisonGeneral(
  state: RosterState,
  alsoRecallTroops = false,
): GarrisonGeneralResult {
  const current = northGateDefenseOf(state)
  if (!current.garrisonGeneralId && (!alsoRecallTroops || garrisonTroopsTotal(current.garrisonTroops) === 0)) {
    return { state, ok: false, reason: "not-garrisoned" }
  }
  // WP-63C：先物化目前出戰位，令舊守將撤回後保持閒置，唔會因舊版 fallback 自動頂回出戰位。
  const materializedLineup = rawLineupSlots(state)
  let working: RosterState = { ...state, lineup: materializedLineup }
  if (alsoRecallTroops) {
    working = recallAllGarrisonTroops(working).state
  }
  const nextDef = northGateDefenseOf(working)
  const updated: NorthGateDefenseState = {
    ...nextDef,
    garrisonGeneralId: null,
  }
  return {
    state: {
      ...working,
      lineup: rawLineupSlots(working),
      northGateDefense: updated,
      defenseMedal: updated.defenseMedals,
    },
    ok: true,
  }
}

export interface ReturnGarrisonGeneralResult {
  state: RosterState
  ok: boolean
  reason?: "not-garrisoned" | "lineup-full" | "world-march" | "in-training"
}

/** WP-63C：駐防中武將一鍵「調回出戰」——填入第一個空出戰位；位滿回 lineup-full。 */
export function returnGarrisonGeneralToLineup(
  state: RosterState,
  prestige = 0,
  progression?: ProgressionInput,
  tavernLevel?: number,
): ReturnGarrisonGeneralResult {
  const current = northGateDefenseOf(state)
  const generalId = current.garrisonGeneralId
  if (!generalId || !state.generals.some((row) => row.id === generalId)) {
    return { state, ok: false, reason: "not-garrisoned" }
  }
  if (state.busyReasons?.[generalId] === "world_march") {
    return { state, ok: false, reason: "world-march" }
  }
  if (state.training?.[generalId]) {
    return { state, ok: false, reason: "in-training" }
  }
  const limit = Math.max(1, Math.min(LINEUP_SLOT_COUNT, lineupCapOf(prestige, progression, tavernLevel)))
  const visible = visibleLineupSlots(state, limit)
  let freeSlot = -1
  for (let i = 0; i < limit; i += 1) {
    if (!visible[i]) {
      freeSlot = i
      break
    }
  }
  if (freeSlot < 0) return { state, ok: false, reason: "lineup-full" }
  const raw = rawLineupSlots(state)
  for (let i = 0; i < LINEUP_SLOT_COUNT; i += 1) {
    if (raw[i] === generalId) raw[i] = null
  }
  raw[freeSlot] = generalId
  const updated: NorthGateDefenseState = {
    ...current,
    garrisonGeneralId: null,
  }
  return {
    state: {
      ...state,
      lineup: raw,
      northGateDefense: updated,
      defenseMedal: updated.defenseMedals,
    },
    ok: true,
  }
}

export interface GarrisonTroopResult {
  state: RosterState
  ok: boolean
  reason?: "unknown-unit" | "not-enough-troops" | "invalid-count"
  delta: number
}

/**
 * 設定北門某兵種駐軍數量：與徵兵營 `roster.troops` 雙向守恆（多退少補，絕無刷兵或負數）。
 */
export function setGarrisonTroopCount(
  state: RosterState,
  unit: string,
  targetCount: number,
): GarrisonTroopResult {
  if (!(NORTH_GATE_TROOP_UNITS as readonly string[]).includes(unit)) {
    return { state, ok: false, reason: "unknown-unit", delta: 0 }
  }
  if (typeof targetCount !== "number" || !Number.isFinite(targetCount)) {
    return { state, ok: false, reason: "invalid-count", delta: 0 }
  }
  const wanted = Math.max(0, Math.floor(targetCount))
  const defense = northGateDefenseOf(state)
  const currentGarrison = safeNonNegInt(defense.garrisonTroops[unit], 0)
  const barrackStock = safeNonNegInt(state.troops[unit], 0)
  const totalAvailable = currentGarrison + barrackStock

  if (wanted > totalAvailable) {
    return { state, ok: false, reason: "not-enough-troops", delta: 0 }
  }

  const delta = wanted - currentGarrison
  const nextBarrack = barrackStock - delta
  const nextGarrisonTroops = { ...defense.garrisonTroops }
  if (wanted > 0) nextGarrisonTroops[unit] = wanted
  else delete nextGarrisonTroops[unit]

  const nextDefense: NorthGateDefenseState = {
    ...defense,
    garrisonTroops: nextGarrisonTroops,
  }

  return {
    state: {
      ...state,
      troops: { ...state.troops, [unit]: nextBarrack },
      northGateDefense: nextDefense,
      defenseMedal: nextDefense.defenseMedals,
    },
    ok: true,
    delta,
  }
}

/** 依增量調整北門單兵種駐軍（正數由徵兵營撥入、負數無損退回徵兵營）。 */
export function adjustGarrisonTroop(
  state: RosterState,
  unit: string,
  delta: number,
): GarrisonTroopResult {
  if (!Number.isFinite(delta)) return { state, ok: false, reason: "invalid-count", delta: 0 }
  const defense = northGateDefenseOf(state)
  const cur = safeNonNegInt(defense.garrisonTroops[unit], 0)
  return setGarrisonTroopCount(state, unit, Math.max(0, cur + Math.trunc(delta)))
}

/** 一鍵滿配：將所有已解鎖兵種的徵兵營現有庫存全數撥入北門駐防（嚴格兵力守恆）。 */
export function fillAllUnlockedGarrisonTroops(
  state: RosterState,
  unlockedUnits: readonly string[],
): { state: RosterState; added: number } {
  const allowed = new Set(unlockedUnits)
  const defense = northGateDefenseOf(state)
  const nextTroops = { ...state.troops }
  const nextGarrisonTroops = { ...defense.garrisonTroops }
  let added = 0
  for (const unit of NORTH_GATE_TROOP_UNITS) {
    if (!allowed.has(unit)) continue
    const stock = safeNonNegInt(nextTroops[unit], 0)
    if (stock <= 0) continue
    nextGarrisonTroops[unit] = safeNonNegInt(nextGarrisonTroops[unit], 0) + stock
    nextTroops[unit] = 0
    added += stock
  }
  if (added === 0) return { state, added: 0 }
  const nextDefense: NorthGateDefenseState = {
    ...defense,
    garrisonTroops: nextGarrisonTroops,
  }
  return {
    state: {
      ...state,
      troops: nextTroops,
      northGateDefense: nextDefense,
      defenseMedal: nextDefense.defenseMedals,
    },
    added,
  }
}

/** 一鍵無損撤回全部北門駐軍回徵兵營庫存（嚴格兵力守恆）。 */
export function recallAllGarrisonTroops(state: RosterState): { state: RosterState; returned: number } {
  const defense = northGateDefenseOf(state)
  let returned = 0
  const nextTroops = { ...state.troops }
  for (const unit of NORTH_GATE_TROOP_UNITS) {
    const qty = safeNonNegInt(defense.garrisonTroops[unit], 0)
    if (qty > 0) {
      nextTroops[unit] = safeNonNegInt(nextTroops[unit], 0) + qty
      returned += qty
    }
  }
  const nextDefense: NorthGateDefenseState = {
    ...defense,
    garrisonTroops: {},
  }
  return {
    state: {
      ...state,
      troops: nextTroops,
      northGateDefense: nextDefense,
      defenseMedal: nextDefense.defenseMedals,
    },
    returned,
  }
}

/** 扣除駐防與徵兵營總兵力（僅供結算扣減）。回傳實際保留數。 */
export function grantDefenseMedals(state: RosterState, amount: number): RosterState {
  const add = safeNonNegInt(amount, 0)
  const defense = northGateDefenseOf(state)
  const nextMedals = defense.defenseMedals + add
  return {
    ...state,
    northGateDefense: { ...defense, defenseMedals: nextMedals },
    defenseMedal: nextMedals,
  }
}

export function spendDefenseMedals(state: RosterState, amount: number): { state: RosterState; ok: boolean } {
  const cost = safeNonNegInt(amount, 0)
  const defense = northGateDefenseOf(state)
  if (defense.defenseMedals < cost) return { state, ok: false }
  const nextMedals = defense.defenseMedals - cost
  return {
    state: {
      ...state,
      northGateDefense: { ...defense, defenseMedals: nextMedals },
      defenseMedal: nextMedals,
    },
    ok: true,
  }
}

/** 是否已滿足 120 分鐘冷卻（`lastAlertAt === 0` 視為已就緒）。 */
export function isNorthGateCooldownReady(
  defense: Pick<NorthGateDefenseState, "lastAlertAt"> | null | undefined,
  nowMs = Date.now(),
): boolean {
  const last = safeNonNegInt(defense?.lastAlertAt, 0)
  if (last === 0) return true
  return nowMs - last >= NORTH_GATE_ALERT_COOLDOWN_MS
}

export function northGateCooldownRemainMs(
  defense: Pick<NorthGateDefenseState, "lastAlertAt"> | null | undefined,
  nowMs = Date.now(),
): number {
  const last = safeNonNegInt(defense?.lastAlertAt, 0)
  if (last === 0) return 0
  return Math.max(0, last + NORTH_GATE_ALERT_COOLDOWN_MS - nowMs)
}

export interface NorthGateTriggerGuardInput {
  defense: NorthGateDefenseState | null | undefined
  progression: ProgressionInput
  nowMs: number
  anyModalOpen: boolean
  tutorialActive: boolean
  inBattle: boolean
  isFreshStart: boolean
  /** WP-59C：北門塔當前等級（缺席視為 Lv.1，即未開放告急）。 */
  gateLevel?: number
}

/** 北門告急／巡城事件開放所需北門塔等級（Lv.1 只可看見城牆，Lv.2 才啟用城門駐防）。 */
export const NORTHGATE_ALERT_GATE_LEVEL = 2

/** 自動觸發守衛：未解鎖北門塔、新檔首屏、新手 5 步引導、任何彈窗或戰鬥中、冷卻未滿皆禁止觸發。 */
export function canTriggerNorthGateAlert(input: NorthGateTriggerGuardInput): boolean {
  if (input.isFreshStart || input.tutorialActive || input.inBattle || input.anyModalOpen) return false
  if (!facilityUnlockInfo("gate_n", input.progression).unlocked) return false
  // WP-59C：北門塔 Lv.1 只作城牆，Lv.2 才正式啟用城門駐防與告急事件。
  if (Math.max(1, Math.round(input.gateLevel ?? 1)) < NORTHGATE_ALERT_GATE_LEVEL) return false
  if (input.defense?.pendingAlert) return false
  return isNorthGateCooldownReady(input.defense, input.nowMs)
}

/** 依 4 檔機率擲骰決定「北門告急 / 巡城攔截 / 平安無事」。 */
export function rollNorthGateAlert(
  tier: Pick<NorthGateAlertTierInfo, "siegePct" | "patrolPct" | "peacePct">,
  rng: () => number = Math.random,
): NorthGateRollOutcome {
  const raw = rng()
  const r = Number.isFinite(raw) ? Math.max(0, Math.min(0.999999, raw)) * 100 : 0
  if (r < tier.siegePct) return "siege"
  if (r < tier.siegePct + tier.patrolPct) return "patrol"
  return "peace"
}

/** 計算北門駐防綜合戰力（用於巡城事件結算與軍情展示）。 */
export function calcGarrisonPower(
  state: RosterState,
  config: GeneralConfig,
  wallLevel: number,
  season?: Season | null,
  eventDefenseBonus = 0,
): number {
  const defense = northGateDefenseOf(state)
  const troopsTotal = garrisonTroopsTotal(defense.garrisonTroops)
  const general = defense.garrisonGeneralId
    ? state.generals.find((row) => row.id === defense.garrisonGeneralId) ?? null
    : null
  const six = general ? stats2009(general, config) : null
  const generalPower = six ? Math.round(six.atk * 1.4 + six.def * 1.4 + six.cmd * 2.5) : 0
  const troopPower = troopsTotal * 4 * loadMonarchBonus().troopAttackMul // 主公加成（禽滑釐）：部隊攻擊 +3%
  const lv = Math.max(1, Math.round(wallLevel))
  const seasonBonus = isSeason(season) ? getSeasonModifiers(season).siegeDefenseBonus : 0
  const eventBonus = Number.isFinite(eventDefenseBonus) ? Math.max(0, eventDefenseBonus) : 0
  const wallMult = 1 + Math.min(SIEGE_WALL_REDUCE_CAP, wallReduction(lv) + seasonBonus + eventBonus)
  return Math.max(0, Math.round((generalPower + troopPower + lv * 35) * wallMult))
}

/** 北門即時守城城牆最大耐久：`1000 + 北門塔Lv × 350`，疊加 WP-50 冬季、WP-48 奇遇
 * 與主公加成（墨翟城牆耐久 +8%，同 wallDurability 同口徑）。bonus 可注入供測試隔離。 */
export function realtimeWallMaxHp(
  gateLevel: number,
  season?: Season | null,
  eventDefenseBonus = 0,
  bonus: MonarchBonus = loadMonarchBonus(),
): number {
  const lv = Math.max(1, Math.round(gateLevel))
  const base = 1000 + lv * 350
  const seasonBonus = isSeason(season) ? getSeasonModifiers(season).siegeDefenseBonus : 0
  const eventBonus = Number.isFinite(eventDefenseBonus) ? Math.max(0, eventDefenseBonus) : 0
  return Math.round(base * (1 + seasonBonus + eventBonus) * bonus.wallDurabilityMul)
}

/** 避戰結算（於戰前告急彈窗選擇避戰不迎擊）：不耗兵力，扣除有上限之輕量刀幣與糧草（非負防 NaN）。 */
export function avoidNorthGateSiege(
  roster: RosterState,
  internal: InternalState,
  nowMs = Date.now(),
): { roster: RosterState; internal: InternalState; coinLost: number; foodLost: number; summaryText: string } {
  const defense = northGateDefenseOf(roster)
  const curCoin = typeof internal.resources.coin === "number" && Number.isFinite(internal.resources.coin)
    ? Math.max(0, internal.resources.coin)
    : 0
  const curFood = typeof internal.resources.food === "number" && Number.isFinite(internal.resources.food)
    ? Math.max(0, internal.resources.food)
    : 0
  const coinLost = Math.min(600, Math.floor(curCoin * 0.04))
  const foodLost = Math.min(900, Math.floor(curFood * 0.05))

  const nextRoster: RosterState = {
    ...roster,
    defenseMedal: defense.defenseMedals,
    northGateDefense: {
      ...defense,
      lastAlertAt: Math.max(defense.lastAlertAt, Math.floor(nowMs)),
      pendingAlert: null,
    },
  }
  const nextInternal: InternalState = {
    ...internal,
    resources: {
      ...internal.resources,
      coin: Math.max(0, curCoin - coinLost),
      food: Math.max(0, curFood - foodLost),
    },
  }
  return {
    roster: nextRoster,
    internal: nextInternal,
    coinLost,
    foodLost,
    summaryText: `閉門避戰：秦軍掠奪城郊後退兵，扣減刀幣 ${coinLost}、糧草 ${foodLost}。`,
  }
}
