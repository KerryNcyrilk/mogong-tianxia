import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "vitest"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")
const CANVAS = readFileSync(join(ROOT, "src/ui/BattleCanvas.tsx"), "utf8")

/**
 * P0-CANVAS-BLANK：Kerry 回報「戰鬥出了問題 載入唔到」。
 * 當時 WebGL 起不來，戰場只剩荒漠背景加一句紅字，無盤無兵。
 * 本組鎖死：前置探測、失敗原因、重試鈕、宣紙後備盤、context lost 轉場。
 */
describe("P0-CANVAS-BLANK：畫布起唔到時要有後備棋盤", () => {
  test("開 Pixi 之前先探測 WebGL，並釋放探測用的 context", () => {
    expect(CANVAS).toContain("function webglAvailable()")
    expect(CANVAS).toContain('getExtension("WEBGL_lose_context")?.loseContext()')
    expect(CANVAS).toContain("if (!webglAvailable())")
  })

  test("失敗要記低原因、可重試，並鋪宣紙簡易棋盤", () => {
    expect(CANVAS).toContain("battle_dom_board")
    expect(CANVAS).toContain("battle_canvas_fallback_note")
    expect(CANVAS).toContain("battle_canvas_retry")
    expect(CANVAS).toContain("宣紙簡易棋盤")
    expect(CANVAS).toContain("failReason")
    expect(CANVAS).toContain("setAttempt((n) => n + 1)")
  })

  test("後備盤仍保留點格層（ready 或 failed 都能點）", () => {
    expect(CANVAS).toContain("const overlay = (ready || failed) && onCellClick ? (")
    expect(CANVAS).toContain("battle_cell_${x}_${y}")
  })

  test("GPU 重設（context lost）要即時轉後備盤，而非整塊白", () => {
    expect(CANVAS).toContain('addEventListener("webglcontextlost", onContextLost)')
    expect(CANVAS).toContain('removeEventListener("webglcontextlost", onContextLost)')
    expect(CANVAS).toContain("WebGL 繪圖內容遺失")
  })

  test("失敗亦要 destroy，避免逐場食掉 WebGL context 名額", () => {
    expect(CANVAS).toContain(".catch((error: unknown) => {")
    expect(CANVAS).toContain("app.destroy(true)")
  })

  test("?board=dom 可手動強制後備盤", () => {
    expect(CANVAS).toContain('get("board") === "dom"')
    expect(CANVAS).toContain("if (!host || forceDom) return")
  })
})
