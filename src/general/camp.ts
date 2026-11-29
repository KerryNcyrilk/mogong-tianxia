/**
 * WP-20b 酒館／點兵校場行為層：精神力、設宴、解僱、僱用上限、掛機修煉、統帥調兵、12×8 站位。
 *
 * 全部以不可變更新（clone → 改 → 回傳新 state），同 engine 既有函式風格一致。
 */
import type { FormationSlot, GeneralConfig, GeneralRecord, RosterState } from "./types.ts"
import { commandCapByUnit, hireCapByRank, spiritMax2009, stats2009, skillsFor, tavernOdds, type GeneralTier } from "../config/generals2009.ts"
import { EMPTY_SLOT, expToNext } from "./engine.ts"
import { pavilionExpBonus } from "../config/scenic.ts"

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
  void config
  return { state: next, ok: true }
}

/** 僱用上限：現有武將數 vs 爵位上限。 */
export function hireRoom(state: RosterState, rank: number): { used: number; cap: number; room: number } {
  const used = state.generals.length
  const cap = hireCapByRank(rank)
  return { used, cap, room: Math.max(0, cap - used) }
}

/** 酒館品階機率（供 UI 顯示，等級越高金／暗金越易出）。 */
export function oddsFor(tavernLevel: number): Record<GeneralTier, number> {
  return tavernOdds(tavernLevel)
}

/** 掛機修煉：派遣空閒武將（不可為當前主將、不可在陣）。 */
export function trainStart(state: RosterState, id: string, now = Date.now()): { state: RosterState; ok: boolean; reason?: string } {
  const record = recordOf(state, id)
  if (!record) return { state, ok: false, reason: "unknown-general" }
  if (state.activeId === id) return { state, ok: false, reason: "is-active" }
  if (state.formation.some((slot) => slot?.generalId === id)) return { state, ok: false, reason: "in-formation" }
  if (state.training?.[id]) return { state, ok: false, reason: "already-training" }
  const next = clone(state)
  next.training = { ...(next.training ?? {}), [id]: now }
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
  // WP-21 亭院（名士雅集）：每級修煉經驗 +4%，與點兵校場加成相乘。
  const bonus = (1 + Math.min(0.6, Math.max(0, drillLevel - 1) * 0.03)) * pavilionExpBonus(pavilionLevel)
  const exp = Math.floor(hours * TRAIN_EXP_PER_HOUR * bonus)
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
  void skillsFor
  return { state: next, ok: true, exp, hours: Number(hours.toFixed(2)) }
}

/** 點兵校場調兵：以統帥上限逐兵種夾住，超限明確攔截。 */
export function assignTroops(
  state: RosterState,
  config: GeneralConfig,
  id: string,
  unit: string,
  count: number,
  slotIndex: number,
): { state: RosterState; ok: boolean; reason?: string; cap?: number } {
  const record = recordOf(state, id)
  if (!record) return { state, ok: false, reason: "unknown-general" }
  // WP-20c：統帥 ×16 換算係唯一上限，唔再同舊 lead 上限取細。
  const cap = commandCapByUnit(stats2009(record, config).cmd)[unit] ?? 0
  const wanted = Math.max(0, Math.floor(count))
  if (wanted > cap) return { state, ok: false, reason: "over-cap", cap }
  if (wanted > 0 && wanted < config.formation.minCount) return { state, ok: false, reason: "bad-count", cap }
  if (wanted > (state.troops[unit] ?? 0)) return { state, ok: false, reason: "not-enough-troops", cap }
  const slot = state.formation[slotIndex]
  if (!slot) return { state, ok: false, reason: "no-slot" }
  if (state.formation.some((entry, index) => index !== slotIndex && entry?.generalId === id)) {
    return { state, ok: false, reason: "general-busy", cap }
  }
  const next = clone(state)
  const target = next.formation[slotIndex]
  if (!target) return { state: next, ok: false, reason: "no-slot" }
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
): { state: RosterState; ok: boolean; placed: number; reason?: "no-general" | "no-troops" } {
  if (state.generals.length === 0) return { state, ok: false, placed: 0, reason: "no-general" }
  const next = clone(state)
  const formation: FormationSlot[] = Array.from({ length: config.formation.slots }, () => ({ ...EMPTY_SLOT }))
  for (const cell of state.formation ?? []) {
    if (cell?.unit) next.troops[cell.unit] = (next.troops[cell.unit] ?? 0) + (cell.count ?? 0)
  }
  const order = [...state.generals].sort((a, b) => {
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
    const caps = commandCapByUnit(stats2009(general, config).cmd)
    let chosen: { unit: string; count: number } | null = null
    for (const unit of UNIT_ORDER) {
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

/** 未編隊原因（出征按鈕旁／點兵校場提示共用，講清楚下一步做乜）。 */
export function formationBlocker(state: RosterState, config: GeneralConfig): string {
  if (state.generals.length === 0) return "未有武將：先去酒館僱用"
  const formed = (state.formation ?? []).filter((cell) => cell?.generalId && cell.unit && cell.count > 0)
  if (formed.length === 0) {
    const stock = config.troops.reduce((sum, row) => sum + Math.max(0, state.troops?.[row.id] ?? 0), 0)
    return stock > 0 ? "點兵校場三格全空：去點兵校場派兵入格" : "兵營 0 兵：先去軍營徵兵"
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
): { id: string; name: string; count: number; cap: number }[] {
  const active = state.activeId ? recordOf(state, state.activeId) : null
  // WP-20c：逐兵種讀統帥上限（每 4 統＝240 步／80 騎／80 學／40 獸），同點兵校場調兵同一真相。
  const caps = active ? commandCapByUnit(stats2009(active, config).cmd) : null
  return config.troops.map((row) => ({
    id: row.id,
    name: row.name,
    count: Math.floor(state.troops[row.id] ?? 0),
    cap: caps ? (caps[row.id] ?? 0) : 0,
  }))
}
