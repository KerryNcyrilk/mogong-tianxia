import { describe, expect, it } from "vitest"
import panelSource from "../src/ui/expedition/RecruitPanel.tsx?raw"
import recruitSource from "../src/demo/recruit.ts?raw"
import screenSource from "../src/ui/city/CityScreen.tsx?raw"
import { RECRUIT_BATCH, recruitLimits, recruitPreview, recruitStep } from "../src/demo/recruit.ts"
import { barrackCapFor } from "../src/config/economy.ts"
import { createRoster } from "../src/general/engine.ts"
import { createState } from "../src/internal/engine.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"

describe("WP-32 徵兵營自由選量", () => {
  it("雙上限：取「兵種額度 ∩ 徵兵營容量 ∩ 官府可用人口」最小者", () => {
    const roster = createRoster(GENERAL_CONFIG)
    const internal = { ...createInternal(), resources: { ...createInternal().resources, pop: 100 } }
    const limits = recruitLimits(roster, internal, INTERNAL_CONFIG, 1, "blade")
    expect(limits.max).toBeGreaterThan(0)
    expect(limits.max).toBeLessThanOrEqual(limits.unitRoom)
    expect(limits.max).toBeLessThanOrEqual(limits.barrackRoom)
    expect(limits.max).toBeLessThanOrEqual(limits.popRoom)
    // 容量 = barrackCapFor(level) − 全軍現有
    const total = Object.values(roster.troops).reduce((sum, value) => sum + value, 0)
    expect(limits.barrackRoom).toBe(Math.max(0, barrackCapFor(1) - total))
  })

  it("神獸每批 20，其餘每批 100", () => {
    expect(recruitStep("beast")).toBe(20)
    expect(recruitStep("blade")).toBe(RECRUIT_BATCH)
  })

  it("上限按兵種粒度向下對齊，唔會超出任何一個上限", () => {
    const roster = createRoster(GENERAL_CONFIG)
    const internal = createInternal()
    for (const troop of GENERAL_CONFIG.troops) {
      const limits = recruitLimits(roster, internal, INTERNAL_CONFIG, 3, troop.id)
      const step = recruitStep(troop.id)
      expect(limits.max % step === 0 || limits.max < step).toBe(true)
      expect(limits.max).toBeLessThanOrEqual(Math.min(limits.unitRoom, limits.barrackRoom, limits.popRoom))
    }
  })

  it("預覽只計價、唔扣資源（純函數）", () => {
    const preview = recruitPreview("shield", 300)
    expect(preview.men).toBe(300)
    expect(preview.cost.coin).toBeGreaterThan(0)
    expect(preview.cost.food).toBeGreaterThan(0)
    expect(preview.cost.iron).toBeGreaterThan(0) // 盾另扣生鐵
    expect(recruitPreview("blade", 0).cost.coin).toBe(0)
  })

  it("面板有滑桿＋數字輸入＋10%/50%/最大＋即時預覽＋確認掣", () => {
    expect(panelSource).toContain("`recruit-slider-${troupe.id}`")
    expect(panelSource).toContain("`recruit-input-${troupe.id}`")
    expect(panelSource).toContain("`recruit-quick-${troupe.id}-")
    expect(panelSource).toContain("`recruit-preview-${troupe.id}`")
    expect(panelSource).toContain("`recruit-confirm-${troupe.id}`")
    expect(panelSource).toContain('type="range"')
    expect(panelSource).toContain("recruitLimits(")
    expect(panelSource).toContain("recruitPreview(")
    // 不足項標朱紅
    expect(panelSource).toContain("STYLE.cinnabar")
    // 無半透明寫法（ui-check 會掃此目錄）
    expect(panelSource.includes("rgba(")).toBe(false)
    expect(panelSource.includes("opacity")).toBe(false)
  })

  it("主城「徵兵營」入口渲染同一個滑桿面板（唔會再開舊 BarrackPanel）", () => {
    const start = screenSource.indexOf("barrackOpen ? (")
    expect(start).toBeGreaterThan(0)
    const block = screenSource.slice(start, screenSource.indexOf("stageId ? (", start))
    expect(block).toContain("<RecruitPanel")
    expect(block).not.toContain("<BarrackPanel")
    expect(block).toContain("pendingReady")
    // 面板本體必須有滑桿契約
    expect(panelSource).toContain('type="range"')
    expect(panelSource).toContain("recruit-slider-")
  })

  it("純函數檔零 console、零 rgba", () => {
    expect(recruitSource.includes("console.")).toBe(false)
    expect(recruitSource.includes("rgba(")).toBe(false)
  })
})

function createInternal() {
  return createState(INTERNAL_CONFIG)
}
