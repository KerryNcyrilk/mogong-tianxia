/**
 * WP-38 天下大地圖「山河卷」總開關（網址旗標回退保護）。
 *
 * 預設開啟（`true`）；帶 `?worldMap=0`（或 `false`／`off`）時，
 * 100% 回退舊版 40×40 網格 `WorldMapPanel`，零殘留、零報錯。
 */

export function parseWorldMapFlag(search?: string | null): boolean {
  if (!search) return true
  try {
    const raw = new URLSearchParams(search).get("worldMap")?.trim().toLowerCase()
    if (!raw) return true
    if (raw === "0" || raw === "false" || raw === "off" || raw === "legacy") return false
    if (raw === "1" || raw === "true" || raw === "on" || raw === "scroll") return true
    return true
  } catch {
    return true
  }
}

export function isWorldScrollMapEnabled(search?: string): boolean {
  if (typeof search === "string") return parseWorldMapFlag(search)
  try {
    if (typeof window === "undefined" || typeof window.location?.search !== "string") return true
    return parseWorldMapFlag(window.location.search)
  } catch {
    return true
  }
}

/** 開發除錯模式（`?dev=1`）：開放山河卷一鍵立即結算測試按鈕。 */
export function isWorldDevMode(search?: string): boolean {
  try {
    const raw =
      typeof search === "string"
        ? search
        : typeof window !== "undefined" && typeof window.location?.search === "string"
          ? window.location.search
          : ""
    return new URLSearchParams(raw).get("dev") === "1"
  } catch {
    return false
  }
}
