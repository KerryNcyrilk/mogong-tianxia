import { existsSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { HOVER_LIT, hoverLitFor } from "../src/demo/hoverLit.ts"

/**
 * WP-90（方案 2）：選中微高亮改用「AI 原位亮版」——每棟建築由 image_edit 生成
 * 同構圖暖光微亮版（RGBA，alpha＝剪影 × 實際提亮量），hover／選中時原位疊上。
 */
const world = readFileSync("src/ui/city/V3WorldLayer.tsx", "utf8")
const layout = JSON.parse(readFileSync("data/cityLayoutV3.json", "utf8")) as { zones: { id: string }[] }

describe("WP-90 AI 原位亮版", () => {
  it("17 區全部有亮版圖，檔案存在且座標喺核心 2496×1440 內", () => {
    expect(Object.keys(HOVER_LIT).sort()).toEqual(layout.zones.map((z) => z.id).sort())
    for (const [id, lit] of Object.entries(HOVER_LIT)) {
      expect(existsSync(`public${lit.src}`), `public${lit.src}`).toBe(true)
      expect(lit.x, id).toBeGreaterThanOrEqual(0)
      expect(lit.y, id).toBeGreaterThanOrEqual(0)
      expect(lit.x + lit.w, id).toBeLessThanOrEqual(2496)
      expect(lit.y + lit.h, id).toBeLessThanOrEqual(1440)
    }
    expect(hoverLitFor("nope")).toBeNull()
  })

  it("世界層：hover／選中且非空地時原位疊上亮版；空地貼片照舊唔用", () => {
    expect(world).toContain('import { hoverLitFor } from "../../demo/hoverLit.ts"')
    expect(world).toContain("const hoverLit = hovered && !isPlotShown(hovered.id) ? hoverLitFor(hovered.id) : null")
    expect(world).toContain("data-hover-lit={hovered?.id}")
    expect(world).toContain("src={asset(hoverLit.src)}")
    // 有亮版時，SVG 格網提亮圖 filter 設 none（避免雙重提亮；只留作 visual-qa 契約與後備）
    expect(world).toContain("filter: hoverLit")
    expect(world).toContain('"none"')
  })
})