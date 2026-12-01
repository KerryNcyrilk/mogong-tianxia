import type { RosterState } from "./types.ts"

/**
 * WP-36A：墨城寶庫（道具庫）——統一消耗品背包。
 *
 * 存檔真相：`shards`（百煉精鐵碎片）沿用 WP-28A 舊欄，寶庫以唯讀映射顯示，
 * 不另存一份，避免兩處數量漂移；其餘道具一律落 `inventory` 字典。
 * 本檔只管存取（純邏輯、零美術依賴），道具定義與效果結算見 `config/itemsConsumable.ts`。
 */
export const SHARD_ITEM = "item_iron_shard"

/** 清掉負數與非數字，只保留正整數項（舊存檔／手改存檔一律安全）。 */
export function ensureInventory(state: RosterState): RosterState {
  const raw = state.inventory ?? {}
  const inventory: Record<string, number> = {}
  for (const [key, value] of Object.entries(raw)) {
    const count = Math.floor(Number(value))
    if (Number.isFinite(count) && count > 0) inventory[key] = count
  }
  return { ...state, inventory }
}

export function itemCount(state: RosterState, id: string): number {
  if (id === SHARD_ITEM) return Math.max(0, Math.floor(state.shards ?? 0))
  return Math.max(0, Math.floor(state.inventory?.[id] ?? 0))
}

export function setItemCount(state: RosterState, id: string, count: number): RosterState {
  const next = Math.max(0, Math.floor(count))
  if (id === SHARD_ITEM) return { ...state, shards: next }
  const inventory = { ...(state.inventory ?? {}) }
  if (next > 0) inventory[id] = next
  else delete inventory[id]
  return { ...state, inventory }
}

export function grantItems(state: RosterState, id: string, amount: number): RosterState {
  const add = Math.floor(amount)
  if (!id || !Number.isFinite(add) || add <= 0) return state
  return setItemCount(state, id, itemCount(state, id) + add)
}

/** 扣庫存：回傳實際扣除數（不足時扣到 0，唔會負數）。 */
export function takeItems(state: RosterState, id: string, amount: number): { state: RosterState; taken: number } {
  const want = Math.max(1, Math.floor(amount))
  const have = itemCount(state, id)
  if (have <= 0) return { state, taken: 0 }
  const taken = Math.min(want, have)
  return { state: setItemCount(state, id, have - taken), taken }
}

/** 寶庫總件數（只計已定義道具，精鐵碎片亦計）。 */
export function inventoryTotal(state: RosterState, ids: string[]): number {
  return ids.reduce((sum, id) => sum + itemCount(state, id), 0)
}
