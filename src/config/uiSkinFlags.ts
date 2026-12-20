import { useSyncExternalStore } from "react"

/**
 * WP-54A：建築升級介面皮膚開關。
 * 只影響「升級面板」的呈現，不動任何升級／資源／解鎖邏輯；
 * 關閉即 100% 渲染原本的 `UpgradeDialog`，可直接 `git revert` 抽走整個羊皮紙目錄。
 */
export interface UiSkinFlags {
  /** 羊皮紙新版升級介面；預設開啟，可於設定浮卡或 `?dev=1` 控制台切回經典原版。 */
  parchmentUpgradeUi: boolean
}

export const UI_SKIN_KEY = "mogong.uiSkin.v1"

const DEFAULTS: UiSkinFlags = { parchmentUpgradeUi: true }
const CLASSIC_SNAPSHOT: UiSkinFlags = { parchmentUpgradeUi: false }
const PARCHMENT_SNAPSHOT: UiSkinFlags = { parchmentUpgradeUi: true }

let cache: UiSkinFlags | null = null
const listeners = new Set<() => void>()

/** 解析網址 `?skin=classic`（回退經典原版）或 `?skin=sanguo`／`parchment`（三國宣紙新版）。 */
export function parseUiSkinQuery(search: string): boolean | null {
  if (!search) return null
  try {
    const raw = new URLSearchParams(search).get("skin")?.toLowerCase()
    if (raw === "classic") return false
    if (raw === "sanguo" || raw === "parchment") return true
    return null
  } catch {
    return null
  }
}

function queryOverride(): boolean | null {
  try {
    if (typeof window === "undefined" || typeof window.location?.search !== "string") return null
    return parseUiSkinQuery(window.location.search)
  } catch {
    return null
  }
}

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage
  } catch {
    return null
  }
}

function parse(raw: string | null): UiSkinFlags {
  if (!raw) return { ...DEFAULTS }
  try {
    const data = JSON.parse(raw) as Partial<UiSkinFlags> | null
    return {
      parchmentUpgradeUi: typeof data?.parchmentUpgradeUi === "boolean" ? data.parchmentUpgradeUi : DEFAULTS.parchmentUpgradeUi,
    }
  } catch {
    return { ...DEFAULTS }
  }
}

export function readUiSkinFlags(): UiSkinFlags {
  const override = queryOverride()
  if (override === false) return CLASSIC_SNAPSHOT
  if (override === true) return PARCHMENT_SNAPSHOT
  if (cache) return cache
  cache = parse(storage()?.getItem(UI_SKIN_KEY) ?? null)
  return cache
}

function emit(): void {
  for (const listener of listeners) listener()
}

export function setUiSkinFlag<K extends keyof UiSkinFlags>(key: K, value: UiSkinFlags[K]): UiSkinFlags {
  const next: UiSkinFlags = { ...readUiSkinFlags(), [key]: value }
  cache = next
  try {
    storage()?.setItem(UI_SKIN_KEY, JSON.stringify(next))
  } catch {
    // 私隱模式或配額爆滿：只改記憶體值，本輪照樣生效。
  }
  emit()
  return next
}

export function toggleParchmentUpgradeUi(): boolean {
  return setUiSkinFlag("parchmentUpgradeUi", !readUiSkinFlags().parchmentUpgradeUi).parchmentUpgradeUi
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** 檢查網址是否顯式指定 `?skin=classic` 經典回退。 */
export function isClassicSkinSearch(search?: string): boolean {
  const raw = search ?? (typeof window !== "undefined" ? window.location.search : "")
  if (!raw) return false
  return new URLSearchParams(raw).get("skin") === "classic"
}

/** 三國寫實水墨 HUD 是否啟用：受 `parchmentUpgradeUi` 與 `?skin=classic` 雙重控制。 */
export function isSanguoHudActive(flags?: UiSkinFlags, search?: string): boolean {
  if (isClassicSkinSearch(search)) return false
  return (flags ?? readUiSkinFlags()).parchmentUpgradeUi
}

/** 感知皮膚開關的 hook；切換即時重繪，不需重整。 */
export function useUiSkinFlags(): UiSkinFlags {
  return useSyncExternalStore(subscribe, readUiSkinFlags, readUiSkinFlags)
}

/** 感知三國水墨 HUD 狀態的 hook；關閉 `parchmentUpgradeUi` 或掛 `?skin=classic` 即回退經典原版。 */
export function useSanguoHudActive(): boolean {
  const flags = useUiSkinFlags()
  return isSanguoHudActive(flags)
}

/** 戰鬥底部「玄檀雕銅戰鼓臺」技能欄三國寫實水墨皮膚是否啟用；受 `?skin=classic` 與 `parchmentUpgradeUi` 雙重控制。 */
export function isSanguoBattleBarActive(flags?: UiSkinFlags, search?: string): boolean {
  return isSanguoHudActive(flags, search)
}

/** 感知戰鬥技能欄三國水墨皮膚的 hook；掛 `?skin=classic` 即完整回退原版木框樣式。 */
export function useSanguoBattleBarActive(): boolean {
  const flags = useUiSkinFlags()
  return isSanguoBattleBarActive(flags)
}
