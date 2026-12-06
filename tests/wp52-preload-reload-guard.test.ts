/**
 * WP-52：動態模組 chunk 404 自動重整防護回歸測試。
 */
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import {
  isPreloadChunkError,
  markPreloadReloaded,
  PRELOAD_RELOAD_WINDOW_MS,
  recentPreloadReload,
  shouldAutoReloadForPreload,
} from "../src/lib/preloadGuard.ts"

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8")
const entry = read("../src/main.tsx")
const boundary = read("../src/ui/PaneBoundary.tsx")

function memoryStorage(): { getItem: (key: string) => string | null; setItem: (key: string, value: string) => void; bag: Map<string, string> } {
  const bag = new Map<string, string>()
  return {
    bag,
    getItem: (key) => bag.get(key) ?? null,
    setItem: (key, value) => void bag.set(key, value),
  }
}

describe("WP-52 chunk 404 判定", () => {
  it("辨識動態模組載入失敗訊息（字串／Error 實例）", () => {
    expect(isPreloadChunkError("error loading dynamically imported module: ./assets/browserAll-abc.js")).toBe(true)
    expect(isPreloadChunkError("Failed to fetch dynamically imported module: https://x/y.js")).toBe(true)
    expect(isPreloadChunkError(new Error("dynamically imported module: chunk missing"))).toBe(true)
  })

  it("一般程式錯誤唔會誤判成 chunk 404", () => {
    expect(isPreloadChunkError("SyntaxError: unexpected token")).toBe(false)
    expect(isPreloadChunkError(new Error("cannot read properties of undefined"))).toBe(false)
    expect(isPreloadChunkError(null)).toBe(false)
  })
})

describe("WP-52 單次防迴圈重整", () => {
  const NOW = 1_700_000_000_000

  it("首次容許重整；記下時間戳後 30 秒內唔再重整", () => {
    const storage = memoryStorage()
    expect(shouldAutoReloadForPreload(storage, NOW)).toBe(true)
    markPreloadReloaded(storage, NOW)
    expect(recentPreloadReload(storage, NOW + PRELOAD_RELOAD_WINDOW_MS - 1)).toBe(true)
    expect(shouldAutoReloadForPreload(storage, NOW + PRELOAD_RELOAD_WINDOW_MS - 1)).toBe(false)
  })

  it("超出 30 秒視窗後再次容許重整", () => {
    const storage = memoryStorage()
    markPreloadReloaded(storage, NOW)
    expect(shouldAutoReloadForPreload(storage, NOW + PRELOAD_RELOAD_WINDOW_MS + 1)).toBe(true)
  })

  it("無儲存層時退回容許重整，唔會拋錯", () => {
    expect(shouldAutoReloadForPreload(null, NOW)).toBe(true)
    expect(recentPreloadReload(null, NOW)).toBe(false)
  })
})

describe("WP-52 入口與護欄接線", () => {
  it("入口監聽 vite:preloadError 並走防護旗標", () => {
    expect(entry).toContain('addEventListener("vite:preloadError"')
    expect(entry).toContain("shouldAutoReloadForPreload")
    expect(entry).toContain("markPreloadReloaded")
  })

  it("PaneBoundary 識別動態模組失敗並提示更新重整", () => {
    expect(boundary).toContain("isPreloadChunkError")
    expect(boundary).toContain("遊戲已更新至最新版本，正在重新載入…")
  })
})
