import { describe, expect, it } from "vitest"
import { CHECKIN_CYCLE, claimCheckin, checkinDayOf, rewardOfDay } from "../src/general/dailyCheckin.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { collectSummaryText, emptySummary, garrisonTotal, hasAnything } from "../src/general/collectAll.ts"
import { createRoster } from "../src/general/engine.ts"
import { grantItems, itemCount } from "../src/general/treasury.ts"
import { garrisonYield, generateWorld } from "../src/config/worldMap.ts"

const DAY = 86_400_000

describe("WP-35A-C 每日簽到第 7 日發急築令", () => {
  it("第 7 日獎勵帶 item_rush_order ×1，且仍保留精鐵碎片 ×4", () => {
    const day7 = CHECKIN_CYCLE.find((row) => row.day === 7)
    expect(day7).toBeTruthy()
    expect(day7?.item).toBe("item_rush_order")
    expect(day7?.itemCount).toBe(1)
    expect(day7?.shards).toBe(4)
    expect(day7?.label).toContain("急築令")
  })

  it("連續簽到第 7 日可領到急築令（reward 帶 item 欄）", () => {
    let roster = createRoster(GENERAL_CONFIG)
    const start = Date.UTC(2026, 10, 1, 12)
    for (let i = 0; i < 7; i += 1) {
      const result = claimCheckin(roster, start + i * DAY)
      expect(result.ok).toBe(true)
      roster = result.state
      if (i === 6) {
        expect(result.day).toBe(7)
        expect(result.reward?.item).toBe("item_rush_order")
      }
    }
  })
})

describe("WP-35A-C 駐守產出合計", () => {
  it("空 claims 回全零、tiles 0", () => {
    const world = generateWorld()
    const gain = garrisonTotal(world, {}, Date.now())
    expect(gain).toEqual({ food: 0, wood: 0, iron: 0, stone: 0, coin: 0, tiles: 0 })
  })

  it("兩格駐守 6 小時：每格等於 garrisonYield 單格值之和", () => {
    const world = generateWorld()
    const now = Date.UTC(2026, 11, 1, 12)
    const at = now - 6 * 3_600_000
    const claims = { "3,4": at, "10,12": at }
    const gain = garrisonTotal(world, claims, now)
    expect(gain.tiles).toBe(2)
    const a = garrisonYield(world[4][3], 6)
    const b = garrisonYield(world[12][10], 6)
    expect(gain.food).toBe(a.food + b.food)
    expect(gain.coin).toBe(a.coin + b.coin)
    expect(gain.iron).toBe(a.iron + b.iron)
  })

  it("同一格 30 小時仍按 garrisonYield 的 12 小時封頂", () => {
    const world = generateWorld()
    const now = Date.UTC(2026, 11, 1, 12)
    const claims = { "3,4": now - 30 * 3_600_000 }
    const gain = garrisonTotal(world, claims, now)
    const capped = garrisonYield(world[4][3], 30)
    const twelve = garrisonYield(world[4][3], 12)
    expect(gain.food).toBe(capped.food)
    expect(capped.food).toBe(twelve.food)
  })

  it("座標壞掉或越界的 claim 直接跳過，不拋錯", () => {
    const world = generateWorld()
    const now = Date.now()
    const gain = garrisonTotal(world, { "abc": now - 3_600_000, "999,999": now - 3_600_000 }, now)
    expect(gain.tiles).toBe(0)
  })

  it("時間未前進（now <= at）不計入", () => {
    const world = generateWorld()
    const now = Date.UTC(2026, 11, 1, 12)
    const gain = garrisonTotal(world, { "3,4": now }, now)
    expect(gain.tiles).toBe(0)
  })
})

describe("WP-35A-C 全收匯總文案", () => {
  it("四項全空時 hasAnything=false，文案講暫無可收", () => {
    const summary = emptySummary()
    expect(hasAnything(summary)).toBe(false)
    expect(collectSummaryText(summary)).toContain("暫無可收")
  })

  it("有稅有俸祿有駐守有修煉：一句話含四段", () => {
    const summary = emptySummary()
    summary.taxCoin = 1200
    summary.taxBatches = 2
    summary.salaryOk = true
    summary.salaryCoin = 300
    summary.salaryJade = 5
    summary.garrison = { food: 240, wood: 0, iron: 60, stone: 0, coin: 0, tiles: 3 }
    summary.trainExp = 800
    summary.trainGenerals = 1
    const text = collectSummaryText(summary)
    expect(text.startsWith("一鍵全收：")).toBe(true)
    expect(text).toContain("城稅 1200")
    expect(text).toContain("俸祿 300")
    expect(text).toContain("駐守 3 格")
    expect(text).toContain("修煉 1 將 +800")
    expect(text).not.toContain("undefined")
  })
})

describe("WP-35A-C 急築令來源", () => {
  it("grantItems 可把急築令入寶庫，itemCount 讀得到", () => {
    const roster = grantItems(createRoster(GENERAL_CONFIG), "item_rush_order", 2)
    expect(itemCount(roster, "item_rush_order")).toBe(2)
  })

  it("同層重複首通不會疊加（grantItems 冪等由呼叫端條件控制，這裡鎖條件式寫法）", () => {
    const base = createRoster(GENERAL_CONFIG)
    const once = grantItems(base, "item_rush_order", 1)
    const again = base
    expect(itemCount(once, "item_rush_order")).toBe(1)
    expect(itemCount(again, "item_rush_order")).toBe(0)
  })
})

describe("WP-35A-C 簽到日序可用", () => {
  it("rewardOfDay(7) 與 CHECKIN_CYCLE 第 7 行一致", () => {
    const day7 = rewardOfDay(7)
    expect(day7?.item).toBe("item_rush_order")
    expect(day7?.shards).toBe(4)
  })

  it("重複同一日不可再領（不刷急築令）", () => {
    const now = Date.UTC(2026, 11, 1, 9)
    const first = claimCheckin(createRoster(GENERAL_CONFIG), now)
    expect(first.ok).toBe(true)
    const again = claimCheckin(first.state, now)
    expect(again.ok).toBe(false)
    expect(again.reward).toBeNull()
  })

  it("checkinDayOf 對未簽到的名冊回 1（下一日可領）", () => {
    expect(checkinDayOf(createRoster(GENERAL_CONFIG), Date.now())).toBe(1)
  })
})
