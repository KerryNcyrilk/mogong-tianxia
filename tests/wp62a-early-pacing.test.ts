/**
 * WP-62A：前期節奏壓緊（S1→S2 無斷層銜接）單元與結算測試。
 * 涵蓋：建造快曲線、徵兵快曲線、產速 Lv.1–3、S1–S3 首通禮包與重打／掃蕩掉落。
 */
import { describe, expect, it } from "vitest"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createRoster, setFormation } from "../src/general/engine.ts"
import { createState, duration } from "../src/internal/engine.ts"
import { createBoard } from "../src/combat/board.ts"
import { STAGE_FILE, stageById } from "../src/demo/stages.ts"
import { buildSquads } from "../src/demo/squads.ts"
import { settleBattle } from "../src/demo/settle.ts"
import { recruitSeconds } from "../src/config/economy.ts"
import { recruitJobSeconds, resetRecruitQueueForTest } from "../src/config/recruitQueue.ts"
import {
  EARLY_BUILD_OTHER_BOUNDS,
  STAGE_PACING,
  resourceRateAt,
  resourceCapAt,
  stageExpectedReplenishCost,
  stageRepeatDropValue,
  STAGE_REPEAT_NET_MULTIPLIER,
} from "../src/config/economyCurves.ts"
import { FACILITIES } from "../src/config/facilities.ts"

const T0 = 1700000000000

function rosterWithBlade(count: number) {
  const base = createRoster(GENERAL_CONFIG, T0)
  const formed = setFormation(base, GENERAL_CONFIG, 0, base.generals[0]!.id, "blade", count)
  if (!formed.ok) throw new Error(formed.reason)
  return formed.state
}

function settleWin(stageId: string, roster = rosterWithBlade(100), internal = createState(INTERNAL_CONFIG, T0)) {
  const stage = stageById(stageId)!
  const built = buildSquads(roster, GENERAL_CONFIG, stage, STAGE_FILE)
  if (!built.ok) throw new Error(built.reason)
  const board = { ...createBoard(built.squads), over: "attacker" as const }
  return settleBattle({
    board,
    roster,
    internal,
    config: GENERAL_CONFIG,
    internalConfig: INTERNAL_CONFIG,
    stage,
    file: STAGE_FILE,
    deployed: built.deployed,
    // 基準（非平衡陣 +20%）驗算 WP-62A 禮包基礎表。
    formationPref: "spear",
  })
}

describe("WP-62A 建造時間快曲線", () => {
  const gov = INTERNAL_CONFIG.buildings.find((item) => item.kind === "gov")!
  const others = FACILITIES.filter((item) => item.id !== "gov").map((item) => {
    const found = INTERNAL_CONFIG.buildings.find((row) => row.kind === item.id)
    return found ?? { kind: item.id, label: item.label, cost: item.cost, seconds: item.seconds }
  })

  it("官府 Lv.1→2 15 秒、Lv.2→3 35 秒、Lv.3→4 90 秒", () => {
    expect(duration(gov, 2)).toBe(15)
    expect(duration(gov, 3)).toBe(35)
    expect(duration(gov, 4)).toBe(90)
  })

  it("其餘建築 Lv.1→2 落於 8–12 秒、Lv.2→3 20–30 秒、Lv.3→4 45–75 秒", () => {
    for (const building of others) {
      for (const lv of [2, 3, 4] as const) {
        const sec = duration(building, lv)
        const [lo, hi] = EARLY_BUILD_OTHER_BOUNDS[lv]
        expect(sec, `${building.kind} Lv.${lv}`).toBeGreaterThanOrEqual(lo)
        expect(sec, `${building.kind} Lv.${lv}`).toBeLessThanOrEqual(hi)
      }
    }
  })

  it("Lv.5 起接回既有公式 base × (1 + 0.15 × (lv−1))（急築令與第 2 佇列價值保留）", () => {
    expect(duration(gov, 5)).toBe(Math.round(gov.seconds * 1.6))
    expect(duration(gov, 8)).toBe(Math.round(gov.seconds * (1 + 0.15 * 7)))
    for (const building of others.slice(0, 6)) {
      const lv = 6
      expect(duration(building, lv)).toBe(Math.round(building.seconds * (1 + 0.15 * (lv - 1))))
    }
  })

  it("資源田 Lv.1–3 提速至 1,500／2,400／3,600；Lv.4 平滑過渡、Lv.5 起接回 WP-60C；倉容不變", () => {
    expect([1, 2, 3, 4, 5, 7, 10].map((lv) => resourceRateAt(lv))).toEqual([1500, 2400, 3600, 3600, 3600, 9500, 30000])
    expect([1, 3, 5, 10].map((lv) => resourceCapAt(lv))).toEqual([2000, 6800, 27000, 540000])
  })
})

describe("WP-62A 徵兵耗時快曲線", () => {
  it("Lv.1–2 兵營單批 15–30 秒；Lv.4+ 維持原節奏", () => {
    resetRecruitQueueForTest()
    const lv1 = recruitJobSeconds("blade", 100, 1, 1, 0)
    const lv2Batch = recruitJobSeconds("blade", 160, 1, 2, 0)
    const lv2TopUp = recruitJobSeconds("blade", 220, 1, 2, 0)
    for (const sec of [lv1, lv2Batch, lv2TopUp]) {
      expect(sec).toBeGreaterThanOrEqual(15)
      expect(sec).toBeLessThanOrEqual(30)
    }
    // Lv.4 起唔再壓：與原公式（含兵營縮時）一致。
    expect(recruitJobSeconds("blade", 100, 1, 4, 0)).toBe(recruitSeconds("blade", 100, 1, 4))
  })
})

describe("WP-62A S1–S3 首通禮包與重打／掃蕩淨賺", () => {
  it("首通資源禮包精準、可突破倉容不浪費", () => {
    const start = createState(INTERNAL_CONFIG, T0)
    const nearCap = { ...start, resources: { ...start.resources, coin: 4400, food: 1900, wood: 1900, iron: 1900, stone: 1900 } }
    const settled = settleWin("s_yecun", rosterWithBlade(100), nearCap)
    const pack = STAGE_PACING.s_yecun.firstClear
    expect(settled.report.firstClearReward).toBe(true)
    expect(settled.report.bonusResources).toEqual(pack)
    // 突破 Lv.1 倉容（基礎 2,000／刀幣 4,500）直接入賬。
    expect(settled.internal.resources.coin).toBeGreaterThan(4500)
    expect(settled.internal.resources.food).toBeGreaterThan(2000)
  })

  it("已通關（重打／一鍵掃蕩同源結算）改發 repeatDrop，唔重複發首通禮包", () => {
    const cleared = { ...rosterWithBlade(100), clearedStages: ["s_yecun"] }
    const settled = settleWin("s_yecun", cleared)
    expect(settled.report.firstClearReward).toBe(false)
    expect(settled.report.bonusResources).toEqual(STAGE_PACING.s_yecun.repeatDrop)
  })

  it("S1–S3 重打／掃蕩掉落資源總值 ≥ 預期戰損補兵成本 × 1.8", () => {
    for (const id of ["s_yecun", "s_shankou", "s_qinying"] as const) {
      const cost = stageExpectedReplenishCost(id)
      const value = stageRepeatDropValue(id)
      expect(value, id).toBeGreaterThanOrEqual(cost * STAGE_REPEAT_NET_MULTIPLIER)
    }
  })

  it("S4+ 未列關卡維持原結算（不發 WP-62A 禮包）", () => {
    const settled = settleWin("s_hangu", rosterWithBlade(100))
    expect(settled.report.firstClearReward).toBe(false)
    expect(settled.report.bonusResources).toBeUndefined()
  })
})
