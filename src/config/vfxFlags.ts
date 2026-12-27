/**
 * WP-41A 雙層回退防護 ①：五個獨立演出開關（持久化）。
 *
 * 全部預設 `true`（華麗演出）。任何一個設 `false`，對應模組必須 100% 回到原版渲染，
 * 零殘留、零報錯——所有新繪製一律先 `vfxOn("flag")` 判斷再畫。
 *
 * 用途：玩家設定浮卡「一鍵切換：華麗演出／經典原版（全關）」、
 * `?dev=1` 控制台、以及後續 WP-41A／41B／42 各特效模組的總閘。
 */
export const VFX_FLAG_KEY = "mogong.vfx.v1"

export const VFX_FLAGS = [
  "battleMotionVfx",
  "battleProjectileVfx",
  "battleCinemaVfx",
  "cityAtmosphereVfx",
  "uiJuiceVfx",
  "tutorialFocusVfx",
  "worldMapClickVfx",
] as const

export type VfxFlag = (typeof VFX_FLAGS)[number]
export type VfxFlagMap = Record<VfxFlag, boolean>

export const DEFAULT_VFX_FLAGS: VfxFlagMap = {
  battleMotionVfx: true,
  battleProjectileVfx: true,
  battleCinemaVfx: true,
  cityAtmosphereVfx: true,
  uiJuiceVfx: true,
  tutorialFocusVfx: true,
  worldMapClickVfx: true,
}

export const VFX_FLAG_LABEL: Readonly<Record<VfxFlag, string>> = {
  battleMotionVfx: "士兵步態與三段攻擊",
  battleProjectileVfx: "彈道／刀光／地面痕跡",
  battleCinemaVfx: "大招切屏與微運鏡",
  cityAtmosphereVfx: "主城氣氛",
  uiJuiceVfx: "介面回彈與飛字",
  tutorialFocusVfx: "引導聚光與破霧",
  worldMapClickVfx: "山河卷點擊特效",
}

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

/** 純解析：任何缺漏／壞值一律回預設 `true`，永不拋錯。 */
export function parseVfxFlags(raw: string | null | undefined): VfxFlagMap {
  const out: VfxFlagMap = { ...DEFAULT_VFX_FLAGS }
  if (!raw) return out
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return out
  }
  if (!parsed || typeof parsed !== "object") return out
  const row = parsed as Record<string, unknown>
  for (const flag of VFX_FLAGS) {
    const value = row[flag]
    if (typeof value === "boolean") out[flag] = value
  }
  return out
}

export function serializeVfxFlags(flags: VfxFlagMap): string {
  const row: Record<string, boolean> = {}
  for (const flag of VFX_FLAGS) row[flag] = flags[flag] !== false
  return JSON.stringify(row)
}

export function loadVfxFlags(storage?: StorageLike | null): VfxFlagMap {
  const box = storageOf(storage)
  if (!box) return { ...DEFAULT_VFX_FLAGS }
  try {
    return parseVfxFlags(box.getItem(VFX_FLAG_KEY))
  } catch {
    return { ...DEFAULT_VFX_FLAGS }
  }
}

export function saveVfxFlags(flags: VfxFlagMap, storage?: StorageLike | null): VfxFlagMap {
  const clean: VfxFlagMap = { ...DEFAULT_VFX_FLAGS }
  for (const flag of VFX_FLAGS) clean[flag] = flags[flag] !== false
  const box = storageOf(storage)
  if (box) {
    try {
      box.setItem(VFX_FLAG_KEY, serializeVfxFlags(clean))
    } catch {
      /* 私隱模式等寫入失敗：靜默，記憶體值仍可用 */
    }
  }
  return clean
}

/** 全部同一狀態（用於「一鍵切換」判斷與套用）。 */
export function allVfxFlags(on: boolean): VfxFlagMap {
  const out: VfxFlagMap = { ...DEFAULT_VFX_FLAGS }
  for (const flag of VFX_FLAGS) out[flag] = on
  return out
}

export function isAllVfxOn(flags: VfxFlagMap): boolean {
  return VFX_FLAGS.every((flag) => flags[flag] !== false)
}

export function isAllVfxOff(flags: VfxFlagMap): boolean {
  return VFX_FLAGS.every((flag) => flags[flag] === false)
}

/** 一鍵切換：全開 → 全關；否則一律全開。回新表。 */
export function toggleAllVfx(flags: VfxFlagMap): VfxFlagMap {
  return allVfxFlags(!isAllVfxOn(flags))
}

// ————————————————— 程序內即時狀態（訂閱制，供 Canvas 每幀讀） —————————————————

let current: VfxFlagMap = { ...DEFAULT_VFX_FLAGS }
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

/** 首次呼叫才讀 localStorage；之後用記憶體值，切換即時生效。 */
export function hydrateVfxFlags(storage?: StorageLike | null): VfxFlagMap {
  if (!hydrated) {
    current = loadVfxFlags(storage)
    hydrated = true
  }
  return current
}

export function getVfxFlags(): VfxFlagMap {
  if (!hydrated) hydrateVfxFlags()
  return current
}

/** 熱路徑用：單一開關是否開啟。 */
export function vfxOn(flag: VfxFlag): boolean {
  return getVfxFlags()[flag] !== false
}

export function setVfxFlag(flag: VfxFlag, on: boolean, storage?: StorageLike | null): VfxFlagMap {
  current = saveVfxFlags({ ...getVfxFlags(), [flag]: on }, storage)
  hydrated = true
  emit()
  return current
}

export function setAllVfx(on: boolean, storage?: StorageLike | null): VfxFlagMap {
  current = saveVfxFlags(allVfxFlags(on), storage)
  hydrated = true
  emit()
  return current
}

export function toggleAllVfxLive(storage?: StorageLike | null): VfxFlagMap {
  return setAllVfx(!isAllVfxOn(getVfxFlags()), storage)
}

export function resetVfxFlags(storage?: StorageLike | null): VfxFlagMap {
  return setAllVfx(true, storage)
}

export function subscribeVfxFlags(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** 測試用：回到未 hydrate 狀態並清空訂閱。 */
export function resetVfxFlagsForTest(): void {
  current = { ...DEFAULT_VFX_FLAGS }
  hydrated = false
  listeners.clear()
  compactUltCurrent = false
  compactUltHydrated = false
  compactUltListeners.clear()
}

// ————————————————— 精簡大招演出開關（獨立持久化，不改動 7 項預設全開 VFX_FLAGS） —————————————————

export const COMPACT_ULT_KEY = "mogong.vfx.compactUlt.v1"

let compactUltCurrent = false
let compactUltHydrated = false
const compactUltListeners = new Set<() => void>()

function emitCompactUlt(): void {
  for (const listener of compactUltListeners) {
    try {
      listener()
    } catch {
      /* 單一訂閱者出錯不影響其他 */
    }
  }
}

export function loadCompactUltCutin(storage?: StorageLike | null): boolean {
  const box = storageOf(storage)
  if (!box) return false
  try {
    return box.getItem(COMPACT_ULT_KEY) === "1"
  } catch {
    return false
  }
}

export function saveCompactUltCutin(on: boolean, storage?: StorageLike | null): boolean {
  const box = storageOf(storage)
  if (box) {
    try {
      box.setItem(COMPACT_ULT_KEY, on ? "1" : "0")
    } catch {
      /* 私隱模式寫入失敗靜默 */
    }
  }
  return on
}

export function isCompactUltCutin(storage?: StorageLike | null): boolean {
  if (!compactUltHydrated) {
    compactUltCurrent = loadCompactUltCutin(storage)
    compactUltHydrated = true
  }
  return compactUltCurrent
}

export function setCompactUltCutin(on: boolean, storage?: StorageLike | null): boolean {
  compactUltCurrent = saveCompactUltCutin(on, storage)
  compactUltHydrated = true
  emitCompactUlt()
  return compactUltCurrent
}

export function subscribeCompactUltCutin(listener: () => void): () => void {
  compactUltListeners.add(listener)
  return () => {
    compactUltListeners.delete(listener)
  }
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches
  } catch {
    return false
  }
}
