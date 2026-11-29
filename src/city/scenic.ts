/**
 * WP-21 三大景觀行為層：池塘垂釣、亭院奇遇、寶塔爬塔。
 *
 * 職責對照 camp.ts 對 engine：config/scenic.ts 出資料與公式，呢度負責
 * localStorage 時間戳／次數、資源與武將結算、聲望入帳、爬塔真打（headless 棋盤）。
 * 唔改任何紅線檔。
 */
import type { GeneralConfig, RosterState } from "../general/types.ts"
import type { InternalState, ResourceKey } from "../internal/types.ts"
import type { Stage } from "../demo/types.ts"
import { buildSquads } from "../demo/squads.ts"
import { STAGE_FILE } from "../demo/stages.ts"
import { autoTurn, createBoard } from "../combat/board.ts"
import { spiritMax } from "../general/camp.ts"
import { gainExp } from "../general/engine.ts"
import { coinCapFor, dayKey } from "../config/economy.ts"
import { addPrestige, facilityLevel } from "../config/facilities.ts"
import {
  POND_DAILY_LIMIT,
  TOWER_FLOORS,
  pavilionReadyAt,
  pickPavilionEvent,
  pickPondReward,
  pondRewardAmounts,
  towerAura,
  towerFloor,
  towerRepeatReward,
  towerUnlocked,
  type PavilionEvent,
  type PavilionOption,
  type PondReward,
  type ScenicEffect,
} from "../config/scenic.ts"

/* ────────────────────── localStorage 底座 ────────────────────── */

const POND_KEY = "mogong.pond.v1"
const PAVILION_KEY = "mogong.pavilion.v1"
const TOWER_KEY = "mogong.tower.v1"
const MARKET_KEY = "mogong.market.v1"

function storageNow(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage
  } catch {
    return null
  }
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const store = storageNow()
    if (!store) return fallback

    const raw = store.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    const store = storageNow()
    if (!store) return
    store.setItem(key, JSON.stringify(value))
  } catch {
    // 私隱模式／quota 失敗時只保留記憶體值，唔阻撓主流程。
  }
}

interface PondState {
  day: string
  used: number
}

function readPond(now: number): PondState {
  const state = readJson<PondState>(POND_KEY, { day: "", used: 0 })
  return state.day === dayKey(now) ? state : { day: dayKey(now), used: 0 }
}

export function pondRemainingToday(now = Date.now()): number {
  return Math.max(0, POND_DAILY_LIMIT - readPond(now).used)
}

interface PavilionState {
  lastAt: number
  /** 已擲出但未選擇嘅奇遇 id。 */
  pending: string | null
}

function readPavilion(_now: number): PavilionState {
  const stored = readJson<PavilionState | null>(PAVILION_KEY, null)
  if (stored && Number.isFinite(stored.lastAt)) return { lastAt: stored.lastAt, pending: stored.pending ?? null }
  // 首次入城即給一次名士來訪，之後每 6 小時一次。
  return { lastAt: 0, pending: null }
}

export function pavilionStatus(now = Date.now()): { lastAt: number; readyAt: number; ready: boolean; pending: string | null } {
  const state = readPavilion(now)
  const readyAt = pavilionReadyAt(state.lastAt)
  return { lastAt: state.lastAt, readyAt, ready: now >= readyAt, pending: state.pending }
}

interface TowerState {
  best: number
  clears: Record<string, number>
}

function readTower(): TowerState {
  const stored = readJson<TowerState>(TOWER_KEY, { best: 0, clears: {} })
  return { best: Math.max(0, Math.min(TOWER_FLOORS, Math.round(stored.best ?? 0))), clears: stored.clears ?? {} }
}

export function towerBest(): number {
  return readTower().best
}

/** 市集「立即刷新」偏移（dev 測試鈕推進）。 */
export function marketNonce(): number {
  return Math.max(0, Math.floor(readJson<number>(MARKET_KEY, 0)))
}

export function bumpMarketNonce(step = 1): number {
  const next = marketNonce() + step
  writeJson(MARKET_KEY, next)
  return next
}

/** dev 測試鈕：清掉今日垂釣記錄。 */
export function resetPondForTest(): void {
  try {
    window.localStorage.removeItem(POND_KEY)
  } catch {
    // 忽略
  }
}

/** 測試用：清空三景狀態。 */
export function resetScenicForTest(): void {
  try {
    window.localStorage.removeItem(POND_KEY)
    window.localStorage.removeItem(PAVILION_KEY)
    window.localStorage.removeItem(TOWER_KEY)
  } catch {
    // 忽略
  }
}

/* ────────────────────── 共用結算工具 ────────────────────── */

export interface ScenicResult {
  ok: boolean
  reason?: string
  text: string
  internal: InternalState
  roster: RosterState
  prestige: number
}

function clampMorale(internal: InternalState, delta: number): number {
  return Math.max(0, Math.min(100, Math.round(internal.morale + delta)))
}

function gainResources(internal: InternalState, gains: Partial<Record<ResourceKey, number>>): InternalState {
  const house = facilityLevel(internal.levels, "house")
  const next = { ...internal, resources: { ...internal.resources } }
  for (const [key, value] of Object.entries(gains) as [ResourceKey, number][]) {
    if (!value) continue
    next.resources[key] = next.resources[key] + value
  }
  const cap = coinCapFor(house)
  if (next.resources.coin > cap) next.resources.coin = cap
  return next
}

/** 縮短在建工程：按隊列次序逐個扣，回傳實際扣減秒數。 */
function boostQueue(internal: InternalState, seconds: number): { internal: InternalState; applied: number } {
  let left = Math.max(0, Math.round(seconds))
  let applied = 0
  const slots = internal.slots.map((slot) => {
    if (left <= 0 || slot.status === "queued" || slot.status === "done" || slot.remaining <= 0) return slot
    const cut = Math.min(left, slot.remaining)
    left -= cut
    applied += cut
    return { ...slot, remaining: slot.remaining - cut, elapsed: slot.elapsed + cut }
  })
  return { internal: { ...internal, slots }, applied }
}

/** 全員精神 +delta（不足上限才加；`full` 則直接回滿）。 */
function gainSpirit(roster: RosterState, config: GeneralConfig, delta: number, full = false): RosterState {
  const spirit: Record<string, number> = { ...(roster.spirit ?? {}) }
  for (const record of roster.generals) {
    const max = spiritMax(record, config)
    const current = spirit[record.id] ?? max
    spirit[record.id] = full ? max : Math.min(max, current + Math.max(0, delta))
  }
  return { ...roster, spirit }
}

/** 把 ScenicEffect 套落 internal／roster／聲望。 */
function applyEffect(
  effect: ScenicEffect,
  internal: InternalState,
  roster: RosterState,
  config: GeneralConfig,
): { internal: InternalState; roster: RosterState; notes: string[]; prestige: number } {
  const notes: string[] = []
  let nextInternal = gainResources(internal, {
    coin: effect.coin ?? 0,
    food: effect.food ?? 0,
    wood: effect.wood ?? 0,
    iron: effect.iron ?? 0,
    stone: effect.stone ?? 0,
  })
  if (effect.coin) notes.push(`刀幣 +${effect.coin}`)
  if (effect.food) notes.push(`糧 +${effect.food}`)
  if (effect.wood) notes.push(`木 +${effect.wood}`)
  if (effect.iron) notes.push(`鐵 +${effect.iron}`)
  if (effect.stone) notes.push(`石 +${effect.stone}`)

  let nextRoster = roster
  if (effect.exp) {
    const target = roster.activeId ?? roster.generals[0]?.id
    if (target) {
      const gained = gainExp(roster, target, effect.exp, config)
      nextRoster = gained.state
      notes.push(`主將經驗 +${effect.exp}${gained.levels > 0 ? `（升 ${gained.levels} 級）` : ""}`)
    }
  }
  if (effect.morale) {
    nextInternal = { ...nextInternal, morale: clampMorale(nextInternal, effect.morale) }
    notes.push(`士氣 +${effect.morale}`)
  }
  if (effect.troops) {
    nextRoster = { ...nextRoster, troops: { ...nextRoster.troops, blade: (nextRoster.troops.blade ?? 0) + effect.troops } }
    notes.push(`兵池步卒 +${effect.troops}`)
  }
  if (effect.spirit) {
    nextRoster = gainSpirit(nextRoster, config, effect.spirit)
    notes.push(`全員精神力 +${effect.spirit}`)
  }
  if (effect.buildBoostSeconds) {
    const boosted = boostQueue(nextInternal, effect.buildBoostSeconds)
    nextInternal = boosted.internal
    notes.push(boosted.applied > 0 ? `營造縮短 ${boosted.applied} 秒` : "營造隊列空閒，加速暫無處可施")
  }
  let prestige = addPrestige(effect.prestige ?? 0)
  if (effect.prestige) notes.push(`聲望 +${effect.prestige}`)
  return { internal: nextInternal, roster: nextRoster, notes, prestige }
}

/* ────────────────────── 池塘：每日垂釣 ────────────────────── */

export interface FishResult extends ScenicResult {
  reward?: PondReward
  amounts?: ReturnType<typeof pondRewardAmounts>
  rolling?: number
}

/** 垂釣一次（每日 1 次）。`forcedId` 只供測試／dev 指定檔位。 */
export function fishPond(
  internal: InternalState,
  roster: RosterState,
  config: GeneralConfig,
  pondLevel: number,
  now = Date.now(),
  forcedId?: string,
): FishResult {
  const pond = readPond(now)
  if (pond.used >= POND_DAILY_LIMIT) {
    return { ok: false, reason: "daily-limit", text: "今日已垂釣，明日再來", internal, roster, prestige: 0 }
  }
  const picked = pickPondReward(Math.random(), forcedId)
  const amounts = pondRewardAmounts(picked.reward, pondLevel)
  const gains = { jade: amounts.jade, coin: amounts.coin, wood: amounts.wood, food: amounts.food }
  let nextInternal = gainResources(internal, gains)
  let nextRoster = roster
  const notes: string[] = []
  if (amounts.jade) notes.push(`玉 +${amounts.jade}`)
  if (amounts.coin) notes.push(`刀幣 +${amounts.coin}`)
  if (amounts.wood) notes.push(`木 +${amounts.wood}`)
  if (amounts.food) notes.push(`糧 +${amounts.food}`)
  if (picked.reward.spiritFull) {
    nextRoster = gainSpirit(roster, config, 0, true)
    notes.push("全員精神力回滿")
  }
  if (amounts.buildBoostSeconds) {
    const boosted = boostQueue(nextInternal, amounts.buildBoostSeconds)
    nextInternal = boosted.internal
    notes.push(boosted.applied > 0 ? `營造縮短 ${boosted.applied} 秒` : "營造隊列空閒，加速暫無處可施")
  }
  const prestige = addPrestige(amounts.prestige)
  if (amounts.prestige) notes.push(`聲望 +${amounts.prestige}`)
  writeJson(POND_KEY, { day: dayKey(now), used: pond.used + 1 })
  return {
    ok: true,
    text: `${picked.reward.label}：${notes.join("、") || "空手而回"}`,
    internal: nextInternal,
    roster: nextRoster,
    prestige,
    reward: picked.reward,
    amounts,
    rolling: picked.roll,
  }
}

/* ────────────────────── 亭院：名士來訪 ────────────────────── */

export interface PavilionRollResult {
  ok: boolean
  reason?: string
  event?: PavilionEvent
  nextAt: number
  text: string
}

/** 擲出本次奇遇（冷卻未到回 false）。`forcedId` 只供測試／dev。 */
export function rollPavilion(now = Date.now(), forcedId?: string): PavilionRollResult {
  const state = readPavilion(now)
  if (state.pending) {
    const hit = pickPavilionEvent(0, state.pending)
    return { ok: true, event: hit, nextAt: pavilionReadyAt(state.lastAt), text: `名士仍在等候：${hit.title}` }
  }
  const readyAt = pavilionReadyAt(state.lastAt)
  if (now < readyAt) return { ok: false, reason: "cooldown", nextAt: readyAt, text: "亭院暫無訪客" }
  const event = pickPavilionEvent(Math.random(), forcedId)
  writeJson(PAVILION_KEY, { lastAt: state.lastAt, pending: event.id })
  return { ok: true, event, nextAt: readyAt, text: `${event.title}：${event.desc}` }
}

export interface PavilionChoiceResult extends ScenicResult {
  eventId?: string
  optionId?: string
}

/** 二選一結算，之後 6 小時冷卻。 */
export function choosePavilion(
  optionId: string,
  internal: InternalState,
  roster: RosterState,
  config: GeneralConfig,
  now = Date.now(),
): PavilionChoiceResult {
  const state = readPavilion(now)
  if (!state.pending) return { ok: false, reason: "no-visit", text: "現無名士來訪", internal, roster, prestige: 0 }
  const event = pickPavilionEvent(0, state.pending)
  const option = event.options.find((item: PavilionOption) => item.id === optionId)
  if (!option) return { ok: false, reason: "unknown-option", text: "無此選擇", internal, roster, prestige: 0 }
  const applied = applyEffect(option.effect, internal, roster, config)
  writeJson(PAVILION_KEY, { lastAt: now, pending: null })
  return {
    ok: true,
    text: `${event.title} · ${option.label}：${applied.notes.join("、") || "未有實得"}`,
    internal: applied.internal,
    roster: applied.roster,
    prestige: applied.prestige,
    eventId: event.id,
    optionId: option.id,
  }
}

/** dev 測試鈕：強制觸發一次（跳過 6 小時冷卻）。 */
export function forcePavilion(forcedId?: string, now = Date.now()): PavilionEvent {
  const event = pickPavilionEvent(Math.random(), forcedId)
  writeJson(PAVILION_KEY, { lastAt: now - pavilionReadyAt(0), pending: event.id })
  return event
}

/* ────────────────────── 寶塔：登塔試煉 ────────────────────── */

export interface TowerResult {
  ok: boolean
  reason?: string
  floor: number
  win?: boolean
  firstClear?: boolean
  prestige?: number
  jade?: number
  iron?: number
  rounds?: number
  text: string
  internal: InternalState
  roster: RosterState
}

/**
 * 打一層：用現有點兵校場三格（真兵真將）headless 跑完整場。
 * 試煉用幻影兵制，**唔扣真實兵力**，只判勝負與發獎（避免刷塔燒兵）。
 */
export function fightTower(
  floor: number,
  internal: InternalState,
  roster: RosterState,
  config: GeneralConfig,
  towerLevel: number,
): TowerResult {
  const state = readTower()
  const n = Math.max(1, Math.min(TOWER_FLOORS, Math.round(floor)))
  if (!towerUnlocked(n, state.best)) {
    return { ok: false, reason: "locked", floor: n, text: `第 ${n} 層未解鎖`, internal, roster }
  }
  const def = towerFloor(n)
  const stage: Stage = { id: `tower_${n}`, name: def.name, level: n, note: "登塔試煉", enemy: def.enemy }
  const built = buildSquads(roster, config, stage, STAGE_FILE, towerAura(towerLevel))
  if (!built.ok) {
    return { ok: false, reason: built.reason ?? "no-troops", floor: n, text: "點兵校場三格未滿編，無法登塔", internal, roster }
  }
  let board = createBoard(built.squads)
  let rounds = 0
  for (let step = 0; step < 80 && !board.over; step += 1) {
    const next = autoTurn(board)
    rounds = next.state.turn
    if (next.commands.length === 0 && !next.state.over) break
    board = next.state
  }
  const win = board.over === "attacker"
  if (!win) {
    return {
      ok: true,
      floor: n,
      win: false,
      rounds,
      text: `${def.name}：敗退（第 ${rounds} 回合），兵馬未損`,
      internal,
      roster,
    }
  }
  const firstClear = state.best < n
  const clears = { ...state.clears, [String(n)]: (state.clears[String(n)] ?? 0) + 1 }
  writeJson(TOWER_KEY, { best: Math.max(state.best, n), clears })
  const reward = firstClear ? { jade: def.jade, iron: def.iron } : towerRepeatReward(n)
  const prestigeGain = firstClear ? def.prestige : 0
  const nextInternal = gainResources(internal, { jade: reward.jade, iron: reward.iron })
  const prestige = addPrestige(prestigeGain)
  const parts = [firstClear ? `首通聲望 +${prestigeGain}` : "重複通關（無聲望）", `玉 +${reward.jade}`, `鐵 +${reward.iron}`]
  return {
    ok: true,
    floor: n,
    win: true,
    firstClear,
    prestige,
    jade: reward.jade,
    iron: reward.iron,
    rounds,
    text: `${def.name}：勝（第 ${rounds} 回合）· ${parts.join("、")}`,
    internal: nextInternal,
    roster,
  }
}

/** 現在可挑戰嘅層（已通最高 +1，封頂 15）。 */
export function towerNextFloor(): number {
  return Math.min(TOWER_FLOORS, towerBest() + 1)
}

