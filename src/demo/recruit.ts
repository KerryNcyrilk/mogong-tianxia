import type { GeneralConfig, RosterState } from "../general/types.ts"
import type { InternalConfig, InternalState } from "../internal/types.ts"
import { capOf } from "../internal/engine.ts"
import { priceForMen } from "../dev/devOverrides.ts"
import { BEAST_CAP } from "../balance/wp13.ts"

/**
 * B7 §2.1 徵兵：每 100 兵＝刀幣 300＋糧食 120＋人口 1。
 * 拒絕理由固定三值：no-resource／pop-cap／unknown-unit。
 * 人口同時是資源與上限來源；單一兵種上限＝人口上限 × 4（B7 v0.2 §6.2 記為本批拍板；起始七行最高 1200，須低於此上限）。
 */
export const RECRUIT_BATCH = 100
/** 刀兵基準價（每 100 兵）；其餘兵種差異化造價見 src/balance/wp13.ts 的 RECRUIT_PRICE。 */
export const RECRUIT_COST = { coin: 300, food: 120, pop: 1 } as const
export const TROOP_CAP_PER_POP = 4

/** 兵種上限：神獸 20（WP-13），其餘＝人口上限 × 4。 */
export function troopCapOf(config: InternalConfig, unit?: string): number {
  if (unit === "beast") return BEAST_CAP
  const popDef = config.resources.find((def) => def.key === "pop")
  const popCap = popDef ? capOf(popDef) : Number.POSITIVE_INFINITY
  return Number.isFinite(popCap) ? Math.floor(popCap * TROOP_CAP_PER_POP) : Number.POSITIVE_INFINITY
}

export function recruitTroops(
  roster: RosterState,
  internal: InternalState,
  config: GeneralConfig,
  internalConfig: InternalConfig,
  unit: string,
  amount: number,
): {
  roster: RosterState
  internal: InternalState
  ok: boolean
  reason?: "no-resource" | "pop-cap" | "unknown-unit"
  cost?: { coin: number; food: number; pop: number; iron?: number }
  added?: number
} {
  if (!config.troops.some((row) => row.id === unit)) return { roster, internal, ok: false, reason: "unknown-unit" }
  const requested = Math.max(1, Math.floor(amount / RECRUIT_BATCH)) * RECRUIT_BATCH
  const current = Math.floor(roster.troops[unit] ?? 0)
  const cap = troopCapOf(internalConfig, unit)
  const room = Number.isFinite(cap) ? Math.max(0, cap - current) : requested
  if (room <= 0) return { roster, internal, ok: false, reason: "pop-cap" }
  // 神獸上限 20 < 一批 100：最後一批按剩餘額度比例報價。
  const added = Math.min(requested, room)
  const priced = priceForMen(unit, added)
  const cost = { coin: priced.coin, food: priced.food, pop: priced.pop, iron: priced.iron }
  const iron = priced.iron

  if (current + added > cap) return { roster, internal, ok: false, reason: "pop-cap", cost }
  if (internal.resources.pop < cost.pop) return { roster, internal, ok: false, reason: "pop-cap", cost }
  if (internal.resources.coin < cost.coin || internal.resources.food < cost.food || (iron > 0 && internal.resources.iron < iron)) {
    return { roster, internal, ok: false, reason: "no-resource", cost }
  }

  return {
    roster: { ...roster, troops: { ...roster.troops, [unit]: current + added } },
    internal: {
      ...internal,
      resources: {
        ...internal.resources,
        coin: internal.resources.coin - cost.coin,
        food: internal.resources.food - cost.food,
        pop: internal.resources.pop - cost.pop,
        ...(iron > 0 ? { iron: internal.resources.iron - iron } : {}),
      },
    },
    ok: true,
    cost,
    added,
  }
}
