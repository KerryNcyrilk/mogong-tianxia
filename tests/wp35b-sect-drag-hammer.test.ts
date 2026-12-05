import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
  DEFAULT_SECT_POS,
  SECT_POS_KEY,
  clampPanelPos,
  decodePanelPos,
  dragPanelPos,
  encodePanelPos,
} from "../src/ui/city/panelDrag.ts"

const root = join(__dirname, "..")
const read = (p: string) => readFileSync(join(root, p), "utf8")

describe("WP-35B 墨門卷宗拖曳", () => {
  it("預設位置在左上，未釘住", () => {
    expect(DEFAULT_SECT_POS).toEqual({ x: 12, y: 96, pinned: false })
    expect(SECT_POS_KEY).toBe("mogong.sect.pos.v1")
  })

  it("夾緊：太左上回邊距，太右下回可視區內", () => {
    const size = { width: 300, height: 360 }
    const view = { width: 1512, height: 982 }
    expect(clampPanelPos(-500, -500, size, view)).toEqual({ x: 8, y: 8 })
    const br = clampPanelPos(99999, 99999, size, view)
    expect(br.x).toBe(1512 - 300 - 8)
    expect(br.y).toBe(982 - 360 - 8)
  })

  it("視窗比面板窄時貼左上邊距，不變負數", () => {
    const size = { width: 300, height: 360 }
    const view = { width: 240, height: 200 }
    expect(clampPanelPos(120, 120, size, view)).toEqual({ x: 8, y: 8 })
  })

  it("拖曳位移會夾緊並保留 pinned", () => {
    const size = { width: 300, height: 360 }
    const view = { width: 1280, height: 720 }
    const moved = dragPanelPos({ x: 12, y: 96, pinned: true }, { dx: 400, dy: 120 }, size, view)
    expect(moved).toEqual({ x: 412, y: 216, pinned: true })
    const over = dragPanelPos({ x: 12, y: 96, pinned: false }, { dx: 5000, dy: 5000 }, size, view)
    expect(over.x).toBe(1280 - 300 - 8)
    expect(over.y).toBe(720 - 360 - 8)
  })

  it("解碼壞資料回預設；正常資料原樣保留", () => {
    expect(decodePanelPos(null)).toEqual(DEFAULT_SECT_POS)
    expect(decodePanelPos("not json")).toEqual(DEFAULT_SECT_POS)
    expect(decodePanelPos('{"x":"a","y":null}')).toEqual(DEFAULT_SECT_POS)
    expect(decodePanelPos('{"x":300,"y":200,"pinned":true}')).toEqual({ x: 300, y: 200, pinned: true })
    expect(decodePanelPos('{"x":300,"y":200,"pinned":"yes"}')).toEqual({ x: 300, y: 200, pinned: false })
  })

  it("編碼可往返，座標取整", () => {
    const round = decodePanelPos(encodePanelPos({ x: 120.6, y: 88.2, pinned: true }))
    expect(round).toEqual({ x: 121, y: 88, pinned: true })
  })

  it("SectPanel 交線：拖曳熱區、釘住鍵、持久化鍵都在", () => {
    const panel = read("src/ui/city/SectPanel.tsx")
    expect(panel).toContain('data-ui-id="sect_drag"')
    expect(panel).toContain('data-ui-id="sect_pin"')
    expect(panel).toContain("onPointerDown={beginDrag}")
    expect(panel).toContain("localStorage.setItem(SECT_POS_KEY")
    expect(panel).toContain('data-pinned={pos.pinned ? "1" : "0"}')
    // 摺疊收合與關閉仍保留
    expect(panel).toContain('data-ui-id="sect_collapse"')
    expect(panel).toContain('data-ui-id="sect_close"')
    // 釘住時不啟動拖曳
    expect(panel).toContain("if (pos.pinned) return")
  })
})

describe("WP-35B 建築升級錘仔", () => {
  it("施工中的建築才出錘仔，且下方進度條仍在", () => {
    const layer = read("src/ui/city/V3WorldLayer.tsx")
    expect(layer).toContain("build_hammer_${zone.id}")
    expect(layer).toContain('slot.status === "building" && slot.remaining > 0')
    expect(layer).toContain("mg-hammer")
    // 名牌本體與倒數／進度條沒被換掉
    expect(layer).toContain("zoneDisplayName(zone.label)")
    expect(layer).toContain("slot.status === \"done\" ? STYLE.complete : STYLE.building")
  })

  it("動畫在 CSS 定義，且尊重減少動效偏好", () => {
    const css = read("src/index.css")
    expect(css).toContain("@keyframes mg-hammer-swing")
    expect(css).toContain(".mg-hammer")
    expect(css).toContain("prefers-reduced-motion: reduce")
  })

  it("錘仔使用透明素材，無內聯 rgba／透明度", () => {
    const layer = read("src/ui/city/V3WorldLayer.tsx")
    const assets = read("src/ui/city/hudAssets.ts")
    const start = layer.indexOf("build_hammer_")
    const snippet = layer.slice(start, start + 1200)
    expect(snippet).toContain('src={HUD.status.hammer}')
    expect(snippet).not.toContain("rgba(")
    expect(snippet).not.toContain("opacity")
    expect(assets).toContain('hammer: ui("status_hammer.webp")')
  })
})
