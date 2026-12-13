import { describe, expect, it } from "vitest"
import expeditionSource from "../src/ui/expedition/ExpeditionView.tsx?raw"
import mainSource from "../src/main.tsx?raw"
import boundarySource from "../src/ui/PaneBoundary.tsx?raw"
import canvasSource from "../src/ui/BattleCanvas.tsx?raw"
import battleSource from "../src/ui/BattleView.tsx?raw"

describe("HOTFIX 結算白屏 ＋ 移動範圍可讀性", () => {
  it("出征頁整棵子樹有祖先級護欄（唔止結算面板）", () => {
    expect(expeditionSource).toContain("<PaneBoundary")
    expect(expeditionSource).toContain("</PaneBoundary>")
    // 護欄要包住 expedition_view，而唔止包 SettlementPanel。
    expect(expeditionSource.indexOf("<PaneBoundary")).toBeLessThan(expeditionSource.indexOf('data-ui-id="expedition_view"'))
  })

  it("護欄會顯示錯誤訊息並留住最近一次錯誤（供回報）", () => {
    expect(boundarySource).toContain("getDerivedStateFromError")
    expect(boundarySource).toContain("componentDidCatch")
    expect(boundarySource).toContain("mogong.lastError.v1")
    expect(boundarySource).toContain("this.state.detail")
  })

  it("App 根層亦有護欄，任何未接錯誤都唔會全頁白", () => {
    expect(mainSource).toContain("PaneBoundary")
    expect(mainSource).toContain("window.location.reload")
  })

  it("結算為原戰場上的全屏疊層，並壓過教學卡，唔會被父層 overflow 切走", () => {
    expect(expeditionSource).toContain('data-ui-id="settle_screen"')
    expect(expeditionSource).toContain('data-settlement-overlay="same-battle"')
    expect(expeditionSource).toContain('background: "rgba(16,12,8,0.68)"')
    expect(expeditionSource).toContain("zIndex: 180")
  })

  it("可走範圍實色青藍＋翡翠邊＋格心點，逐格鋪波紋並呼吸（WP-59B／WP-62A）", () => {
    expect(canvasSource).toContain('RANGE_LAYER_LABEL')
    expect(canvasSource).toMatch(/base\.fill\(\{ color: 0x2C7C86, alpha: 0\.42 \}\)/)
    expect(canvasSource).toMatch(/stroke\(\{ width: 2\.5, color: 0x62C6B4 \}\)/)
    expect(canvasSource).toMatch(/Math\.sin\(now \/ 470\)/)
    // 原生 overlay 貼圖降為底紋，不再靠它做主要辨識。
    expect(canvasSource).toMatch(/node\.alpha = 0\.4\n/)
    // WP-62A：每格另有程序生成的無縫波紋層。
    expect(canvasSource).toContain("rangeWaveTexture")
    expect(canvasSource).toContain("rangeLift(age, cell.distance)")
  })

  it("攻擊範圍朱紅實底＋赤金描邊，一樣鋪波紋，與可走範圍分得開（WP-59B／WP-62A）", () => {
    expect(canvasSource).toMatch(/fill\(\{ color: 0xB0362A, alpha: 0\.44 \}\)/)
    expect(canvasSource).toMatch(/stroke\(\{ width: 2\.5, color: 0xD9A441 \}\)/)
    expect(canvasSource).toContain("RANGE_WAVE_COLOR.attack")
  })

  it("點兵即有文字圖例：青藍＝可行 N 格；朱紅＝可打", () => {
    expect(battleSource).toMatch(/青藍＝可行 \$\{Math\.max\(0, steps\)\} 格；朱紅＝可打敵軍/)
  })
})
