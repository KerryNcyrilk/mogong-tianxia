/**
 * WP-63A 出征補兵核心：把「兵營庫存」按出征陣容缺口撥入麾下，全程兵力守恆。
 *
 * 兩處 UI（戰後結算「補滿再戰／補滿挑戰下一關」、選關「全軍補滿」）共用同一支實作，
 * 口徑與點兵校場 `fillGeneral` 一致：
 *   ① 以統帥上限 `commandCapByUnit` 為每兵種上限；
 *   ② 只由 `roster.troops`（徵兵營可用庫存）撥兵，絕不無中生有、亦不超編；
 *   ③ 庫存不足即「盡補」，缺口按兵種逐項回報，交由 UI 列成繁體缺口清單。
 *
 * 與 `fillGeneral` 的分工：`fillGeneral` 是校場「一鍵補滿」（會順手開新兵種格）；
 * 本檔只按「出征陣容既有（將 × 兵種）缺口」補，唔會擅自膨脹陣容。
 */
import { commandCapByUnit, stats2009 } from "../config/generals2009.ts"
import { unitUnlockInfo, type ProgressionInput } from "../config/progression.ts"
import { EMPTY_SLOT } from "./engine.ts"
import type { GeneralConfig, RosterState } from "./types.ts"

/** 一筆出征陣容缺口單：某將領某兵種。 */
export interface LineupOrder {
  generalId: string
  unit: string
}

/** 逐兵種讀數（當前／上限／缺口）。 */
export interface ForceUnitReadout {
  unit: string
  name: string
  current: number
  cap: number
  missing: number
}

/** 陣容兵力讀數：current/full 即「陣容兵力百分比」的分子分母。 */
export interface ForceReadout {
  current: number
  full: number
  pct: number
  missing: number
  units: ForceUnitReadout[]
}

/** 缺口一條：`刀兵尚缺 120`。 */
export interface RefillDeficit {
  unit: string
  name: string
  missing: number
}

export interface RefillResult {
  state: RosterState
  /** 實際撥出兵力（＝兵營扣減量＝麾下增補量）。 */
  added: number
  byUnit: Record<string, number>
  deficits: RefillDeficit[]
  complete: boolean
  before: ForceReadout
  after: ForceReadout
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function unitNameOf(config: GeneralConfig, unit: string): string {
  return config.troops.find((row) => row.id === unit)?.name ?? unit
}

/** 出征陣容（將 × 兵種）——取目前編隊格內的實編，去重後保持上陣次序。 */
export function lineupOrdersOf(state: RosterState): LineupOrder[] {
  const orders: LineupOrder[] = []
  const seen = new Set<string>()
  for (const slot of state.formation ?? []) {
    if (!slot?.generalId || !slot.unit) continue
    const key = `${slot.generalId}|${slot.unit}`
    if (seen.has(key)) continue
    seen.add(key)
    orders.push({ generalId: slot.generalId, unit: slot.unit })
  }
  return orders
}

function capOfGeneral(
  state: RosterState,
  config: GeneralConfig,
  generalId: string,
  unit: string,
  drillLevel?: number,
): number {
  const record = state.generals.find((item) => item.id === generalId)
  if (!record) return 0
  const caps = commandCapByUnit(stats2009(record, config).cmd, 1, drillLevel)
  return Math.max(0, Math.floor(caps[unit] ?? 0))
}

function countOf(state: RosterState, order: LineupOrder): number {
  let total = 0
  for (const slot of state.formation ?? []) {
    if (slot?.generalId !== order.generalId || slot.unit !== order.unit) continue
    total += Math.max(0, Math.floor(slot.count ?? 0))
  }
  return total
}

/**
 * 陣容兵力讀數：以出征陣容逐（將 × 兵種）對統帥上限取數。
 * full 為 0（未編隊）時視為 100%，唔會出現除以零。
 */
export function forceReadoutOf(
  state: RosterState,
  config: GeneralConfig,
  orders: readonly LineupOrder[],
  drillLevel?: number,
): ForceReadout {
  const merged = new Map<string, ForceUnitReadout>()
  let current = 0
  let full = 0
  for (const order of orders) {
    const cap = capOfGeneral(state, config, order.generalId, order.unit, drillLevel)
    const have = Math.min(cap, countOf(state, order))
    current += have
    full += cap
    const row = merged.get(order.unit) ?? {
      unit: order.unit,
      name: unitNameOf(config, order.unit),
      current: 0,
      cap: 0,
      missing: 0,
    }
    row.current += have
    row.cap += cap
    row.missing = Math.max(0, row.cap - row.current)
    merged.set(order.unit, row)
  }
  const units = [...merged.values()]
  const missing = units.reduce((sum, row) => sum + row.missing, 0)
  const pct = full > 0 ? Math.max(0, Math.min(100, Math.round((current / full) * 100))) : 100
  return { current, full, pct, missing, units }
}

/** 缺口清單（按兵種合併，只留尚缺 > 0 者）。 */
export function deficitsOf(readout: ForceReadout): RefillDeficit[] {
  return readout.units
    .filter((row) => row.missing > 0)
    .map((row) => ({ unit: row.unit, name: row.name, missing: row.missing }))
}

/** `刀兵尚缺 120、弓兵尚缺 60`——UI 與測試共用的中文缺口句。 */
export function deficitsText(deficits: readonly RefillDeficit[]): string {
  return deficits.map((row) => `${row.name}尚缺 ${row.missing}`).join("、")
}

/**
 * 補滿後是否准開戰：只認「陣中確有兵」（WP-51 0 兵禁戰不變量）。
 * 庫存不足只盡補亦屬准戰——玩家手上仍有殘兵，唔應被鎖；缺口交由 UI 另行提示。
 */
export function canLaunchAfterRefill(result: RefillResult): boolean {
  return result.after.current > 0
}

/**
 * 按出征陣容補滿：逐（將 × 兵種）由徵兵營庫存撥兵到統帥上限。
 * 軍餉／資源一概不扣（兵早已在庫），只搬兵；庫存不足即盡補。
 */
export function refillLineup(
  state: RosterState,
  config: GeneralConfig,
  orders: readonly LineupOrder[],
  progression?: ProgressionInput,
  drillLevel?: number,
): RefillResult {
  const before = forceReadoutOf(state, config, orders, drillLevel)
  const next = clone(state)
  const byUnit: Record<string, number> = {}
  let added = 0

  for (const order of orders) {
    const record = next.generals.find((item) => item.id === order.generalId)
    if (!record) continue
    // 北門駐防、山河卷遠征或亭院修煉中的武將不屬出征陣容，唔可以抽兵。
    if (next.northGateDefense?.garrisonGeneralId === order.generalId) continue
    if (next.busyReasons?.[order.generalId] === "world_march") continue
    if (next.training?.[order.generalId]) continue
    if (progression && !unitUnlockInfo(order.unit, progression).unlocked) continue
    const cap = capOfGeneral(next, config, order.generalId, order.unit, drillLevel)
    if (cap <= 0) continue
    const have = countOf(next, order)
    const missing = cap - have
    if (missing <= 0) continue
    const stock = Math.max(0, Math.floor(next.troops?.[order.unit] ?? 0))
    if (stock <= 0) continue
    const take = Math.min(missing, stock)
    if (take <= 0) continue

    const slots = (next.formation ?? []).filter(
      (slot) => slot?.generalId === order.generalId && slot.unit === order.unit,
    )
    if (slots.length > 0) {
      slots[0].count = Math.max(0, Math.floor(slots[0].count)) + take
    } else {
      // 全滅後編隊格已被清空：兵力足以成隊才補開一格，避免寫出 0 人空格。
      if (take < config.formation.minCount) continue
      const cell = { generalId: order.generalId, unit: order.unit, count: take }
      const free = (next.formation ?? []).findIndex((slot) => !slot?.generalId && !slot.unit)
      if (free >= 0) next.formation[free] = cell
      else next.formation.push({ ...EMPTY_SLOT, ...cell })
    }
    next.troops = { ...(next.troops ?? {}), [order.unit]: stock - take }
    added += take
    byUnit[order.unit] = (byUnit[order.unit] ?? 0) + take
  }

  const after = forceReadoutOf(next, config, orders, drillLevel)
  const deficits = deficitsOf(after)
  return {
    state: next,
    added,
    byUnit,
    deficits,
    complete: deficits.length === 0,
    before,
    after,
  }
}
