import { existsSync, statSync } from "node:fs"
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { V3_ART_SIZE, WIDE_WORLD } from "../src/ui/city/rects.ts"

const screen = readFileSync(new URL("../src/ui/city/CityScreen.tsx", import.meta.url), "utf8")

describe("WP-47 底圖拉滿：超寬延伸版", () => {
  it("核心 2496×1440 必須置中，左右留邊相等", () => {
    expect((WIDE_WORLD.w - V3_ART_SIZE.w) / 2).toBe(WIDE_WORLD.margin)
  })

  it("延伸版寬度足夠覆蓋 2.68:1 的超寬可用區（contain 縮放下 artW = w × mapH / 1440）", () => {
    // contain 縮放高度受限時 k = mapH / 1440，artW = w × k，要 ≥ mapW ⇒ mapW/mapH ≤ w/1440。
    expect(WIDE_WORLD.w / V3_ART_SIZE.h).toBeGreaterThan(2.68)
  })

  it("高度足夠在寬度受限（窄屏）時仍鋪滿：h / 1440 ≥ 1 / 1.25", () => {
    expect(WIDE_WORLD.h / V3_ART_SIZE.h).toBeGreaterThan(1 / 1.25)
  })

  it("上方預留天空帶，令 16:10 等常見比例都鋪得滿", () => {
    expect(WIDE_WORLD.padTop).toBeGreaterThan(0)
    expect(WIDE_WORLD.padTop + V3_ART_SIZE.h).toBeLessThan(WIDE_WORLD.h)
  })

  it("世界層用延伸版鋪底，並扣回 padTop／margin", () => {
    expect(screen).toContain('data-ui-id="v3_world_wide"')
    expect(screen).toContain("WIDE_WORLD.padTop * worldK")
    expect(screen).toContain("WIDE_WORLD.margin * worldK")
  })

  it("延伸版檔案存在且尺寸合理（<3MB，避免拖慢首屏）", () => {
    const file = new URL(`../public${WIDE_WORLD.src}`, import.meta.url)
    expect(existsSync(file)).toBe(true)
    expect(statSync(file).size).toBeLessThan(3 * 1024 * 1024)
  })
})
