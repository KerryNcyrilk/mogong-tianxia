import { describe, expect, it } from "vitest"
import battleViewSource from "../src/ui/BattleView.tsx?raw"
import canvasSource from "../src/ui/BattleCanvas.tsx?raw"
import { createBoard, pathTo } from "../src/combat/board.ts"
import type { Squad } from "../src/combat/types.ts"

function sq(id: string, side: "attacker" | "defender", x: number, y: number, move = 2): Squad {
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
    move,
    x,
    y,
    seq: x,
    general: null,
  }
}

describe("WP-26A2 移動路徑預覽", () => {
  it("直線可達：回起點到終點逐格路徑", () => {
    const board = createBoard([sq("a1", "attacker", 1, 2), sq("d1", "defender", 9, 1)])
    const path = pathTo(board, "a1", { x: 3, y: 2 })
    expect(path).toEqual([
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 3, y: 2 },
    ])
  })

  it("有障礙：唔會穿過敵軍格", () => {
    const board = createBoard([sq("a1", "attacker", 1, 2), sq("d1", "defender", 2, 2)])
    expect(pathTo(board, "a1", { x: 2, y: 2 })).toBeNull()
  })

  it("原地／超出步數：回 null", () => {
    const board = createBoard([sq("a1", "attacker", 1, 2), sq("d1", "defender", 9, 1)])
    expect(pathTo(board, "a1", { x: 1, y: 2 })).toBeNull()
    expect(pathTo(board, "a1", { x: 6, y: 2 })).toBeNull()
  })

  it("繞路合法：L 形 2 步達", () => {
    const board = createBoard([sq("a1", "attacker", 1, 2), sq("d1", "defender", 2, 2)])
    const path = pathTo(board, "a1", { x: 2, y: 3 })
    expect(path).toEqual([
      { x: 1, y: 2 },
      { x: 1, y: 3 },
      { x: 2, y: 3 },
    ])
  })
})

describe("WP-26A2 畫布與攻擊鈕接線", () => {
  it("畫布有 hover 回調與路徑圖層（SVG 折線＋終點圈）", () => {
    expect(canvasSource).toMatch(/onCellHover/)
    expect(canvasSource).toMatch(/battle_path_preview/)
    expect(canvasSource).toMatch(/strokeDasharray/)
    expect(canvasSource).toMatch(/previewPath/)
  })

  it("行動列有常亮攻擊鈕 battle_btn_attack，開攻擊模式高亮敵格", () => {
    expect(battleViewSource).toMatch(/id="battle_btn_attack"/)
    expect(battleViewSource).toMatch(/attackHint/)
    expect(battleViewSource).toMatch(/已選攻擊：請點射程內閃紅框的敵軍。/)
    expect(canvasSource).toMatch(/attackHint && attackCells\?\.has\(cellKey\(x, y\)\)/)
  })

  it("hover 只在可達格出預覽，路徑由 pathTo 重建", () => {
    expect(battleViewSource).toMatch(/if \(!moveCells\.has\(cellKey\(hoverCell\.x, hoverCell\.y\)\)\) return null/)
    expect(battleViewSource).toMatch(/return pathTo\(board, mine\.id, hoverCell\)/)
  })
})
