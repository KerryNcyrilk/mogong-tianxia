import { describe, expect, it } from "vitest"
import battleViewSource from "../src/ui/BattleView.tsx?raw"
import expeditionSource from "../src/ui/expedition/ExpeditionView.tsx?raw"
import marketSource from "../src/ui/city/MarketPanel.tsx?raw"
import upgradeSource from "../src/ui/city/UpgradeDialog.tsx?raw"
import screenSource from "../src/ui/city/CityScreen.tsx?raw"
import recruitSource from "../src/ui/expedition/RecruitPanel.tsx?raw"
import drillSource from "../src/ui/city/DrillPanel.tsx?raw"
import { capTiersOf } from "../src/config/facilities.ts"
import { MARKET_BASE_RATE, marketBriefOf, effectiveRate, rotateQuotes, marketTick } from "../src/config/market.ts"
import { alive, createBoard, type BoardState } from "../src/combat/board.ts"
import type { Squad } from "../src/combat/types.ts"
import { outcomeOf } from "../src/demo/settle.ts"

const NOW = new Date("2026-11-29T23:40:00+08:00").getTime()

/** 測試用小隊：完整 Squad 欄位，避免 NaN。 */
function sq(id: string, side: "attacker" | "defender", x: number, y: number): Squad {
  return {
    id,
    side,
    type: "blade",
    atk: 11,
    def: 8,
    count: 100,
    hp: 1000,
    maxHp: 1000,
    hpPer: 10,
    range: 1,
    move: 2,
    x,
    y,
    seq: x,
    general: null,
  }
}

describe("P0-1 結算白屏根治與安全防護", () => {
  it("場上敵軍清零 → alive 空、over=attacker，outcome 判勝（自動結算前提）", () => {
    const board = createBoard([sq("a1", "attacker", 1, 2), sq("d1", "defender", 9, 2)])
    const wiped: BoardState = {
      ...board,
      units: board.units.map((unit) => (unit.side === "defender" ? { ...unit, hp: 0 } : unit)),
    }
    expect(alive(wiped.units, "defender").length).toBe(0)
    expect(outcomeOf({ ...wiped, over: "attacker" })).toBe("win")
  })

  it("我方全滅（雙方皆零）判敗，唔會判勝亦唔會卡死", () => {
    const board = createBoard([sq("a1", "attacker", 1, 2), sq("d2", "defender", 9, 2)])
    const wiped: BoardState = { ...board, units: board.units.map((unit) => ({ ...unit, hp: 0 })) }
    expect(outcomeOf({ ...wiped, over: "defender" })).toBe("lose")
    expect(outcomeOf({ ...board, retreated: true })).toBe("retreat")
  })

  it("ManualBoard 有自動結算 effect（board.over 即 onFinish，唔靠手動掣）", () => {
    expect(battleViewSource).toMatch(/settledRef/)
    // WP-82：結算鎖改為「非 over 時解除、over 時才排程」，語意不變（只在戰畢結算一次）。
    expect(battleViewSource).toMatch(/if \(!board\.over\) \{\s*settledRef\.current = false/)
    expect(battleViewSource).toMatch(/finishRef\.current\?\.\(boardRef\.current\)/)
    expect(battleViewSource).toMatch(/battle_auto_settle/)
    expect(battleViewSource).not.toMatch(/id="board-settle"/)
  })

  it("結算面板有安全邊界：資料異常可返回主城，唔會白屏", () => {
    expect(expeditionSource).toMatch(/class SettleBoundary/)
    expect(expeditionSource).toMatch(/getDerivedStateFromError/)
    expect(expeditionSource).toMatch(/settle_fallback_back/)
    expect(expeditionSource).toMatch(/settle-back/)
    expect(expeditionSource).toMatch(/settle-retry/)
  })

  it("再戰此關以 key 重開同一關（父層 nonce，不沿用舊快照）", () => {
    expect(screenSource).toMatch(/stageNonce/)
    expect(screenSource).toMatch(/key=\{`\$\{stageId\}-\$\{stageNonce\}-\$\{stageSweep \? "sweep" : "play"\}`\}/)
    expect(screenSource).toMatch(/onRetry=/)
  })
})

describe("P0-2 結算畫面重設計", () => {
  it("大捷／惜敗大標題＋卡片化分欄＋掉寶保底", () => {
    expect(expeditionSource).toMatch(/大 捷|大捷/)
    expect(expeditionSource).toMatch(/惜 敗|惜敗/)
    expect(expeditionSource).toMatch(/settle_title/)
    expect(expeditionSource).toMatch(/settle_drops/)
    expect(expeditionSource).toMatch(/pityLabel/)
    expect(expeditionSource).toMatch(/返 回 主 城/)
    expect(expeditionSource).toMatch(/再 戰 此 關/)
  })
})

describe("P0-3 教學卡唔蓋全屏", () => {
  it("WP-72 起《戰場兵法指南》整套移除，改由青禾三步卡獨佔左下角", () => {
    expect(battleViewSource).not.toContain("battle_coach")
    expect(battleViewSource).not.toContain("《戰場兵法指南》")
    // 青禾戰鬥卡固定在左下，不再鋪任何全屏遮罩
    expect(battleViewSource).toMatch(/data-ui-id="heroine_combat_tutorial"/)
    expect(battleViewSource).toMatch(/left: 12,\s*bottom: "clamp\(96px, 12vh, 128px\)"/)
  })
})

describe("P0-4 市集白話行情", () => {
  it("三檔提示（書面語）：價高售出／價廉買入／照常按需", () => {
    expect(marketBriefOf(MARKET_BASE_RATE * 1.5).label).toBe("價高")
    expect(marketBriefOf(MARKET_BASE_RATE * 1.5).note).toContain("售出")
    expect(marketBriefOf(MARKET_BASE_RATE * 0.6).label).toBe("價廉")
    expect(marketBriefOf(MARKET_BASE_RATE * 0.6).note).toContain("買入")
    expect(marketBriefOf(MARKET_BASE_RATE).label).toBe("照常")
  })

  it("有效匯率夾折耗後仍可判方向（Lv.1 vs Lv.15）", () => {
    const quotes = rotateQuotes(marketTick(NOW), 0)
    const lv1 = effectiveRate("food", quotes, 1)
    const lv15 = effectiveRate("food", quotes, 15)
    expect(lv15).toBeLessThanOrEqual(lv1)
  })

  it("市集面板有白話解說、付出→實得預覽與輪換倒數", () => {
    expect(marketSource).toMatch(/market_brief/)
    expect(marketSource).toMatch(/market_preview/)
    expect(marketSource).toMatch(/market_rumor/)
    expect(marketSource).toMatch(/距下次改價/)
    expect(marketSource).toMatch(/clockText/)
  })
})

describe("P0-5 官府本級→下級上限對照", () => {
  it("四檔公式：資源 min(30,Gov×3)／民居徵兵 min(25,Gov×2+2)／軍事 min(20,⌊Gov×1.5⌋+1)／特殊 = Gov", () => {
    expect(capTiersOf(1)).toEqual({ resource: 3, population: 4, military: 2, special: 1 })
    expect(capTiersOf(3)).toEqual({ resource: 9, population: 8, military: 5, special: 3 })
    expect(capTiersOf(10)).toEqual({ resource: 30, population: 22, military: 16, special: 10 })
    expect(capTiersOf(30).resource).toBe(30)
  })

  it("官府升級面板有本級→下級對照區塊", () => {
    expect(upgradeSource).toMatch(/upgrade_gov_caps/)
    expect(upgradeSource).toMatch(/capTiersOf/)
    expect(upgradeSource).toMatch(/民居／徵兵營/)
    expect(upgradeSource).toMatch(/升級後將解鎖/)
  })
})

describe("P0-6／7 統一改名", () => {
  it("校場顯示名一律「點兵校場」，唔再有裸「校場」", () => {
    for (const source of [screenSource, drillSource, recruitSource, marketSource]) {
      expect(source).not.toMatch(/(?<!點兵)校場/)
    }
    expect(screenSource).toMatch(/點兵校場/)
    expect(drillSource).toMatch(/點兵校場/)
  })

  it("兵營倉庫一律「徵兵營」，id 與紅線檔零改", () => {
    for (const source of [screenSource, recruitSource, drillSource]) {
      expect(source).not.toMatch(/兵營倉庫/)
    }
    expect(recruitSource).toMatch(/徵兵營/)
    expect(screenSource).toMatch(/徵兵營/)
  })
})
