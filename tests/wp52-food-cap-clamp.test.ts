import { describe, expect, it } from "vitest"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import {
  capOf,
  createState,
  deserialize,
  resourceCapFor,
  rollEvents,
  serialize,
  tick,
} from "../src/internal/engine.ts"
import { withResource } from "../src/dev/devOverrides.ts"
import type { InternalState } from "../src/internal/types.ts"

const config = INTERNAL_CONFIG
const LONG_AGO = Date.now() - 72 * 3600 * 1000

function fresh(seed = 20261124): InternalState {
  return createState(config, LONG_AGO, seed)
}

const FOOD_DEF = config.resources.find((def) => def.key === "food")!
/** 舊版定義上限（WP-52 回壓門檻沿用）。 */
const LEGACY_FOOD_CAP = capOf(FOOD_DEF)
/** WP-57A：Lv.1 農田＋Lv.1 官府的新倉容（12,000）。 */
const FOOD_CAP = resourceCapFor(fresh(), config, "food")
const WOOD_CAP = resourceCapFor(fresh(), config, "wood")

describe("WP-52 糧食溢出封頂", () => {
  it("Lv.1 農田 1 小時糧食增量落在合理區間（WP-62A 時產 1,500，唔會爆量）", () => {
    const base = fresh()
    base.resources.food = 0
    const state = tick(base, config, 3600)
    const gain = state.resources.food
    expect(gain).toBeGreaterThanOrEqual(1200)
    expect(gain).toBeLessThanOrEqual(1700)
    expect(state.resources.food).toBeLessThanOrEqual(FOOD_CAP)
  })

  it("離線補算 12 小時糧食唔破上限，gain 受時產與倍率約束", () => {
    const base = fresh()
    base.resources.food = 0
    const state = tick(base, config, 12 * 3600)
    expect(state.resources.food).toBeLessThanOrEqual(FOOD_CAP)
    // 時產 480、春季 +30%、民心加成上限 1.1，12 小時理論上限約 8,000 上下。
    expect(state.resources.food).toBeLessThanOrEqual(480 * 12 * 1.3 * 1.1)
  })

  it("長時間自然產出一律封頂在倉庫上限，唔會無限突破", () => {
    const base = fresh()
    base.resources.food = 0
    base.resources.wood = 0
    const state = tick(base, config, 3600 * 24 * 30)
    expect(state.resources.food).toBe(FOOD_CAP)
    expect(state.resources.wood).toBeLessThanOrEqual(WOOD_CAP)
  })

  it("豐收事件連環加成亦唔會把糧食推出上限", () => {
    const seed = fresh()
    seed.resources.food = 0
    const base = tick(seed, config, 3600)
    const rolled = rollEvents(base, config, 240)
    expect(rolled.state.resources.food).toBeLessThanOrEqual(FOOD_CAP)
  })

  it("withResource 入庫超額時封頂，且唔會反抬等級鏡像撐高上限", () => {
    const state = fresh()
    const capped = withResource(state, config, "food", state.resources.food + FOOD_CAP * 2)
    expect(capped.resources.food).toBe(FOOD_CAP)
    expect(capped.levels.food).toBe(state.levels.food)
    expect(resourceCapFor(capped, config, "food")).toBe(FOOD_CAP)
  })

  it("舊存檔溢出庫存（food > cap×2）載入時安全回壓上限，膨脹等級一併還原", () => {
    const broken = fresh()
    broken.resources.food = LEGACY_FOOD_CAP * 3
    broken.levels.food = 461
    const restored = deserialize(serialize(broken), config)
    expect(restored).not.toBeNull()
    expect(restored!.resources.food).toBe(LEGACY_FOOD_CAP)
    expect(restored!.levels.food).toBe(FOOD_DEF.cap!.levels)
  })

  it("正常庫存（未達上限兩倍）遷移時原樣保留，唔會誤壓", () => {
    const state = fresh()
    const restored = deserialize(serialize(state), config)
    expect(restored!.resources.food).toBe(state.resources.food)
    expect(restored!.levels.food).toBe(state.levels.food)
  })

  it("舊存檔既有超高存量（人口／刀幣）經 tick 保留原值，唔向下截斷蒸發", () => {
    const legacy = fresh()
    legacy.resources.pop = 4800
    legacy.resources.coin = 45000
    const ticked = tick(legacy, config, 3600)
    expect(ticked.resources.pop).toBe(4800)
    expect(ticked.resources.coin).toBe(45000)
  })

  it("介於上限與上限兩倍之間的糧食遷移時保留，唔會誤回壓", () => {
    const state = fresh()
    state.resources.food = Math.floor(LEGACY_FOOD_CAP * 1.5)
    const restored = deserialize(serialize(state), config)
    expect(restored!.resources.food).toBe(Math.floor(LEGACY_FOOD_CAP * 1.5))
  })
})
