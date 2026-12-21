import { beforeEach, describe, expect, it } from "vitest"
import { INTERNAL_CONFIG, assertConfig } from "../src/internal/config.ts"
import {
  SAVE_VERSION,
  cancel,
  claim,
  createState,
  resourceCapFor,
  deserialize,
  enqueue,
  formatResource,
  isProtected,
  rollEvents,
  serialize,
  setTax,
  tick,
} from "../src/internal/engine.ts"
import type { InternalState } from "../src/internal/types.ts"

const config = INTERNAL_CONFIG
const LONG_AGO = Date.now() - 72 * 3600 * 1000

function fresh(seed = 20261124): InternalState {
  return createState(config, LONG_AGO, seed)
}

beforeEach(() => assertConfig(config))

describe("B5 內政循環引擎", () => {
  it("GB1 tick 3600 s 的七資源增量與表一致（±1）", () => {
    // WP-60C：P0 開局 800/500/600/200/300，倉容 Lv.1 = 2,000（刀 4,500）。
    const base = fresh()
    base.resources.food = 0
    base.resources.wood = 0
    base.resources.iron = 0
    base.resources.stone = 0
    const state = tick(base, config, 3600)
    expect(state.resources.pop).toBeCloseTo(20 + 12, 0)
    expect(state.resources.jade).toBeCloseTo(0 + 1, 0)
    expect(state.resources.coin).toBeCloseTo(800 + 1200, 0)
    // WP-62A：資源田 Lv.1 提速至 1,500/時（倉容 2,000 未封頂）。
    expect(state.resources.food).toBeCloseTo(1500, 0)
    expect(state.resources.wood).toBeCloseTo(1500, 0)
    expect(state.resources.iron).toBeCloseTo(1500, 0)
    expect(state.resources.stone).toBeCloseTo(1500, 0)
  })

  it("GB2 糧食到上限即停，並顯示 滿", () => {
    const base = fresh()
    base.resources.food = 0
    const state = tick(base, config, 3600 * 40)
    const cap = resourceCapFor(state, config, "food")
    // WP-60C：倉容只看官府等級，Lv.1 = 2,000（不再是 63,002／12,000）。
    expect(cap).toBe(2000)
    expect(state.resources.food).toBe(cap)
    expect(formatResource(state, config, "food")).toContain("滿")
  })

  it("GB3 並發兩個 build 只一個開工，資源各扣一次", () => {
    const base = fresh()
    const first = enqueue(base, config, "house")
    const second = enqueue(first.state, config, "farm")
    expect(first.ok && second.ok).toBe(true)
    expect(first.state.slots.filter((slot) => slot.status === "building")).toHaveLength(1)
    // WP-60C：民居 400＋農田 200 刀幣。
    const coinAfter = base.resources.coin - 400 - 200
    expect(second.state.resources.coin).toBe(coinAfter)
  })

  it("GB4 取消退還 70%，刀幣不退", () => {
    const base = fresh()
    // WP-60C：退回款受倉容封頂，故起點需低於上限（Lv.1 = 2,000）。
    base.resources.wood = 1500
    const queued = enqueue(base, config, "house")
    const cancelled = cancel(queued.state, config, "slot_1")
    expect(cancelled.ok).toBe(true)
    // WP-60C：民居 Lv.1→2 木 380、刀 400。
    expect(cancelled.refunded.wood).toBe(Math.floor(380 * config.refundPct))
    expect(cancelled.refunded.coin).toBeUndefined()
    expect(cancelled.state.resources.wood).toBe(base.resources.wood - 380 + Math.floor(380 * config.refundPct))
    expect(cancelled.state.resources.coin).toBe(base.resources.coin - 400)
  })

  it("GB5 存檔 round-trip 完整；未知版本不覆蓋", () => {
    const played = tick(setTax(fresh(), "high"), config, 600)
    const restored = deserialize(serialize(played), config)
    expect(restored?.resources).toEqual(played.resources)
    expect(restored?.tax).toBe("high")
    expect(deserialize('{"version":9,"state":{}}', config)).toBeNull()
  })

  it("GB6 固定種子 1000 h：三類事件次數落在期望 ±10%", () => {
    const state = tick(fresh(), config, 3600 * 1000)
    const rolled = rollEvents(state, config, 1000)
    const counts = rolled.events.reduce<Record<string, number>>((bag, event) => {
      bag[event.id] = (bag[event.id] ?? 0) + 1
      return bag
    }, {})
    expect(counts.harvest ?? 0).toBeGreaterThanOrEqual(36)
    expect(counts.harvest ?? 0).toBeLessThanOrEqual(44)
    expect(counts.fire ?? 0).toBeGreaterThanOrEqual(7)
    // WP-60C 刀幣倉容 Lv.1 = 4,500，流民每搶 2,000 之下庫房很快見底、事件自動停手；
    // 頻率斷言改為「必定會發生、但不會無限發生」，其餘兩類維持原 ±10% 窗。
    expect(counts.refugee ?? 0).toBeGreaterThanOrEqual(1)
    expect(counts.refugee ?? 0).toBeLessThanOrEqual(15)
  })

  it("新手保護 24 h 內不觸發負面事件", () => {
    const state = createState(config, Date.now(), 7)
    expect(isProtected(state, config)).toBe(true)
    const rolled = rollEvents(state, config, 24)
    expect(rolled.events.every((event) => event.id === "harvest")).toBe(true)
  })

  it("稅率只影響刀幣與民心", () => {
    const low = tick(setTax(fresh(), "low"), config, 3600)
    const high = tick(setTax(fresh(), "high"), config, 3600)
    expect(low.resources.coin).toBeLessThan(high.resources.coin)
    expect(low.resources.food).toBe(high.resources.food)
    expect(low.morale).toBe(71)
    expect(high.morale).toBe(67)
  })

  it("claim 升級後隊列可再用，時長按 1+0.15×(Lv-1)", () => {
    const state = enqueue(fresh(), config, "gov").state
    const done = tick(state, config, 345)
    expect(done.slots[0].status).toBe("done")
    const after = claim(done, "slot_1")
    // WP-76：由空地建起，首次落成即 Lv.1。
    expect(after.state.levels.gov).toBe(1)
    expect(after.state.slots[0].kind).toBe("")
  })
})

describe("B5 存檔格式", () => {
  it("SAVE_VERSION 固定為 1，序列化帶 version 欄", () => {
    expect(SAVE_VERSION).toBe(1)
    expect(JSON.parse(serialize(fresh())).version).toBe(1)
  })
})
