import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { buildCostForLevel, IRON_BUILD_RATIO } from "../src/balance/wp13.ts"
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
  it("正式開局 Lv.1 起步量（WP-57A：刀幣 10,000／四項各 5,000），全部低於 Lv.1 倉容", () => {
    expect(FORMAL_START.resources).toMatchObject({ coin: 10000, food: 5000, wood: 5000, stone: 5000, iron: 5000, pop: 20 })
    expect(FORMAL_START.resources.coin).toBeLessThan(25000)
  })

  it("開新局不再疊加 DevConsole 的 start 覆寫（60,000 泄漏源）", () => {
    expect(screen).not.toContain("applyStartResources")
    const newGame = screen.slice(screen.indexOf("newGame: () =>"), screen.indexOf("newGame: () =>") + 900)
    expect(newGame).toContain("applyStartProfile")
  })
})

describe("WP-56A ③ 前期建築刀幣曲線", () => {
  const base = { coin: 8000, wood: 900, stone: 600 }
  it("官府 Lv.1→5 依 1,500／3,000／5,500／9,000，之後平滑遞增", () => {
    expect(buildCostForLevel(base, 2, "gov").coin).toBe(1500)
    expect(buildCostForLevel(base, 3, "gov").coin).toBe(3000)
    expect(buildCostForLevel(base, 4, "gov").coin).toBe(5500)
    expect(buildCostForLevel(base, 5, "gov").coin).toBe(9000)
    expect(buildCostForLevel(base, 6, "gov").coin).toBe(13000)
    expect(buildCostForLevel(base, 7, "gov").coin).toBe(17000)
  })

  it("其他建築 Lv.1–5 早期折扣，Lv.6 起回到舊曲線", () => {
    expect(buildCostForLevel(base, 2, "farm").coin).toBe(5600)
    expect(buildCostForLevel(base, 3, "farm").coin).toBe(9600)
    expect(buildCostForLevel(base, 5, "farm").coin).toBe(20000)
    expect(buildCostForLevel(base, 6, "farm").coin).toBe(24000)
  })

  it("生鐵＝刀幣 × 5%，跟新曲線走", () => {
    expect(buildCostForLevel(base, 3, "gov").iron).toBe(150)
    expect(buildCostForLevel(base, 3, "gov").iron).toBe(Math.round(3000 * IRON_BUILD_RATIO))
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
