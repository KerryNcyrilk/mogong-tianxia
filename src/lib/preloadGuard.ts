/**
 * WP-52：動態模組 chunk 404 自動重整防護。
 *
 * 新版部署後，舊分頁快取的路由 chunk 會失效，報
 * `error loading dynamically imported module`／
 * `Failed to fetch dynamically imported module`。
 * 此模組提供純函式判定與單次重整旗標：30 秒內只准自動重整一次，嚴防無限迴圈。
 */

export const PRELOAD_RELOAD_KEY = "mogong.preloadReload.v1"
export const PRELOAD_RELOAD_WINDOW_MS = 30_000

interface StampStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

const CHUNK_ERROR_PATTERNS = [
  "dynamically imported module",
  "failed to fetch dynamically imported module",
]

/** 判定錯誤訊息是否屬於動態模組載入失敗（chunk 404）。 */
export function isPreloadChunkError(message: unknown): boolean {
  const text =
    typeof message === "string"
      ? message
      : message instanceof Error
        ? message.message
        : String(message ?? "")
  const lower = text.toLowerCase()
  return CHUNK_ERROR_PATTERNS.some((pattern) => lower.includes(pattern))
}

function readStamp(storage: StampStorage | null): number {
  try {
    const raw = storage?.getItem(PRELOAD_RELOAD_KEY) ?? null
    const parsed = raw ? Number(JSON.parse(raw)) : Number.NaN
    return Number.isFinite(parsed) ? parsed : 0
  } catch {
    return 0
  }
}

/** 距離上一次自動重整是否仍在防迴圈視窗內。 */
export function recentPreloadReload(
  storage: StampStorage | null,
  now: number,
  windowMs: number = PRELOAD_RELOAD_WINDOW_MS,
): boolean {
  const stamp = readStamp(storage)
  return stamp > 0 && now - stamp < windowMs
}

/** 記下本次自動重整時間戳。 */
export function markPreloadReloaded(storage: StampStorage | null, now: number): void {
  try {
    storage?.setItem(PRELOAD_RELOAD_KEY, JSON.stringify(now))
  } catch {
    // 私隱模式／寫入失敗時只留記憶體判斷，不影響畫面。
  }
}

/**
 * 是否容許為動態模組失敗自動重整：視窗內已重整過則回 false，避免重整失敗後死循環。
 */
export function shouldAutoReloadForPreload(
  storage: StampStorage | null,
  now: number,
  windowMs: number = PRELOAD_RELOAD_WINDOW_MS,
): boolean {
  return !recentPreloadReload(storage, now, windowMs)
}
