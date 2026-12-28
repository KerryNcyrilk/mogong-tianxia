import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import screenSource from "../src/ui/city/CityScreen.tsx?raw"
import modalSource from "../src/ui/city/CityModal.tsx?raw"
import gateNavSource from "../src/ui/city/gateNav.ts?raw"
import stageMapSource from "../src/ui/expedition/SanguoStageMap.tsx?raw"
import { STAGE_FILE } from "../src/demo/stages.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster } from "../src/general/engine.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createState } from "../src/internal/engine.ts"
import { recommendedTroops, stageCompare } from "../src/config/battleCompare.ts"
import { firstClearPrestigeOf, isStageCleared } from "../src/city/prestigeTrack.ts"
import { modifierOf } from "../src/config/stageModifiers.ts"
import { previewGears } from "../src/ui/expedition/StageMap.tsx"
import {
  GATE_NAV_TABS,
  gateNavBadges,
  gateNavBannerHeight,
  gateNavCssVars,
  gateTabLockReason,
  nextGateTabIndex,
} from "../src/ui/city/gateNav.ts"
import { SKIN, tokenColors } from "../src/ui/city/tokens.ts"

const indexCss = readFileSync(new URL("../src/index.css", import.meta.url), "utf8")
const gateCss = readFileSync(new URL("../src/sanguoGateExpedition.css", import.meta.url), "utf8")

describe("北門塔戰鬥選擇：三國寫實水墨宣紙卷（白日淡墨版）", () => {
  it("CityScreen 於 parchmentUpgradeUi 開啟時切換銅龍橫額四頁籤與 SanguoStageMap，保留原版 StageMap 回退", () => {
    expect(screenSource).toContain('import { SanguoStageMap } from "../expedition/SanguoStageMap.tsx"')
    expect(screenSource).toContain('<CityModal label="expedition" frame={{ left: leftW, bottom: barH }} hideModalClose={uiSkin.parchmentUpgradeUi} onClose={() => setMapOpen(false)}>')
    expect(screenSource).toContain('data-ui-id="gate_modal"')
    expect(screenSource).toContain('width: scale >= 1 ? "min(1160px, 94vw)" : Math.round(940 * Math.min(scale, 1)),')
    expect(screenSource).toContain('data-ui-id="expedition_modal_close"')
    expect(screenSource).toContain("<SanguoStageMap")
    expect(screenSource).toContain("<StageMap")
    expect(screenSource).toContain("sg-gate-banner")
    expect(screenSource).toContain("北門出征")
    expect(screenSource).toContain('if (tab.id === "wall" && facilityDenied("gate_n")) return')
    expect(screenSource).toContain('if (tab.id === "garrison" && facilityDenied("gate_n")) return')
    for (const tabId of ['"expedition"', '"garrison"', '"wall"', '"world"']) {
      expect(screenSource).toContain(`id: ${tabId} as const`)
    }
    expect(screenSource).toContain("data-ui-id={`gate_tab_${tab.id}`}")
    expect(screenSource).toContain('if (tab.id === "expedition" || testUnlockAll || devOn) return true')
    expect(screenSource).toContain('if (tab.id === "garrison" || tab.id === "wall") return facilityUnlockInfo("gate_n", progression).unlocked')
    expect(screenSource).toContain('if (tab.id === "world") return stageNow >= 2 || facilityLevel(internal.levels, "gov") >= 3 || (roster.clearedStages?.length ?? 0) >= 1')
    expect(screenSource).toContain("<NorthGateGarrisonPanel")
    expect(screenSource).toContain("<WorldMapPanel")
    expect(screenSource).toContain('data-ui-id="wall_defence_panel"')
    expect(indexCss).toContain('@import "./sanguoGateExpedition.css";')
  })

  it("嚴格遵守 ui-check 紅線：組件零 rgba(、opacity、裸 hex、console.log 與重複外框，CSS 零負水平邊距", () => {
    expect(stageMapSource).not.toContain("rgba(")
    expect(stageMapSource).not.toContain("opacity")
    expect(stageMapSource).not.toContain("console.log")
    expect(stageMapSource).not.toMatch(/#[0-9A-Fa-f]{3,8}/)
    expect(stageMapSource).not.toContain("HUD.modalFrame")
    expect(gateCss).not.toContain("/art/")
    expect(gateCss).not.toMatch(/margin-(left|right)\s*:\s*-/)
    expect(gateCss).toContain(".sg-gate-modal")
    expect(gateCss).toContain(".sg-stage-map")
    expect(gateCss).toContain("@media (max-width: 720px)")
    expect(gateCss).toContain("max-height: var(--mg-frame-max-h, calc(100vh - 48px))")
    expect(gateCss).toContain("overflow-x: hidden")
  })

  it("預設選中第一關 s_yecun，並完整保留全部 stage_* data-ui-id 與共用素材引用", () => {
    expect(stageMapSource).toContain('data-skin="sanguo-ink"')
    expect(stageMapSource).toContain("const s = Math.min(scale, 1)")
    expect(stageMapSource).toContain('maxWidth: scale >= 1 ? "min(1160px, 94vw)" : Math.round(940 * s),')
    expect(stageMapSource).toContain('(file.stages[0]?.id ?? "s_yecun")')
    expect(stageMapSource).toContain("../city/skins/parchment/assets/sanguo-ink-scroll-light.webp")
    expect(stageMapSource).toContain("../city/skins/parchment/assets/sanguo-brush-stroke.webp")
    expect(stageMapSource).toContain('import { gearTitle, previewGears } from "./StageMap.tsx"')

    for (const id of [
      "stage_map",
      "stage_formation_line",
      "stage_go_drill",
      "stage_nav_${stage.id}",
      "stage_boss_${activeStage.id}",
      "stage_focus_${activeStage.id}",
      "stage_compare_${activeStage.id}",
      "stage_power_bar_${activeStage.id}",
      "stage_counter_${activeStage.id}",
      "stage_intel_${activeStage.id}",
      "stage_victory_${activeStage.id}",
      "stage_loot_${activeStage.id}",
      "stage_first_${activeStage.id}",
      "stage_drop_${activeStage.id}_${gear.eid}",
      "stage_sweep_${activeStage.id}",
      "stage_go_${activeStage.id}",
      "stage_troop_warn",
      "stage_troop_go_drill",
      "stage_troop_force_go",
    ]) {
      expect(stageMapSource).toContain(id)
    }
  })

  it("全數直連真實戰力／解鎖／掉落資料，無效果圖假數字且 S1–S10 戰區底圖實體齊全", () => {
    for (const mockValue of ["3,943", "1,624", "3,581", "10,849"]) {
      expect(stageMapSource).not.toContain(mockValue)
    }

    const fieldsDir = resolve(process.cwd(), "public/art/fields")
    for (const field of [
      "yecun",
      "shankou",
      "qinying",
      "hangu",
      "xianyang",
      "linzi",
      "chuishui",
      "queu",
      "julu",
      "moshou",
    ]) {
      expect(existsSync(resolve(fieldsDir, `${field}_bg.jpg`))).toBe(true)
    }
    expect(existsSync(resolve(fieldsDir, "sand_field_1536x1024.webp"))).toBe(true)

    const s1 = STAGE_FILE.stages[0]!
    const s2 = STAGE_FILE.stages[1]!
    expect(s1.id).toBe("s_yecun")
    expect(s2.id).toBe("s_shankou")

    const roster = createRoster(GENERAL_CONFIG)
    expect(isStageCleared(roster, s1.id)).toBe(false)
    expect(firstClearPrestigeOf(s1)).toBeGreaterThan(0)
    expect(modifierOf(s1.id)).toBeTruthy()
    expect(previewGears(s1.id).length).toBeGreaterThan(0)

    const cmp = stageCompare(s1, roster, GENERAL_CONFIG)
    expect(cmp.theirs).toBeGreaterThan(0)
    expect(recommendedTroops(s1, roster, GENERAL_CONFIG)).toBeGreaterThan(0)
  })

  it("方案 B 頂欄：單層三段 Grid、青銅連體分頁組、獨立 36×36 青銅方印關閉掣與無障礙契約", () => {
    // 嚴格繁體書面語四頁籤
    expect(GATE_NAV_TABS.map((t) => t.label)).toEqual(["出征選關", "城防駐守", "城牆升級", "天下圖"])
    // 高度等比縮放並夾於 54–64px
    expect(gateNavBannerHeight(1)).toBe(60)
    expect(gateNavBannerHeight(1.5)).toBe(60)
    expect(gateNavBannerHeight(0.9)).toBe(54)
    expect(gateNavBannerHeight(0.6)).toBe(54)

    // CityScreen 無障礙 role="tablist" / role="tab" / aria-selected / data-active / data-locked / 鍵盤切換 / Esc 關閉
    expect(screenSource).toContain('role="tablist"')
    expect(screenSource).toContain('data-ui-id="gate_tablist"')
    expect(screenSource).toContain('role="tab"')
    expect(screenSource).toContain("aria-selected={isActive}")
    expect(screenSource).toContain('data-active={isActive ? "true" : "false"}')
    expect(screenSource).toContain('data-locked={isLocked ? "true" : "false"}')
    expect(screenSource).toContain("nextGateTabIndex(")
    expect(screenSource).toContain('aria-label="關閉"')
    expect(screenSource).toContain('title="關閉"')
    expect(screenSource).toContain("sg-gate-tab-lock-icon")
    expect(screenSource).toContain("sg-gate-tab-dot")
    expect(screenSource).toContain("sg-gate-close-icon")
    expect(modalSource).toContain('event.key === "Escape"')

    // CSS 三段式 Grid、連體分頁尺寸、方印關閉掣與四視口響應式斷點
    expect(gateCss).toContain("grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);")
    expect(gateCss).toContain("column-gap: 16px;")
    expect(gateCss).toContain("justify-self: start;")
    expect(gateCss).toContain("justify-self: center;")
    expect(gateCss).toContain("justify-self: end;")
    expect(gateCss).toContain("height: 36px;")
    expect(gateCss).toContain("min-width: 92px;")
    expect(gateCss).toContain("padding: 0 16px;")
    expect(gateCss).toContain(".sg-gate-tab-pill + .sg-gate-tab-pill")
    expect(gateCss).toContain(".sg-gate-tab-pill.is-locked")
    expect(gateCss).toContain(".sg-gate-tab-dot")
    expect(gateCss).toContain("width: 36px;")
    expect(gateCss).toContain("@media (max-width: 1100px)")
    expect(gateCss).toContain("min-width: 76px;")
    expect(gateCss).toContain("padding: 0 10px;")
    expect(gateCss).toContain("grid-template-columns: 1fr auto;")
    expect(gateCss).toContain("grid-column: 1 / -1;")

    // 頂欄區段 CSS 嚴格透過 CSS variables 接通 SKIN 設計語彙，零裸 hex
    const bannerCssEnd = gateCss.indexOf("/* 切換至駐守／城牆／天下圖時沿用深色底襯 */")
    expect(bannerCssEnd).toBeGreaterThan(0)
    const bannerCssSlice = gateCss.slice(gateCss.indexOf(".sg-gate-banner"), bannerCssEnd)
    expect(bannerCssSlice).not.toMatch(/#[0-9A-Fa-f]{3,8}/)

    // gateNav.ts 紅線守衛：零 rgba(、opacity、裸 hex、console.log；所有匯出 CSS vars 皆來自 SKIN
    expect(gateNavSource).not.toContain("rgba(")
    expect(gateNavSource).not.toContain("opacity")
    expect(gateNavSource).not.toContain("console.log")
    expect(gateNavSource).not.toMatch(/#[0-9A-Fa-f]{3,8}/)
    const vars = gateNavCssVars(1) as Record<string, string>
    const allowed = new Set(tokenColors())
    expect(vars["--sg-banner-h"]).toBe("60px")
    expect(vars["--sg-nav-rail-bg"]).toBe(SKIN.gateRailBg)
    for (const [key, val] of Object.entries(vars)) {
      if (key === "--sg-banner-h") continue
      expect(allowed.has(val.toUpperCase())).toBe(true)
    }
  })

  it("鍵盤方向鍵循環、未解鎖提示與通知紅點判定邏輯完整覆蓋", () => {
    // ArrowLeft / ArrowRight / Home / End 焦點循環（1–4 個可見分頁）
    expect(nextGateTabIndex(0, "ArrowRight", 4)).toBe(1)
    expect(nextGateTabIndex(3, "ArrowRight", 4)).toBe(0)
    expect(nextGateTabIndex(0, "ArrowLeft", 4)).toBe(3)
    expect(nextGateTabIndex(2, "ArrowLeft", 4)).toBe(1)
    expect(nextGateTabIndex(2, "Home", 4)).toBe(0)
    expect(nextGateTabIndex(1, "End", 4)).toBe(3)
    expect(nextGateTabIndex(0, "ArrowRight", 1)).toBe(0)
    expect(nextGateTabIndex(0, "Enter", 4)).toBeNull()

    // 未解鎖態（Locked）：北門塔未解鎖／北門塔 Lv.1 未達 Lv.2 之城防駐守
    expect(
      gateTabLockReason("expedition", {
        gateFacilityUnlocked: false,
        gateFacilityReason: "需官府 Lv.3",
        gateLevel: 0,
        testUnlockAll: false,
      }),
    ).toBeNull()
    expect(
      gateTabLockReason("garrison", {
        gateFacilityUnlocked: true,
        gateFacilityReason: "",
        gateLevel: 1,
        testUnlockAll: false,
      }),
    ).toContain("Lv.2")
    expect(
      gateTabLockReason("garrison", {
        gateFacilityUnlocked: true,
        gateFacilityReason: "",
        gateLevel: 2,
        testUnlockAll: false,
      }),
    ).toBeNull()
    expect(
      gateTabLockReason("garrison", {
        gateFacilityUnlocked: true,
        gateFacilityReason: "",
        gateLevel: 1,
        testUnlockAll: true,
      }),
    ).toBeNull()
    expect(
      gateTabLockReason("wall", {
        gateFacilityUnlocked: false,
        gateFacilityReason: "需官府 Lv.3",
        gateLevel: 0,
        testUnlockAll: false,
      }),
    ).toContain("北門塔尚未解鎖")

    // 通知紅點：城防駐守（Lv.2 空防或告急）與城牆升級（資源足夠升階）
    const roster = createRoster(GENERAL_CONFIG)
    const wallBuilding = INTERNAL_CONFIG.buildings.find((item) => item.kind === "gate_n")
    const internal = createState(INTERNAL_CONFIG)
    internal.levels.gov = 3
    internal.levels.gate_n = 2
    internal.resources = { ...internal.resources, food: 99999, wood: 99999, iron: 99999, stone: 99999, coin: 99999 }

    const richBadges = gateNavBadges({
      internal,
      roster,
      gateFacilityUnlocked: true,
      gateLevel: 2,
      wallBuilding,
    })
    expect(richBadges.garrison).toBe(true)
    expect(richBadges.wall).toBe(true)

    // 資源不足且北門塔未達 Lv.2 → 兩點皆滅
    const poorInternal = createState(INTERNAL_CONFIG)
    poorInternal.levels.gov = 3
    poorInternal.levels.gate_n = 1
    poorInternal.resources = { ...poorInternal.resources, food: 0, wood: 0, iron: 0, stone: 0, coin: 0 }
    const poorBadges = gateNavBadges({
      internal: poorInternal,
      roster,
      gateFacilityUnlocked: true,
      gateLevel: 1,
      wallBuilding,
    })
    expect(poorBadges.garrison).toBe(false)
    expect(poorBadges.wall).toBe(false)
  })
})
