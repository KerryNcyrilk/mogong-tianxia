import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { footAnchoredPosition } from "../src/vfx/motion.ts"

const source = readFileSync(new URL("../src/ui/BattleCanvas.tsx", import.meta.url), "utf8")

describe("WP-46 士兵不見了：腳底支點換算", () => {
  it("無位移時，容器 position 必須等於 pivot（否則會被拉去 0,0）", () => {
    expect(footAnchoredPosition(132, 232, 0, 0)).toEqual({ x: 132, y: 232 })
  })

  it("震動／擊退／行軍位移直接疊加在 pivot 上", () => {
    expect(footAnchoredPosition(68, 232, -12, 7)).toEqual({ x: 56, y: 239 })
  })

  it("位移為零時不可回傳原點（回歸：整支部隊塌去畫布左上角）", () => {
    const { x, y } = footAnchoredPosition(580, 296, 0, 0)
    expect([x, y]).not.toEqual([0, 0])
  })

  it("BattleCanvas 用 footAnchoredPosition 擺位", () => {
    expect(source).toContain("footAnchoredPosition(pivotX, pivotY, dx, dy)")
  })

  it("BattleCanvas 不再用舊的 (1 - sx) 補償式（會漏掉 pivot）", () => {
    expect(source).not.toContain("pivotX * (1 - sx)")
    expect(source).not.toContain("pivotY * (1 - sy)")
  })
})
