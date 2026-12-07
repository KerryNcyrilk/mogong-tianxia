import { describe, expect, it } from "vitest"
import citySource from "../src/ui/city/CityScreen.tsx?raw"
import scenicSource from "../src/ui/city/ScenicPanel.tsx?raw"
import panelSource from "../src/ui/city/skins/parchment/ParchmentPagodaPanel.tsx?raw"
import frameSource from "../src/ui/city/skins/parchment/ParchmentUpgradeFrame.tsx?raw"
import { TOWER_FLOORS, towerAura, towerFloor } from "../src/config/scenic.ts"

describe("WP-54B 寶塔羊皮紙面板", () => {
  it("只在 shrine 且開關開啟時走羊皮紙面板，關閉回退原 ScenicPanel", () => {
    expect(citySource).toContain('scenicKind === "shrine" && uiSkin.parchmentUpgradeUi')
    expect(citySource).toContain("<ParchmentPagodaPanel")
    expect(citySource).toContain("<ScenicPanel")
    expect(scenicSource).toContain('data-ui-id="tower_panel"')
  })

  it("保留 1–15 層、五段塔階、開戰與掃蕩", () => {
    expect(TOWER_FLOORS).toBe(15)
    expect(panelSource).toContain("Array.from({ length: 5 }")
    expect(panelSource).toContain("parchment_tower_fight")
    expect(panelSource).toContain("parchment_tower_sweep")
    expect(panelSource).toContain("onFightTower")
  })

  it("光環數值沿用 towerAura，不另立公式", () => {
    const level = 4
    const aura = towerAura(level)
    expect(aura.crit).toBeCloseTo(0.008 * level, 6)
    expect(aura.defBonus).toBeCloseTo(0.015 * level, 6)
    expect(panelSource).toContain("towerAura")
    expect(panelSource).toContain("全軍光環")
  })

  it("塔層詳情顯示繁體兵種名與獎勵", () => {
    const row = towerFloor(3)
    expect(row.floor).toBe(3)
    expect(panelSource).toContain("unitName")
    expect(panelSource).toContain("一鍵掃蕩（重複通關）")
    expect(panelSource).toContain("首通聲望")
  })

  it("複用 WP-54A 骨架（含 aside 插槽）", () => {
    expect(frameSource).toContain("aside?: ReactNode")
    expect(panelSource).toContain("ParchmentUpgradeFrame")
    expect(panelSource).toContain('uiId="parchment_pagoda_panel"')
  })

  it("紅線：零 rgba(／opacity 字樣", () => {
    for (const source of [frameSource, panelSource]) {
      expect(source).not.toContain("rgba(")
      expect(source).not.toContain("opacity")
    }
  })
})
