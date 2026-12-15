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
    expect(FORMAL_START.resources).toMatchObject({ coin: 800, food: 900, wood: 600, stone: 300, iron: 200, pop: 20 })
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

  it("WP-80：只有新手引導第 7 步徵兵，取消掣才收暗；平時照舊硃紅", () => {
    expect(recruit).toContain('const dimCancel = tutorialStep7 && troupe.id === "blade"')
    const block = recruit.slice(recruit.indexOf("recruit-cancel-"), recruit.indexOf("recruit-cancel-") + 900)
    expect(block).toContain("background: dimCancel ? STYLE.queued : STYLE.cinnabar")
    expect(block).toContain("color: dimCancel ? STYLE.textMuted : STYLE.border")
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
  it("引導第 7 步開徵兵營、第 8 步開點兵校場（WP-66 起改由玩家點熱區，卡片只負責「明白」）", () => {
    // 卡片「明白」只收卡，不再代開面板；兩個面板仍各自有獨立入口，唔會一律跳徵兵營。
    expect(screen).toContain('ctaLabel="明白"')
    expect(screen).toContain("onGo={ackTutorialStep}")
    expect(screen).toContain("setBarrackOpen(true)")
    expect(screen).toContain("setDrillOpen(true)")
  })
})
