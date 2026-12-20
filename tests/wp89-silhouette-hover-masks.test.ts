import { existsSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { HOVER_MASKS, hoverMaskFor } from "../src/demo/hoverMasks.ts"

/**
 * WP-89：選中／hover 微高亮改由「貼邊剪影遮罩」切出（GrabCut 由 v16 底圖抽出）。
 * 唔再用鬆散多邊形直接切；遮罩表唔屬紅線檔（新增 src/demo/hoverMasks.ts + public/art/hover_masks/）。
 */
const world = readFileSync("src/ui/city/V3WorldLayer.tsx", "utf8")
const layout = JSON.parse(readFileSync("data/cityLayoutV3.json", "utf8")) as { zones: { id: string }[] }

describe("WP-89 貼邊剪影遮罩", () => {
  it("cityLayoutV3 17 區全部有遮罩，檔案實際存在", () => {
    expect(layout.zones.length).toBe(17)
    for (const zone of layout.zones) {
      const mask = hoverMaskFor(zone.id)
      expect(mask, zone.id).not.toBeNull()
      expect(mask!.w).toBeGreaterThan(20)
      expect(mask!.h).toBeGreaterThan(20)
      expect(existsSync(`public${mask!.src}`), `public${mask!.src}`).toBe(true)
    }
    expect(Object.keys(HOVER_MASKS).sort()).toEqual(layout.zones.map((zone) => zone.id).sort())
    expect(hoverMaskFor("not-a-zone")).toBeNull()
  })

  it("遮罩座標喺核心 2496×1440 之內", () => {
    for (const [id, mask] of Object.entries(HOVER_MASKS)) {
      expect(mask.x, id).toBeGreaterThanOrEqual(0)
      expect(mask.y, id).toBeGreaterThanOrEqual(0)
      expect(mask.x + mask.w, id).toBeLessThanOrEqual(2496)
      expect(mask.y + mask.h, id).toBeLessThanOrEqual(1440)
    }
  })

  it("世界層用 SVG mask（alpha 模式）切提亮範圍，多邊形 clipPath 僅留作後備", () => {
    expect(world).toContain('import { hoverMaskFor } from "../../demo/hoverMasks.ts"')
    expect(world).toContain('id="v3-hover-mask"')
    expect(world).toContain("maskUnits=\"userSpaceOnUse\"")
    expect(world).toContain('maskType: "alpha"')
    expect(world).toContain('mask={hoverMask ? "url(#v3-hover-mask)" : undefined}')
    expect(world).toContain('href={asset(hoverMask.src)}')
    expect(world).toContain("const hoverMask = hovered && !isPlotShown(hovered.id) ? hoverMaskFor(hovered.id) : null")
    // 後備（無遮罩時）與 visual-qa 契約保留
    expect(world).toContain('clipPath="url(#v3-hover-clip)"')
  })

  it("遮罩版提亮係微高亮（1.2）且無位移／放大／縮放", () => {
    expect(world).toContain('brightness(1.2) saturate(1.04)')
    expect(world).not.toContain("HOVER_ZOOM")
  })
})