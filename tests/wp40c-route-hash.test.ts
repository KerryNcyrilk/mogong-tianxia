import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { readRoute } from "../src/App.tsx"

/** WP-40C：GitHub Pages 子路徑下的路由修復（/battle 404 + 前綴判斷失效）。 */
describe("WP-40C 子路徑路由", () => {
  it("hash 優先：#battle / #/battle 均入戰鬥切片", () => {
    expect(readRoute("/mogong-tianxia/", "#battle")).toBe("battle")
    expect(readRoute("/mogong-tianxia/", "#/battle")).toBe("battle")
    expect(readRoute("/", "#battle/")).toBe("battle")
  })

  it("hash 指定主城即主城", () => {
    expect(readRoute("/mogong-tianxia/battle", "#city")).toBe("city")
  })

  it("無 hash 時容錯舊路徑：尾段 battle 才算戰鬥", () => {
    expect(readRoute("/battle", "")).toBe("battle")
    expect(readRoute("/mogong-tianxia/battle", "")).toBe("battle")
    expect(readRoute("/mogong-tianxia/", "")).toBe("city")
    expect(readRoute("/mogong-tianxia/city", "")).toBe("city")
  })

  it("CityScreen 競技入口走 BASE_URL + hash，不再絕對 /battle", () => {
    const src = readFileSync(new URL("../src/ui/city/CityScreen.tsx", import.meta.url), "utf8")
    expect(src).not.toContain('window.location.assign("/battle")')
    expect(src.match(/BASE_URL\}#battle/g)?.length).toBe(2)
  })

  it("戰鬥切片返回主城用 #city，不寫死 /city", () => {
    const src = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8")
    expect(src).toContain('href="#city"')
    expect(src).not.toContain('href="/city"')
  })
})
