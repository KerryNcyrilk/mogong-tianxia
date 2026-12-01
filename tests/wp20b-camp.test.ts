/**
 * WP-20b 酒館／校場：精神力、設宴、解僱、僱用上限、修煉、統帥調兵、12×8 站位。
 */
import { describe, expect, it } from "vitest"
import { createRoster, setFormation, setActive, GRID_CELLS } from "../src/general/engine.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import {
  FEAST_COIN,
  TRAIN_EXP_PER_HOUR,
  assignTroops,
  dismiss,
  feast,
  hireRoom,
  oddsFor,
  placeOnGrid,
  spiritMax,
  spiritOf,
  trainCollect,
  trainStart,
  troopLinesWithCap,
} from "../src/general/camp.ts"
import { commandCapByUnit, stats2009 } from "../src/config/generals2009.ts"

const T0 = Date.UTC(2026, 10, 29, 9, 0, 0)

function roster() {
  const base = createRoster(GENERAL_CONFIG, T0)
  // 補第二名武將（解僱／修煉需要）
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

describe("WP-20b camp", () => {
  it("精神力預設滿值，上限隨精神與等級成長", () => {
    const state = roster()
    const record = state.generals[0]
    const max = spiritMax(record, GENERAL_CONFIG)
    expect(max).toBeGreaterThanOrEqual(120)
    expect(spiritOf(state, record, GENERAL_CONFIG)).toBe(max)
  })

  it("設宴：不滿才可設，扣 300 刀幣回滿；已滿／缺幣攔截", () => {
    const state = roster()
    const id = state.generals[0].id
    const max = spiritMax(state.generals[0], GENERAL_CONFIG)
    const low = { ...state, spirit: { [id]: max - 90 } }
    const ok = feast(low, id, GENERAL_CONFIG, { coin: 1000, jade: 0 })
    expect(ok.ok).toBe(true)
    expect(ok.cost?.coin).toBe(FEAST_COIN)
    expect(spiritOf(ok.state, state.generals[0], GENERAL_CONFIG)).toBe(max)
    expect(feast(state, id, GENERAL_CONFIG, { coin: 1000, jade: 0 }).reason).toBe("spirit-full")
    expect(feast(low, id, GENERAL_CONFIG, { coin: 0, jade: 0 }).reason).toBe("not-enough-coin")
  })

  it("解僱：留最低一人；在陣兵馬回池、站位清除", () => {
    const state = roster()
    const target = state.generals[1].id
    const placed = placeOnGrid(state, 5, target).state
    const result = dismiss(placed, target, GENERAL_CONFIG)
    expect(result.ok).toBe(true)
    expect(result.state.generals).toHaveLength(1)
    expect(result.state.grid?.[5]).toBeNull()
    expect(dismiss(result.state, result.state.generals[0].id, GENERAL_CONFIG).reason).toBe("last-general")
  })

  it("僱用上限：爵位越高越多，平民 1", () => {
    // WP-37B：cap 取「爵位」與「聲望 200/800/2000」較嚴者；未傳聲望時聲望側不設限。
    expect(hireRoom(roster(), 0, 0)).toEqual({ used: 2, cap: 1, room: 0, byRank: 1, byPrestige: 1 })
    expect(hireRoom(roster(), 8, 0).cap).toBe(1)
    expect(hireRoom(roster(), 0).cap).toBe(1)
    expect(hireRoom(roster(), 8, 2000).cap).toBe(4)
    expect(hireRoom(roster(), 8, 799).cap).toBe(2)
  })

  it("統帥調兵：超統帥上限（弓 480）回 over-cap，正常派兵扣兵池", () => {
    const state = roster()
    const record = state.generals[0]
    // WP-20c：逐兵種統帥上限（弓＝每 4 統 240 步對應值），唔再用總帶兵數。
    const cap = commandCapByUnit(stats2009(record, GENERAL_CONFIG).cmd).bow
    const over = assignTroops(state, GENERAL_CONFIG, record.id, "bow", cap + 1, 0)
    expect(over.reason).toBe("over-cap")
    expect(over.cap).toBe(cap)
    const ok = assignTroops(state, GENERAL_CONFIG, record.id, "bow", Math.min(cap, 200), 0)
    expect(ok.ok).toBe(true)
    expect(ok.state.formation[0].count).toBe(Math.min(cap, 200))
  })

  it("setFormation 與統帥調兵同一上限（超限 bad-count）", () => {
    const state = roster()
    const record = state.generals[0]
    // WP-20c：逐兵種統帥上限（弓＝每 4 統 240 步對應值），唔再用總帶兵數。
    const cap = commandCapByUnit(stats2009(record, GENERAL_CONFIG).cmd).bow
    expect(setFormation(state, GENERAL_CONFIG, 0, record.id, "blade", cap + 50).ok).toBe(false)
    expect(setFormation(state, GENERAL_CONFIG, 0, record.id, "blade", Math.min(cap, 300)).ok).toBe(true)
  })

  it("掛機修煉：1 小時結算 +12 經驗，未滿 1 小時攔截；主將／在陣不可派遣", () => {
    const state = roster()
    const rest = state.generals[1].id
    const started = trainStart(state, rest, 4, T0)
    expect(started.ok).toBe(true)
    expect(trainStart(started.state, rest, 4, T0).reason).toBe("already-training")
    expect(trainCollect(started.state, rest, GENERAL_CONFIG, 1, T0 + 10 * 60_000).reason).toBe("too-short")
    const done = trainCollect(started.state, rest, GENERAL_CONFIG, 1, T0 + 3 * 3_600_000)
    expect(done.ok).toBe(true)
    expect(done.exp).toBe(TRAIN_EXP_PER_HOUR * 3)
    expect(trainStart(game(state), state.activeId ?? "", 4, T0).reason).toBe("is-active")
    void setActive
  })

  it("12×8 站位：96 格、武將只可佔一格", () => {
    const state = roster()
    const id = state.generals[0].id
    const first = placeOnGrid(state, 0, id).state
    const second = placeOnGrid(first, 40, id).state
    expect(second.grid?.[0]).toBeNull()
    expect(second.grid?.[40]).toBe(id)
    expect(second.grid).toHaveLength(GRID_CELLS)
    expect(placeOnGrid(second, 200, id).reason).toBe("no-cell")
  })

    it("左欄 7 行：當前／統帥上限", () => {
    const lines = troopLinesWithCap(roster(), GENERAL_CONFIG)
    expect(lines).toHaveLength(7)
    expect(lines.every((line) => line.cap > 0)).toBe(true)
    // P0：左下角只顯示當前武將麾下實帶兵力，開局未編隊 → 全 0（兵營庫存不再混入）。
    expect(lines[0].count).toBe(0)
  })

  it("酒館機率表四檔合計 100", () => {
    const odds = oddsFor(15)
    expect(Math.abs(odds.white + odds.red + odds.gold + odds.darkgold - 100)).toBeLessThanOrEqual(0.2)
  })
})

function game(state: ReturnType<typeof roster>) {
  return state
}
