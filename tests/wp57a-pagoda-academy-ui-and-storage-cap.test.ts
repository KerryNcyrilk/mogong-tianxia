import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createState, resourceCapFor } from "../src/internal/engine.ts"
import {
  RESOURCE_CAP_BASE,
  RESOURCE_CAP_PER_FACILITY_LEVEL,
  RESOURCE_CAP_PER_GOV_LEVEL,
  coinCapFor,
  resourceStorageCap,
} from "../src/config/economy.ts"
import { FORMAL_START } from "../src/general/startProfile.ts"
import { applyStartProfile } from "../src/general/startProfile.ts"
import { createRoster } from "../src/general/engine.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"

const read = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8")
const frame = read("ui/city/skins/parchment/ParchmentUpgradeFrame.tsx")
const pagoda = read("ui/city/skins/parchment/ParchmentPagodaPanel.tsx")
const academy = read("ui/city/skins/parchment/ParchmentAcademyPanel.tsx")
const northGate = read("ui/city/skins/parchment/ParchmentNorthGatePanel.tsx")
const screen = read("ui/city/CityScreen.tsx")
const qa = readFileSync(new URL("../scripts/visual-qa.mjs", import.meta.url), "utf8")

const T0 = 1_800_000_000_000

describe("WP-57A ① 寶塔／墨家書院版面", () => {
  it("羊皮紙殼內部尺寸與外框同一上限（不再外框 780、內容仍放大）", () => {
    expect(frame).toContain("const s = Math.min(scale, 1)")
    expect(frame).toContain("Math.round(780 * s)")
    expect(frame).not.toMatch(/Math\.round\(\d+ \* scale\)/)
  })

  it("三個羊皮紙面板自身尺寸同樣套上限", () => {
    for (const src of [pagoda, academy, northGate]) {
      expect(src).toContain("const s = Math.min(scale, 1)")
      expect(src).toContain("scale={s}")
    }
  })

  it("左欄改為可縮（flex 0 1）並設 minWidth 0，窄屏不爆框", () => {
    expect(frame).toContain("flex: `0 1 ${Math.round(300 * s)}px`")
    expect(frame).toContain("minWidth: 0")
  })

  it("書院科技格改為可換行，不再截斷成「內…」", () => {
    expect(academy).toContain('overflowWrap: "anywhere"')
    expect(academy).not.toContain('textOverflow: "ellipsis"')
  })

  it("寶塔試煉標題列可換行、狀態詞不逐字折行", () => {
    expect(pagoda).toContain('flexWrap: "wrap"')
    expect(pagoda).toContain('whiteSpace: "nowrap"')
  })

  it("寶塔／書院／神壇彈窗置中於主城底圖可視區", () => {
    expect(screen).toContain('<CityModal label="scenic" frame={{ left: leftW, bottom: barH }}')
    expect(screen).toContain('<CityModal label="tech" frame={{ left: leftW, bottom: barH }}')
    expect(screen).toContain('<CityModal label="altar" frame={{ left: leftW, bottom: barH }}')
  })

  it("visual-qa 補上寶塔／書院實機截圖與零橫向溢出斷言", () => {
    expect(qa).toContain("⑪ 寶塔／墨家書院版面零橫向溢出")
    expect(qa).toContain("scrollWidth")
    expect(qa).toContain("09_pagoda_panel.png")
    expect(qa).toContain("10_academy_panel.png")
  })
})

describe("WP-57A ② 正式開局資源與倉容上限", () => {
  it("正式開局：刀幣 10,000，糧／木／石／鐵各 5,000", () => {
    expect(FORMAL_START.resources).toMatchObject({ coin: 10000, food: 5000, wood: 5000, stone: 5000, iron: 5000, pop: 20, jade: 0 })
  })

  it("Lv.1 倉容：四項資源 12,000、刀幣 25,000（不再是 63,002／50,000）", () => {
    const state = createState(INTERNAL_CONFIG, T0)
    expect(RESOURCE_CAP_BASE).toBe(12000)
    expect(resourceCapFor(state, INTERNAL_CONFIG, "food")).toBe(12000)
    expect(resourceCapFor(state, INTERNAL_CONFIG, "wood")).toBe(12000)
    expect(resourceCapFor(state, INTERNAL_CONFIG, "iron")).toBe(12000)
    expect(resourceCapFor(state, INTERNAL_CONFIG, "stone")).toBe(12000)
    expect(resourceCapFor(state, INTERNAL_CONFIG, "coin")).toBe(coinCapFor(1))
    expect(coinCapFor(1)).toBe(25000)
  })

  it("新局起始資源全部低於起始上限", () => {
    const boot = applyStartProfile(createRoster(GENERAL_CONFIG, T0), createState(INTERNAL_CONFIG, T0), "formal")
    for (const key of ["coin", "food", "wood", "iron", "stone"] as const) {
      expect(boot.internal.resources[key]).toBeLessThanOrEqual(resourceCapFor(boot.internal, INTERNAL_CONFIG, key))
    }
  })

  it("倉容隨資源建築與官府等級平滑成長", () => {
    expect(resourceStorageCap("food", { farm: 1, gov: 1 })).toBe(12000)
    expect(resourceStorageCap("food", { farm: 2, gov: 1 })).toBe(12000 + RESOURCE_CAP_PER_FACILITY_LEVEL)
    expect(resourceStorageCap("food", { farm: 1, gov: 2 })).toBe(12000 + RESOURCE_CAP_PER_GOV_LEVEL)
    expect(resourceStorageCap("food", { farm: 5, gov: 3 })).toBe(
      12000 + RESOURCE_CAP_PER_FACILITY_LEVEL * 4 + RESOURCE_CAP_PER_GOV_LEVEL * 2,
    )
  })

  it("根因已修：不再用資源等級鏡像（種子 70）計算上限", () => {
    const engine = read("internal/engine.ts")
    expect(engine).toContain("if (key in STORAGE_FACILITY) return resourceStorageCap(key, state.levels ?? {})")
    const state = createState(INTERNAL_CONFIG, T0)
    expect(state.levels.food).toBe(70)
    expect(resourceCapFor(state, INTERNAL_CONFIG, "food")).not.toBe(63002)
  })

  it("visual-qa 補上開新局初始資源與 Lv.1 上限斷言", () => {
    expect(qa).toContain("⑫ 開新局初始資源與 Lv.1 倉容上限")
    expect(qa).toContain("10000")
    expect(qa).toContain("12000")
  })
})
