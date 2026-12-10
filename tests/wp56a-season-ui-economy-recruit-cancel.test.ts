import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { buildCostForLevel } from "../src/balance/wp13.ts"
import { coinCapAt, resourceCapAt } from "../src/config/economyCurves.ts"
import { FORMAL_START } from "../src/general/startProfile.ts"

const read = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8")
const season = read("ui/city/SeasonBadge.tsx")
const drill = read("ui/city/DrillPanel.tsx")
const screen = read("ui/city/CityScreen.tsx")
const recruit = read("ui/expedition/RecruitPanel.tsx")

describe("WP-56A ① 未建神壇的極簡季節牌", () => {
  it("未建神壇時 early-return 靜態牌，只有季節名，無後綴與展開", () => {
    expect(season).toContain('data-static="true"')
    const staticBlock = season.slice(season.indexOf('data-static="true"') - 400, season.indexOf('data-static="true"') + 400)
    expect(staticBlock).not.toContain("onMouseEnter")
    expect(staticBlock).not.toContain("season_badge_detail")
    expect(staticBlock).not.toContain("▾")
  })

  it("建成神壇才走 hover／pinned 展開路徑", () => {
    expect(season).toContain("season_badge_detail")
    expect(season).toContain("altarBuilt")
    expect(season).toContain("onMouseEnter")
  })
})

describe("WP-56A ② 新局資源與 DevConsole 分離", () => {
  it("正式開局 Lv.1 起步量（WP-60C：刀 2,400／糧 1,200／木 1,100／石 800／鐵 600），全部低於 Lv.1 倉容", () => {
    expect(FORMAL_START.resources).toMatchObject({ coin: 2400, food: 1200, wood: 1100, stone: 800, iron: 600, pop: 20 })
    expect(FORMAL_START.resources.coin).toBeLessThan(4500)
  })

  it("開新局不再疊加 DevConsole 的 start 覆寫（60,000 泄漏源）", () => {
    expect(screen).not.toContain("applyStartResources")
    const newGame = screen.slice(screen.indexOf("newGame: () =>"), screen.indexOf("newGame: () =>") + 900)
    expect(newGame).toContain("applyStartProfile")
  })
})

describe("WP-56A ③ 前期建築刀幣曲線", () => {
  const base = { coin: 8000, wood: 900, stone: 600 }
  it("官府升級走 WP-60C 三段曲線：Lv.2 刀 800、逐級遞增且 ≤ 同階倉容", () => {
    expect(buildCostForLevel(base, 2, "gov", 1).coin).toBe(800)
    const lv3 = buildCostForLevel(base, 3, "gov", 2)
    const lv4 = buildCostForLevel(base, 4, "gov", 3)
    expect(lv3.coin).toBeGreaterThan(800)
    expect(lv4.coin).toBeGreaterThan(lv3.coin)
    expect(lv3.coin).toBeLessThanOrEqual(coinCapAt(2))
    expect(lv4.coin).toBeLessThanOrEqual(coinCapAt(3))
    // 刀幣比例落在設計帶：Lv.3 20–30%、Lv.4 31–40%
    expect(lv3.coin / coinCapAt(2)).toBeGreaterThanOrEqual(0.2)
    expect(lv3.coin / coinCapAt(2)).toBeLessThanOrEqual(0.3)
  })

  it("其他建築同走三段曲線：農田 Lv.2 刀 200／木 220，逐級遞增", () => {
    const farm2 = buildCostForLevel(base, 2, "farm", 1)
    expect(farm2.coin).toBe(200)
    expect(farm2.wood).toBe(220)
    const farm3 = buildCostForLevel(base, 3, "farm", 2)
    expect(farm3.coin).toBeGreaterThan(farm2.coin)
    expect(farm3.coin).toBeLessThanOrEqual(coinCapAt(2))
  })

  it("後期成本 ≤ 同階倉容：Lv.8–10 逐一檢查四資源與刀幣", () => {
    for (const level of [8, 9, 10]) {
      for (const id of ["gov", "farm", "house", "barrack", "shrine"]) {
        const cost = buildCostForLevel(base, level, id, level - 1)
        expect(cost.coin, `${id} Lv.${level} coin`).toBeLessThanOrEqual(coinCapAt(level))
        for (const key of ["food", "wood", "stone", "iron"]) {
          if (cost[key] !== undefined) expect(cost[key], `${id} Lv.${level} ${key}`).toBeLessThanOrEqual(resourceCapAt(level))
        }
      }
    }
  })
})

describe("WP-56A ④ 徵兵進度條取消掣", () => {
  it("進度條內有取消掣與 onCancelJob 回呼", () => {
    expect(recruit).toContain("onCancelJob")
    expect(recruit).toContain("recruit-cancel-")
    expect(recruit).toContain("取消")
  })

  it("主城兩處徵兵面板都接上既有兩步確認與比例退款流程", () => {
    expect(screen).toContain("onCancelJob={(id) => setCancelRecruitId(id)}")
    expect(screen).toContain("RecruitCancelConfirm")
  })
})

describe("用戶反饋：點兵校場升級入口", () => {
  it("DrillPanel 有升級掣，CityScreen 有接 onUpgrade", () => {
    expect(drill).toContain("drill_upgrade")
    expect(drill).toContain("onUpgrade")
    expect(screen).toContain('openUpgrade("drill")')
  })
})

describe("用戶反饋：引導先徵兵再到點兵", () => {
  it("引導 barrack 開徵兵營、drill 開點兵校場，不再一律開徵兵營", () => {
    const fn = screen.slice(screen.indexOf("function goTutorialTarget"), screen.indexOf("function goTutorialTarget") + 1400)
    expect(fn).toContain('target === "barrack"')
    expect(fn).toContain("setBarrackOpen(true)")
    expect(fn).toContain('target === "drill"')
    expect(fn).toContain("setDrillOpen(true)")
  })
})
