import { describe, expect, it } from "vitest"
import { resourceBarRatio } from "../src/ui/city/LeftPanel.tsx"

describe("WP-52 滿倉進度條守衛", () => {
  it("超上限庫存比例夾在 1（100% 滿格），唔會渲染成暗黑空條", () => {
    expect(resourceBarRatio(11_916_758, 414_902, "11,916,758/414,902 滿")).toBe(1)
    expect(resourceBarRatio(1_983, 160, "1,983/160 滿")).toBe(1)
  })

  it("正常庫存比例按 val/cap 計算，落在 0–1 之間", () => {
    const ratio = resourceBarRatio(51_298, 63_002, "51,298/63,002")
    expect(ratio).not.toBeNull()
    expect(ratio!).toBeGreaterThan(0.8)
    expect(ratio!).toBeLessThan(0.82)
    expect(resourceBarRatio(0, 160, "0/160")).toBe(0)
  })

  it("無數值欄位時退回字串解析，同樣夾 0–1", () => {
    expect(resourceBarRatio(undefined, undefined, "999999/63002 滿")).toBe(1)
    expect(resourceBarRatio(undefined, undefined, "51298/63002")).toBeCloseTo(51298 / 63002, 5)
  })

  it("無分母（玉石類）回 null，交由面板退回預設渲染", () => {
    expect(resourceBarRatio(112, null, "112")).toBeNull()
    expect(resourceBarRatio(undefined, undefined, "112")).toBeNull()
  })
})
