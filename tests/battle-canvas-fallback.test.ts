import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "vitest"
import { CURTAIN_MS, curtainPhaseAt, curtainTotal } from "../src/ui/battle/InvasionCurtain.tsx"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")
const read = (relative: string) => readFileSync(join(ROOT, relative), "utf8")

const CANVAS = read("src/ui/BattleCanvas.tsx")
const VIEW = read("src/ui/BattleView.tsx")
const CURTAIN = read("src/ui/battle/InvasionCurtain.tsx")
const EXPEDITION = read("src/ui/expedition/ExpeditionView.tsx")

/**
 * P0-BATTLE-PRELOAD：Kerry 回報「戰鬥出了問題 載入唔到」，截圖只剩荒漠＋「畫布沒有鋪開」。
 * 定案方向係「不走後備、等全部組件準備好才入戰鬥，用倒數／loading 黑幕掩蓋」。
 * 本組鎖死閘門：黑幕等就緒、真實載入百分比、唔再有宣紙替身盤。
 */
describe("P0-BATTLE-PRELOAD：就緒才揭幕", () => {
  test("畫布要回報就緒、載入進度與失敗原因", () => {
    expect(CANVAS).toContain("onReady?: () => void")
    expect(CANVAS).toContain("onProgress?: (ratio: number) => void")
    expect(CANVAS).toContain("onFail?: (reason: string) => void")
    expect(CANVAS).toContain("onProgress?.(0)")
    expect(CANVAS).toContain("onProgress?.(entries.length > 0 ? finished / entries.length : 1)")
  })

  test("貼圖全部載完、畫布畫好第一帧才回呼 onReady", () => {
    expect(CANVAS).toContain("requestAnimationFrame(() => {")
    expect(CANVAS).toContain("if (!cancelled) onReady?.()")
  })

  test("不再鋪宣紙替身棋盤（Kerry：不走後備）", () => {
    expect(CANVAS).not.toContain("battle_dom_board")
    expect(CANVAS).not.toContain("DomBoard")
    expect(CANVAS).not.toContain('get("board") === "dom"')
    // 失敗仍要講清楚並可重試，只係唔再用假盤。
    expect(CANVAS).toContain("battle_canvas_fail_note")
    expect(CANVAS).toContain("battle_canvas_retry")
  })

  test("黑幕未就緒不揭，並顯示真實進度", () => {
    expect(CURTAIN).toContain("ready = true")
    expect(CURTAIN).toContain("兵馬整備")
    expect(CURTAIN).toContain("battle_curtain_status")
    expect(CURTAIN).toContain("if (revealAt !== null || !ready || elapsed < minHold) return")
  })

  test("出征頁把畫布就緒／進度／失敗接到黑幕", () => {
    expect(EXPEDITION).toContain("ready={boardReady}")
    expect(EXPEDITION).toContain("progress={boardProgress}")
    expect(EXPEDITION).toContain("onBoardReady={() => {")
    expect(EXPEDITION).toContain("onBoardFail={(reason) => {")
    expect(VIEW).toContain("onBoardReady={onBoardReady}")
    expect(VIEW).toContain("onReady={onBoardReady}")
  })

  test("舊時間軸純函數仍保留（最短駐留 1 秒）", () => {
    expect(CURTAIN_MS).toBe(1000)
    expect(curtainPhaseAt(0)).toBe("fade-in")
    expect(curtainPhaseAt(500)).toBe("hold")
    expect(curtainPhaseAt(900)).toBe("fade-out")
    expect(curtainPhaseAt(1200)).toBe("done")
    expect(curtainTotal("?dev=1")).toBe(160)
  })
})
