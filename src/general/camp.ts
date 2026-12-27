/**
 * WP-20b 酒館／點兵校場行為層：精神力、設宴、解僱、僱用上限、掛機修煉、統帥調兵、12×8 站位。
 *
 * 全部以不可變更新（clone → 改 → 回傳新 state），同 engine 既有函式風格一致。
 */
import type { FormationSlot, GeneralConfig, GeneralRecord, RosterState } from "./types.ts"
import { commandCapByUnit, hireCapByRank, spiritMax2009, stats2009, skillsFor, tavernOdds, type GeneralTier } from "../config/generals2009.ts"
import { EMPTY_SLOT, expToNext } from "./engine.ts"
import { pavilionExpBonus } from "../config/scenic.ts"
import { GENERAL_SLOT_CAP, generalSlotCap, generalSlotCapByTavern } from "../config/generalSlots.ts"
import { unitUnlockInfo, type ProgressionInput } from "../config/progression.ts"
import { orderedTroops } from "../config/troopOrder.ts"

export const FEAST_COIN = 300
export const TRAIN_EXP_PER_HOUR = 12
export const TRAIN_MIN_MINUTES = 60
export const DRILL_LEVEL_REQUIRED = 20
export const TAVERN_LEVEL_REQUIRED = 15

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function recordOf(state: RosterState, id: string): GeneralRecord | null {
  return state.generals.find((item) => item.id === id) ?? null
}

/** 精神力上限＝60 + 精神 ×3 + 等級 ×2；下限 120（公式住 generals2009，camp 只做包裝）。 */
export function spiritMax(record: GeneralRecord, config: GeneralConfig): number {
  const six = stats2009(record, config)
  return spiritMax2009(six.spi, six.level)
}

export function spiritOf(state: RosterState, record: GeneralRecord, config: GeneralConfig): number {
  const raw = state.spirit?.[record.id]
  const max = spiritMax(record, config)
  if (raw === undefined || raw === null) return max
  return Math.max(0, Math.min(max, Math.round(raw)))
}

function withSpirit(state: RosterState, id: string, value: number): RosterState {
  const next = clone(state)
  next.spirit = { ...(next.spirit ?? {}), [id]: Math.max(0, Math.round(value)) }
  return next
}

/** 設宴：花刀幣回滿精神力（酒館專職）。 */
export function feast(
  state: RosterState,
  id: string,
  config: GeneralConfig,
  wallet: { coin: number; jade: number },
): { state: RosterState; ok: boolean; reason?: string; cost?: { coin: number; jade: number }; filled?: number } {
  const record = recordOf(state, id)
  if (!record) return { state, ok: false, reason: "unknown-general" }
  const max = spiritMax(record, config)
  const current = spiritOf(state, record, config)
  if (current >= max) return { state, ok: false, reason: "spirit-full" }
  if (wallet.coin < FEAST_COIN) return { state, ok: false, reason: "not-enough-coin" }
  return { state: withSpirit(state, id, max), ok: true, cost: { coin: FEAST_COIN, jade: 0 }, filled: max - current }
}

/** 解僱：至少留一人；在陣者先回兵回池、清站位、清修煉。 */
export function dismiss(state: RosterState, id: string, config: GeneralConfig): { state: RosterState; ok: boolean; reason?: string } {
  const record = recordOf(state, id)
  if (!record) return { state, ok: false, reason: "unknown-general" }
  if (state.generals.length <= 1) return { state, ok: false, reason: "last-general" }
  if (state.busyReasons?.[id] === "world_march") return { state, ok: false, reason: "world-march" }
  if (state.training?.[id]) return { state, ok: false, reason: "in-training" }
  const next = clone(state)
  for (const slot of next.formation) {
    if (slot.generalId !== id) continue
    if (slot.unit) next.troops[slot.unit] = (next.troops[slot.unit] ?? 0) + slot.count
    slot.generalId = null
    slot.unit = null
    slot.count = 0
  }
  next.generals = next.generals.filter((item) => item.id !== id)
  if (next.activeId === id) next.activeId = next.generals[0]?.id ?? null
  if (next.grid) next.grid = next.grid.map((cell) => (cell === id ? null : cell))
  if (next.spirit) delete next.spirit[id]
  if (next.training) delete next.training[id]
  if (next.trainPlan) delete next.trainPlan[id]
  if (next.northGateDefense?.garrisonGeneralId === id) {
    for (const [unit, qty] of Object.entries(next.northGateDefense.garrisonTroops ?? {})) {
      const safe = Math.max(0, Math.floor(qty))
      if (safe > 0) next.troops[unit] = (next.troops[unit] ?? 0) + safe
    }
    next.northGateDefense = {
      ...next.northGateDefense,
      garrisonGeneralId: null,
      garrisonTroops: {},
    }
  }
  void config
  return { state: next, ok: true }
}

/**
 * 僱用上限：現有武將數 vs 爵位上限 ∩ 開將上限。
 *
 * WP-63B：傳入 `tavernLevel` 即純酒館等級（第 1 將開局即有、酒館 Lv.1 開第 2 將、Lv.5 第 3、Lv.9 第 4），
 * 完全唔再卡聲望；未傳時退回舊聲望階梯（舊呼叫端與舊測試行為不變）。
 */
export function hireRoom(
  state: RosterState,
  rank: number,
  prestige = Number.POSITIVE_INFINITY,
  tavernLevel?: number,
): { used: number; cap: number; room: number; byRank: number; byPrestige: number } {
  const used = state.generals.length
  const byRank = hireCapByRank(rank)
  const byPrestige = typeof tavernLevel === "number" && Number.isFinite(tavernLevel)
    ? generalSlotCapByTavern(tavernLevel)
    : Number.isFinite(prestige)
      ? generalSlotCap(prestige)
      : GENERAL_SLOT_CAP
  const cap = Math.min(byRank, byPrestige)
  return { used, cap, room: Math.max(0, cap - used), byRank, byPrestige }
}

/** 酒館品階機率（供 UI 顯示，等級越高金／暗金越易出）。 */
export function oddsFor(tavernLevel: number): Record<GeneralTier, number> {
  return tavernOdds(tavernLevel)
}

/** WP-33：掛機修煉按工時收費（糧秣＋刀幣），1／4／8 小時同價率線性計。 */
export const TRAIN_COST_PER_HOUR = { food: 600, coin: 40 } as const

/** 修煉費用：hours 小時之糧秣與刀幣，取整不少於 1。 */
export function trainCost(hours: number): { food: number; coin: number } {
  const safe = Math.max(1, Math.floor(hours))
  return { food: TRAIN_COST_PER_HOUR.food * safe, coin: TRAIN_COST_PER_HOUR.coin * safe }
}

/** 掛機修煉：派遣空閒武將（不可為當前主將、不可在陣）；費用由呼叫端扣除，此處只記工時。 */
export function trainStart(state: RosterState, id: string, hours = 4, now = Date.now()): { state: RosterState; ok: boolean; reason?: string } {
  const record = recordOf(state, id)
  if (!record) return { state, ok: false, reason: "unknown-general" }
  if (state.northGateDefense?.garrisonGeneralId === id) return { state, ok: false, reason: "garrisoned" }
  if (state.busyReasons?.[id] === "world_march") return { state, ok: false, reason: "world-march" }
  if (state.activeId === id) return { state, ok: false, reason: "is-active" }
  if (state.formation.some((slot) => slot?.generalId === id)) return { state, ok: false, reason: "in-formation" }
  if (state.training?.[id]) return { state, ok: false, reason: "already-training" }
  const span = Math.max(1, Math.floor(hours))
  const next = clone(state)
  next.training = { ...(next.training ?? {}), [id]: now }
  next.trainPlan = { ...(next.trainPlan ?? {}), [id]: span }
  return { state: next, ok: true }
}

/** 結束修煉並結算：每小時 +12 經驗，乘以點兵校場等級加成（每級 +3%，封頂 +60%）。 */
export function trainCollect(
  state: RosterState,
  id: string,
  config: GeneralConfig,
  drillLevel: number,
  now = Date.now(),
  pavilionLevel = 1,
): { state: RosterState; ok: boolean; reason?: string; exp?: number; hours?: number } {
  const started = state.training?.[id]
  const record = recordOf(state, id)
  if (!record) return { state, ok: false, reason: "unknown-general" }
  if (!started) return { state, ok: false, reason: "not-training" }
  const hours = (now - started) / 3_600_000
  if (hours * 60 < TRAIN_MIN_MINUTES) return { state, ok: false, reason: "too-short" }
  // WP-33：已付工時封頂——超出預付時數的時間不再加經驗（費用不退）。
  const plan = Math.max(1, Math.floor(state.trainPlan?.[id] ?? Math.floor(hours)))
  const paid = Math.min(hours, plan)
  // WP-21 亭院（名士雅集）：每級修煉經驗 +4%，與點兵校場加成相乘。
  const bonus = (1 + Math.min(0.6, Math.max(0, drillLevel - 1) * 0.03)) * pavilionExpBonus(pavilionLevel)
  const exp = Math.floor(paid * TRAIN_EXP_PER_HOUR * bonus)
  const next = clone(state)
  const target = next.generals.find((item) => item.id === id)
  if (!target) return { state, ok: false, reason: "unknown-general" }
  if (target.level < config.level.max) {
    target.exp += exp
    while (target.level < config.level.max && target.exp >= expToNext(target.level, config)) {
      target.exp -= expToNext(target.level, config)
      target.level += 1
      target.exp = Math.max(0, target.exp)
    }
  }
  next.training = { ...(next.training ?? {}) }
  delete next.training[id]
  if (next.trainPlan) {
    next.trainPlan = { ...next.trainPlan }
    delete next.trainPlan[id]
  }
  void skillsFor
  return { state: next, ok: true, exp, hours: Number(paid.toFixed(2)) }
}

/** 點兵校場調兵：以統帥上限逐兵種夾住，超限明確攔截。 */
export function assignTroops(
  state: RosterState,
  config: GeneralConfig,
  id: string,
  unit: string,
  count: number,
  slotIndex: number,
  progression?: ProgressionInput,
  drillLevel?: number,
): { state: RosterState; ok: boolean; reason?: string; cap?: number } {
  const record = recordOf(state, id)
  if (!record) return { state, ok: false, reason: "unknown-general" }
  if (state.northGateDefense?.garrisonGeneralId === id) return { state, ok: false, reason: "garrisoned", cap: 0 }
  if (state.busyReasons?.[id] === "world_march") return { state, ok: false, reason: "world-march", cap: 0 }
  if (state.training?.[id]) return { state, ok: false, reason: "in-training", cap: 0 }
  // WP-20c：統帥 ×16 換算係唯一上限，唔再同舊 lead 上限取細。
  const cap = commandCapByUnit(stats2009(record, config).cmd, 1, drillLevel)[unit] ?? 0
  const wanted = Math.max(0, Math.floor(count))
  if (wanted > cap) return { state, ok: false, reason: "over-cap", cap }
  if (wanted > 0 && wanted < config.formation.minCount) return { state, ok: false, reason: "bad-count", cap }
  if (progression && wanted > 0 && !unitUnlockInfo(unit, progression).unlocked) {
    return { state, ok: false, reason: "locked", cap }
  }
  // slotIndex < 0：先復用前段空槽（無武將且無兵種），空槽用盡才擴充，避免寫進戰場站位之外。
  const next = clone(state)
  let targetIndex = slotIndex
  if (targetIndex < 0) {
    const free = next.formation.findIndex((slot) => !slot?.generalId && !slot?.unit)
    if (free >= 0) targetIndex = free
    else {
      next.formation.push({ ...EMPTY_SLOT })
      targetIndex = next.formation.length - 1
    }
  }
  const prior = state.formation[targetIndex]
  if (slotIndex >= 0 && !prior) return { state, ok: false, reason: "no-slot" }
  // WP-32 方案 A：一將可領多格多兵種（此前 `general-busy` 只准一人一隊）。
  const sameUnit = state.formation.some(
    (entry, index) => index !== targetIndex && entry?.generalId === id && entry?.unit === unit,
  )
  if (sameUnit) return { state, ok: false, reason: "unit-busy", cap }
  // 既有槽加兵：原兵數會先回池，庫存只須覆蓋增量。
  const returned = prior?.unit === unit ? Math.max(0, Math.floor(prior.count)) : 0
  if (wanted > (state.troops[unit] ?? 0) + returned) return { state, ok: false, reason: "not-enough-troops", cap }
  const target = next.formation[targetIndex]
  if (!target) return { state, ok: false, reason: "no-slot" }
  if (target.unit) next.troops[target.unit] = (next.troops[target.unit] ?? 0) + target.count
  target.generalId = id
  target.unit = unit
  target.count = wanted
  next.troops[unit] = (next.troops[unit] ?? 0) - wanted
  void skillsFor
  return { state: next, ok: true, cap }
}

/**
 * HOTFIX：一鍵自動編隊。按武將統帥上限、兵營現存兵力，逐格填滿（每位武將只領一隊，與 assignTroops 同一規則）。
 * 先把現有編隊回池再重填，所以唔會重複扣兵；唔夠兵就跳過該格並回報 placed。
 */
export function autoFormation(
  state: RosterState,
  config: GeneralConfig,
  progression?: ProgressionInput,
  drillLevel?: number,
): { state: RosterState; ok: boolean; placed: number; reason?: "no-general" | "no-troops" } {
  if (state.generals.length === 0) return { state, ok: false, placed: 0, reason: "no-general" }
  const next = clone(state)
  // P0-CORE-LOOP：保留既有格數（唔截回 3 格），內容全部清空後重填，兵已先回池唔會重複計。
  const formation: FormationSlot[] = Array.from(
    { length: Math.max(config.formation.slots, state.formation?.length ?? 0) },
    () => ({ ...EMPTY_SLOT }),
  )
  for (const cell of state.formation ?? []) {
    if (cell?.unit) next.troops[cell.unit] = (next.troops[cell.unit] ?? 0) + (cell.count ?? 0)
  }
  const garrisonId = state.northGateDefense?.garrisonGeneralId ?? null
  const order = [...state.generals]
    .filter((item) => item.id !== garrisonId && state.busyReasons?.[item.id] !== "world_march" && !state.training?.[item.id])
    .sort((a, b) => {
      const aActive = a.id === state.activeId ? 1 : 0
      const bActive = b.id === state.activeId ? 1 : 0
      if (aActive !== bActive) return bActive - aActive
      return b.level - a.level
    })
  const UNIT_ORDER = config.troops.map((row) => row.id)
  let placed = 0
  for (let index = 0; index < formation.length; index += 1) {
    const general = order[index]
    if (!general) break
    const caps = commandCapByUnit(stats2009(general, config).cmd, 1, drillLevel)
    let chosen: { unit: string; count: number } | null = null
    for (const unit of UNIT_ORDER) {
      if (progression && !unitUnlockInfo(unit, progression).unlocked) continue
      const stock = next.troops[unit] ?? 0
      const cap = caps[unit] ?? 0
      const take = Math.min(stock, cap)
      if (take >= config.formation.minCount) {
        chosen = { unit, count: take }
        break
      }
    }
    if (!chosen) continue
    formation[index] = { generalId: general.id, unit: chosen.unit, count: chosen.count }
    next.troops[chosen.unit] = (next.troops[chosen.unit] ?? 0) - chosen.count
    placed += 1
  }
  next.formation = formation
  return { state: next, ok: placed > 0, placed, reason: placed === 0 ? "no-troops" : undefined }
}

/** 該將麾下（已編入編隊）逐兵種合計 —— 方案 A 的「獨立兵力池」讀數。 */
export function troopsOf(state: RosterState, id: string): Record<string, number> {
  const bag: Record<string, number> = {}
  for (const slot of state.formation ?? []) {
    if (slot?.generalId !== id || !slot.unit || slot.count <= 0) continue
    bag[slot.unit] = (bag[slot.unit] ?? 0) + Math.floor(slot.count)
  }
  return bag
}

/** 該將麾下總兵力。 */
export function troopsTotalOf(state: RosterState, id: string): number {
  return Object.values(troopsOf(state, id)).reduce((sum, value) => sum + value, 0)
}

/** 單一兵種遣返：該將該兵種的格全數回兵營池並清格。 */
export function recallUnit(
  state: RosterState,
  id: string,
  unit: string,
): { state: RosterState; ok: boolean; reason?: string; returned?: number } {
  if (!recordOf(state, id)) return { state, ok: false, reason: "unknown-general" }
  const next = clone(state)
  let returned = 0
  for (const slot of next.formation) {
    if (slot.generalId !== id || slot.unit !== unit) continue
    if (slot.count > 0) {
      next.troops[unit] = (next.troops[unit] ?? 0) + Math.floor(slot.count)
      returned += Math.floor(slot.count)
    }
    Object.assign(slot, EMPTY_SLOT)
  }
  return { state: next, ok: returned > 0, reason: returned > 0 ? undefined : "no-troops", returned }
}

/** 一鍵全部遣返：該將所有格回兵營池、清空位（其他武將不受影響）。 */
export function recallGeneral(
  state: RosterState,
  id: string,
): { state: RosterState; ok: boolean; reason?: string; returned?: number } {
  if (!recordOf(state, id)) return { state, ok: false, reason: "unknown-general" }
  const next = clone(state)
  let returned = 0
  for (const slot of next.formation) {
    if (slot.generalId !== id) continue
    if (slot.unit && slot.count > 0) {
      next.troops[slot.unit] = (next.troops[slot.unit] ?? 0) + Math.floor(slot.count)
      returned += Math.floor(slot.count)
    }
    Object.assign(slot, EMPTY_SLOT)
  }
  return { state: next, ok: true, returned }
}

/**
 * 一鍵補滿：按統帥上限逐兵種，先補既有格、再開新格，兵源只取兵營池（未編入）。
 * 超出編隊格數即停；回報 added（實際撥出兵力）與 skipped。
 */
export function fillGeneral(
  state: RosterState,
  id: string,
  config: GeneralConfig,
  progression?: ProgressionInput,
  drillLevel?: number,
): { state: RosterState; ok: boolean; reason?: string; added?: number } {
  const record = recordOf(state, id)
  if (!record) return { state, ok: false, reason: "unknown-general" }
  if (state.northGateDefense?.garrisonGeneralId === id) return { state, ok: false, reason: "garrisoned" }
  if (state.busyReasons?.[id] === "world_march") return { state, ok: false, reason: "world-march" }
  if (state.training?.[id]) return { state, ok: false, reason: "in-training" }
  const caps = commandCapByUnit(stats2009(record, config).cmd, 1, drillLevel)
  const next = clone(state)
  let added = 0
  const minCount = config.formation.minCount

  // ① 既有格：先補到上限
  for (const slot of next.formation) {
    if (slot.generalId !== id || !slot.unit) continue
    if (progression && !unitUnlockInfo(slot.unit, progression).unlocked) continue
    const cap = caps[slot.unit] ?? 0
    const stock = Math.floor(next.troops[slot.unit] ?? 0)
    const take = Math.min(cap - Math.floor(slot.count), stock)
    if (take <= 0) continue
    slot.count = Math.floor(slot.count) + take
    next.troops[slot.unit] = stock - take
    added += take
  }

  // ② 未持有的兵種：開新格（P0-CORE-LOOP：無空格就擴充，不再受 3 格限制）
  for (const row of config.troops) {
    if (progression && !unitUnlockInfo(row.id, progression).unlocked) continue
    const cap = caps[row.id] ?? 0
    if (cap < minCount) continue
    if (next.formation.some((slot) => slot.generalId === id && slot.unit === row.id)) continue
    const stock = Math.floor(next.troops[row.id] ?? 0)
    const take = Math.min(cap, stock)
    if (take < minCount) continue
    const free = next.formation.findIndex((slot) => !slot.generalId && !slot.unit)
    const cell = { generalId: id, unit: row.id, count: take }
    if (free < 0) next.formation.push(cell)
    else next.formation[free] = cell
    next.troops[row.id] = stock - take
    added += take
  }

  return { state: next, ok: added > 0, reason: added > 0 ? undefined : "no-troops", added }
}

/**
 * WP-59C：單一兵種一鍵補滿（0 兵／空槽亦通）。
 * 與 `fillGeneral` 的分別：只補指定兵種，且空槽用盡時即時擴格；
 * 兵營無貨或已滿上限時清楚回報原因，供 UI 出繁體提示。
 */
export function fillUnitForGeneral(
  state: RosterState,
  config: GeneralConfig,
  id: string,
  unit: string,
  progression?: ProgressionInput,
  drillLevel?: number,
): { state: RosterState; ok: boolean; reason?: "unknown-general" | "garrisoned" | "world-march" | "in-training" | "locked" | "full" | "no-troops" | "bad-count"; added?: number; cap?: number } {
  const record = recordOf(state, id)
  if (!record) return { state, ok: false, reason: "unknown-general" }
  if (state.northGateDefense?.garrisonGeneralId === id) return { state, ok: false, reason: "garrisoned" }
  if (state.busyReasons?.[id] === "world_march") return { state, ok: false, reason: "world-march", cap: 0 }
  if (state.training?.[id]) return { state, ok: false, reason: "in-training", cap: 0 }
  if (progression && !unitUnlockInfo(unit, progression).unlocked) return { state, ok: false, reason: "locked" }
  const cap = commandCapByUnit(stats2009(record, config).cmd, 1, drillLevel)[unit] ?? 0
  const next = clone(state)
  const slotIndex = next.formation.findIndex((slot) => slot?.generalId === id && slot?.unit === unit)
  const own = slotIndex >= 0 ? Math.max(0, Math.floor(next.formation[slotIndex]!.count)) : 0
  const room = Math.max(0, cap - own)
  if (room <= 0) return { state, ok: false, reason: "full", added: 0, cap }
  const stock = Math.floor(next.troops[unit] ?? 0)
  const take = Math.min(room, stock)
  if (take <= 0) return { state, ok: false, reason: "no-troops", added: 0, cap }
  if (take < config.formation.minCount) return { state, ok: false, reason: "bad-count", added: 0, cap }
  let index = slotIndex
  if (index < 0) {
    const free = next.formation.findIndex((slot) => !slot?.generalId && !slot?.unit)
    if (free >= 0) index = free
    else {
      next.formation.push({ ...EMPTY_SLOT })
      index = next.formation.length - 1
    }
  }
  next.formation[index] = { generalId: id, unit, count: own + take }
  next.troops[unit] = stock - take
  return { state: next, ok: true, added: take, cap }
}

/** 未編隊原因（出征按鈕旁／點兵校場提示共用，講清楚下一步做乜）。 */
export function formationBlocker(state: RosterState, config: GeneralConfig): string {
  if (state.generals.length === 0) return "未有武將：先去酒館僱用"
  const formed = (state.formation ?? []).filter((cell) => cell?.generalId && cell.unit && cell.count > 0)
  if (formed.length === 0) {
    const stock = config.troops.reduce((sum, row) => sum + Math.max(0, state.troops?.[row.id] ?? 0), 0)
    return stock > 0 ? "主戰武將麾下無兵：去點兵校場「一鍵補滿」" : "兵營 0 兵：先去軍營徵兵"
  }
  return ""
}

/** 12×8 站位：同一武將只能在格上出現一次。 */
export function placeOnGrid(state: RosterState, index: number, id: string | null): { state: RosterState; ok: boolean; reason?: string } {
  if (index < 0 || index >= (state.grid?.length ?? 0)) return { state, ok: false, reason: "no-cell" }
  if (id && !recordOf(state, id)) return { state, ok: false, reason: "unknown-general" }
  const next = clone(state)
  const grid = [...(next.grid ?? [])]
  if (id) {
    for (let cursor = 0; cursor < grid.length; cursor += 1) if (grid[cursor] === id) grid[cursor] = null
  }
  grid[index] = id
  next.grid = grid
  return { state: next, ok: true }
}

/** 左欄 7 行：當前帶兵 / 統帥上限（以主將統帥換算）。 */
export function troopLinesWithCap(
  state: RosterState,
  config: GeneralConfig,
  drillLevel?: number,
): { id: string; name: string; count: number; cap: number }[] {
  const active = state.activeId ? recordOf(state, state.activeId) : null
  // WP-20c：逐兵種讀統帥上限（每 4 統＝240 步／80 騎／80 學／40 獸），同點兵校場調兵同一真相。
  const caps = active ? commandCapByUnit(stats2009(active, config).cmd, 1, drillLevel) : null
  // P0-CORE-LOOP：左下角只顯示「當前選中武將麾下實帶兵力」，不再混入兵營庫存
  // （兵營庫存請到徵兵營／點兵校場查看），切換武將即時切換。
  const own = active ? troopsOf(state, active.id) : {}
  // WP-60A：顯示次序跟解鎖先後（刀→弓→盾→戟→騎→學→獸），不改配置本體。
  return orderedTroops(config.troops).map((row) => ({
    id: row.id,
    name: row.name,
    count: Math.floor(own[row.id] ?? 0),
    cap: caps ? (caps[row.id] ?? 0) : 0,
  }))
}
