import { describe, expect, test } from "vitest"
import {
  allSpriteSlots,
  allySprites,
  bossSprites,
  combatSpriteSlots,
  fieldSprites,
  foeSprites,
} from "../src/art/manifest.ts"
import type { UnitType } from "../src/combat/types.ts"

const UNITS: UnitType[] = ["blade", "halberd", "bow", "shield", "cavalry", "scholar", "beast"]

describe("WP-22A／B1 精靈接入", () => {
  test("我方七兵種各有待機與攻擊姿態，尺寸 512×768", () => {
    for (const type of UNITS) {
      const pair = allySprites[type]
      expect(pair.idle.src).toContain(`/art/sprites/ally_${type}_idle.webp`)
      expect(pair.attack.src).toContain(`/art/sprites/ally_${type}_attack.webp`)
      for (const pose of [pair.idle, pair.attack]) {
        expect(`${pose.width}x${pose.height}`).toBe("512x768")
        expect(pose.format).toBe("webp")
      }
      // key 唯一，避免紋理快取互相覆蓋
      expect(pair.idle.key).not.toBe(pair.attack.key)
    }
  })

  test("敵方七兵種齊備且與我方 key 不衝突", () => {
    const allyKeys = new Set(UNITS.flatMap((type) => [allySprites[type].idle.key, allySprites[type].attack.key]))
    for (const type of UNITS) {
      const foe = foeSprites[type]
      expect(foe.src).toContain(`/art/sprites/foe_${type}.webp`)
      expect(foe.width).toBe(512)
      expect(foe.height).toBe(768)
      expect(allyKeys.has(foe.key)).toBe(false)
    }
  })

  test("三關地貌 1536×1024 且為 JPEG", () => {
    for (const field of ["yecun", "shankou", "qinying"] as const) {
      const slot = fieldSprites[field]
      expect(slot.src).toContain(`/art/fields/${field}_bg.jpg`)
      expect(`${slot.width}x${slot.height}`).toBe("1536x1024")
      expect(slot.format).toBe("jpg")
    }
  })

  test("Boss 立繪 768×1024，與地貌 key 分開", () => {
    const fieldKeys = Object.values(fieldSprites).map((slot) => slot.key)
    for (const field of ["yecun", "shankou", "qinying"] as const) {
      const boss = bossSprites[field]
      expect(`${boss.width}x${boss.height}`).toBe("768x1024")
      expect(fieldKeys.includes(boss.key)).toBe(false)
    }
  })

  test("棋盤只預載 22 個 slot（我方 14＋敵方 7＋地貌 1），Boss 不進首屏", () => {
    const slots = combatSpriteSlots()
    expect(slots).toHaveLength(22)
    const keys = new Set(slots.map((slot) => slot.key))
    expect(keys.has(bossSprites.yecun.key)).toBe(false)
    // 換關卡只換地貌那一格
    const shankou = combatSpriteSlots("shankou")
    expect(shankou).toHaveLength(22)
    expect(shankou.at(-1)?.key).toBe(fieldSprites.shankou.key)
  })

  test("全部精靈 slot key 唯一、src 均為站內路徑", () => {
    const slots = allSpriteSlots()
    expect(slots).toHaveLength(27)
    const keys = slots.map((slot) => slot.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const slot of slots) {
      expect(slot.src.startsWith("/")).toBe(true)
      expect(slot.src).toMatch(/\/art\/(sprites|fields)\//)
    }
  })
})
