import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import expeditionSource from "../src/ui/expedition/ExpeditionView.tsx?raw"

const cssSource = readFileSync(new URL("../src/index.css", import.meta.url), "utf8")

describe("同頁宣紙戰績冊＋朱砂蓋印", () => {
  it("結算只是疊層：最終棋盤保持掛載，不再由 settled 狀態切走", () => {
    const settledStart = expeditionSource.indexOf("{settled ? (")
    const settledEnd = expeditionSource.indexOf(") : null}", settledStart)
    const boardStart = expeditionSource.indexOf('data-ui-id="expedition-board"')
    expect(settledStart).toBeGreaterThan(-1)
    expect(settledEnd).toBeGreaterThan(settledStart)
    expect(boardStart).toBeGreaterThan(settledEnd)
    expect(expeditionSource).toContain('data-settlement-overlay="same-battle"')
    expect(expeditionSource).toContain('background: "rgba(16,12,8,0.68)"')
  })

  it("主表接真實回合、兵力、總經驗與刀幣，唔係寫死效果圖數字", () => {
    for (const marker of [
      'data-ui-id="settle_summary"',
      "formatReward(settled.turn)",
      "formatReward(deployed)",
      "built.deployed.reduce",
      "formatReward(report.returned)",
      "formatReward(report.lost)",
      "formatReward(report.expTotal)",
      "formatReward(report.lootCoin)",
    ]) expect(expeditionSource).toContain(marker)
    expect(expeditionSource).toContain("turn: Math.max(1, Math.round(board.turn))")
  })

  it("朱砂印直接在宣紙右上蓋下，勝敗撤退各用兩字印文", () => {
    expect(expeditionSource).toContain('className="mg-settle-paper"')
    expect(expeditionSource).toContain('className="mg-settlement-stamp"')
    expect(expeditionSource).toContain('const seal = win ? "大勝" : retreat ? "撤退" : "惜敗"')
    expect(expeditionSource).toContain("再 整 兵 馬")
    expect(cssSource).toContain("@keyframes mg-settlement-stamp")
    expect(cssSource).toContain("mix-blend-mode: multiply")
  })

  it("手機可收縮，減少動態效果時停用落下動畫", () => {
    expect(cssSource).toContain("@media (max-width: 640px)")
    expect(cssSource).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.mg-settle-paper,\s*\.mg-settlement-stamp \{ animation: none; \}/)
  })
})
