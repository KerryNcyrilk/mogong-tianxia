/**
 * WP-62C：早期資源結構微調、四田完工即時收成獎勵與官府軟前置。
 *
 * 三組契約：
 *   ① S1–S3 首通木／石／鐵收窄約 40%（刀幣／糧草全額保留），S1→S2 零空窗不變量仍成立；
 *   ② 四田（農田／森林／石窟／礦山）升級完工即時發放「新等級 15 分鐘產量」，
 *      在線完工、離線完工、近倉容上限三種情境均正確入賬（overflow-safe，不被倉頂吞掉）；
 *   ③ 官府 Lv.1→2 無前置；Lv.2→3 需四田 Lv.2；Lv.3→4 需四田 Lv.3。
 */
import { describe, expect, it } from "vitest"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { claim, createState, deserialize, enqueue, serialize } from "../src/internal/engine.ts"
import type { InternalState, QueueSlot, ResourceKey } from "../src/internal/types.ts"
import {
  FACILITIES,
  RESOURCE_FIELD_IDS,
  fieldProductKey,
  govFieldPrereqRows,
  instantHarvestFor,
  productionPerHour,
} from "../src/config/facilities.ts"
import {
  FIRST_CLEAR_RESOURCE_TRIM,
  INSTANT_HARVEST_HOURS,
  STAGE_PACING,
  STAGE_REPEAT_NET_MULTIPLIER,
  coinRateAt,
  instantHarvestGain,
  stageExpectedReplenishCost,
  stageFirstClearPack,
  stageRepeatDropValue,
} from "../src/config/economyCurves.ts"
import { FORMAL_START } from "../src/general/startProfile.ts"
import { TUTORIAL_STEPS, tutorialBuildSpec } from "../src/config/tutorial.ts"
import { priceForMen } from "../src/dev/devOverrides.ts"
import { buildCostForLevel, WIN_COIN_PER_ENEMY } from "../src/balance/wp13.ts"
import { STAGE_FIELD_THRESHOLD } from "../src/config/economyCurves.ts"

const T0 = 1700000000000
const RES_KEYS = ["coin", "food", "wood", "iron", "stone"] as const

function labelOf(id: string): string {
  return FACILITIES.find((item) => item.id === id)?.label ?? id
}

/** 造一個「已完工待領」的建造欄位（等同在線 tick 到 0 或離線到期後重載的狀態）。 */
function stateWithDoneSlot(levels: Record<string, number>, kind: string, levelAtStart: number): InternalState {
  const base = createState(INTERNAL_CONFIG, T0)
  const slot: QueueSlot = {
    ...base.slots[0]!,
    id: "slot_1",
    kind,
    label: labelOf(kind),
    levelAtStart,
    seconds: 10,
    remaining: 0,
    elapsed: 10,
    status: "done",
    paid: {},
  }
  return { ...base, levels: { ...base.levels, ...levels }, slots: [slot, ...base.slots.slice(1)] }
}

function withResources(state: InternalState, bag: Partial<Record<ResourceKey, number>>): InternalState {
  return { ...state, resources: { ...state.resources, ...bag } }
}

describe("WP-62C ①：S1–S3 首通木／石／鐵收窄約 40%，刀幣與糧草全額保留", () => {
  const cases = [
    { id: "s_yecun", before: { coin: 2800, food: 1800, wood: 1800, iron: 1000, stone: 1200 }, after: { coin: 2800, food: 1800, wood: 1050, iron: 600, stone: 700 } },
    { id: "s_shankou", before: { coin: 5500, food: 3500, wood: 3500, iron: 2000, stone: 2500 }, after: { coin: 5500, food: 3500, wood: 2100, iron: 1200, stone: 1500 } },
    { id: "s_qinying", before: { coin: 9000, food: 5500, wood: 5500, iron: 3500, stone: 4200 }, after: { coin: 9000, food: 5500, wood: 3300, iron: 2100, stone: 2500 } },
  ] as const

  it("首通禮包精準：木／石／鐵各減約 40%，刀幣與糧草分毫不減", () => {
    for (const row of cases) {
      const pack = stageFirstClearPack(row.id)!
      expect(pack, row.id).toEqual(row.after)
      expect(pack.coin).toBe(row.before.coin)
      expect(pack.food).toBe(row.before.food)
      for (const key of ["wood", "stone", "iron"] as const) {
        const ratio = pack[key] / row.before[key]
        expect(ratio, `${row.id} ${key} 收窄幅度`).toBeGreaterThanOrEqual(0.55)
        expect(ratio, `${row.id} ${key} 收窄幅度`).toBeLessThanOrEqual(0.62)
      }
    }
    // 收窄係數單一真相（40%）。
    expect(FIRST_CLEAR_RESOURCE_TRIM).toBeCloseTo(0.4, 5)
  })

  it("重打／掃蕩 repeatDrop 零改動，淨賺仍 ≥ 預期戰損補兵成本 × 1.8", () => {
    expect(STAGE_PACING.s_yecun.repeatDrop).toEqual({ coin: 400, food: 400, wood: 300, iron: 150, stone: 200 })
    expect(STAGE_PACING.s_shankou.repeatDrop).toEqual({ coin: 1000, food: 800, wood: 600, iron: 350, stone: 450 })
    expect(STAGE_PACING.s_qinying.repeatDrop).toEqual({ coin: 2000, food: 1600, wood: 1200, iron: 800, stone: 950 })
    for (const id of ["s_yecun", "s_shankou", "s_qinying"] as const) {
      expect(stageRepeatDropValue(id), id).toBeGreaterThanOrEqual(
        stageExpectedReplenishCost(id) * STAGE_REPEAT_NET_MULTIPLIER,
      )
    }
  })

  it("S1→S2 零空窗不變量：收窄後開局＋十步引導＋S1 首通仍夠升官府 Lv.2＋徵兵營 Lv.2 並補兵達 S2 門檻", () => {
    const res: Record<string, number> = { ...(FORMAL_START.resources as Record<string, number>) }
    const spend = (bag: Partial<Record<string, number>>) => {
      for (const key of RES_KEYS) res[key] -= bag[key] ?? 0
    }
    const gain = (bag: Partial<Record<string, number>>) => {
      for (const key of RES_KEYS) res[key] += bag[key] ?? 0
    }

    // 十步引導：八棟由空地建至 Lv.1（新手特惠造價）＋十步賞賜。
    const built = new Set<string>()
    for (const def of TUTORIAL_STEPS) {
      for (const target of def.targets) {
        if (built.has(target)) continue
        built.add(target)
        const spec = tutorialBuildSpec(target, 1, { step: def.step, completed: false, skipped: false })
        if (spec) spend(spec.cost)
      }
      const { prestige: _prestige, ...reward } = def.reward
      gain(reward)
    }
    expect(built.size).toBe(8)
    // 引導期徵召 100 刀兵。
    spend(priceForMen("blade", 100))
    // S1 勝場戰利品＋首通禮包（首通直入、允許突破倉容）。
    gain({ coin: 80 * WIN_COIN_PER_ENEMY })
    gain(stageFirstClearPack("s_yecun")!)

    const gov = FACILITIES.find((item) => item.id === "gov")!
    const barrack = FACILITIES.find((item) => item.id === "barrack")!
    spend(buildCostForLevel(gov.cost, 2, "gov", 1))
    spend(buildCostForLevel(barrack.cost, 2, "barrack", 1))

    // 補兵至 S2 執行期出戰門檻（S1 帶 100 刀兵、戰損 40%，剩 60）。
    const threshold = STAGE_FIELD_THRESHOLD.s_shankou
    const reinforce = priceForMen("blade", Math.max(0, threshold - 60))
    for (const key of RES_KEYS) {
      expect(
        res[key],
        `收窄首通禮包後，零掛機剩餘 ${key} 不足以升官府 Lv.2＋徵兵營 Lv.2＋補兵至 S2 門檻`,
      ).toBeGreaterThanOrEqual(reinforce[key] ?? 0)
    }
    // 建材仍有餘裕（不是剛剛好擦邊），確保玩家唔會一升完就卡死。
    expect(res.wood).toBeGreaterThanOrEqual(1000)
    expect(res.stone).toBeGreaterThanOrEqual(400)
  })
})

describe("WP-62C ②：四田升級完工即時收成（新等級 15 分鐘產量）", () => {
  it("即時收成口徑＝Math.round(newHourlyRate × 0.25)，四田逐一對齊", () => {
    expect(INSTANT_HARVEST_HOURS).toBe(0.25)
    expect(instantHarvestGain(1234)).toBe(309)
    for (const id of RESOURCE_FIELD_IDS) {
      for (const level of [2, 3, 4, 6]) {
        const rate = productionPerHour(id, level)
        expect(instantHarvestFor(id, level), `${id} Lv.${level}`).toBe(Math.round(rate * 0.25))
      }
    }
    // 非四田唔會無中生有送資源。
    expect(instantHarvestFor("house", 2)).toBe(0)
    expect(instantHarvestFor("gov", 2)).toBe(0)
  })

  it("在線完工：四田升級領取時即時入賬，並回報浮動提示資料", () => {
    for (const id of RESOURCE_FIELD_IDS) {
      const key = fieldProductKey(id)!
      const state = withResources(stateWithDoneSlot({ [id]: 1 }, id, 1), { [key]: 0 })
      const before = state.resources[key]
      const result = claim(state, "slot_1")
      expect(result.ok).toBe(true)
      const expected = Math.round(productionPerHour(id, 2) * 0.25)
      expect(result.state.levels[id]).toBe(2)
      expect(result.state.resources[key]).toBe(before + expected)
      expect(result.reward).toEqual({ kind: id, label: labelOf(id), level: 2, key, amount: expected })
    }
    // 森林 Lv.1→2：2,400／時 × 0.25 ＝ +600 木材（對齊 UI 文案示例）。
    const forest = claim(withResources(stateWithDoneSlot({ forest: 1 }, "forest", 1), { wood: 0 }), "slot_1")
    expect(forest.reward?.amount).toBe(600)
  })

  it("離線完工：重載把到期工程標為完工，領取時同樣補發即時收成", () => {
    const base = createState(INTERNAL_CONFIG, T0)
    const offlineSlot: QueueSlot = {
      ...base.slots[0]!,
      id: "slot_1",
      kind: "forest",
      label: "森林",
      levelAtStart: 1,
      seconds: 60,
      remaining: 60,
      elapsed: 0,
      status: "building",
      paid: { coin: 60, wood: 55 },
      // 兩小時前已到期 → 離線期間完成。
      endsAt: Date.now() - 2 * 3600 * 1000,
    }
    const saved = serialize({ ...base, levels: { ...base.levels, forest: 1 }, slots: [offlineSlot, ...base.slots.slice(1)] })
    const loaded = deserialize(saved, INTERNAL_CONFIG)!
    expect(loaded.slots[0]!.status).toBe("done")
    const woodBefore = loaded.resources.wood
    const result = claim(loaded, "slot_1")
    expect(result.ok).toBe(true)
    expect(result.state.levels.forest).toBe(2)
    expect(result.reward?.amount).toBe(600)
    expect(result.state.resources.wood).toBe(woodBefore + 600)
  })

  it("接近倉容上限：即時收成不被倉頂截斷（overflow-safe）", () => {
    const atCap = withResources(stateWithDoneSlot({ farm: 1, gov: 1 }, "farm", 1), { food: 2000, coin: 4400 })
    // 倉容確係 2,000：一般 tick 收入會被夾住。
    expect(claim(atCap, "slot_1").state.resources.food).toBe(2600)
    const overCap = withResources(stateWithDoneSlot({ mine: 1, gov: 1 }, "mine", 1), { iron: 1990 })
    expect(claim(overCap, "slot_1").state.resources.iron).toBe(1990 + 600)
    // 連滿倉狀態再疊加亦唔會被吞：上限 2,000、庫存 2,000 → 2,600。
    const full = withResources(stateWithDoneSlot({ quarry: 1, gov: 1 }, "quarry", 1), { stone: 2000 })
    expect(claim(full, "slot_1").state.resources.stone).toBe(2600)
  })

  it("首次營建（Lv.0→1）不派收成，只獎勵真正的升級", () => {
    const founding = claim(withResources(stateWithDoneSlot({}, "forest", 0), { wood: 0 }), "slot_1")
    expect(founding.ok).toBe(true)
    expect(founding.state.levels.forest).toBe(1)
    expect(founding.reward).toBeUndefined()
    expect(founding.state.resources.wood).toBe(0)
  })

  it("非四田（民居／官府）完工唔會有即時收成", () => {    const house = claim(withResources(stateWithDoneSlot({ house: 1 }, "house", 1), { food: 100 }), "slot_1")
    expect(house.ok).toBe(true)
    expect(house.reward).toBeUndefined()
    expect(house.state.resources.food).toBe(100)
  })
})

describe("WP-62C ③：官府 Lv.3／Lv.4 四田軟前置", () => {
  const rich = { coin: 999999, food: 999999, wood: 999999, iron: 999999, stone: 999999 }

  function govState(levels: Record<string, number>): InternalState {
    const base = createState(INTERNAL_CONFIG, T0)
    return { ...base, resources: { ...base.resources, ...rich }, levels: { ...base.levels, ...levels } }
  }

  it("官府 Lv.1→2 無前置：四田全 Lv.1 亦可放行（S1→S2 零空窗）", () => {
    const state = govState({ gov: 1, farm: 1, forest: 1, quarry: 1, mine: 1 })
    expect(govFieldPrereqRows(state.levels, 2).every((row) => row.met)).toBe(true)
    const result = enqueue(state, INTERNAL_CONFIG, "gov")
    expect(result.ok).toBe(true)
  })

  it("官府 Lv.2→3：缺任一田 Lv.2 即阻擋，並以中文列出未達標建築名", () => {
    for (const id of RESOURCE_FIELD_IDS) {
      const levels = { gov: 2, farm: 2, forest: 2, quarry: 2, mine: 2, [id]: 1 }
      const blocked = enqueue(govState(levels), INTERNAL_CONFIG, "gov")
      expect(blocked.ok, `${id} 缺 Lv.2 應被阻擋`).toBe(false)
      expect(blocked.reason).toBe("gov-prereq")
      expect(blocked.lockText).toContain(labelOf(id))
      expect(blocked.lockText).toContain("Lv.2")
    }
    const rows = govFieldPrereqRows({ gov: 2, farm: 2, forest: 2, quarry: 1, mine: 2 }, 3)
    expect(rows.filter((row) => !row.met).map((row) => row.id)).toEqual(["quarry"])
    const ok = enqueue(govState({ gov: 2, farm: 2, forest: 2, quarry: 2, mine: 2 }), INTERNAL_CONFIG, "gov")
    expect(ok.ok).toBe(true)
  })

  it("官府 Lv.3→4：缺任一田 Lv.3 即阻擋；四田 Lv.3 全達標後放行", () => {
    const blocked = enqueue(govState({ gov: 3, farm: 3, forest: 3, quarry: 3, mine: 2 }), INTERNAL_CONFIG, "gov")
    expect(blocked.ok).toBe(false)
    expect(blocked.reason).toBe("gov-prereq")
    expect(blocked.lockText).toContain("Lv.3")
    const ok = enqueue(govState({ gov: 3, farm: 3, forest: 3, quarry: 3, mine: 3 }), INTERNAL_CONFIG, "gov")
    expect(ok.ok).toBe(true)
  })

  it("阻擋時零扣資源、零入隊列（軟前置只擋官府升級，四田本身照升）", () => {
    const state = govState({ gov: 2, farm: 2, forest: 1, quarry: 2, mine: 2 })
    const result = enqueue(state, INTERNAL_CONFIG, "gov")
    expect(result.ok).toBe(false)
    expect(result.state).toBe(state)
    const field = enqueue(state, INTERNAL_CONFIG, "forest")
    expect(field.ok).toBe(true)
    expect(field.state.levels.forest).toBe(1)
  })

  it("官府 Lv.1 開局資源不足以卡住節奏：Lv.2 造價 < 開局刀幣 800＋S1 首通刀幣 2,800", () => {
    const gov = FACILITIES.find((item) => item.id === "gov")!
    const cost = buildCostForLevel(gov.cost, 2, "gov", 1)
    expect(cost.coin).toBeLessThan(FORMAL_START.resources.coin! + stageFirstClearPack("s_yecun")!.coin)
    // 官府 Lv.2 刀幣產速仍為 Lv.1 之上的加成（確保升官府本身有回報）。
    expect(coinRateAt(2)).toBeGreaterThan(coinRateAt(1))
  })
})
