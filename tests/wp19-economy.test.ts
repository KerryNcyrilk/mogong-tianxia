/**
 * WP-19 內政經濟：徵兵耗時、刀幣上限、城稅、兵營儲兵、城牆耐久、九階俸祿、真升級接線。
 */
import { beforeEach, describe, expect, it } from "vitest"
import {
  barrackCapFor,
  claimSalary,
  coinCapFor,
  collectTax,
  drillSpeed,
  peerageOf,
  recruitSeconds,
  resetEconomyForTest,
  taxClaimable,
  taxPerBatch,
  wallDurability,
  wallReduction,
} from "../src/config/economy.ts"
import { cancelRecruitJob, listRecruitQueue, pushRecruitQueue, remainingOf, resetRecruitQueueForTest, takeReadyRecruits } from "../src/config/recruitQueue.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createState, enqueue } from "../src/internal/engine.ts"

describe("WP-19 economy", () => {
  beforeEach(() => {
    resetEconomyForTest(new Date("2026-11-29T00:00:00+08:00").getTime())
    resetRecruitQueueForTest()
  })

  it("徵兵耗時：基礎秒數 × 人數 ÷ 點兵場縮速", () => {
    expect(recruitSeconds("blade", 100, 1)).toBe(150)
    expect(recruitSeconds("shield", 100, 1)).toBe(200)
    expect(recruitSeconds("beast", 20, 1)).toBe(300)
    expect(drillSpeed(1)).toBe(1)
    expect(drillSpeed(20)).toBeCloseTo(0.335, 3)
    expect(recruitSeconds("blade", 100, 20)).toBe(Math.round(150 / 0.335))
  })

  it("刀幣儲存上限（WP-60C 跟官府）：Lv.1 4,500、Lv.10 1,100,000", () => {
    expect(coinCapFor(1)).toBe(4500)
    expect(coinCapFor(10)).toBe(1100000)
  })

  it("城稅：4 小時一筆、Lv × 350、最多囤 3 筆", () => {
    const t0 = new Date("2026-11-29T00:00:00+08:00").getTime()
    expect(taxPerBatch(8)).toBe(2800)
    expect(taxClaimable(8, t0, t0 + 3.9 * 3600_000).batches).toBe(0)
    expect(taxClaimable(8, t0, t0 + 8.1 * 3600_000).batches).toBe(2)
    expect(taxClaimable(8, t0, t0 + 30 * 3600_000).batches).toBe(3)
    expect(collectTax(8, t0 + 8.1 * 3600_000).coin).toBe(5600)
    expect(collectTax(8, t0 + 8.2 * 3600_000).coin).toBe(0)
  })

  it("兵營儲兵上限 2,000 + (Lv−1)×1,200", () => {
    expect(barrackCapFor(1)).toBe(4000) // 開局 3,961 兵 > 2,000 公式值，Lv.1 設 4,000 下限
    expect(barrackCapFor(2)).toBe(4000)
    expect(barrackCapFor(25)).toBe(30800)
  })

  it("城牆耐久 1,000×Lv^1.45、減傷 2.5%/級封頂 50%", () => {
    expect(wallDurability(1)).toBe(1000)
    expect(wallDurability(10)).toBe(Math.round(1000 * Math.pow(10, 1.45)))
    expect(wallReduction(4)).toBeCloseTo(0.1, 5)
    expect(wallReduction(30)).toBe(0.5)
  })

  it("九階俸祿：聲望門檻對爵位，每日只可領一次", () => {
    expect(peerageOf(0).name).toBe("平民")
    expect(peerageOf(1280).name).toBe("亭長")
    expect(peerageOf(12000).name).toBe("始皇帝")
    const first = claimSalary(2, "2026-11-29")
    expect(first).toEqual({ ok: true, coin: 550, jade: 3 })
    expect(claimSalary(2, "2026-11-29").ok).toBe(false)
    expect(claimSalary(2, "2026-11-30").ok).toBe(true)
  })

  it("徵兵隊列：到期先取、取消即離隊", () => {
    const job = pushRecruitQueue("blade", 100, 1, 1, 0)
    // WP-62A：Lv.1 兵營前期快曲線，100 刀兵建造工時 15 秒。
    expect(job.seconds).toBe(15)
    expect(remainingOf(job, 5_000)).toBe(10)
    expect(takeReadyRecruits(5_000)).toHaveLength(0)
    expect(takeReadyRecruits(20_000)).toHaveLength(1)
    expect(listRecruitQueue()).toHaveLength(0)
    const second = pushRecruitQueue("bow", 100, 1, 1, 0)
    expect(cancelRecruitJob(second.id)?.unit).toBe("bow")
    expect(listRecruitQueue()).toHaveLength(0)
  })

  it("剩餘 6 棟真升級接線：酒館／寶塔／北門城牆都可入隊", () => {
    const kinds = INTERNAL_CONFIG.buildings.map((item) => item.kind)
    for (const kind of ["tavern", "pond", "workshop", "pavilion", "stable", "shrine", "gate_n"]) {
      expect(kinds).toContain(kind)
    }
    const state = createState(INTERNAL_CONFIG)
    const govFive = { ...state, levels: { ...state.levels, gov: 5 } }
    // P0 平衡：開局資源（刀 800／糧 500／木 600／鐵 200／石 300）不足以一次建酒館，
    // 這裡只驗「Gov Lv.5 已解鎖、真升級接線可入隊」，故先補足資源再入隊。
    const funded = {
      ...govFive,
      resources: { ...govFive.resources, coin: 1e6, food: 1e6, wood: 1e6, iron: 1e6, stone: 1e6, pop: 999 },
    }
    expect(enqueue(funded, INTERNAL_CONFIG, "tavern").ok).toBe(true)
    expect(enqueue(state, INTERNAL_CONFIG, "tavern").reason).toBe("locked")
  })
})
