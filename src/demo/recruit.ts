import type { GeneralConfig, RosterState } from "../general/types.ts"
import type { InternalConfig, InternalState } from "../internal/types.ts"
import { priceForMen } from "../dev/devOverrides.ts"
import { troopCapFor } from "../config/troopCaps.ts"
import { unitUnlockInfo, type ProgressionInput } from "../config/progression.ts"
import type { Season } from "../config/seasons.ts"

/**
 * B7 §2.1 徵兵：每 100 兵＝刀幣 300＋糧食 120＋人口 1（價目基準，唔代表步長）。
 * WP-32C：選量步長改為 1，按「兵種獨立上限 ∩ 預付後資源 ∩ 預付後人口」即時算最大可徵數。
 * 七兵種各自上限見 src/config/troopCaps.ts（基礎 400＋Lv×200、精銳 150＋Lv×80、神獸 20）。
 */
export const RECRUIT_BATCH = 100
/** 選量最小單位（WP-32C：取消固定 100 倍數）。 */
export const RECRUIT_STEP = 1
/** 刀兵基準價（每 100 兵）；其餘兵種差異化造價見 src/balance/wp13.ts 的 RECRUIT_PRICE。 */
export const RECRUIT_COST = { coin: 300, food: 120, pop: 1 } as const

/** 該兵種上限（WP-32C：七兵種各自獨立，隨徵兵營等級成長）。 */
export function troopCapOf(config: GeneralConfig, unit: string, barrackLevel: number, pop = 0): number {
  return troopCapFor(config, unit, barrackLevel, pop)
}

export function recruitTroops(
  roster: RosterState,
  internal: InternalState,
  config: GeneralConfig,
  internalConfig: InternalConfig,
  unit: string,
  amount: number,
  barrackLevel = 1,
  pop = 0,
  progression?: ProgressionInput,
  season?: Season | null,
): {
  roster: RosterState
  internal: InternalState
  ok: boolean
  reason?: "no-resource" | "pop-cap" | "unknown-unit" | "locked"
  lockText?: string
  cost?: { coin: number; food: number; pop: number; iron?: number }
  added?: number
} {
  void internalConfig
  if (!config.troops.some((row) => row.id === unit)) return { roster, internal, ok: false, reason: "unknown-unit" }
  // 四階段：兵種未解鎖即拒絕，零扣資源、零加兵。
  if (progression) {
    const info = unitUnlockInfo(unit, progression)
    if (!info.unlocked) return { roster, internal, ok: false, reason: "locked", lockText: info.reason }
  }
  const requested = Math.max(0, Math.floor(amount))
  if (requested <= 0) return { roster, internal, ok: false, reason: "unknown-unit" }
  const current = Math.floor(roster.troops[unit] ?? 0)
  const cap = troopCapOf(config, unit, barrackLevel, pop)
  const room = Math.max(0, cap - current)
  if (room <= 0) return { roster, internal, ok: false, reason: "pop-cap" }
  const added = Math.min(requested, room)
  const priced = priceForMen(unit, added, season)
  const cost = { coin: priced.coin, food: priced.food, pop: priced.pop, iron: priced.iron }
  const iron = priced.iron

  // P0：人口改「純增量」，徵兵永不扣人口、亦不以人口鎖死；只受兵種上限與資源限制。
  if (internal.resources.coin < cost.coin || internal.resources.food < cost.food || (iron > 0 && internal.resources.iron < iron)) {
    return { roster, internal, ok: false, reason: "no-resource", cost }
  }

  return {
    roster: { ...roster, troops: { ...roster.troops, [unit]: current + added } },
    internal: {
      ...internal,
      resources: {
        ...internal.resources,
        coin: Math.max(0, internal.resources.coin - cost.coin),
        food: Math.max(0, internal.resources.food - cost.food),
        ...(iron > 0 ? { iron: Math.max(0, internal.resources.iron - iron) } : {}),
      },
    },
    ok: true,
    cost,
    added,
  }
}

// ===== WP-32C：七兵種獨立上限＋多兵種即時預扣（純函數，唔掂 UI） =====

/** 已在其他兵種輸入之預扣量（拉 A 兵種時，B 的最大可徵數要即時收窄）。 */
export interface HeldCost {
  coin: number
  food: number
  iron: number
  pop: number
}

export const EMPTY_HELD: HeldCost = { coin: 0, food: 0, iron: 0, pop: 0 }

export interface RecruitLimits {
  /** 該兵種自身剩餘額度（獨立上限 − 現有）。 */
  unitRoom: number
  /** 官府剩餘可用人口（扣預付後）。 */
  popRoom: number
  /** 資金／糧秣／生鐵可負擔之兵數（扣預付後）。 */
  resourceRoom: number
  /** 三者取最小（步長 1）。 */
  max: number
}

/** 資源可負擔兵數：按每 100 兵價目反解，取最緊的一項，並以實付價校驗邊界防四捨五入超支。 */
export function affordableMen(
  unit: string,
  avail: { coin: number; food: number; iron: number },
  season?: Season | null,
): number {
  const per = priceForMen(unit, RECRUIT_BATCH, season)
  const bounds: number[] = []
  if (per.coin > 0) bounds.push((Math.max(0, avail.coin) / per.coin) * RECRUIT_BATCH)
  if (per.food > 0) bounds.push((Math.max(0, avail.food) / per.food) * RECRUIT_BATCH)
  if (per.iron > 0) bounds.push((Math.max(0, avail.iron) / per.iron) * RECRUIT_BATCH)
  if (bounds.length === 0) return Number.MAX_SAFE_INTEGER
  let men = Math.max(0, Math.floor(Math.min(...bounds)))
  while (men > 0) {
    const priced = priceForMen(unit, men, season)
    if (priced.coin <= avail.coin && priced.food <= avail.food && priced.iron <= avail.iron) break
    men -= 1
  }
  return men
}

/** 上限：兵種獨立額度 ∩ 官府預付後人口 ∩ 預付後資金。 */
export function recruitLimits(
  roster: RosterState,
  internal: InternalState,
  config: GeneralConfig,
  internalConfig: InternalConfig,
  barrackLevel: number,
  unit: string,
  held: HeldCost = EMPTY_HELD,
  pop = 0,
  progression?: ProgressionInput,
  season?: Season | null,
): RecruitLimits {
  if (progression && !unitUnlockInfo(unit, progression).unlocked) {
    return { unitRoom: 0, popRoom: 0, resourceRoom: 0, max: 0 }
  }
  const current = Math.floor(roster.troops[unit] ?? 0)
  const unitRoom = Math.max(0, troopCapFor(config, unit, barrackLevel, pop) - current)

  // P0：人口純增量，不參與徵兵上限（保留欄位給 UI 舊介面）。
  void internalConfig
  const popRoom = Number.MAX_SAFE_INTEGER

  const resourceRoom = affordableMen(
    unit,
    {
      coin: internal.resources.coin - held.coin,
      food: internal.resources.food - held.food,
      iron: internal.resources.iron - held.iron,
    },
    season,
  )

  return { unitRoom, popRoom, resourceRoom, max: Math.max(0, Math.floor(Math.min(unitRoom, popRoom, resourceRoom))) }
}

/** 多兵種合計預扣：把已選各兵種的 men 加總為一份成本。 */
export function heldOf(picks: Record<string, number>, excludeUnit?: string, season?: Season | null): HeldCost {
  const total: HeldCost = { coin: 0, food: 0, iron: 0, pop: 0 }
  for (const [unit, men] of Object.entries(picks)) {
    if (unit === excludeUnit) continue
    const safe = Math.max(0, Math.floor(men))
    if (safe === 0) continue
    const priced = priceForMen(unit, safe, season)
    total.coin += priced.coin
    total.food += priced.food
    total.iron += priced.iron
    total.pop += priced.pop
  }
  return total
}

/** 即時預覽：確認前唔扣任何資源。 */
export function recruitPreview(
  unit: string,
  men: number,
  season?: Season | null,
): { men: number; cost: { coin: number; food: number; pop: number; iron: number } } {
  const safe = Math.max(0, Math.floor(men))
  const priced = priceForMen(unit, safe, season)
  return { men: safe, cost: { coin: priced.coin, food: priced.food, pop: priced.pop, iron: priced.iron } }
}
