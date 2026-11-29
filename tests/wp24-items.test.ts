import { existsSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, test } from "vitest"
import {
  allItemSlots,
  armorSprites,
  bookSprites,
  boxSprites,
  equipmentSlots,
  expBookSprites,
  frameOf,
  gradeMarks,
  itemFrames,
  mountSprites,
  systemItemSprites,
  weaponSprites,
} from "../src/art/items.ts"

const ROOT = join(process.cwd(), "public")

function pathOf(src: string): string {
  return join(ROOT, src.replace(/^.*\/art\//, "art/").replace(/\?.*$/, ""))
}

/** 直接讀 PNG IHDR，免裝影像庫。 */
function pngSize(path: string): { width: number; height: number } {
  const buf = readFileSync(path)
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

describe("WP-24／B2 裝備與道具圖標（52 檔）", () => {
  test("全部 52 檔已落盤且尺寸與 manifest 一致", () => {
    const slots = allItemSlots()
    expect(slots).toHaveLength(52)
    for (const entry of slots) {
      const path = pathOf(entry.src)
      expect(existsSync(path), entry.src).toBe(true)
      const size = pngSize(path)
      expect(`${size.width}x${size.height}`, entry.key).toBe(`${entry.width}x${entry.height}`)
      expect(statSync(path).size, entry.key).toBeGreaterThan(1_500)
    }
  })

  test("key 唯一，避免紋理快取互相覆蓋", () => {
    const keys = allItemSlots().map((entry) => entry.key)
    expect(new Set(keys).size).toBe(keys.length)
  })

  test("分組數量符合總表：框 5／階標 5／武器 8／護甲 6／兵書 6／坐騎 5／箱 5／經驗 3／系統 9", () => {
    expect(Object.keys(itemFrames)).toHaveLength(5)
    expect(Object.keys(gradeMarks)).toHaveLength(5)
    expect(Object.keys(weaponSprites)).toHaveLength(8)
    expect(Object.keys(armorSprites)).toHaveLength(6)
    expect(Object.keys(bookSprites)).toHaveLength(6)
    expect(Object.keys(mountSprites)).toHaveLength(5)
    expect(Object.keys(boxSprites)).toHaveLength(5)
    expect(Object.keys(expBookSprites)).toHaveLength(3)
    expect(Object.keys(systemItemSprites)).toHaveLength(9)
  })

  test("五階裝備（WP-21B 掉落行囊）正好 30 件", () => {
    expect(equipmentSlots()).toHaveLength(30)
  })

  test("稀有度換框：frameOf 回對應檔名", () => {
    expect(frameOf("white").src).toContain("frame_white.png")
    expect(frameOf("darkgold").src).toContain("frame_darkgold.png")
    for (const tier of ["white", "green", "red", "gold", "darkgold"] as const) {
      expect(`${frameOf(tier).width}x${frameOf(tier).height}`).toBe("128x128")
    }
  })

  test("聲望徽母圖 2048×256 九格、光柱 256×512、圖鑑 tile 256×256", () => {
    expect(`${systemItemSprites.peerageSheet.width}x${systemItemSprites.peerageSheet.height}`).toBe("2048x256")
    expect(`${systemItemSprites.dropGlowGold.width}x${systemItemSprites.dropGlowGold.height}`).toBe("256x512")
    expect(`${systemItemSprites.dropGlowDarkgold.width}x${systemItemSprites.dropGlowDarkgold.height}`).toBe("256x512")
    expect(`${systemItemSprites.codexTile.width}x${systemItemSprites.codexTile.height}`).toBe("256x256")
  })

  test("道具圖標一律透明底（PNG color type 6）", () => {
    for (const entry of allItemSlots()) {
      const buf = readFileSync(pathOf(entry.src))
      // IHDR: width(4) height(4) bitDepth(1) colorType(1) → colorType 位於 byte 25
      expect(buf[25], entry.key).toBe(6)
    }
  })
})
