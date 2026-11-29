import { existsSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, test } from "vitest"
import { allSpriteSlots, reserveBossSprites, reserveFieldSprites } from "../src/art/manifest.ts"

const ROOT = join(process.cwd(), "public")

function fileSize(src: string): number {
  const rel = src.replace(/^.*\/art\//, "art/").replace(/\?.*$/, "")
  const path = join(ROOT, rel)
  expect(existsSync(path)).toBe(true)
  return statSync(path).size
}

describe("WP-23 S4／S5 預留素材（函谷關／咸陽宮）", () => {
  test("兩張 Boss 立繪已落盤，768×1024 透明 webp", () => {
    for (const entry of Object.values(reserveBossSprites)) {
      expect(`${entry.width}x${entry.height}`).toBe("768x1024")
      expect(entry.format).toBe("webp")
      expect(entry.src).toContain("/art/sprites/boss_")
      expect(fileSize(entry.src)).toBeGreaterThan(20_000)
    }
  })

  test("兩張地貌已落盤，1536×1024 jpg", () => {
    for (const entry of Object.values(reserveFieldSprites)) {
      expect(`${entry.width}x${entry.height}`).toBe("1536x1024")
      expect(entry.format).toBe("jpg")
      expect(entry.src).toContain("/art/fields/")
      expect(fileSize(entry.src)).toBeGreaterThan(80_000)
    }
  })

  test("預留素材不入首屏／棋盤載入清單（三關主線未擴到 S4–S5）", () => {
    const keys = allSpriteSlots().map((entry) => entry.key)
    for (const entry of Object.values(reserveBossSprites)) expect(keys).not.toContain(entry.key)
    for (const entry of Object.values(reserveFieldSprites)) expect(keys).not.toContain(entry.key)
  })

  test("key 命名沿用 field.*／boss.*，日後可無痛併入 FieldId", () => {
    expect(reserveFieldSprites.hangu.key).toBe("field.hangu")
    expect(reserveFieldSprites.xianyang.key).toBe("field.xianyang")
    expect(reserveBossSprites.hangu.key).toBe("boss.hangu")
    expect(reserveBossSprites.xianyang.key).toBe("boss.xianyang")
  })
})
