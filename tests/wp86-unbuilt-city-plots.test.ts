import { existsSync, statSync } from "node:fs"
import { resolve } from "node:path"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { CITY_PLOTS, SPECIAL_CITY_PLOTS, SPECIAL_PLOT_IDS, WAVE2_PLOT_IDS, cityPlotFor, specialPlotFor } from "../src/demo/cityPlots.ts"
import { V3_LAYOUT } from "../src/demo/cityV3.ts"
import { BASIC_FACILITY_IDS } from "../src/config/facilities.ts"
import { FORMAL_START, applyStartInternal } from "../src/general/startProfile.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createState } from "../src/internal/engine.ts"
import type { InternalState } from "../src/internal/types.ts"
import { V3WorldLayer } from "../src/ui/city/V3WorldLayer.tsx"

const ROOT = resolve(__dirname, "..")
const T0 = 1_800_000_000_000
const ART_W = 2496
const ART_H = 1440
/** 所有已登記空地貼片：基礎八棟 ＋ WP-86 wave2 後期七棟。 */
const PLOT_IDS = [...BASIC_FACILITY_IDS, ...WAVE2_PLOT_IDS] as const

/** 正式局（八棟 Lv.0）內政狀態。 */
function formalStart(): InternalState {
  return applyStartInternal(createState(INTERNAL_CONFIG, T0), FORMAL_START)
}

function renderLayer(internal: InternalState, extra: Partial<Parameters<typeof V3WorldLayer>[0]> = {}): string {
  return renderToStaticMarkup(
    createElement(V3WorldLayer, {
      frame: { x: 0, y: 0, w: 1280, h: 720 },
      internal,
      onAction: () => {},
      ...extra,
    }),
  )
}

describe("WP-86 開局零建築：底圖同未建熱區一致（空地貼片）", () => {
  it("已登記的貼片各有一張落盤、座標在核心 2496×1440 內（workshop 左緣容許 -40px 跨出；house 下緣容許延伸到 pano 底部 1530）", () => {
    for (const id of PLOT_IDS) {
      const plot = cityPlotFor(id)
      expect(plot, id).toBeTruthy()
      const file = resolve(ROOT, "public", plot!.src.replace(/^\//, ""))
      expect(existsSync(file), file).toBe(true)
      expect(statSync(file).size, file).toBeGreaterThan(3000)
      expect(plot!.w).toBeGreaterThan(100)
      expect(plot!.h).toBeGreaterThan(100)
      expect(plot!.x).toBeGreaterThanOrEqual(-40)
      expect(plot!.y).toBeGreaterThanOrEqual(0)
      expect(plot!.x + plot!.w).toBeLessThanOrEqual(ART_W)
      // 民居村落跨出核心下緣（pano 280px 下 padding 同樣顯示），只有 house 容許延伸到 1530。
      expect(plot!.y + plot!.h).toBeLessThanOrEqual(id === "house" ? 1530 : ART_H)
    }
    expect(Object.keys(CITY_PLOTS).sort()).toEqual([...PLOT_IDS].sort())
  })

  it("WP-86 wave3：醫館／起神壇空地貼片落盤、座標喺核心範圍（house 下緣可延伸至 pano 底部 1530）", () => {
    for (const id of SPECIAL_PLOT_IDS) {
      const plot = specialPlotFor(id)
      expect(plot, id).toBeTruthy()
      const file = resolve(ROOT, "public", plot!.src.replace(/^\//, ""))
      expect(existsSync(file), file).toBe(true)
      expect(statSync(file).size, file).toBeGreaterThan(3000)
      expect(plot!.x).toBeGreaterThanOrEqual(-40)
      expect(plot!.y).toBeGreaterThanOrEqual(0)
      expect(plot!.x + plot!.w).toBeLessThanOrEqual(ART_W)
      expect(plot!.y + plot!.h).toBeLessThanOrEqual(ART_H)
    }
    expect(Object.keys(SPECIAL_CITY_PLOTS).sort()).toEqual([...SPECIAL_PLOT_IDS].sort())
    // 民居村落跨出核心下緣（pano 底部 280px 同樣會顯示），貼片要延伸到 1530。
    const house = cityPlotFor("house")!
    expect(house.y + house.h).toBe(1530)
    expect(house.x + house.w).toBe(ART_W)
  })

  it("每張貼片都蓋住對應熱區多邊形（貼片框同熱區 bbox 有交集）", () => {
    for (const zone of V3_LAYOUT.zones) {
      const plot = cityPlotFor(zone.id)
      if (!plot) continue
      const xs = zone.polygon.map((p) => p[0])
      const ys = zone.polygon.map((p) => p[1])
      const overlapX = Math.min(plot.x + plot.w, Math.max(...xs)) - Math.max(plot.x, Math.min(...xs))
      const overlapY = Math.min(plot.y + plot.h, Math.max(...ys)) - Math.max(plot.y, Math.min(...ys))
      expect(overlapX, zone.id).toBeGreaterThan(0)
      expect(overlapY, zone.id).toBeGreaterThan(0)
    }
  })

  it("正式局開局：全部已登記設施掛空地貼片（data-plot-id），唔再畫原本建成 sprite", () => {
    const html = renderLayer(formalStart())
    for (const id of PLOT_IDS) {
      expect(html, id).toContain(`data-plot-id="${id}"`)
    }
    // 有 BUILDING_SPRITES 嘅三棟（官府／校場／兵營）已建成圖必須讓位畀貼片。
    for (const id of ["gov", "drill", "barrack"]) {
      expect(html, id).not.toContain(`data-sprite-id="${id}"`)
    }
  })

  it("無貼片的區域（北門塔、池塘）唔會掛空地貼片", () => {
    const html = renderLayer(formalStart())
    for (const id of ["gate_n", "pond"]) {
      expect(html, id).not.toContain(`data-plot-id="${id}"`)
    }
  })

  it("官府落成 Lv.1 後貼片消失、改回首圖建築（其餘七棟仍待建）", () => {
    const state = formalStart()
    state.levels.gov = 1
    const html = renderLayer(state)
    expect(html).not.toContain('data-plot-id="gov"')
    expect(html).toContain('data-sprite-id="gov"')
    expect(html).toContain('data-plot-id="house"')
    expect(html).toContain('data-plot-id="drill"')
  })

  it("全部貼片設施建成後零貼片（城市回到原圖全貌）", () => {
    const state = formalStart()
    for (const id of PLOT_IDS) state.levels[id] = 1
    const html = renderLayer(state, {
      altar: { visible: true, built: true, level: 1 },
      infirmary: { visible: true, unlocked: true, level: 1 },
    })
    expect(html).not.toContain("data-plot-id=")
  })

  it("WP-86 wave3：開局（Lv.0）醫館／起神壇掛空地貼片，落成後貼片消失", () => {
    const state = formalStart()
    const unbuilt = renderLayer(state, {
      altar: { visible: false, built: false, level: 0 },
      infirmary: { visible: false, unlocked: false, level: 0 },
    })
    expect(unbuilt).toContain('data-plot-id="altar"')
    expect(unbuilt).toContain('data-plot-id="infirmary"')
    const built = renderLayer(state, {
      altar: { visible: true, built: true, level: 1 },
      infirmary: { visible: true, unlocked: true, level: 1 },
    })
    expect(built).not.toContain('data-plot-id="altar"')
    expect(built).not.toContain('data-plot-id="infirmary"')
    // 只有醫館落成、神壇未起：醫館貼片消失，神壇貼片仍在。
    const half = renderLayer(state, {
      altar: { visible: true, built: false, level: 0 },
      infirmary: { visible: true, unlocked: true, level: 1 },
    })
    expect(half).toContain('data-plot-id="altar"')
    expect(half).not.toContain('data-plot-id="infirmary"')
  })

  it("舊存檔缺鍵（facilityLevel 回退 Lv.1）唔會誤掛貼片", () => {
    const state = formalStart()
    state.levels = {}
    const html = renderLayer(state)
    expect(html).not.toContain("data-plot-id=")
  })

  it("?split=1 試玩通道維持原分層渲染，唔會被空地貼片干擾", () => {
    const html = renderLayer(formalStart(), {
      split: "v1",
      altar: { visible: true, built: false, level: 0 },
      infirmary: { visible: true, unlocked: true, level: 0 },
    })
    expect(html).not.toContain("data-plot-id=")
    expect(html).toContain('data-sprite-id="gov"')
  })
})