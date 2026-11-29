import { describe, expect, it } from "vitest"
import {
  HOME,
  MAP_SIZE,
  WORLD_SEED,
  canClaim,
  claimCap,
  claimable,
  chebyshev,
  garrisonYield,
  generateWorld,
  marchSeconds,
  ringOf,
  tileAt,
  worldStats,
} from "../src/config/worldMap.ts"

describe("WP-28B 40×40 大地圖", () => {
  it("40×40、主城唯一、同 seed 確定性", () => {
    const a = generateWorld()
    const b = generateWorld()
    expect(a.length).toBe(MAP_SIZE)
    expect(a[0].length).toBe(MAP_SIZE)
    expect(tileAt(a, HOME.x, HOME.y)?.kind).toBe("home")
    expect(worldStats(a).home).toBe(1)
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
    expect(JSON.stringify(generateWorld(WORLD_SEED + 1))).not.toBe(JSON.stringify(a))
  })

  it("四圈切比雪夫邊界", () => {
    expect(ringOf(20 + 6, 20)).toBe("suburb")
    expect(ringOf(20, 20 - 7)).toBe("frontier")
    expect(ringOf(20 + 12, 20)).toBe("frontier")
    expect(ringOf(20 + 13, 20)).toBe("battle")
    expect(ringOf(20 + 18, 20)).toBe("forbidden")
    expect(ringOf(0, 0)).toBe("forbidden")
    expect(chebyshev(1, 1)).toBe(19)
  })

  it("四角秦軍要塞存在", () => {
    const world = generateWorld()
    for (const corner of [[1, 1], [38, 1], [1, 38], [38, 38]]) {
      expect(tileAt(world, corner[0], corner[1])?.kind).toBe("fort")
    }
  })

  it("佔領上限 min(4, 1+floor(Lv/4))", () => {
    expect(claimCap(0)).toBe(1)
    expect(claimCap(3)).toBe(1)
    expect(claimCap(4)).toBe(2)
    expect(claimCap(12)).toBe(4)
    expect(claimCap(20)).toBe(4)
    expect(canClaim(2, 8)).toBe(true)
    expect(canClaim(4, 20)).toBe(false)
  })

  it("行軍耗時 max(15, d×12×supply)", () => {
    expect(marchSeconds(20, 20, 1)).toBe(15)
    expect(marchSeconds(20, 26, 1)).toBe(72)
    expect(marchSeconds(20, 26, 0.68)).toBe(49)
    expect(marchSeconds(0, 0, 1)).toBe(Math.max(15, 240))
  })

  it("駐守產出封頂 12 小時、非資源格回零", () => {
    const world = generateWorld()
    const farm = world.flat().find((tile) => tile.kind === "farm")!
    expect(garrisonYield(farm, 1).food).toBe(40 * farm.tier)
    expect(garrisonYield(farm, 20).food).toBe(40 * farm.tier * 12)
    const empty = world.flat().find((tile) => tile.kind === "empty")!
    expect(garrisonYield(empty, 5)).toEqual({ food: 0, wood: 0, iron: 0, stone: 0, coin: 0 })
    expect(garrisonYield(farm, 0).food).toBe(0)
  })

  it("禁區要塞不可直接佔領", () => {
    const world = generateWorld()
    expect(claimable(tileAt(world, 1, 1)!)).toBe(false)
    expect(claimable(tileAt(world, HOME.x, HOME.y)!)).toBe(false)
    const suburb = world.flat().find((tile) => tile.ring === "suburb" && tile.kind === "farm")!
    expect(claimable(suburb)).toBe(true)
  })
})
