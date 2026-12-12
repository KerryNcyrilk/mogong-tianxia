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
  test("Phase 1 戰場改指共用沙場；五張舊 JPEG 仍留在庫且為 1536×1024", () => {
    for (const id of LATE) {
      expect(fieldSprites[id].src, id).toBe("/art/fields/sand_field_1536x1024.webp")
      expect(fieldSprites[id].format, id).toBe("webp")
      const historical = join(ROOT, "public", "art", "fields", `${id}_bg.jpg`)
      expect(existsSync(historical), historical).toBe(true)
      const size = jpegSize(historical)
      expect(size.width, id).toBe(1536)
      expect(size.height, id).toBe(1024)
      expect(statSync(historical).size, id).toBeGreaterThan(150 * 1024)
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

  test("Boss 立繪仍十張各自獨立；Phase 1 地貌共用一張沙場，不是互借舊 jpg", () => {
    const bosses = Object.values(bossSprites).map((slot) => slot.src)
    expect(new Set(bosses).size).toBe(bosses.length)
    expect(bosses).toHaveLength(10)
    const fields = Object.values(fieldSprites).map((slot) => slot.src)
    expect(new Set(fields).size).toBe(1)
    expect(fields[0]).toBe("/art/fields/sand_field_1536x1024.webp")
    for (const id of ["yecun", "shankou", "qinying", "hangu", "xianyang", ...LATE]) {
      expect(existsSync(join(ROOT, "public", "art", "fields", `${id}_bg.jpg`)), id).toBe(true)
    }
  })
})
