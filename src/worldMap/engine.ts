/**
 * WP-38A/C/D 天下大地圖「山河卷」離線背景出征狀態機與戰報結算引擎。
 *
 * 持久化鍵（已列入 `newGameReset.ts`）：
 * - `mogong.worldMap.v1`
 * - `mogong.worldReports.v1`
 *
 * 核心不變量：
 * 1. 兵力守恆：出征即時從 `roster.troops` 扣兵；鳴金召回全額退兵退將；結算後殘存兵全額回池。
 * 2. 武將鎖定：出征期間標記 `busyReason: 'world_march'`，嚴禁同時上陣主線或駐防北門。
 * 3. 牆鐘離線結算：重開或跨分頁按 `Date.now() >= arriveAt` 自動產出戰報、釋放武將、翻旗開霧。
 * 4. 突發軍情：攻佔 ≥3 座敵城且官府 ≥ Lv.5 後啟用，每 2–4 小時刷新 1 件；逾期暫停進貢 6 小時。
 */

import type { GeneralConfig, GeneralRecord, RosterState } from "../general/types.ts"
import { formationEffectsOf } from "../general/formationPref.ts"
import { stats2009 } from "../config/generals2009.ts"
import { isGeneralInExpeditionSlots } from "../config/northGateDefense.ts"
import type { ProgressionInput } from "../config/progression.ts"
import {
  WORLD_CAPITAL_ID,
  WORLD_NODES,
  WORLD_RESOURCE_LABELS,
  WORLD_TROOP_ORDER,
  WORLD_UNIT_LABELS,
  shortestNodePath,
  worldNodeById,
  type WorldFaction,
  type WorldNodeDef,
} from "../config/worldMapNodes.ts"

export const WORLD_MAP_KEY = "mogong.worldMap.v1"
export const WORLD_REPORTS_KEY = "mogong.worldReports.v1"
export const EMERGENCY_MIN_CITIES = 3
export const EMERGENCY_MIN_GOV_LEVEL = 5
export const EMERGENCY_MIN_COOLDOWN_MS = 2 * 3_600_000
export const EMERGENCY_MAX_COOLDOWN_MS = 4 * 3_600_000
export const EMERGENCY_DURATION_MS = 90 * 60_000
export const TRIBUTE_PAUSE_MS = 6 * 3_600_000
export const MAX_TRIBUTE_HOURS = 12

export type WorldMarchStatus = "marching" | "returning" | "settled" | "claimed"
export type WorldOrderKind = "expedition" | "gather" | "emergency"
export type WorldReportCategory = "victory" | "defeat" | "gather"
export type WorldSealLabel = "大捷" | "險勝" | "敗績" | "豐收"
export type WorldEmergencyKind = "counterattack" | "bandit_raid" | "pass_relief" | "ambush"

export interface WorldMarchOrder {
  id: string
  nodeId: string
  originNodeId: string
  kind: WorldOrderKind
  emergencyId?: string
  generalId: string
  generalName: string
  busyReason: "world_march"
  troops: Record<string, number>
  departAt: number
  arriveAt: number
  status: WorldMarchStatus
  routeNodeIds: string[]
  reportId?: string
  outcome?: WorldReportCategory
}

export interface WorldEmergencyEvent {
  id: string
  nodeId: string
  kind: WorldEmergencyKind
  title: string
  desc: string
  enemyPower: number
  createdAt: number
  expiresAt: number
  reward: Record<string, number>
}

export interface WorldRecentCapture {
  nodeId: string
  at: number
}

export interface WorldMapState {
  version: 1
  factions: Record<string, WorldFaction>
  fog: Record<string, boolean>
  tributeLastAt: Record<string, number>
  tributePausedUntil: Record<string, number>
  orders: WorldMarchOrder[]
  emergency: WorldEmergencyEvent | null
  nextEmergencyAt: number
  lastSettledAt: number
  seq: number
  recentCaptures: WorldRecentCapture[]
}

export interface WorldTroopLossRow {
  unit: string
  sent: number
  remaining: number
  lost: number
}

export interface WorldReport {
  id: string
  orderId: string
  nodeId: string
  nodeName: string
  category: WorldReportCategory
  seal: WorldSealLabel
  generalId: string
  generalName: string
  settledAt: number
  claimed: boolean
  claimedAt?: number
  troopRows: WorldTroopLossRow[]
  loot: Record<string, number>
  summaryLines: string[]
  rounds: string[]
  captured?: boolean
  isEmergency?: boolean
  canExceedCap?: boolean
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">

function browserStorage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage
  } catch {
    return null
  }
}

function nonNegInt(value: unknown, fallback = 0): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback
  return Math.max(0, Math.floor(value))
}

function cloneRoster(roster: RosterState): RosterState {
  return JSON.parse(JSON.stringify(roster)) as RosterState
}

function cleanTroopMap(raw?: Readonly<Record<string, number>>): Record<string, number> {
  const out: Record<string, number> = {}
  if (!raw) return out
  for (const unit of WORLD_TROOP_ORDER) {
    const qty = nonNegInt(raw[unit])
    if (qty > 0) out[unit] = qty
  }
  for (const [unit, rawQty] of Object.entries(raw)) {
    if (unit in out) continue
    const qty = nonNegInt(rawQty)
    if (qty > 0) out[unit] = qty
  }
  return out
}

export function totalTroopsCount(bag?: Readonly<Record<string, number>>): number {
  if (!bag) return 0
  let sum = 0
  for (const value of Object.values(bag)) sum += nonNegInt(value)
  return sum
}

/** 確定性輕量雜湊（無 Math.random，便於測試與重現）。 */
function seedRoll(seedText: string): number {
  let h = 2166136261
  for (let i = 0; i < seedText.length; i += 1) {
    h ^= seedText.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return ((h >>> 0) % 10_000) / 10_000
}

const UNIT_POWER_WEIGHT: Readonly<Record<string, number>> = {
  blade: 1.0,
  bow: 1.15,
  shield: 1.05,
  halberd: 1.25,
  cavalry: 2.35,
  scholar: 2.2,
  beast: 4.8,
}

export function calcTroopsPower(troops: Readonly<Record<string, number>>): number {
  let sum = 0
  for (const [unit, qty] of Object.entries(troops)) {
    const count = nonNegInt(qty)
    if (count <= 0) continue
    sum += count * (UNIT_POWER_WEIGHT[unit] ?? 1.0)
  }
  return Math.round(sum)
}

export function calcArmyPower(
  general: GeneralRecord | null | undefined,
  troops: Readonly<Record<string, number>>,
  config: GeneralConfig,
): number {
  const troopPower = calcTroopsPower(troops)
  if (!general || troopPower <= 0) return troopPower
  const s = stats2009(general, config)
  const generalBonus = 1 + Math.min(0.85, (s.atk + s.def + s.int + s.cmd) / 260)
  return Math.round(troopPower * generalBonus + s.atk * 2.5 + s.cmd * 4)
}

export function battleForecast(
  playerPower: number,
  enemyPower: number,
): { tier: "favored" | "even" | "risky"; label: string } {
  if (enemyPower <= 0) return { tier: "favored", label: "無守軍" }
  const ratio = playerPower / enemyPower
  if (ratio >= 1.15) return { tier: "favored", label: "優勢" }
  if (ratio >= 0.85) return { tier: "even", label: "勢均" }
  return { tier: "risky", label: "險戰" }
}

export function createInitialWorldMapState(now = Date.now()): WorldMapState {
  const factions: Record<string, WorldFaction> = {}
  const fog: Record<string, boolean> = {}
  const tributeLastAt: Record<string, number> = {}
  for (const node of WORLD_NODES) {
    factions[node.id] = node.initialFaction
    fog[node.id] = node.initialFog
    if (node.initialFaction === "ally" && node.kind !== "capital") {
      tributeLastAt[node.id] = now
    }
  }
  return {
    version: 1,
    factions,
    fog,
    tributeLastAt,
    tributePausedUntil: {},
    orders: [],
    emergency: null,
    nextEmergencyAt: now + EMERGENCY_MIN_COOLDOWN_MS,
    lastSettledAt: now,
    seq: 0,
    recentCaptures: [],
  }
}

export function normalizeWorldMapState(raw: unknown, now = Date.now()): WorldMapState {
  const base = createInitialWorldMapState(now)
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base
  const row = raw as Partial<WorldMapState>

  if (row.factions && typeof row.factions === "object") {
    for (const node of WORLD_NODES) {
      const f = row.factions[node.id]
      if (f === "ally" || f === "enemy" || f === "neutral") {
        base.factions[node.id] = node.id === WORLD_CAPITAL_ID ? "ally" : f
      }
    }
  }
  if (row.fog && typeof row.fog === "object") {
    for (const node of WORLD_NODES) {
      if (typeof row.fog[node.id] === "boolean") {
        base.fog[node.id] = node.id === WORLD_CAPITAL_ID ? false : row.fog[node.id]!
      }
    }
  }
  if (row.tributeLastAt && typeof row.tributeLastAt === "object") {
    for (const [k, v] of Object.entries(row.tributeLastAt)) {
      if (typeof v === "number" && Number.isFinite(v) && v >= 0) base.tributeLastAt[k] = v
    }
  }
  if (row.tributePausedUntil && typeof row.tributePausedUntil === "object") {
    for (const [k, v] of Object.entries(row.tributePausedUntil)) {
      if (typeof v === "number" && Number.isFinite(v) && v > 0) base.tributePausedUntil[k] = v
    }
  }
  if (Array.isArray(row.orders)) {
    base.orders = row.orders
      .filter((o): o is WorldMarchOrder => Boolean(o && typeof o === "object" && typeof o.id === "string" && worldNodeById(o.nodeId)))
      .map((o) => ({
        ...o,
        busyReason: "world_march" as const,
        troops: cleanTroopMap(o.troops),
        departAt: nonNegInt(o.departAt, now),
        arriveAt: nonNegInt(o.arriveAt, now),
        routeNodeIds: Array.isArray(o.routeNodeIds) && o.routeNodeIds.length >= 2 ? o.routeNodeIds : [WORLD_CAPITAL_ID, o.nodeId],
      }))
  }
  if (row.emergency && typeof row.emergency === "object" && worldNodeById(row.emergency.nodeId)) {
    base.emergency = row.emergency
  }
  base.nextEmergencyAt = nonNegInt(row.nextEmergencyAt, now + EMERGENCY_MIN_COOLDOWN_MS)
  base.lastSettledAt = nonNegInt(row.lastSettledAt, now)
  base.seq = nonNegInt(row.seq, 0)
  base.recentCaptures = Array.isArray(row.recentCaptures)
    ? row.recentCaptures.filter((c) => c && typeof c.nodeId === "string" && typeof c.at === "number" && now - c.at < 2500)
    : []
  return base
}

export function loadWorldMapState(storage: StorageLike | null = browserStorage(), now = Date.now()): WorldMapState {
  if (!storage) return createInitialWorldMapState(now)
  try {
    const raw = storage.getItem(WORLD_MAP_KEY)
    if (!raw) return createInitialWorldMapState(now)
    return normalizeWorldMapState(JSON.parse(raw), now)
  } catch {
    return createInitialWorldMapState(now)
  }
}

export function saveWorldMapState(state: WorldMapState, storage: StorageLike | null = browserStorage()): void {
  if (!storage) return
  try {
    storage.setItem(WORLD_MAP_KEY, JSON.stringify(state))
  } catch {
    // 私隱模式靜默略過。
  }
}

export function loadWorldReports(storage: StorageLike | null = browserStorage()): WorldReport[] {
  if (!storage) return []
  try {
    const raw = storage.getItem(WORLD_REPORTS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as WorldReport[]) : []
  } catch {
    return []
  }
}

export function saveWorldReports(reports: readonly WorldReport[], storage: StorageLike | null = browserStorage()): void {
  if (!storage) return
  try {
    storage.setItem(WORLD_REPORTS_KEY, JSON.stringify(reports))
  } catch {
    // 私隱模式靜默略過。
  }
}

export function clearWorldMapStorage(storage: StorageLike | null = browserStorage()): void {
  if (!storage) return
  try {
    storage.removeItem(WORLD_MAP_KEY)
    storage.removeItem(WORLD_REPORTS_KEY)
  } catch {
    // 私隱模式靜默略過。
  }
}

/** 玩家已收服之列國名城／關隘數量（不含主城墨城與資源野地）。 */
export function countCapturedEnemyCities(state: WorldMapState): number {
  let count = 0
  for (const node of WORLD_NODES) {
    if (node.kind === "city" && state.factions[node.id] === "ally") count += 1
  }
  return count
}

/** 所有已收服據點（不含主城墨城）。 */
export function countCapturedNodes(state: WorldMapState): number {
  let count = 0
  for (const node of WORLD_NODES) {
    if (node.kind !== "capital" && state.factions[node.id] === "ally") count += 1
  }
  return count
}

/** 正在遠征／班師途中之武將 ID 集合。 */
export function busyWorldGeneralIds(state: WorldMapState): Set<string> {
  const out = new Set<string>()
  for (const order of state.orders) {
    if (order.status === "marching" || order.status === "returning") {
      out.add(order.generalId)
    }
  }
  return out
}

export function isGeneralBusyOnWorldMap(state: WorldMapState, generalId: string): boolean {
  return state.orders.some(
    (order) => (order.status === "marching" || order.status === "returning") && order.generalId === generalId,
  )
}

/** 當前在途總兵力（逐兵種合計）。 */
export function inFlightTroopsByUnit(state: WorldMapState): Record<string, number> {
  const out: Record<string, number> = {}
  for (const order of state.orders) {
    if (order.status !== "marching" && order.status !== "returning") continue
    for (const [unit, qty] of Object.entries(order.troops)) {
      const safe = nonNegInt(qty)
      if (safe > 0) out[unit] = (out[unit] ?? 0) + safe
    }
  }
  return out
}

export function inFlightTroopsTotal(state: WorldMapState): number {
  return totalTroopsCount(inFlightTroopsByUnit(state))
}

export interface DispatchParams {
  nodeId: string
  generalId: string
  troops: Readonly<Record<string, number>>
  marchFactor?: number
  now?: number
  kind?: WorldOrderKind
  prestige?: number
  progression?: ProgressionInput
}

export type DispatchFailReason =
  | "unknown-node"
  | "capital"
  | "unknown-general"
  | "general-busy"
  | "general-garrisoned"
  | "general-in-lineup"
  | "general-training"
  | "no-troops"
  | "not-enough-troops"

export function isSoleGeneralExempt(roster: RosterState): boolean {
  return roster.generals.length <= 1
}

/** 計算套用出戰陣勢後的山河卷行軍時間係數（鋒矢陣額外 -20%，下限 0.4）。 */
export function effectiveWorldMarchFactor(
  baseMarchFactor: number | undefined,
  formationPref?: RosterState["formationPref"],
): number {
  const base = Math.max(0.5, Math.min(1, baseMarchFactor ?? 1))
  const mul = formationEffectsOf(formationPref).worldMarchMul
  return Math.max(0.4, Math.min(1, base * mul))
}

export interface DispatchResult {
  ok: boolean
  reason?: DispatchFailReason
  worldState: WorldMapState
  roster: RosterState
  order?: WorldMarchOrder
}

function setGeneralBusy(roster: RosterState, generalId: string, busy: boolean): RosterState {
  const nextBusy = { ...(roster.busyReasons ?? {}) }
  if (busy) nextBusy[generalId] = "world_march"
  else delete nextBusy[generalId]
  return {
    ...roster,
    busyReasons: Object.keys(nextBusy).length > 0 ? nextBusy : undefined,
  }
}

export function dispatchWorldOrder(
  worldState: WorldMapState,
  roster: RosterState,
  params: DispatchParams,
): DispatchResult {
  const node = worldNodeById(params.nodeId)
  if (!node) return { ok: false, reason: "unknown-node", worldState, roster }
  if (node.kind === "capital") return { ok: false, reason: "capital", worldState, roster }

  const general = roster.generals.find((g) => g.id === params.generalId)
  if (!general) return { ok: false, reason: "unknown-general", worldState, roster }
  if (roster.northGateDefense?.garrisonGeneralId === general.id) {
    return { ok: false, reason: "general-garrisoned", worldState, roster }
  }
  if (roster.training?.[general.id]) {
    return { ok: false, reason: "general-training", worldState, roster }
  }
  if (isGeneralBusyOnWorldMap(worldState, general.id) || roster.busyReasons?.[general.id] === "world_march") {
    return { ok: false, reason: "general-busy", worldState, roster }
  }
  // 嚴格互斥：多將狀態下禁止與主城 4 格出征陣容重疊；獨將（僅 1 名武將）觸發防鎖死豁免，可隨時鳴金召回。
  if (
    !isSoleGeneralExempt(roster) &&
    isGeneralInExpeditionSlots(roster, general.id, params.prestige ?? 0, params.progression)
  ) {
    return { ok: false, reason: "general-in-lineup", worldState, roster }
  }

  const troops = cleanTroopMap(params.troops)
  if (totalTroopsCount(troops) <= 0) {
    return { ok: false, reason: "no-troops", worldState, roster }
  }

  for (const [unit, qty] of Object.entries(troops)) {
    const stock = nonNegInt(roster.troops[unit])
    if (qty > stock) {
      return { ok: false, reason: "not-enough-troops", worldState, roster }
    }
  }

  const now = params.now ?? Date.now()
  const factor = effectiveWorldMarchFactor(params.marchFactor, roster.formationPref)
  const travelSeconds = Math.max(15, Math.round(node.marchSeconds * factor))
  const isEmergencyTarget = worldState.emergency?.nodeId === node.id
  const kind: WorldOrderKind =
    params.kind ??
    (isEmergencyTarget ? "emergency" : node.kind === "resource" && worldState.factions[node.id] === "ally" ? "gather" : "expedition")

  const nextRoster = cloneRoster(roster)
  for (const [unit, qty] of Object.entries(troops)) {
    nextRoster.troops[unit] = nonNegInt(nextRoster.troops[unit]) - qty
  }
  const busyRoster = setGeneralBusy(nextRoster, general.id, true)

  const seq = worldState.seq + 1
  const order: WorldMarchOrder = {
    id: `wm_${now}_${seq}`,
    nodeId: node.id,
    originNodeId: WORLD_CAPITAL_ID,
    kind,
    emergencyId: isEmergencyTarget ? worldState.emergency?.id : undefined,
    generalId: general.id,
    generalName: general.name,
    busyReason: "world_march",
    troops,
    departAt: now,
    arriveAt: now + travelSeconds * 1000,
    status: "marching",
    routeNodeIds: shortestNodePath(WORLD_CAPITAL_ID, node.id),
  }

  const nextWorld: WorldMapState = {
    ...worldState,
    seq,
    orders: [...worldState.orders, order],
  }
  return { ok: true, worldState: nextWorld, roster: busyRoster, order }
}

/** 鳴金召回：全額退兵退將，立即釋放 `busyReason: 'world_march'`。 */
export function recallWorldOrder(
  worldState: WorldMapState,
  roster: RosterState,
  orderId: string,
): { ok: boolean; worldState: WorldMapState; roster: RosterState; refunded: number } {
  const target = worldState.orders.find((o) => o.id === orderId)
  if (!target || (target.status !== "marching" && target.status !== "returning")) {
    return { ok: false, worldState, roster, refunded: 0 }
  }
  const nextRoster = cloneRoster(roster)
  let refunded = 0
  for (const [unit, qty] of Object.entries(target.troops)) {
    const safe = nonNegInt(qty)
    if (safe > 0) {
      nextRoster.troops[unit] = nonNegInt(nextRoster.troops[unit]) + safe
      refunded += safe
    }
  }
  const freedRoster = setGeneralBusy(nextRoster, target.generalId, false)
  const nextWorld: WorldMapState = {
    ...worldState,
    orders: worldState.orders.filter((o) => o.id !== orderId),
  }
  return { ok: true, worldState: nextWorld, roster: freedRoster, refunded }
}

/** 令行軍中隊伍轉為返程（渲染墨綠／古金反向箭頭，抵達後全額退兵退將）。 */
export function turnOrderToReturn(
  worldState: WorldMapState,
  orderId: string,
  now = Date.now(),
): { ok: boolean; worldState: WorldMapState } {
  const target = worldState.orders.find((o) => o.id === orderId)
  if (!target || target.status !== "marching") return { ok: false, worldState }
  const elapsed = Math.max(5_000, now - target.departAt)
  const nextOrders = worldState.orders.map((order) => {
    if (order.id !== orderId) return order
    return {
      ...order,
      status: "returning" as const,
      departAt: now,
      arriveAt: now + elapsed,
      routeNodeIds: [...order.routeNodeIds].reverse(),
    }
  })
  return { ok: true, worldState: { ...worldState, orders: nextOrders } }
}

function buildTroopLossRows(sentBag: Readonly<Record<string, number>>, lossRatio: number): WorldTroopLossRow[] {
  const ratio = Math.max(0, Math.min(0.9, lossRatio))
  const rows: WorldTroopLossRow[] = []
  for (const unit of WORLD_TROOP_ORDER) {
    const sent = nonNegInt(sentBag[unit])
    if (sent <= 0) continue
    const lost = Math.min(sent, Math.floor(sent * ratio))
    rows.push({ unit, sent, remaining: sent - lost, lost })
  }
  return rows
}

function formatLootSummary(loot: Readonly<Record<string, number>>): string {
  const parts: string[] = []
  for (const [k, v] of Object.entries(loot)) {
    const qty = nonNegInt(v)
    if (qty > 0) parts.push(`${WORLD_RESOURCE_LABELS[k] ?? k} ${qty}`)
  }
  return parts.length > 0 ? parts.join("、") : "無額外戰利品"
}

const EMERGENCY_TEMPLATES: ReadonlyArray<{
  kind: WorldEmergencyKind
  title: string
  desc: string
  mult: number
  reward: Record<string, number>
}> = [
  {
    kind: "counterattack",
    title: "列國反撲",
    desc: "殘敵糾集諸部叩城，若逾時未馳援，該處進貢將暫停六時辰。",
    mult: 0.72,
    reward: { coins: 1800, iron: 500, shards: 10, prestige: 55 },
  },
  {
    kind: "bandit_raid",
    title: "流寇劫掠輜重",
    desc: "關道有悍匪截殺糧隊，急需發兵清剿以保商途暢通。",
    mult: 0.58,
    reward: { food: 1200, coins: 1200, shards: 6, prestige: 40 },
  },
  {
    kind: "pass_relief",
    title: "關隘求援",
    desc: "烽火連舉，戍卒告急，請速遣偏師馳赴增援。",
    mult: 0.78,
    reward: { coins: 2100, stone: 600, shards: 12, prestige: 65 },
  },
  {
    kind: "ambush",
    title: "伏兵攔截",
    desc: "斥候回報谷口有伏兵窺伺，破之可獲豐厚軍資。",
    mult: 0.65,
    reward: { iron: 650, coins: 1500, shards: 8, prestige: 48 },
  },
]

function maybeUpdateEmergency(state: WorldMapState, govLevel: number, now: number): WorldMapState {
  let next = state
  // 逾期結算：暫停該據點進貢 6 小時（不刪城）。
  if (next.emergency && now >= next.emergency.expiresAt) {
    const expired = next.emergency
    const cool =
      EMERGENCY_MIN_COOLDOWN_MS +
      Math.floor(seedRoll(`${expired.id}_${now}`) * (EMERGENCY_MAX_COOLDOWN_MS - EMERGENCY_MIN_COOLDOWN_MS))
    next = {
      ...next,
      emergency: null,
      tributePausedUntil: {
        ...next.tributePausedUntil,
        [expired.nodeId]: now + TRIBUTE_PAUSE_MS,
      },
      nextEmergencyAt: now + cool,
    }
  }

  // 解鎖條件：攻佔 ≥3 座敵城且官府 ≥ Lv.5
  const captured = countCapturedEnemyCities(next)
  if (!next.emergency && captured >= EMERGENCY_MIN_CITIES && govLevel >= EMERGENCY_MIN_GOV_LEVEL && now >= next.nextEmergencyAt) {
    const allyNodes = WORLD_NODES.filter((n) => n.kind !== "capital" && next.factions[n.id] === "ally")
    if (allyNodes.length > 0) {
      const idx = Math.floor(seedRoll(`em_node_${now}_${next.seq}`) * allyNodes.length) % allyNodes.length
      const targetNode = allyNodes[idx]!
      const tIdx = Math.floor(seedRoll(`em_tpl_${now}_${targetNode.id}`) * EMERGENCY_TEMPLATES.length) % EMERGENCY_TEMPLATES.length
      const tpl = EMERGENCY_TEMPLATES[tIdx]!
      const ev: WorldEmergencyEvent = {
        id: `em_${now}_${next.seq + 1}`,
        nodeId: targetNode.id,
        kind: tpl.kind,
        title: `${targetNode.name}·${tpl.title}`,
        desc: tpl.desc,
        enemyPower: Math.max(900, Math.round(targetNode.enemyPower * tpl.mult)),
        createdAt: now,
        expiresAt: now + EMERGENCY_DURATION_MS,
        reward: { ...tpl.reward },
      }
      next = {
        ...next,
        seq: next.seq + 1,
        emergency: ev,
      }
    }
  }
  return next
}

function buildReportForOrder(
  order: WorldMarchOrder,
  node: WorldNodeDef,
  world: WorldMapState,
  roster: RosterState,
  config: GeneralConfig,
  now: number,
): { report: WorldReport; remainingTroops: Record<string, number>; captured: boolean; emergencyCleared: boolean } {
  const general = roster.generals.find((g) => g.id === order.generalId)
  const playerPower = calcArmyPower(general, order.troops, config)
  const roll = seedRoll(`${order.id}_${node.id}_${order.departAt}`)

  if (order.kind === "gather") {
    const scale = 1.5 + Math.min(2.0, totalTroopsCount(order.troops) / 300)
    const loot: Record<string, number> = {}
    for (const [k, v] of Object.entries(node.tributePerHour)) {
      if (typeof v === "number" && v > 0) loot[k] = Math.round(v * scale)
    }
    if (Object.keys(loot).length === 0) loot.coins = 300
    const troopRows = buildTroopLossRows(order.troops, 0)
    const remainingTroops: Record<string, number> = {}
    for (const row of troopRows) remainingTroops[row.unit] = row.remaining
    return {
      report: {
        id: `wr_${now}_${order.id}`,
        orderId: order.id,
        nodeId: node.id,
        nodeName: node.name,
        category: "gather",
        seal: "豐收",
        generalId: order.generalId,
        generalName: order.generalName,
        settledAt: now,
        claimed: false,
        troopRows,
        loot,
        summaryLines: [
          `${order.generalName}率輜重隊抵臨${node.name}，沿途斥候肅清流散遊寇。`,
          `營中士卒依序採辦裝載，所得物資皆已封緘登記。`,
          `此役全軍無損，滿載而歸，總計獲${formatLootSummary(loot)}。`,
        ],
        rounds: [
          `第 1 回合：抵近${node.name}，立營警戒，斥候報四野無伏兵。`,
          `第 2 回合：開採收集軍資，清點帳目無誤。`,
          `第 3 回合：整隊班師，兵馬悉數返抵墨城。`,
        ],
        captured: false,
        isEmergency: false,
        canExceedCap: true,
      },
      remainingTroops,
      captured: false,
      emergencyCleared: false,
    }
  }

  const isEmergency = Boolean(order.kind === "emergency" && world.emergency && world.emergency.nodeId === node.id)
  const targetPower = isEmergency
    ? world.emergency!.enemyPower
    : world.factions[node.id] === "ally"
      ? Math.max(400, Math.round(node.enemyPower * 0.45))
      : node.enemyPower

  const effectivePlayer = playerPower * (0.94 + roll * 0.14)
  const victory = targetPower <= 0 || effectivePlayer >= targetPower
  const ratio = targetPower <= 0 ? 3 : effectivePlayer / targetPower

  let lossRatio = 0.05
  let seal: WorldSealLabel = "大捷"
  let category: WorldReportCategory = "victory"

  if (victory) {
    if (ratio >= 1.35) {
      seal = "大捷"
      lossRatio = 0.03 + roll * 0.06
    } else {
      seal = "險勝"
      lossRatio = 0.14 + roll * 0.14
    }
  } else {
    category = "defeat"
    seal = "敗績"
    lossRatio = Math.min(0.62, 0.34 + (1 - Math.max(0.2, ratio)) * 0.35)
  }

  const troopRows = buildTroopLossRows(order.troops, lossRatio)
  const remainingTroops: Record<string, number> = {}
  for (const row of troopRows) remainingTroops[row.unit] = row.remaining

  const alreadyAlly = world.factions[node.id] === "ally"
  const captured = victory && !alreadyAlly
  const emergencyCleared = victory && isEmergency

  const loot: Record<string, number> = {}
  if (victory) {
    if (emergencyCleared && world.emergency) {
      for (const [k, v] of Object.entries(world.emergency.reward)) loot[k] = nonNegInt(v)
    } else if (captured) {
      for (const [k, v] of Object.entries(node.firstClearReward)) loot[k] = nonNegInt(v)
    } else {
      for (const [k, v] of Object.entries(node.tributePerHour)) {
        if (typeof v === "number" && v > 0) loot[k] = Math.round(v * 1.4)
      }
      loot.coins = (loot.coins ?? 0) + 280
    }
  }

  const totalSent = troopRows.reduce((s, r) => s + r.sent, 0)
  const totalLost = troopRows.reduce((s, r) => s + r.lost, 0)
  const leadUnitLabel = WORLD_UNIT_LABELS[troopRows[0]?.unit ?? "blade"] ?? "精兵"

  const summaryLines: string[] = victory
    ? [
        `${order.generalName}奉命揮師${node.name}，陣前以${leadUnitLabel}為前驅，氣勢如虹。`,
        seal === "大捷"
          ? `兩軍甫接，敵陣即亂，我軍乘勝掩殺，城上敵旗瞬息委地。`
          : `敵軍憑壘頑抗，雙方鏖戰數合，我軍奮勇突陣方克全功。`,
        captured
          ? `${node.name}已改懸墨門大旗，四鄰古道雲霧盡散，歲貢由此入庫。`
          : emergencyCleared
            ? `急報烽火已熄，${node.name}進貢照常，另獲平亂嘉獎。`
            : `${node.name}防務再固，殘餘軍資已悉數封存。`,
        `此役出兵 ${totalSent} 名，折損 ${totalLost} 名，繳獲${formatLootSummary(loot)}。`,
      ]
    : [
        `${order.generalName}督師抵臨${node.name}，敵方憑險拒守，箭雨蔽日。`,
        `我軍數番強攻未竟全功，恐損耗過甚，遂鳴金收隊。`,
        `是役出兵 ${totalSent} 名，損折 ${totalLost} 名，餘卒 ${totalSent - totalLost} 名已退返墨城整補。`,
        `宜於校場增調精銳或攜克制兵種，再圖進取。`,
      ]

  const rounds: string[] = [
    `第 1 回合：${order.generalName}列陣於${node.name}外郭，戰鼓三通，前鋒推進。`,
    `第 2 回合：我軍${leadUnitLabel}與守軍正面交鋒（軍勢評比 ${Math.round(playerPower)} 對 ${Math.round(targetPower)}）。`,
    victory
      ? `第 3 回合：側翼包抄得手，守軍潰退，${order.generalName}入據要衝。`
      : `第 3 回合：敵軍堅壁反撲，我軍陣勢漸亂，護衛隊斷後撤離。`,
    victory
      ? `第 4 回合：清點戰果與傷亡，封緘捷報星夜馳傳墨城。`
      : `第 4 回合：殘部收攏返城，待修整後捲土重來。`,
  ]

  return {
    report: {
      id: `wr_${now}_${order.id}`,
      orderId: order.id,
      nodeId: node.id,
      nodeName: node.name,
      category,
      seal,
      generalId: order.generalId,
      generalName: order.generalName,
      settledAt: now,
      claimed: false,
      troopRows,
      loot,
      summaryLines,
      rounds,
      captured,
      isEmergency,
      canExceedCap: captured || emergencyCleared,
    },
    remainingTroops,
    captured,
    emergencyCleared,
  }
}

export interface SettleWorldResult {
  worldState: WorldMapState
  reports: WorldReport[]
  roster: RosterState
  settledCount: number
  capturedNodeIds: string[]
}

/**
 * 牆鐘離線結算：自動結算所有 `now >= arriveAt` 的遠征／返程佇列、
 * 釋放武將、歸還殘存兵力、翻旗開霧、產出戰報並刷新／逾時結算突發軍情。
 */
export function settleWorldOrders(
  worldState: WorldMapState,
  reports: readonly WorldReport[],
  roster: RosterState,
  config: GeneralConfig,
  now = Date.now(),
  govLevel = 1,
): SettleWorldResult {
  let nextRoster = cloneRoster(roster)
  const nextOrders: WorldMarchOrder[] = []
  const newReports: WorldReport[] = []
  const capturedNodeIds: string[] = []
  let nextFactions = { ...worldState.factions }
  let nextFog = { ...worldState.fog }
  let nextTributeLast = { ...worldState.tributeLastAt }
  let nextPaused = { ...worldState.tributePausedUntil }
  let nextEmergency = worldState.emergency
  let nextEmergencyAt = worldState.nextEmergencyAt
  let nextRecentCaptures = worldState.recentCaptures.filter((c) => now - c.at < 2500)
  let settledCount = 0

  for (const order of worldState.orders) {
    if ((order.status !== "marching" && order.status !== "returning") || now < order.arriveAt) {
      nextOrders.push(order)
      continue
    }
    settledCount += 1
    if (order.status === "returning") {
      for (const [unit, qty] of Object.entries(order.troops)) {
        const safe = nonNegInt(qty)
        if (safe > 0) nextRoster.troops[unit] = nonNegInt(nextRoster.troops[unit]) + safe
      }
      nextRoster = setGeneralBusy(nextRoster, order.generalId, false)
      continue
    }

    const node = worldNodeById(order.nodeId)
    if (!node) {
      for (const [unit, qty] of Object.entries(order.troops)) {
        const safe = nonNegInt(qty)
        if (safe > 0) nextRoster.troops[unit] = nonNegInt(nextRoster.troops[unit]) + safe
      }
      nextRoster = setGeneralBusy(nextRoster, order.generalId, false)
      continue
    }

    const { report, remainingTroops, captured, emergencyCleared } = buildReportForOrder(
      order,
      node,
      { ...worldState, factions: nextFactions, fog: nextFog, emergency: nextEmergency },
      nextRoster,
      config,
      now,
    )

    for (const [unit, qty] of Object.entries(remainingTroops)) {
      const safe = nonNegInt(qty)
      if (safe > 0) nextRoster.troops[unit] = nonNegInt(nextRoster.troops[unit]) + safe
    }
    nextRoster = setGeneralBusy(nextRoster, order.generalId, false)

    if (captured) {
      nextFactions = { ...nextFactions, [node.id]: "ally" }
      nextFog = { ...nextFog, [node.id]: false }
      for (const neighborId of node.neighbors) nextFog[neighborId] = false
      nextTributeLast = { ...nextTributeLast, [node.id]: now }
      capturedNodeIds.push(node.id)
      nextRecentCaptures = [...nextRecentCaptures, { nodeId: node.id, at: now }]
    }

    if (emergencyCleared && nextEmergency) {
      const nextCool =
        EMERGENCY_MIN_COOLDOWN_MS +
        Math.floor(seedRoll(`cleared_${nextEmergency.id}_${now}`) * (EMERGENCY_MAX_COOLDOWN_MS - EMERGENCY_MIN_COOLDOWN_MS))
      if (nextPaused[nextEmergency.nodeId]) {
        nextPaused = { ...nextPaused }
        delete nextPaused[nextEmergency.nodeId]
      }
      nextEmergency = null
      nextEmergencyAt = now + nextCool
    }

    newReports.push(report)
    nextOrders.push({
      ...order,
      status: "settled",
      reportId: report.id,
      outcome: report.category,
    })
  }

  let nextWorld: WorldMapState = {
    ...worldState,
    factions: nextFactions,
    fog: nextFog,
    tributeLastAt: nextTributeLast,
    tributePausedUntil: nextPaused,
    orders: nextOrders,
    emergency: nextEmergency,
    nextEmergencyAt,
    recentCaptures: nextRecentCaptures,
    lastSettledAt: now,
  }
  nextWorld = maybeUpdateEmergency(nextWorld, govLevel, now)

  const mergedReports = newReports.length > 0 ? [...newReports, ...reports].slice(0, 120) : [...reports]
  return {
    worldState: nextWorld,
    reports: mergedReports,
    roster: nextRoster,
    settledCount,
    capturedNodeIds,
  }
}

export function pendingWorldTribute(worldState: WorldMapState, now = Date.now()): Record<string, number> {
  const out: Record<string, number> = {}
  for (const node of WORLD_NODES) {
    if (node.kind === "capital" || worldState.factions[node.id] !== "ally") continue
    const pausedUntil = worldState.tributePausedUntil[node.id] ?? 0
    if (pausedUntil > now) continue
    const lastAt = worldState.tributeLastAt[node.id] ?? now
    const hours = Math.min(MAX_TRIBUTE_HOURS, Math.max(0, (now - lastAt) / 3_600_000))
    if (hours <= 0) continue
    for (const [key, perHour] of Object.entries(node.tributePerHour)) {
      if (typeof perHour !== "number" || perHour <= 0) continue
      const amt = Math.floor(perHour * hours)
      if (amt > 0) out[key] = (out[key] ?? 0) + amt
    }
  }
  return out
}

export function collectWorldTribute(
  worldState: WorldMapState,
  now = Date.now(),
): { worldState: WorldMapState; granted: Record<string, number> } {
  const granted = pendingWorldTribute(worldState, now)
  const nextLast = { ...worldState.tributeLastAt }
  for (const node of WORLD_NODES) {
    if (node.kind === "capital" || worldState.factions[node.id] !== "ally") continue
    const pausedUntil = worldState.tributePausedUntil[node.id] ?? 0
    if (pausedUntil > now) continue
    nextLast[node.id] = now
  }
  return {
    worldState: { ...worldState, tributeLastAt: nextLast },
    granted,
  }
}

export function claimWorldReport(
  reports: readonly WorldReport[],
  reportId: string,
  now = Date.now(),
): { reports: WorldReport[]; granted: Record<string, number>; claimed: boolean } {
  let claimed = false
  const granted: Record<string, number> = {}
  const next = reports.map((report) => {
    if (report.id !== reportId || report.claimed) return report
    claimed = true
    for (const [k, v] of Object.entries(report.loot)) {
      const safe = nonNegInt(v)
      if (safe > 0) granted[k] = (granted[k] ?? 0) + safe
    }
    return { ...report, claimed: true, claimedAt: now }
  })
  return { reports: next, granted, claimed }
}

export function claimAllWorldReports(
  reports: readonly WorldReport[],
  now = Date.now(),
): { reports: WorldReport[]; granted: Record<string, number>; claimedCount: number } {
  let claimedCount = 0
  const granted: Record<string, number> = {}
  const next = reports.map((report) => {
    if (report.claimed) return report
    const hasLoot = Object.values(report.loot).some((v) => nonNegInt(v) > 0)
    if (!hasLoot) return { ...report, claimed: true, claimedAt: now }
    claimedCount += 1
    for (const [k, v] of Object.entries(report.loot)) {
      const safe = nonNegInt(v)
      if (safe > 0) granted[k] = (granted[k] ?? 0) + safe
    }
    return { ...report, claimed: true, claimedAt: now }
  })
  return { reports: next, granted, claimedCount }
}

export function unreadWorldReportCount(reports: readonly WorldReport[]): number {
  return reports.filter((report) => !report.claimed && Object.values(report.loot).some((v) => nonNegInt(v) > 0)).length
}

/** 開發除錯（`?dev=1`）專用：將全部在途遠征隊伍推進至抵達時間並立即結算。 */
export function instantCompleteWorldOrders(
  worldState: WorldMapState,
  reports: readonly WorldReport[],
  roster: RosterState,
  config: GeneralConfig,
  now = Date.now(),
  govLevel = 1,
): SettleWorldResult {
  const fastForwarded: WorldMapState = {
    ...worldState,
    orders: worldState.orders.map((order) =>
      order.status === "marching" || order.status === "returning"
        ? { ...order, arriveAt: Math.min(order.arriveAt, now) }
        : order,
    ),
  }
  return settleWorldOrders(fastForwarded, reports, roster, config, now, govLevel)
}

export function formatCountdownMMSS(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (h > 0) return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
}
