import { describe, expect, test } from "vitest"
import {
  GENERALS75,
  GENERAL75_BY_ID,
  TIERS75,
  TIER75_META,
  byTier75,
  general75ByName,
  general75Of,
  pool75ForTavern,
  stats75Of,
  tierCounts75,
  unlockedAt75,
} from "../src/config/generals75.ts"
import { BASE_STATS, DARKGOLD_GROWTH } from "../src/config/generals2009.ts"

describe("WP-27A 戰國／先秦名將池（原 75 名 ＋ Item 34 新增 3 暗金女將 ＝ 78 名）", () => {
  test("總數 78、五檔嚴格 13／10／10／15／30", () => {
    // Item 34 新增 3 名頂尖暗金女將（越女·阿青／婦好／鍾離春），總數 75 → 78、暗金 10 → 13。
    expect(GENERALS75).toHaveLength(78)
    expect(tierCounts75()).toEqual({ darkgold: 13, gold: 10, red: 10, red2: 15, white: 30 })
  })

  test("id 與姓名唯一，查表回同一筆", () => {
    const ids = new Set(GENERALS75.map((entry) => entry.id))
    const names = new Set(GENERALS75.map((entry) => entry.name))
    expect(ids.size).toBe(78)
    expect(names.size).toBe(78)
    for (const entry of GENERALS75) {
      expect(general75Of(entry.id)).toBe(entry)
      expect(general75ByName(entry.name)).toBe(entry)
    }
    expect(Object.keys(GENERAL75_BY_ID)).toHaveLength(78)
  })

  test("派單點名的暗金十三將與金十字全在", () => {
    const dark = byTier75("darkgold").map((entry) => entry.name)
    expect(dark).toEqual([
      "墨翟", "白起", "李牧", "王翦", "廉頗", "孫臏", "吳起", "樂毅", "龐涓", "田單",
      "越女·阿青", "婦好", "鍾離春",
    ])
    const gold = byTier75("gold").map((entry) => entry.name)
    expect(gold).toEqual(["趙奢", "蒙恬", "蒙驁", "王賁", "商鞅", "張儀", "蘇秦", "范雎", "信陵君", "春申君"])
    const red = byTier75("red").map((entry) => entry.name)
    expect(red).toEqual(["荊軻", "項燕", "司馬錯", "公輸般", "禽滑釐", "劇辛", "田忌", "晉鄙", "蒙武", "李信"])
    expect(byTier75("red2").map((entry) => entry.name)).toContain("莊蹻")
  })

  test("成長倍率與酒館門檻符合五檔定義", () => {
    for (const meta of TIERS75) {
      const row = TIER75_META[meta.id]
      expect(row.label).toBe(meta.label)
      expect(row.growth).toBe(meta.growth)
      for (const entry of byTier75(meta.id)) {
        expect(entry.growth, entry.name).toBe(meta.growth)
        expect(entry.tavernLevel, entry.name).toBe(meta.tavernLevel)
      }
    }
  })

  test("酒館解鎖：Lv.1 → 30、Lv.2 → 45、Lv.3 → 55、Lv.5 → 65、Lv.10 → 78", () => {
    expect(pool75ForTavern(0)).toHaveLength(0)
    expect(pool75ForTavern(1)).toHaveLength(30)
    expect(pool75ForTavern(2)).toHaveLength(45)
    expect(pool75ForTavern(3)).toHaveLength(55)
    expect(pool75ForTavern(5)).toHaveLength(65)
    expect(pool75ForTavern(9)).toHaveLength(65)
    expect(pool75ForTavern(10)).toHaveLength(78)
    expect(pool75ForTavern(99)).toHaveLength(78)
    expect(pool75ForTavern(Number.NaN)).toHaveLength(0)
    expect(unlockedAt75(10)).toHaveLength(13)
    expect(unlockedAt75(4)).toHaveLength(0)
  })

  test("六維：Lv.1 即底座，Lv.11 按 growth 成長；倍率越低長得越慢", () => {
    const mozi = general75Of(GENERALS75.find((entry) => entry.name === "墨翟")!.id)!
    expect(mozi.system).toBe("strategist")
    expect(stats75Of(mozi, 1)).toEqual({ ...BASE_STATS, level: 1 })
    const grown = stats75Of(mozi, 11)
    expect(grown.int).toBe(BASE_STATS.int + Math.round(DARKGOLD_GROWTH.strategist.int * 1) * 10)
    expect(grown.atk).toBe(BASE_STATS.atk + Math.round(DARKGOLD_GROWTH.strategist.atk * 1) * 10)

    const guard = general75Of(GENERALS75.find((entry) => entry.name === "玄甲親衛長")!.id)!
    expect(guard.tier).toBe("white")
    const heavy = stats75Of(mozi, 11).int - BASE_STATS.int
    const light = stats75Of(guard, 11).int - BASE_STATS.int
    expect(light).toBeLessThan(heavy)
    expect(stats75Of(guard, 0).level).toBe(1)
  })
})
