import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import screenSource from "../src/ui/city/CityScreen.tsx?raw"
import stageMapSource from "../src/ui/expedition/SanguoStageMap.tsx?raw"
import { STAGE_FILE } from "../src/demo/stages.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster } from "../src/general/engine.ts"
import { recommendedTroops, stageCompare } from "../src/config/battleCompare.ts"
import { firstClearPrestigeOf, isStageCleared } from "../src/city/prestigeTrack.ts"
import { modifierOf } from "../src/config/stageModifiers.ts"
import { previewGears } from "../src/ui/expedition/StageMap.tsx"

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
})
