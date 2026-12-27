import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import modalSource from "../src/ui/city/CityModal.tsx?raw"
import screenSource from "../src/ui/city/CityScreen.tsx?raw"
import govSource from "../src/ui/city/skins/parchment/SanguoGovUpgradePanel.tsx?raw"
import marketSource from "../src/ui/city/skins/parchment/SanguoMarketPanel.tsx?raw"
import facilitySource from "../src/ui/city/skins/parchment/SanguoFacilityUpgradePanel.tsx?raw"
import stageMapSource from "../src/ui/expedition/SanguoStageMap.tsx?raw"
import sanguoRecruitSource from "../src/ui/city/skins/parchment/SanguoRecruitPanel.tsx?raw"
import sanguoDrillSource from "../src/ui/city/skins/parchment/SanguoDrillPanel.tsx?raw"
import sanguoTavernSource from "../src/ui/city/skins/parchment/SanguoTavernPanel.tsx?raw"
import classicUpgradeSource from "../src/ui/city/UpgradeDialog.tsx?raw"
import classicMarketSource from "../src/ui/city/MarketPanel.tsx?raw"
import classicStageMapSource from "../src/ui/expedition/StageMap.tsx?raw"
import classicRecruitSource from "../src/ui/expedition/RecruitPanel.tsx?raw"
import classicDrillSource from "../src/ui/city/DrillPanel.tsx?raw"
import classicTavernSource from "../src/ui/city/TavernPanel.tsx?raw"
import scenicSource from "../src/ui/city/ScenicPanel.tsx?raw"

const indexCss = readFileSync(new URL("../src/index.css", import.meta.url), "utf8")
const militaryCss = readFileSync(new URL("../src/sanguoMilitaryPanels.css", import.meta.url), "utf8")
const facilityCss = readFileSync(new URL("../src/sanguoFacilityUpgrade.css", import.meta.url), "utf8")
const visualQaSource = readFileSync(new URL("../scripts/visual-qa.mjs", import.meta.url), "utf8")

describe("Part A：全局 CityModal 卡內關閉修復與 1160px 放大升級", () => {
  it("CityModal 移除視口右上浮動 ✕，改為 hideModalClose 與卡內右上角備用關閉掣", () => {
    expect(modalSource).toContain("hideModalClose = false")
    expect(modalSource).toContain('position: "relative"')
    expect(modalSource).toContain("{hideModalClose ? null : (")
    expect(modalSource).toContain('position: "absolute"')
    expect(modalSource).not.toContain('alignSelf: "start"')
    expect(modalSource).not.toContain('justifySelf: "end"')
    // 保留 Esc 與 backdrop 關閉
    expect(modalSource).toContain('event.key === "Escape"')
    expect(modalSource).toContain("onClick={onClose}")
  })

  it("既有 4 組三國水墨面板全面升級至 1160px、卡內「關閉」專鈕，農田曲線採雙行堆疊", () => {
    expect(govSource).toContain('width: scale >= 1 ? "min(1160px, 94vw)" : Math.round(940 * s),')
    expect(govSource).toContain('data-ui-id="upgrade_modal_close"')
    expect(marketSource).toContain('width: scale >= 1 ? "min(1160px, 94vw)" : Math.round(940 * s),')
    expect(marketSource).toContain('data-ui-id="market_modal_close"')
    expect(facilitySource).toContain('width: scale >= 1 ? "min(1160px, 94vw)" : Math.round(940 * s),')
    expect(facilitySource).toContain('data-ui-id="upgrade_modal_close"')
    expect(facilitySource).toContain("<small>{node.valText}</small>")
    expect(facilityCss).toContain("flex-direction: column;")
    expect(stageMapSource).toContain('maxWidth: scale >= 1 ? "min(1160px, 94vw)" : Math.round(940 * s),')
    expect(screenSource).toContain('width: scale >= 1 ? "min(1160px, 94vw)" : Math.round(940 * Math.min(scale, 1)),')
    expect(screenSource).toContain('data-ui-id="expedition_modal_close"')
    expect(visualQaSource).toContain("const maxWidth = Math.min(PANEL_WIDTH.maxPx, box.viewW * PANEL_WIDTH.maxVw) + 1")
  })
})

describe("Part B：第二批戰備建築（徵兵營／點兵校場／酒館）三國水墨宣紙卷", () => {
  it("CityScreen 路由正確接入三組新面板＋hideModalClose，並保留全部 6 組原版面板回退", () => {
    expect(screenSource).toContain('upgradeBuilding.kind === "gate_n" && uiSkin.parchmentUpgradeUi')
    expect(screenSource).toContain("<SanguoRecruitPanel")
    expect(screenSource).toContain("<SanguoDrillPanel")
    expect(screenSource).toContain("<SanguoTavernPanel")
    expect(screenSource).toContain("<RecruitPanel")
    expect(screenSource).toContain("<DrillPanel")
    expect(screenSource).toContain("<TavernPanel")
    expect(screenSource).toContain("<UpgradeDialog")
    expect(screenSource).toContain("<MarketPanel")
    expect(screenSource).toContain("<StageMap")
    expect(indexCss).toContain('@import "./sanguoMilitaryPanels.css";')

    // 全部 6 組經典面板契約完好
    expect(classicUpgradeSource).toContain('data-ui-id="upgrade_dialog"')
    expect(classicMarketSource).toContain('data-ui-id="market_panel"')
    expect(classicStageMapSource).toContain('data-ui-id="stage_map"')
    expect(classicRecruitSource).toContain('data-ui-id="recruit_panel"')
    expect(classicDrillSource).toContain('data-ui-id="drill_panel"')
    expect(classicTavernSource).toContain('data-ui-id="tavern_panel"')
  })

  it("嚴格遵守 ui-check 紅線：全部新舊三國 TSX 零 rgba(、opacity、裸 hex、console.log 與 /art/", () => {
    for (const src of [
      govSource,
      marketSource,
      facilitySource,
      stageMapSource,
      sanguoRecruitSource,
      sanguoDrillSource,
      sanguoTavernSource,
    ]) {
      expect(src).not.toContain("rgba(")
      expect(src).not.toContain("opacity")
      expect(src).not.toContain("console.log")
      expect(src).not.toMatch(/#[0-9A-Fa-f]{3,8}/)
      expect(src).not.toContain("HUD.modalFrame")
    }
    expect(militaryCss).not.toContain("/art/")
    expect(militaryCss).not.toMatch(/margin-(left|right)\s*:\s*-/)
    expect(militaryCss).toContain("max-height: var(--mg-frame-max-h, calc(100vh - 48px))")
    expect(militaryCss).toContain("overflow-x: hidden")
    expect(militaryCss).toContain("@media (max-width: 720px)")
  })

  it("SanguoRecruitPanel 完整保留全部徵兵 data-ui-id、公式與 1160px 寬度", () => {
    expect(sanguoRecruitSource).toContain('data-skin="sanguo-ink"')
    expect(sanguoRecruitSource).toContain('width: scale >= 1 ? "min(1160px, 94vw)" : Math.round(940 * s),')
    for (const id of [
      "recruit_panel",
      "recruit_header",
      "recruit_store",
      "recruit_upgrade_barrack",
      "recruit_close",
      "recruit_pending_bar",
      "recruit_collect",
      "recruit_limits_note",
      "recruit_pop_bonus",
      "recruit-row-${troupe.id}",
      "recruit-have-${troupe.id}",
      "recruit-unlock-${troupe.id}",
      "recruit-progress-${troupe.id}",
      "recruit-timer-${troupe.id}",
      "recruit-cancel-${troupe.id}",
      "recruit-slider-${troupe.id}",
      "recruit-input-${troupe.id}",
      "recruit-quick-${troupe.id}-${quick.key}",
      "recruit-confirm-${troupe.id}",
      "recruit-preview-${troupe.id}",
      "recruit_basket",
    ]) {
      expect(sanguoRecruitSource).toContain(id)
    }
    for (const sym of [
      "troopCapsOf",
      "heldBeforeOrder",
      "applyOrderedPick",
      "recruitLimits",
      "recruitPreview",
      "RECRUIT_BATCH",
      "popCapBonus",
      "popSpeedReduction",
      "recruitJobSeconds",
      "unitUnlockState",
      'buildingArt("barrack")',
    ]) {
      expect(sanguoRecruitSource).toContain(sym)
    }
    // WP-77 / PR #191 / WP-80 同步守衛
    expect(sanguoRecruitSource).not.toContain("tutorialStep7 ? { blade: 100 }")
    expect(sanguoRecruitSource).toContain('const dimCancel = tutorialStep7 && troupe.id === "blade"')
    expect(sanguoRecruitSource).toContain('const mustMax = tutorialStep7 && troupe.id === "blade" && limits.max > 0')
    expect(sanguoRecruitSource).toContain('{notMaxed ? "待移滿額"')
    expect(sanguoRecruitSource).toContain("recruit-pull-max-${troupe.id}")
    expect(sanguoRecruitSource).toContain('dimCancel ? "sgm-cancel-btn is-dim" : "sgm-cancel-btn"')
  })

  it("SanguoDrillPanel 完整保留全部校場 data-ui-id、3×3 陣勢圖、公式與 1160px 寬度", () => {
    expect(sanguoDrillSource).toContain('data-skin="sanguo-ink"')
    expect(sanguoDrillSource).toContain('width: scale >= 1 ? "min(1160px, 94vw)" : Math.round(940 * s),')
    for (const id of [
      "drill_panel",
      "drill_header",
      "drill_upgrade",
      "drill_close",
      "drill_no_troops",
      "drill_goto_recruit",
      "drill_general_${item.id}",
      "drill_active_line",
      "drill_unit_grid",
      "drill_row_${row.id}",
      "drill_own_${row.id}",
      "drill_pool_${row.id}",
      "drill_bar_${row.id}",
      "drill_slider_${row.id}",
      "drill_input_${row.id}",
      "drill_max_${row.id}",
      "drill_assign_${row.id}",
      "drill_return_${row.id}",
      "drill_fill",
      "drill_recall_all",
      "drill_note",
      "drill_pref_${row.id}",
    ]) {
      expect(sanguoDrillSource).toContain(id)
    }
    for (const sym of [
      "stats2009",
      "aggregateTech",
      "commandCapByUnit",
      "troopsOf",
      "troopsTotalOf",
      "spiritOf",
      "hasAnyTroops",
      "NO_TROOPS_HINT",
      "DRILL_LEVEL_REQUIRED",
      "FORMATION_PREFS",
      'buildingArt("drill")',
    ]) {
      expect(sanguoDrillSource).toContain(sym)
    }
    // Item 57：掛機修煉已由點兵校場遷入亭院（ScenicPanel），校場專注調兵點將與出戰陣勢策
    for (const removed of ["drill_train_", "drill_collect_", "drill_hours_", "drill_cost_", "掛機修煉"]) {
      expect(sanguoDrillSource).not.toContain(removed)
      expect(classicDrillSource).not.toContain(removed)
    }
    expect(scenicSource).toContain('width: scale >= 1 ? "min(1160px, 94vw)" : Math.round(940 * s),')
    for (const id of [
      "pavilion_train_box",
      "pavilion_collect_${item.id}",
      "pavilion_hours_${item.id}_${hoursOption}",
      "pavilion_cost_${item.id}",
      "pavilion_train_${item.id}",
    ]) {
      expect(scenicSource).toContain(id)
    }
    // WP-77 / PR #191 同步守衛
    expect(sanguoDrillSource).toContain("mustFillAll?: boolean")
    expect(sanguoDrillSource).toContain('const mustFill = mustFillAll && row.id === "blade" && room > 0')
    expect(sanguoDrillSource).toContain('{notMaxed ? "待移滿額" : "補兵"}')
    expect(sanguoDrillSource).toContain("drill_pull_max_${row.id}")
  })

  it("SanguoTavernPanel 完整保留全部酒館 data-ui-id、75 名將錄、設宴與 1160px 寬度", () => {
    expect(sanguoTavernSource).toContain('data-skin="sanguo-ink"')
    expect(sanguoTavernSource).toContain('width: scale >= 1 ? "min(1160px, 94vw)" : Math.round(940 * s),')
    for (const id of [
      "tavern_panel",
      "tavern_header",
      "tavern_modal_close",
      "tavern_to_roster",
      "tavern_odds",
      "tavern_free",
      "tavern_paid",
      "tavern_jade",
      "tavern_pity",
      "tavern_jade_hint",
      "tavern_offer_${id}",
      "tavern_hire_${id}",
      "tavern_roster75",
      "tavern_roster75_owned",
    ]) {
      expect(sanguoTavernSource).toContain(id)
    }
    for (const sym of [
      "oddsFor",
      "hireRoom",
      "freeRemainMs",
      "formatCooldown",
      "pityRemain",
      "TAVERN_PITY",
      "TAVERN_LEVEL_REQUIRED",
      "FEAST_COIN",
      "lineupLimit",
      "GENERALS75",
      "TIERS75",
      "TIER75_META",
      "general75Of",
      "pool75ForTavern",
      "stats75Of",
      "recruited75",
      "recruited75Count",
      "stats2009",
      "statsOf",
      "spiritOf",
      "spiritMax",
      "expPct",
      'buildingArt("tavern")',
    ]) {
      expect(sanguoTavernSource).toContain(sym)
    }
    expect(sanguoTavernSource).toContain('data-ui-id="tavern_upgrade_btn"')
    expect(sanguoTavernSource).toContain("⬆ 升級酒館")
    expect(sanguoTavernSource).toContain("const maxLineup = lineupCap ?? lineupLimit(prestige)")
    expect(sanguoTavernSource).toContain("Math.floor(wallet.coin).toLocaleString()")
    expect(sanguoTavernSource).toContain("Math.floor(wallet.jade).toLocaleString()")
    expect(sanguoTavernSource).toContain("Math.floor(prestige).toLocaleString()")
    expect(classicTavernSource).toContain('data-ui-id="tavern_upgrade_btn"')
    expect(classicTavernSource).toContain("Math.floor(wallet.coin).toLocaleString()")
    expect(classicTavernSource).toContain("Math.floor(wallet.jade).toLocaleString()")
    expect(screenSource).toContain("lineupCap: lineupLimit(prestige, progression, tavernLv)")
    expect(screenSource).toContain('openUpgrade("tavern")')
    expect(militaryCss).not.toContain("max-width: 240px;")
  })
})
