import { describe, expect, it } from "vitest"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { TRAIN_COST_PER_HOUR, TRAIN_EXP_PER_HOUR, trainCollect, trainCost, trainStart } from "../src/general/camp.ts"
import { createRoster, deserialize, serialize } from "../src/general/engine.ts"
import drillSource from "../src/ui/city/DrillPanel.tsx?raw"

const T0 = 1_700_000_000_000

function roster() {
  const base = createRoster(GENERAL_CONFIG, T0)
  const extra = GENERAL_CONFIG.pool.find((item) => item.id !== base.generals[0]?.id)
  return {
    ...base,
    generals: [
      ...base.generals,
      {
        id: extra?.id ?? "g_extra",
        name: extra?.name ?? "備將",
        archetype: extra?.archetype ?? "strategist",
        level: 1,
        exp: 0,
        equip: { weapon: null, armor: null, horse: null },
        skills: [],
        recruitedAt: T0,
      },
    ],
  }
}

describe("WP-33 修煉按工時收費", () => {
  it("1／4／8 小時費用按小時線性計", () => {
    expect(trainCost(1)).toEqual({ food: TRAIN_COST_PER_HOUR.food, coin: TRAIN_COST_PER_HOUR.coin })
    expect(trainCost(4)).toEqual({ food: TRAIN_COST_PER_HOUR.food * 4, coin: TRAIN_COST_PER_HOUR.coin * 4 })
    expect(trainCost(8)).toEqual({ food: TRAIN_COST_PER_HOUR.food * 8, coin: TRAIN_COST_PER_HOUR.coin * 8 })
    expect(trainCost(0).food).toBe(TRAIN_COST_PER_HOUR.food)
  })

  it("派遣時記錄預付工時", () => {
    const state = roster()
    const rest = state.generals[1].id
    const started = trainStart(state, rest, 8, T0)
    expect(started.ok).toBe(true)
    expect(started.state.training?.[rest]).toBe(T0)
    expect(started.state.trainPlan?.[rest]).toBe(8)
  })

  it("經驗按預付工時封頂：付 1 小時練足 8 小時只得 1 小時經驗", () => {
    const state = roster()
    const rest = state.generals[1].id
    const started = trainStart(state, rest, 1, T0)
    const done = trainCollect(started.state, rest, GENERAL_CONFIG, 1, T0 + 8 * 3_600_000)
    expect(done.ok).toBe(true)
    expect(done.exp).toBe(TRAIN_EXP_PER_HOUR)
    expect(done.hours).toBe(1)
    expect(done.state.trainPlan?.[rest]).toBeUndefined()
  })

  it("提早領取按實際經過時間結算（不滿預付不退費）", () => {
    const state = roster()
    const rest = state.generals[1].id
    const started = trainStart(state, rest, 8, T0)
    const done = trainCollect(started.state, rest, GENERAL_CONFIG, 1, T0 + 2 * 3_600_000)
    expect(done.ok).toBe(true)
    expect(done.exp).toBe(TRAIN_EXP_PER_HOUR * 2)
  })

  it("舊存檔無 trainPlan 仍可按實際時間結算", () => {
    const state = roster()
    const rest = state.generals[1].id
    const started = trainStart(state, rest, 4, T0)
    const raw = JSON.parse(serialize(started.state)) as { version: number; state: Record<string, unknown> }
    delete raw.state.trainPlan
    const old = deserialize(JSON.stringify(raw), GENERAL_CONFIG)
    if (!old) throw new Error("deserialize failed")
    expect(old.trainPlan).toEqual({})
    const done = trainCollect(old, rest, GENERAL_CONFIG, 1, T0 + 3 * 3_600_000)
    expect(done.ok).toBe(true)
    expect(done.exp).toBe(TRAIN_EXP_PER_HOUR * 3)
  })

  it("面板顯示費用與預付工時文案，且按鈕帶費用標記", () => {
    expect(drillSource).toContain("drill_cost_")
    expect(drillSource).toContain("TRAIN_COST_PER_HOUR")
    expect(drillSource).not.toContain("按預付工時封頂")
    expect(drillSource).not.toContain("需 Lv.20 全功能")
  })
})
