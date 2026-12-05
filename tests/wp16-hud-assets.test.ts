import { describe, expect, it } from "vitest"
import { readFileSync, existsSync, statSync } from "node:fs"
import { resolve } from "node:path"
import { HUD } from "../src/ui/city/hudAssets.ts"
import leftSource from "../src/ui/city/LeftPanel.tsx?raw"
import bottomSource from "../src/ui/city/BottomBar.tsx?raw"
import cornerSource from "../src/ui/city/CornerButtons.tsx?raw"
import modalSource from "../src/ui/city/CityModal.tsx?raw"
import chipSource from "../src/ui/city/V3WorldLayer.tsx?raw"
import stageSource from "../src/ui/expedition/StageMap.tsx?raw"
import specSource from "../spec/HUD_ART_ASSETS.md?raw"

const root = resolve(__dirname, "../public/art/ui")

/** 讀 PNG IHDR 取真實寬高（唔靠額外套件）。 */
function pngSize(file: string): { w: number; h: number } {
  const buf = readFileSync(file)
  expect(buf.subarray(1, 4).toString("latin1")).toBe("PNG")
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) }
}

const EXPECT: Record<string, [number, number]> = {
  "hud_avatar_frame.png": [128, 128],
  "hud_left_panel_bg.png": [276, 720],
  "hud_bottom_bar_bg.png": [1004, 70],
  "hud_top_btn_ring.png": [72, 72],
  "hud_modal_frame.png": [256, 256],
  "hud_modal_header.png": [512, 64],
  "hud_btn_primary.png": [256, 56],
  "hud_btn_disabled.png": [256, 56],
  "hud_building_badge.png": [140, 34],
  "hud_stage_banner.png": [480, 96],
}

describe("WP-16 HUD 素材落盤", () => {
  it("12 類 28 個檔齊全、非空", () => {
    const all = [
      ...Object.values(HUD.res),
      ...Object.values(HUD.unit),
      ...Object.values(HUD.top),
      HUD.avatarFrame,
      HUD.leftPanelBg,
      HUD.bottomBarBg,
      HUD.modalFrame,
      HUD.modalHeader,
      HUD.topRing,
      HUD.btnPrimary,
      HUD.btnDisabled,
      HUD.buildingBadge,
      HUD.stageBanner,
    ]
    expect(all.length).toBe(28)
    for (const url of all) {
      expect(url).toMatch(/\/art\/ui\/hud_[a-z_]+\.[a-z]+$/)
    }
  })

  it("固定尺寸素材真實像素對得上登記表", () => {
    for (const [name, [w, h]] of Object.entries(EXPECT)) {
      const file = resolve(root, name)
      expect(existsSync(file), name).toBe(true)
      expect(statSync(file).size, name).toBeGreaterThan(1000)
      expect(pngSize(file), name).toEqual({ w, h })
    }
  })

  it("資源 7 枚 96×96、兵種 7 枚 96×96、頂欄 4 枚 48×48", () => {
    for (const name of ["population", "jade", "coin", "food", "wood", "iron", "stone"]) {
      expect(pngSize(resolve(root, `hud_res_${name}.png`))).toEqual({ w: 96, h: 96 })
    }
    for (const name of ["blade", "halberd", "bow", "shield", "cavalry", "scholar", "beast"]) {
      expect(pngSize(resolve(root, `hud_unit_${name}.png`))).toEqual({ w: 96, h: 96 })
    }
    for (const name of ["exit", "explore", "intel", "sound"]) {
      expect(pngSize(resolve(root, `hud_top_${name}.png`))).toEqual({ w: 48, h: 48 })
    }
  })
})

describe("WP-16 接入 HUD", () => {
  it("左欄用木紋底＋頭像框＋資源／兵種圖標", () => {
    expect(leftSource).toMatch(/bg={HUD.leftPanelBg}/)
    expect(leftSource).toMatch(/HUD.avatarFrame/)
    expect(leftSource).toMatch(/HUD.res\[/)
    expect(leftSource).toMatch(/HUD.unit\[/)
  })

  it("底欄底紋與圓鈕銅環；四粒圓鈕不再掛頂欄 PNG", () => {
    expect(bottomSource).toMatch(/HUD.bottomBarBg/)
    expect(cornerSource).toMatch(/HUD.topRing/)
    for (const key of ["exit", "explore", "intel", "sound"]) {
      expect(cornerSource.includes(`HUD.top.${key}`)).toBe(false)
    }
  })

  it("彈窗外框走 border-image 九宮格", () => {
    expect(modalSource).toMatch(/HUD.modalFrame/)
    expect(modalSource).toMatch(/borderImageSlice: 64/)
  })

  it("建築名牌、關卡橫幅、主／禁用按鈕都有貼圖", () => {
    expect(chipSource).toMatch(/HUD.buildingBadge/)
    expect(stageSource).toMatch(/HUD.stageBanner/)
    expect(stageSource).toMatch(/HUD.btnPrimary/)
    expect(stageSource).toMatch(/HUD.btnDisabled/)
  })

  it("登記表 12 類齊、寫明 BASE_URL 規範", () => {
    expect(specSource).toMatch(/hud_stage_banner\.png/)
    expect(specSource).toMatch(/BASE_URL/)
    for (let i = 1; i <= 28; i += 1) expect(specSource).toContain(`| ${i} |`)
  })
})
