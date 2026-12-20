import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = resolve(__dirname, "..")
const world = readFileSync(resolve(ROOT, "src/ui/city/V3WorldLayer.tsx"), "utf8")

describe("WP-87 hover 唔再「浮起」（Kerry 指示）", () => {
  it("取消 WP-64A 整層鏡頭推近：世界層唔再有任何 hover 縮放", () => {
    expect(world).not.toContain("HOVER_ZOOM")
    expect(world).not.toContain("transform: hovered")
    expect(world).not.toContain("scale(${HOVER_ZOOM})")
  })

  it("hover 提亮圖只畀「底圖顯示嘅建成建築」；空地貼片顯示中唔會浮出原本建成宮殿", () => {
    expect(world).toContain("hovered && !isPlotShown(hovered.id)")
    expect(world).toContain("function isPlotShown(id: string)")
  })

  it("空地貼片 hover 只係微提亮（filter），冇位移／放大／光暈", () => {
    const at = world.indexOf("data-plot-id")
    const block = world.slice(at, at + 1200)
    expect(block).toContain("brightness(1.06)")
    expect(block).not.toContain("translateY")
    expect(block).not.toContain("scale(")
    expect(block).not.toContain("drop-shadow")
  })
})