/**
 * WP-61A 雙層回退防護 ①：2.5D Sprite Sheet 總閘。
 *
 * 預設開啟。URL 參數 `?spriteRig=0` 可即時關閉（方便驗收對比），
 * 持久值存 localStorage `mogong.combat.spriteRig.v1`（屬純設定，新局保留）。
 * 關閉時 BattleCanvas 完全走舊渲染路徑，零殘留、零額外請求；
 * 開啟但該兵種圖集缺失時，逐兵種平滑降級回舊渲染（零白塊、零報錯）。
 */
export const SPRITE_RIG_KEY = "mogong.combat.spriteRig.v1"
export const SPRITE_RIG_QUERY = "spriteRig"
export const SPRITE_RIG_DEV_UI = "dev_tab_sprite"
export const SPRITE_RIG_DEFAULT = true

type StorageLike = Pick<Storage, "getItem" | "setItem">

function storageOf(storage?: StorageLike | null): StorageLike | null {
  if (storage) return storage
  try {
    if (typeof localStorage !== "undefined") return localStorage
  } catch {
    return null
  }
  return null
}

/** 純解析 URL 旗標：`1`／`true`／`on` 為開，`0`／`false`／`off` 為關，其餘回 null。 */
export function parseSpriteRigQuery(search: string | null | undefined): boolean | null {
  if (!search) return null
  const query = search.startsWith("?") ? search.slice(1) : search
  const params = new URLSearchParams(query)
  const raw = params.get(SPRITE_RIG_QUERY)
  if (raw == null) return null
  const value = raw.trim().toLowerCase()
  if (value === "0" || value === "false" || value === "off" || value === "no") return false
  if (value === "1" || value === "true" || value === "on" || value === "yes") return true
  return null
}

/** 純解析持久值：任何缺漏／壞值一律回預設，永不拋錯。 */
export function parseSpriteRigFlag(raw: string | null | undefined): boolean {
  if (raw == null) return SPRITE_RIG_DEFAULT
  const value = raw.trim().toLowerCase()
  if (value === "0" || value === "false" || value === "off") return false
  if (value === "1" || value === "true" || value === "on") return true
  return SPRITE_RIG_DEFAULT
}

export function loadSpriteRigFlag(storage?: StorageLike | null): boolean {
  const box = storageOf(storage)
  if (!box) return SPRITE_RIG_DEFAULT
  try {
    return parseSpriteRigFlag(box.getItem(SPRITE_RIG_KEY))
  } catch {
    return SPRITE_RIG_DEFAULT
  }
}

export function saveSpriteRigFlag(on: boolean, storage?: StorageLike | null): boolean {
  const box = storageOf(storage)
  if (box) {
    try {
      box.setItem(SPRITE_RIG_KEY, on ? "1" : "0")
    } catch {
      /* 私隱模式等寫入失敗：靜默，記憶體值仍可用 */
    }
  }
  return on !== false
}

// ————————————————— 程序內即時狀態（訂閱制，供 Canvas 每幀讀） —————————————————

let current = SPRITE_RIG_DEFAULT
let hydrated = false
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) {
    try {
      listener()
    } catch {
      /* 單一訂閱者出錯不影響其他 */
    }
  }
}

/** 首次呼叫才讀 URL 參數與 localStorage；之後用記憶體值，切換即時生效。 */
export function hydrateSpriteRig(storage?: StorageLike | null, search?: string | null): boolean {
  if (!hydrated) {
    const fromQuery =
      search !== undefined ? parseSpriteRigQuery(search) : typeof window === "undefined" ? null : parseSpriteRigQuery(window.location.search)
    current = fromQuery ?? loadSpriteRigFlag(storage)
    hydrated = true
  }
  return current
}

export function getSpriteRigEnabled(): boolean {
  if (!hydrated) hydrateSpriteRig()
  return current
}

export function setSpriteRigEnabled(on: boolean, storage?: StorageLike | null): boolean {
  current = saveSpriteRigFlag(on !== false, storage)
  hydrated = true
  emit()
  return current
}

export function toggleSpriteRig(storage?: StorageLike | null): boolean {
  return setSpriteRigEnabled(!getSpriteRigEnabled(), storage)
}

export function subscribeSpriteRig(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** 測試用：回到未 hydrate 狀態並清空訂閱。 */
export function resetSpriteRigForTest(): void {
  current = SPRITE_RIG_DEFAULT
  hydrated = false
  listeners.clear()
}
