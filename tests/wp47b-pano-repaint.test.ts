import { existsSync, statSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { V3_ART_SIZE, WIDE_WORLD } from "../src/ui/city/rects.ts"

const file = (p: string) => new URL(`../public${p}`, import.meta.url)
const evidence = (p: string) => new URL(`../docs/evidence/${p}`, import.meta.url)

describe("WP-47B 底圖重繪：AI 補畫外圍＋核心原樣回貼", () => {
  it("世界層指向色調校正版 v13，不再用鏡射延伸的 v11", () => {
    expect(WIDE_WORLD.src).toContain("v13_pano_4096x2000")
    expect(WIDE_WORLD.src).not.toContain("v11_pano")
  })

  it("v11 鏡射延伸檔已移除，避免死資源（重複屋頂就是它造成的）", () => {
    expect(existsSync(file("/art/v3/city_full_base_v11_pano_4096x2000.jpg"))).toBe(false)
  })

  it("重繪版仍是 4096×2000，核心置中 800/280 的幾何不變", () => {
    expect(WIDE_WORLD.w).toBe(4096)
    expect(WIDE_WORLD.h).toBe(2000)
    expect(WIDE_WORLD.margin).toBe((4096 - V3_ART_SIZE.w) / 2)
    expect(WIDE_WORLD.padTop).toBe((2000 - V3_ART_SIZE.h) / 2)
  })

  it("重繪版檔案存在且 <3MB（首屏負擔），並明顯比純色佔位圖有細節", () => {
    const f = file(WIDE_WORLD.src)
    expect(existsSync(f)).toBe(true)
    const bytes = statSync(f).size
    expect(bytes).toBeGreaterThan(900 * 1024)
    expect(bytes).toBeLessThan(3 * 1024 * 1024)
  })

  it("證據包齊備（實機比例、設計基準、全景整張）", () => {
    expect(existsSync(evidence("WP47B-PANO-REPAINT/README.md"))).toBe(true)
    expect(existsSync(evidence("WP47B-PANO-REPAINT/01-city-3780x1478.jpg"))).toBe(true)
    expect(existsSync(evidence("WP47B-PANO-REPAINT/02-city-1512x982.jpg"))).toBe(true)
    expect(existsSync(evidence("WP47B-PANO-REPAINT/03-pano-full.jpg"))).toBe(true)
  })
})
