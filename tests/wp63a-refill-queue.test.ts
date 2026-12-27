import { describe, expect, it } from "vitest"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { commandCapByUnit, stats2009 } from "../src/config/generals2009.ts"
import { createRoster, setFormation } from "../src/general/engine.ts"
import {
  canLaunchAfterRefill,
  deficitsOf,
  deficitsText,
  forceReadoutOf,
  lineupOrdersOf,
  refillLineup,
} from "../src/general/refill.ts"
import {
  QUEUE_DONE_LINGER_MS,
  formatCountdown,
  listQueueDone,
  noteQueueDone,
  queueCardRows,
  resetQueueCard,
} from "../src/ui/city/queueCard.ts"
import { listRecruitQueue, pushRecruitQueue, resetRecruitQueue } from "../src/config/recruitQueue.ts"
import { createState } from "../src/internal/engine.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import type { RosterState } from "../src/general/types.ts"

/** 開局名冊 + 指定兵營庫存（troops 即徵兵營可用庫存）。 */
function seed(troops: Record<string, number>): RosterState {
  const base = createRoster(GENERAL_CONFIG)
  return { ...base, troops: { ...base.troops, ...troops } }
}

function capOf(state: RosterState, generalId: string, unit: string): number {
  const record = state.generals.find((item) => item.id === generalId)!
  return commandCapByUnit(stats2009(record, GENERAL_CONFIG).cmd)[unit] ?? 0
}

/**
 * 一將一刀兵，實編 `count`，之後把兵營庫存改寫成 `stock`（模擬庫存見底）。
 * 先以充足庫存入陣，是因為 setFormation 受 `formation.minCount` 下限約束。
 */
function withLineup(stock: Record<string, number>, count = 100) {
  const base = seed({ blade: 200000 + count })
  const generalId = base.activeId!
  const placed = setFormation(base, GENERAL_CONFIG, 0, generalId, "blade", count)
  expect(placed.ok).toBe(true)
  const state: RosterState = { ...placed.state, troops: { ...placed.state.troops, ...stock } }
  return { state, generalId }
}

describe("WP-63A 出征補兵：兵力守恆與盡補", () => {
  it("庫存充足時按統帥上限補滿，兵營扣減量 === 麾下增補量", () => {
    const { state, generalId } = withLineup({ blade: 200000 })
    const orders = lineupOrdersOf(state)
    expect(orders).toEqual([{ generalId, unit: "blade" }])
    const stockBefore = state.troops.blade
    const before = forceReadoutOf(state, GENERAL_CONFIG, orders)

    const result = refillLineup(state, GENERAL_CONFIG, orders)

    expect(result.complete).toBe(true)
    expect(result.added).toBeGreaterThan(0)
    // 守恆：兵營扣幾多，麾下就補幾多，一格不多、一兵不生。
    expect(stockBefore - result.state.troops.blade).toBe(result.added)
    expect(result.after.current - result.before.current).toBe(result.added)
    expect(result.byUnit.blade).toBe(result.added)
    // 只補到統帥上限，絕不超編。
    expect(result.after.current).toBe(result.after.full)
    expect(result.after.full).toBe(capOf(state, generalId, "blade"))
    expect(result.state.formation[0].count).toBe(result.after.full)
    expect(canLaunchAfterRefill(result)).toBe(true)
    expect(deficitsOf(result.after)).toHaveLength(0)
    // 百分比讀數：補滿即 100%。
    expect(result.before.pct).toBeLessThan(100)
    expect(result.after.pct).toBe(100)
  })

  it("庫存不足時盡補，並回傳逐兵種繁體缺口清單", () => {
    const { state, generalId } = withLineup({ blade: 50 })
    const orders = lineupOrdersOf(state)
    const cap = capOf(state, generalId, "blade")

    const result = refillLineup(state, GENERAL_CONFIG, orders)

    expect(result.complete).toBe(false)
    expect(result.added).toBe(50)
    expect(result.state.troops.blade).toBe(0)
    expect(result.state.formation[0].count).toBe(150)
    expect(result.deficits).toEqual([{ unit: "blade", name: "刀兵", missing: cap - 150 }])
    expect(deficitsText(result.deficits)).toBe(`刀兵尚缺 ${cap - 150}`)
    // 仍有殘兵 → 可以開戰（盡補後不阻塞出征）。
    expect(canLaunchAfterRefill(result)).toBe(true)
  })

  it("全軍 0 兵且無庫存：補兵為零，維持禁戰守衛", () => {
    const { state, generalId } = withLineup({ blade: 0 })
    const orders = [{ generalId, unit: "blade" }]
    const wiped: RosterState = {
      ...state,
      formation: state.formation.map(() => ({ generalId: null, unit: null, count: 0 })),
    }

    const result = refillLineup(wiped, GENERAL_CONFIG, orders)

    expect(result.added).toBe(0)
    expect(result.after.current).toBe(0)
    expect(result.after.pct).toBe(0)
    expect(result.deficits).toHaveLength(1)
    expect(canLaunchAfterRefill(result)).toBe(false)
  })

  it("全滅後庫存充足：按出征陣容重建編隊格並回到滿編", () => {
    const { state, generalId } = withLineup({ blade: 200000 })
    const orders = [{ generalId, unit: "blade" }]
    const wiped: RosterState = {
      ...state,
      formation: state.formation.map(() => ({ generalId: null, unit: null, count: 0 })),
    }

    const result = refillLineup(wiped, GENERAL_CONFIG, orders)

    expect(result.added).toBeGreaterThan(0)
    expect(result.complete).toBe(true)
    expect(result.state.formation[0].generalId).toBe(generalId)
    expect(result.state.formation[0].unit).toBe("blade")
    expect(result.state.formation[0].count).toBe(capOf(state, generalId, "blade"))
    expect(result.state.troops.blade).toBe(200000 - result.added)
    expect(canLaunchAfterRefill(result)).toBe(true)
  })

  it("北門駐防中的武將不從駐防兵抽調", () => {
    const { state, generalId } = withLineup({ blade: 200000 }, 100)
    const garrisoned: RosterState = {
      ...state,
      northGateDefense: {
        garrisonGeneralId: generalId,
        garrisonTroops: { blade: 100 },
        defenseMedals: 0,
        lastAlertAt: 0,
        pendingAlert: null,
      },
    }
    const result = refillLineup(garrisoned, GENERAL_CONFIG, lineupOrdersOf(garrisoned))

    expect(result.added).toBe(0)
    expect(result.state.troops.blade).toBe(garrisoned.troops.blade)
  })

  it("只補出征編隊既有兵種，不擅自開新兵種格", () => {
    const { state } = withLineup({ blade: 200000, bow: 5000 }, 100)
    const result = refillLineup(state, GENERAL_CONFIG, lineupOrdersOf(state))

    expect(result.state.troops.bow).toBe(5000)
    expect(result.state.formation.filter((slot) => slot.unit === "bow")).toHaveLength(0)
    expect(result.after.units.map((row) => row.unit)).toEqual(["blade"])
  })
})

describe("WP-63A 主城佇列牌", () => {
  it("倒數格式：分秒與時分秒", () => {
    expect(formatCountdown(24)).toBe("00:24")
    expect(formatCountdown(0)).toBe("00:00")
    expect(formatCountdown(-5)).toBe("00:00")
    expect(formatCountdown(3723)).toBe("1:02:03")
  })

  it("建造牌顯示中文名與實時倒數，隨剩餘秒數遞減", () => {
    const internal = createState(INTERNAL_CONFIG, 1700000000000)
    const slot = {
      id: "slot_1",
      kind: "forest",
      label: "森林",
      levelAtStart: 1,
      seconds: 30,
      remaining: 24,
      elapsed: 6,
      status: "building" as const,
      paid: {},
    }
    const rows = queueCardRows({
      internal: { ...internal, slots: [slot] },
      jobs: [],
      config: GENERAL_CONFIG,
      now: 1700000000000,
    })

    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ kind: "build", target: "forest", done: false })
    expect(rows[0].title).toBe("森林 Lv.2")
    expect(rows[0].detail).toBe("00:24")

    const later = queueCardRows({
      internal: { ...internal, slots: [{ ...slot, remaining: 18 }] },
      jobs: [],
      config: GENERAL_CONFIG,
      now: 1700000000000,
    })
    expect(later[0].detail).toBe("00:18")
  })

  it("徵兵牌到期轉「已徵募」並標完工", () => {
    const now = 1700000000000
    pushRecruitQueue("blade", 10, 1, 1, now)
    resetRecruitQueue()
    const internal = createState(INTERNAL_CONFIG, now)
    const job = {
      id: "rq_1",
      unit: "blade",
      men: 10,
      drillLevel: 1,
      seconds: 18,
      startedAt: now,
      status: "building" as const,
    }

    const running = queueCardRows({ internal, jobs: [job], config: GENERAL_CONFIG, now })
    expect(running[0]).toMatchObject({ kind: "recruit", target: "blade", title: "徵募刀兵", detail: "00:18", done: false })

    const finished = queueCardRows({ internal, jobs: [job], config: GENERAL_CONFIG, now: now + 20000 })
    expect(finished[0]).toMatchObject({ title: "刀兵", detail: "已徵募", done: true })
  })

  it("完工牌保留六秒後自動收起", () => {
    resetQueueCard()
    const now = 1700000000000
    noteQueueDone({ kind: "build", target: "forest", title: "森林" }, now)

    expect(listQueueDone(now + 1000)).toHaveLength(1)
    expect(listQueueDone(now + QUEUE_DONE_LINGER_MS - 1)).toHaveLength(1)
    expect(listQueueDone(now + QUEUE_DONE_LINGER_MS + 1)).toHaveLength(0)
    resetQueueCard()
  })

  it("新局重置後無殘留（完工牌與徵兵佇列一併清空）", () => {
    const now = 1700000000000
    noteQueueDone({ kind: "recruit", target: "blade", title: "刀兵" }, now)
    pushRecruitQueue("bow", 10, 1, 1, now)
    expect(listQueueDone(now)).toHaveLength(1)
    expect(listRecruitQueue().length).toBeGreaterThan(0)

    resetQueueCard()
    resetRecruitQueue()

    const internal = createState(INTERNAL_CONFIG, now)
    const rows = queueCardRows({ internal, jobs: listRecruitQueue(), config: GENERAL_CONFIG, now })
    expect(rows).toHaveLength(0)
    expect(listRecruitQueue()).toHaveLength(0)
  })

  it("行數上限生效，進行中排在剛完工之前", () => {
    const now = 1700000000000
    const internal = createState(INTERNAL_CONFIG, now)
    noteQueueDone({ kind: "build", target: "market", title: "市集" }, now)
    const slot = {
      id: "slot_1",
      kind: "mine",
      label: "礦山",
      levelAtStart: 3,
      seconds: 40,
      remaining: 40,
      elapsed: 0,
      status: "building" as const,
      paid: {},
    }
    const rows = queueCardRows({
      internal: { ...internal, slots: [slot] },
      jobs: [],
      config: GENERAL_CONFIG,
      now,
      limit: 1,
    })
    expect(rows).toHaveLength(1)
    expect(rows[0].done).toBe(false)
    expect(rows[0].target).toBe("mine")
    resetQueueCard()
  })
})
