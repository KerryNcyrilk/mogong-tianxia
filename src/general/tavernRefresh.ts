/**
 * WP-35A-B：酒館真倒數＋真扣幣即刷＋10 刷保底。
 *
 * - 免費尋訪：4 小時冷卻（`tavern.nextFreeAt`），未到點回 `null`，UI 顯示剩餘時間。
 * - 付費即刷：每次換一批候選（種子帶刷新序號，不會同日同結果），扣幣由 caller 結算。
 * - 保底：連續 10 次付費未出「紅將以上」即第 10 次強制出當前解鎖最高階，並歸零。
 */
import type { GeneralConfig, RosterState } from "./types.ts"
import { general75Of, pool75ForTavern, TIERS75, type Tier75 } from "../config/generals75.ts"
import { seedOf } from "../engine/lootTable.ts"

export const TAVERN_FREE_MS = 4 * 60 * 60 * 1000
export const TAVERN_PITY = 10
/** 「紅將以上」＝次要主力紅／頂級金／頂尖暗金。 */
export const RED_OR_ABOVE: readonly Tier75[] = ["red", "gold", "darkgold"]

export interface TavernMeta {
  nextFreeAt: number
  paid: number
  pity: number
}

export function tavernMetaOf(state: RosterState): TavernMeta {
  return {
    nextFreeAt: state.tavern.nextFreeAt ?? 0,
    paid: state.tavern.paid ?? 0,
    pity: state.tavern.pity ?? 0,
  }
}

/** 免費尋訪剩餘毫秒；0 即可用。 */
export function freeRemainMs(state: RosterState, now: number): number {
  return Math.max(0, (state.tavern.nextFreeAt ?? 0) - now)
}

export function freeReady(state: RosterState, now: number): boolean {
  return freeRemainMs(state, now) === 0
}

/** 距離保底還差幾刷（1 即下一刷必出紅以上）。 */
export function pityRemain(state: RosterState): number {
  return Math.max(0, TAVERN_PITY - (state.tavern.pity ?? 0))
}

/** 供 UI 的 mm:ss（4 小時級用 H:MM:SS）。 */
export function formatCooldown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (v: number) => String(v).padStart(2, "0")
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

function drawOffers(pool: readonly string[], slots: number, seedText: string): string[] {
  if (pool.length === 0 || slots <= 0) return []
  const raw = seedOf(seedText)
  let cursor = raw < 0 ? -raw : raw
  const offers: string[] = []
  let guard = 0
  while (offers.length < slots && guard < slots * 8) {
    guard += 1
    cursor = (cursor * 1103515245 + 12345) % 2147483648
    const pick = pool[Math.floor((cursor / 2147483648) * pool.length)]
    if (!pick) break
    if (offers.includes(pick)) {
      cursor += 1
      continue
    }
    offers.push(pick)
  }
  return offers
}

/** 候選池：名冊（依酒館等級解鎖、剔除已招募）在前，舊原型池補位。 */
function poolOf(state: RosterState, config: GeneralConfig, tavernLevel: number): string[] {
  const takenIds = new Set(state.generals.map((item) => item.id))
  const takenNames = new Set(state.generals.map((item) => item.name))
  const named = pool75ForTavern(tavernLevel)
    .filter((entry) => !takenIds.has(entry.id) && !takenNames.has(entry.name))
    .map((entry) => entry.id)
  const legacy = config.pool.filter((item) => !takenIds.has(item.id) && !takenNames.has(item.name)).map((item) => item.id)
  return [...named, ...legacy]
}

/** 名冊候選（不含舊池），保底用。 */
function namedPoolOf(state: RosterState, tavernLevel: number): string[] {
  const takenIds = new Set(state.generals.map((item) => item.id))
  const takenNames = new Set(state.generals.map((item) => item.name))
  return pool75ForTavern(tavernLevel)
    .filter((entry) => !takenIds.has(entry.id) && !takenNames.has(entry.name))
    .map((entry) => entry.id)
}

export function tierOfOffer(id: string): Tier75 | null {
  return general75Of(id)?.tier ?? null
}

export function offersHaveRedOrAbove(offers: readonly string[]): boolean {
  return offers.some((id) => {
    const tier = tierOfOffer(id)
    return tier !== null && RED_OR_ABOVE.includes(tier)
  })
}

/** 從名冊候選挑當前解鎖的最高階（TIERS75 由高至低）；無則 null。 */
export function topTierOffer(state: RosterState, tavernLevel: number): string | null {
  const named = namedPoolOf(state, tavernLevel)
  for (const meta of TIERS75) {
    if (tavernLevel < meta.tavernLevel) continue
    const hit = named.find((id) => general75Of(id)?.tier === meta.id)
    if (hit) return hit
  }
  return null
}

function withTavern(state: RosterState, patch: Partial<RosterState["tavern"]>): RosterState {
  return { ...state, tavern: { ...state.tavern, ...patch } }
}

/**
 * 免費尋訪：冷卻未到回 `null`（caller 提示剩餘時間）；成功則重抽並把冷卻推到 now+4h。
 */
export function freeRefresh(
  state: RosterState,
  config: GeneralConfig,
  now: number,
  tavernLevel: number,
): RosterState | null {
  if (!freeReady(state, now)) return null
  const pool = poolOf(state, config, tavernLevel)
  const meta = tavernMetaOf(state)
  const offers = drawOffers(pool, config.tavern.slots, `${now}:${meta.paid}:${tavernLevel}:${pool.length}`)
  return withTavern(state, {
    day: new Date(now).toISOString().slice(0, 10),
    offers,
    nextFreeAt: now + TAVERN_FREE_MS,
  })
}

export interface PaidRefreshResult {
  state: RosterState
  /** 本刷是否觸發 10 刷保底。 */
  pityHit: boolean
  /** 本刷最高階（給通知文案；全為舊池武將時 null）。 */
  bestTier: Tier75 | null
}

/**
 * 付費即刷：每次重抽（扣幣在外），累計 `paid`；第 10 次未出紅以上即保底。
 * 保底那一刷必把最高階候選放首位，並把 `pity` 歸零。
 */
export function paidRefresh(
  state: RosterState,
  config: GeneralConfig,
  now: number,
  tavernLevel: number,
): PaidRefreshResult {
  const meta = tavernMetaOf(state)
  const paid = meta.paid + 1
  const pool = poolOf(state, config, tavernLevel)
  const seedText = `${now}:${paid}:${tavernLevel}:${pool.length}:${Math.floor(now / 1000) % 1024}`
  let offers = drawOffers(pool, config.tavern.slots, seedText)
  const willPity = meta.pity + 1 >= TAVERN_PITY

  if (willPity) {
    const top = topTierOffer(state, tavernLevel)
    if (top) {
      offers = [top, ...offers.filter((id) => id !== top)].slice(0, config.tavern.slots)
    }
  }

  const red = offersHaveRedOrAbove(offers)
  const nextPity = red ? 0 : meta.pity + 1
  const bestTier = offers.reduce<Tier75 | null>((best, id) => {
    const tier = tierOfOffer(id)
    if (!tier) return best
    if (!best) return tier
    return TIERS75.findIndex((item) => item.id === tier) < TIERS75.findIndex((item) => item.id === best) ? tier : best
  }, null)

  return {
    state: withTavern(state, {
      day: new Date(now).toISOString().slice(0, 10),
      offers,
      paid,
      pity: red ? 0 : nextPity,
    }),
    pityHit: willPity && offersHaveRedOrAbove(offers.slice(0, 1)),
    bestTier,
  }
}

/** WP-39C：玉石尋訪——30 玉一次（玉價住 config/jadeSink，此處只做流程）。 */
export const JADE_SCOUT_COST = 30

/** 在金／暗金池補一格（drawOffers 未抽中高階時）。 */
function ensureHighTier(offers: string[], pool: readonly string[], slots: number, seedText: string): string[] {
  const isHigh = (id: string) => {
    const tier = tierOfOffer(id)
    return tier === "gold" || tier === "darkgold"
  }
  if (offers.some(isHigh)) return offers
  const highPool = pool.filter(isHigh)
  if (highPool.length === 0) return offers
  const raw = seedOf(`${seedText}:high`)
  let cursor = raw < 0 ? -raw : raw
  cursor = (cursor * 1103515245 + 12345) % 2147483648
  const pick = highPool[Math.floor((cursor / 2147483648) * highPool.length)]
  if (!pick) return offers
  const head = offers[0] ?? pick
  return [head, pick, ...offers.slice(1)].filter((id, index, arr) => arr.indexOf(id) === index).slice(0, slots)
}

/**
 * 玉石重金尋訪：必出紅將以上、大幅提高金／暗金名將機率，並照常累計 10 刷保底。
 * 扣 30 玉由 caller 處理；本函式只負責候選與保底計數。
 */
export function jadeRefresh(
  state: RosterState,
  config: GeneralConfig,
  now: number,
  tavernLevel: number,
): PaidRefreshResult {
  const meta = tavernMetaOf(state)
  const paid = meta.paid + 1
  const pool = poolOf(state, config, tavernLevel)
  const seedText = `${now}:jade:${paid}:${tavernLevel}:${pool.length}`
  let offers = drawOffers(pool, config.tavern.slots, seedText)
  offers = ensureHighTier(offers, pool, config.tavern.slots, seedText)

  const willPity = meta.pity + 1 >= TAVERN_PITY
  // 玉尋訪本身保證「紅將以上」：抽唔中都強制把當前最高階候選推上首位。
  if (willPity || !offersHaveRedOrAbove(offers)) {
    const top = topTierOffer(state, tavernLevel)
    if (top) offers = [top, ...offers.filter((id) => id !== top)].slice(0, config.tavern.slots)
  }

  const red = offersHaveRedOrAbove(offers)
  const bestTier = offers.reduce<Tier75 | null>((best, id) => {
    const tier = tierOfOffer(id)
    if (!tier) return best
    if (!best) return tier
    return TIERS75.findIndex((item) => item.id === tier) < TIERS75.findIndex((item) => item.id === best) ? tier : best
  }, null)

  return {
    state: withTavern(state, {
      day: new Date(now).toISOString().slice(0, 10),
      offers,
      paid,
      pity: red ? 0 : meta.pity + 1,
    }),
    pityHit: willPity && red,
    bestTier,
  }
}
