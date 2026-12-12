import { describe, expect, test } from "vitest"
import {
  allSpriteSlots,
  allySprites,
  bossSprites,
  boardTile,
  chromeSprites,
  combatSpriteSlots,
  fieldSprites,
  foeSprites,
  overlaySprites,
  uiSpriteSlots,
} from "../src/art/manifest.ts"
import type { UnitType } from "../src/combat/types.ts"

const UNITS: UnitType[] = ["blade", "halberd", "bow", "shield", "cavalry", "scholar", "beast"]

describe("WP-22A／B1 精靈接入", () => {
  test("我方七兵種各有待機與攻擊姿態，尺寸 1024×768 WebP", () => {
    for (const type of UNITS) {
      const pair = allySprites[type]
      expect(pair.idle.src).toContain(`/art/sprites/ally_${type}_idle_2x.webp`)
      expect(pair.attack.src).toContain(`/art/sprites/ally_${type}_attack_2x.webp`)
      for (const pose of [pair.idle, pair.attack]) {
        expect(`${pose.width}x${pose.height}`).toBe("1024x768")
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
      expect(foe.src).toContain(`/art/sprites/foe_${type}_2x.webp`)
      expect(foe.width).toBe(1024)
      expect(foe.height).toBe(768)
      expect(foe.format).toBe("webp")
      expect(allyKeys.has(foe.key)).toBe(false)
    }
  })

  test("Phase 1 三關地貌改指共用無格線沙場 1536×1024 WebP", () => {
    for (const field of ["yecun", "shankou", "qinying"] as const) {
      const slot = fieldSprites[field]
      expect(slot.src).toContain("/art/fields/sand_field_1536x1024.webp")
      expect(`${slot.width}x${slot.height}`).toBe("1536x1024")
      expect(slot.format).toBe("webp")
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
    // WP-27A 開 S6–S10：距 22＋9 地貌＋10 Boss＝41
    expect(slots).toHaveLength(41)
    const keys = slots.map((slot) => slot.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const slot of slots) {
      expect(slot.src.startsWith("/")).toBe(true)
      expect(slot.src).toMatch(/\/art\/(sprites|fields)\//)
    }
  })
})

describe("WP-22B 餘下 12 檔（tile／overlay／chrome）", () => {
  test("地面 tile 64×64 與 CELL 對齊，PNG 且 src 在 /art/fields/", () => {
    expect(`${boardTile.width}x${boardTile.height}`).toBe("64x64")
    expect(boardTile.format).toBe("png")
    expect(boardTile.src).toContain("/art/fields/grid_tile.png")
  })

  test("overlay 四檔 128×128 PNG，key 不與精靈衝突", () => {
    const spriteKeys = new Set(allSpriteSlots().map((slot) => slot.key))
    const overlayKeys = Object.values(overlaySprites).map((slot) => slot.key)
    expect(overlayKeys).toHaveLength(4)
    expect(new Set(overlayKeys).size).toBe(4)
    for (const slot of Object.values(overlaySprites)) {
      expect(`${slot.width}x${slot.height}`).toBe("128x128")
      expect(slot.format).toBe("png")
      expect(spriteKeys.has(slot.key)).toBe(false)
    }
  })

  test("chrome 四件尺寸照總表：480×96／256×32／480×96／640×800", () => {
    const expectSize: Record<string, string> = {
      initiative: "480x96",
      hp: "256x32",
      buttons: "480x96",
      log: "640x800",
    }
    for (const [name, slot] of Object.entries(chromeSprites)) {
      expect(`${slot.width}x${slot.height}`).toBe(expectSize[name])
      expect(slot.format).toBe("webp")
      expect(slot.src).toContain(`/art/chrome/${name}.webp`)
    }
  })

  test("uiSpriteSlots 共 9 檔（tile 1＋overlay 4＋chrome 4）且 key 唯一", () => {
    const slots = uiSpriteSlots()
    expect(slots).toHaveLength(9)
    const keys = slots.map((slot) => slot.key)
    expect(new Set(keys).size).toBe(9)
  })
})
