import { existsSync, readFileSync, statSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "vitest"
import { bossSprites, fieldSprites } from "../src/art/manifest.ts"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")
const LATE = ["linzi", "chuishui", "queu", "julu", "moshou"] as const

/** 讀 JPEG SOF 段取寬高（不引入額外依賴）。 */
function jpegSize(path: string): { width: number; height: number } {
  const buffer = readFileSync(path)
  let offset = 2
  while (offset < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1
      continue
    }
    const marker = buffer[offset + 1]!
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) }
    }
    offset += 2 + buffer.readUInt16BE(offset + 2)
  }
  throw new Error(`no SOF in ${path}`)
}

describe("WP-27B S6–S10 地貌與敵將立繪", () => {
  test("五張地貌落盤為 1536×1024 JPEG，且 manifest 指向自家檔", () => {
    for (const id of LATE) {
      const src = fieldSprites[id].src
      expect(src, id).toBe(`/art/fields/${id}_bg.jpg`)
      const path = join(ROOT, "public", src)
      expect(existsSync(path), path).toBe(true)
      const size = jpegSize(path)
      expect(size.width, id).toBe(1536)
      expect(size.height, id).toBe(1024)
      expect(statSync(path).size, id).toBeGreaterThan(150 * 1024)
    }
  })

  test("五張 Boss 立繪為透明 WebP，manifest 尺寸 768×1024", () => {
    for (const id of LATE) {
      const slot = bossSprites[id]
      expect(slot.src, id).toBe(`/art/sprites/boss_${id}.webp`)
      const path = join(ROOT, "public", slot.src)
      expect(existsSync(path), path).toBe(true)
      const head = readFileSync(path).subarray(0, 16)
      expect(head.subarray(0, 4).toString("ascii"), id).toBe("RIFF")
      expect(head.subarray(8, 12).toString("ascii"), id).toBe("WEBP")
      expect(slot.width).toBe(768)
      expect(slot.height).toBe(1024)
      expect(statSync(path).size, id).toBeGreaterThan(60 * 1024)
    }
  })

  test("不再借用舊關圖檔（十關地貌／立繪各自獨立）", () => {
    const sources = [
      ...Object.values(fieldSprites).map((slot) => slot.src),
      ...Object.values(bossSprites).map((slot) => slot.src),
    ]
    expect(new Set(sources).size).toBe(sources.length)
    expect(sources).toHaveLength(20)
  })
})
