/**
 * P0-CORE-LOOP：核心閉環四 BUG 回歸（2026-12-02）
 * 1) 市集確認兌換不再因「輸入量 > 持倉」永久 disabled
 * 2) 編隊格按（武將 × 兵種）動態擴充，不再「編隊格已滿」卡死
 * 3) 徵兵不再被人口上限鎖死（純增量），並顯示正向加成
 * 4) 左下角兵力只顯示當前武將麾下，不混兵營庫存
 * 另含人口純增量規則：上限加成／徵兵加速／永不扣人口。
 */
import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it } from "vitest"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createState } from "../src/internal/engine.ts"
import { createRoster, deserialize, makeGeneral } from "../src/general/engine.ts"
import { assignTroops, recallGeneral, troopLinesWithCap, troopsOf } from "../src/general/camp.ts"
import { recruitLimits, recruitTroops } from "../src/demo/recruit.ts"
import { listRecruitQueue, pushRecruitQueue, recruitJobSeconds, resetRecruitQueueForTest } from "../src/config/recruitQueue.ts"
import { popCapBonus, popSpeedReduction, troopCapFor } from "../src/config/troopCaps.ts"

const T0 = 1700000000000
const ui = (path: string) => readFileSync(new URL(`../src/ui/${path}`, import.meta.url), "utf8")

describe("P0-1 市集確認兌換", () => {
  it("兌換輸入量派生 safeAmount，超出持倉會自動夾到持倉而非永久禁用", () => {
    const src = ui("city/MarketPanel.tsx")
    expect(src).toContain("safeAmount")
    expect(src).toMatch(/safeAmount\s*=\s*Math\.min/)
    expect(src).toContain("const canTrade = !locked && from !== to && safeAmount >= MARKET_MIN_AMOUNT")
    expect(src).toContain("onClick={() => onTrade(from, to, safeAmount)}")
    expect(src).toContain("value={String(safeAmount)}")
    // 舊 bug：直接用原始 amount（初始 500）判斷
    expect(src).not.toMatch(/canTrade\s*=\s*amount/)
  })

  it("提示文案只在持倉不足 1 時叫「不足」", () => {
    const src = ui("city/MarketPanel.tsx")
    expect(src).toContain("< 1")
    expect(src).not.toContain("持倉不足，無法兌換")
  })
})

function withTwoGenerals(state = createRoster(GENERAL_CONFIG, T0)) {
  const secondId = GENERAL_CONFIG.pool[1].id
  const second = makeGeneral(secondId, GENERAL_CONFIG, T0)
  if (second && !state.generals.some((g) => g.id === second.id)) {
    return { ...state, generals: [...state.generals, second] }
  }
  return state
}

function zeroTroops<T extends { troops: Record<string, number> }>(state: T): T {
  const troops: Record<string, number> = {}
  for (const key of Object.keys(state.troops)) troops[key] = 0
  return { ...state, troops }
}

describe("P0-2 編隊格動態擴充", () => {
  it("slotIndex=-1 先填滿空槽 0..2，滿了才擴充第 4 格", () => {
    let state = createRoster(GENERAL_CONFIG, T0)
    const id = state.generals[0].id
    expect(state.formation).toHaveLength(GENERAL_CONFIG.formation.slots)

    const units = ["blade", "bow", "shield"] as const
    const counts = [100, 60, 40]
    for (let index = 0; index < units.length; index += 1) {
      const step = assignTroops(state, GENERAL_CONFIG, id, units[index], counts[index], -1)
      expect(step.ok, units[index]).toBe(true)
      expect(step.state.formation).toHaveLength(GENERAL_CONFIG.formation.slots)
      expect(step.state.formation[index]?.unit).toBe(units[index])
      expect(step.state.formation[index]?.count).toBe(counts[index])
      state = step.state
    }

    const extra = assignTroops(state, GENERAL_CONFIG, id, "halberd", 40, -1)
    expect(extra.ok).toBe(true)
    expect(extra.state.formation).toHaveLength(GENERAL_CONFIG.formation.slots + 1)
    expect(extra.state.formation[3]?.unit).toBe("halberd")
    expect(troopsOf(extra.state, id).blade).toBe(100)
    expect(troopsOf(extra.state, id).bow).toBe(60)
  })

  it("多武將各自帶兵互不搶格", () => {
    let state = withTwoGenerals()
    const [g1, g2] = state.generals
    state = assignTroops(state, GENERAL_CONFIG, g1.id, "blade", 100, -1).state
    state = assignTroops(state, GENERAL_CONFIG, g2.id, "blade", 50, -1).state
    expect(troopsOf(state, g1.id).blade).toBe(100)
    expect(troopsOf(state, g2.id).blade).toBe(50)
  })

  it("遣返武將後格子保留空位，不會壓縮別人格", () => {
    let state = withTwoGenerals()
    const [g1, g2] = state.generals
    state = assignTroops(state, GENERAL_CONFIG, g2.id, "blade", 60, -1).state
    const idx = state.formation.findIndex((slot) => slot.generalId === g2.id)
    expect(idx).toBeGreaterThanOrEqual(0)
    state = assignTroops(state, GENERAL_CONFIG, g1.id, "bow", 60, -1).state
    const before = state.formation.length
    const back = recallGeneral(state, g2.id)
    expect(back.ok).toBe(true)
    expect(back.state.formation.length).toBe(before)
    expect(back.state.formation[idx].generalId).toBe(null)
  })

  it("deserialize 保留已擴充的編隊格數", () => {
    const base = createRoster(GENERAL_CONFIG, T0)
    const id = base.generals[0].id
    let grown = base
    for (const unit of ["blade", "bow", "shield", "halberd"] as const) {
      const step = assignTroops(grown, GENERAL_CONFIG, id, unit, 40, -1)
      expect(step.ok, unit).toBe(true)
      grown = step.state
    }
    expect(grown.formation.length).toBeGreaterThan(GENERAL_CONFIG.formation.slots)
    const raw = JSON.stringify({ version: 3, state: grown })
    const loaded = deserialize(raw, GENERAL_CONFIG)
    expect(loaded).not.toBe(null)
    expect(loaded!.formation.length).toBe(grown.formation.length)
  })

  it("舊存檔 3 格仍可正常讀取", () => {
    const base = createRoster(GENERAL_CONFIG, T0)
    const loaded = deserialize(JSON.stringify({ version: 3, state: base }), GENERAL_CONFIG)
    expect(loaded!.formation.length).toBe(GENERAL_CONFIG.formation.slots)
  })
})

describe("P0-3 徵兵不再被人口鎖死", () => {
  it("開局兵力已超人口，最大可徵數仍 > 0", () => {
    // WP-53E：新局七兵歸零；用零兵名冊驗「人口唔鎖徵兵」。
    const roster = zeroTroops(createRoster(GENERAL_CONFIG, T0))
    const internal = createState(INTERNAL_CONFIG, T0)
    for (const unit of ["blade", "halberd", "bow", "shield", "cavalry"]) {
      const limits = recruitLimits(roster, internal, GENERAL_CONFIG, INTERNAL_CONFIG, 1, unit, undefined, internal.resources.pop)
      expect(limits.max, `${unit} 應可徵`).toBeGreaterThan(0)
    }
  })

  it("徵兵前後人口完全不變（純增量）", () => {
    const roster = zeroTroops(createRoster(GENERAL_CONFIG, T0))
    const internal = createState(INTERNAL_CONFIG, T0)
    const popBefore = internal.resources.pop
    const r = recruitTroops(roster, internal, GENERAL_CONFIG, INTERNAL_CONFIG, "blade", 100, 1, popBefore)
    expect(r.ok).toBe(true)
    expect(r.internal.resources.pop).toBe(popBefore)
    expect(r.internal.resources.coin).toBe(internal.resources.coin - 700)
    expect(r.internal.resources.food).toBe(internal.resources.food - 700)
    // P1：刀兵不吃木，木材一分不動，全部留給前期建築。
    expect(r.internal.resources.wood).toBe(internal.resources.wood)
  })

  it("人口 0 也能徵兵（不再有 pop-cap 拒絕）", () => {
    const roster = zeroTroops(createRoster(GENERAL_CONFIG, T0))
    const internal = { ...createState(INTERNAL_CONFIG, T0), resources: { ...createState(INTERNAL_CONFIG, T0).resources, pop: 0 } }
    const r = recruitTroops(roster, internal, GENERAL_CONFIG, INTERNAL_CONFIG, "blade", 100, 1, 0)
    expect(r.ok).toBe(true)
    expect(r.reason).not.toBe("pop-cap")
  })
})

describe("P0-ADD 人口正向加成", () => {
  it("每 100 人口基礎兵 +50、精銳 +20、神獸 0", () => {
    expect(popCapBonus("blade", 0)).toBe(0)
    expect(popCapBonus("blade", 99)).toBe(0)
    expect(popCapBonus("blade", 100)).toBe(50)
    expect(popCapBonus("blade", 1000)).toBe(500)
    expect(popCapBonus("bow", 500)).toBe(250)
    expect(popCapBonus("cavalry", 500)).toBe(100)
    expect(popCapBonus("scholar", 500)).toBe(100)
    expect(popCapBonus("beast", 5000)).toBe(0)
  })

  it("徵兵加速每 500 人口 -5%，封頂 -40%", () => {
    expect(popSpeedReduction(0)).toBe(0)
    expect(popSpeedReduction(499)).toBe(0)
    expect(popSpeedReduction(500)).toBeCloseTo(0.05)
    expect(popSpeedReduction(4000)).toBeCloseTo(0.4)
    expect(popSpeedReduction(40000)).toBeCloseTo(0.4)
  })

  it("兵種上限隨人口與徵兵營等級提升", () => {
    const lv1Pop0 = troopCapFor(GENERAL_CONFIG, "blade", 1, 0)
    const lv1Pop1000 = troopCapFor(GENERAL_CONFIG, "blade", 1, 1000)
    const lv5Pop0 = troopCapFor(GENERAL_CONFIG, "blade", 5, 0)
    expect(lv1Pop1000).toBe(lv1Pop0 + 500)
    expect(lv5Pop0).toBeGreaterThan(lv1Pop0)
  })

  it("人口加速入徵兵隊列，且總建造工時保底不低於原 35%", () => {
    beforeEach(() => resetRecruitQueueForTest())
    resetRecruitQueueForTest()
    // WP-62A：pushRecruitQueue 走 recruitJobSeconds（含 Lv.1 兵營前期快曲線）。
    const base = recruitJobSeconds("blade", 100, 1, 1, 0)
    pushRecruitQueue("blade", 100, 1, 1, T0, 0)
    pushRecruitQueue("blade", 100, 1, 1, T0, 0.4)
    pushRecruitQueue("blade", 100, 1, 1, T0, 0.99)
    const [plain, fast, capped] = listRecruitQueue()
    // recruitSeconds 已含徵兵營加速；人口加速在其上再扣 40%，但保底 35%。
    expect(plain.seconds).toBe(base)
    expect(fast.seconds).toBe(Math.max(Math.ceil(base * 0.35), Math.round(base * 0.6)))
    expect(fast.seconds).toBeLessThanOrEqual(plain.seconds)
    expect(fast.seconds).toBeGreaterThanOrEqual(Math.ceil(base * 0.35))
    // 超出封頂值只按 40% 計
    expect(capped.seconds).toBe(fast.seconds)
  })

  it("徵兵營頂部顯示當前人口與加成", () => {
    const src = ui("expedition/RecruitPanel.tsx")
    expect(src).toContain("recruit_pop_bonus")
    expect(src).toContain("當前人口")
    expect(src).toContain("徵兵加速")
    expect(src).not.toContain("shortPop")
  })
})

describe("P0-4 左下角兵力只顯示當前武將", () => {
  it("只讀麾下，不含兵營庫存", () => {
    let state = createRoster(GENERAL_CONFIG, T0)
    const id = state.activeId ?? state.generals[0].id
    const lines0 = troopLinesWithCap(state, GENERAL_CONFIG)
    expect(lines0.every((line) => line.count === 0)).toBe(true)

    state = assignTroops(state, GENERAL_CONFIG, id, "blade", 120, -1).state
    const lines1 = troopLinesWithCap(state, GENERAL_CONFIG)
    const blade = lines1.find((line) => line.id === "blade")!
    expect(blade.count).toBe(120)
    expect(blade.count).toBe(troopsOf(state, id).blade)
    // 兵營池（state.troops）不受影響，但不應計入左欄
    expect(state.troops.blade).toBeGreaterThan(0)
    expect(lines1.find((line) => line.id === "blade")!.count).toBeLessThan(state.troops.blade + 120)
  })

  it("切換武將即時切換顯示", () => {
    let state = withTwoGenerals()
    const [g1, g2] = state.generals
    state = assignTroops(state, GENERAL_CONFIG, g1.id, "blade", 100, -1).state
    state = assignTroops(state, GENERAL_CONFIG, g2.id, "blade", 30, -1).state

    const view1 = troopLinesWithCap({ ...state, activeId: g1.id }, GENERAL_CONFIG)
    const view2 = troopLinesWithCap({ ...state, activeId: g2.id }, GENERAL_CONFIG)
    expect(view1.find((line) => line.id === "blade")!.count).toBe(100)
    expect(view2.find((line) => line.id === "blade")!.count).toBe(30)
  })
})
