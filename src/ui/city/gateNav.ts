import type { CSSProperties } from "react"
import { buildCostForLevel } from "../../balance/wp13.ts"
import { capFor, facilityLevel } from "../../config/facilities.ts"
import { applyWoodCost, loadMonarchBonus } from "../../config/monarch.ts"
import {
  NORTHGATE_ALERT_GATE_LEVEL,
  getNorthGateAlertTier,
  northGateDefenseOf,
} from "../../config/northGateDefense.ts"
import type { ProgressionInput } from "../../config/progression.ts"
import { tutorialBuildSpec } from "../../config/tutorial.ts"
import type { RosterState } from "../../general/types.ts"
import { canPay } from "../../internal/engine.ts"
import type { BuildingDef, InternalState, ResourceKey } from "../../internal/types.ts"
import { SKIN } from "./tokens.ts"

export type GateTabId = "expedition" | "garrison" | "wall" | "world"

export interface GateNavTabDef {
  readonly id: GateTabId
  readonly label: string
}

/** 方案 B 單層三段連體分頁：嚴格繁體書面語四頁籤。 */
export const GATE_NAV_TABS: readonly GateNavTabDef[] = [
  { id: "expedition", label: "出征選關" },
  { id: "garrison", label: "城防駐守" },
  { id: "wall", label: "城牆升級" },
  { id: "world", label: "天下圖" },
] as const

/** 頂欄標準單行高度 60px，隨 Math.min(scale, 1) 等比縮放並夾於 54px–64px。 */
export function gateNavBannerHeight(scale: number): number {
  const safeScale = Number.isFinite(scale) && scale > 0 ? Math.min(scale, 1) : 1
  return Math.round(Math.max(54, Math.min(64, 60 * safeScale)))
}

/** 將 SKIN 設計語彙匯出為北門頂欄 CSS Variables（確保 CSS 零硬編碼裸 hex）。 */
export function gateNavCssVars(scale: number): CSSProperties {
  return {
    "--sg-banner-h": `${gateNavBannerHeight(scale)}px`,
    "--sg-nav-banner-bg": SKIN.gateBannerBg,
    "--sg-nav-banner-edge": SKIN.gateBannerEdge,
    "--sg-nav-seal-top": SKIN.gateSealTop,
    "--sg-nav-seal-bottom": SKIN.gateSealBottom,
    "--sg-nav-seal-edge": SKIN.gateSealEdge,
    "--sg-nav-seal-text": SKIN.gateSealText,
    "--sg-nav-title-text": SKIN.gateTitleText,
    "--sg-nav-title-shadow": SKIN.gateTitleShadow,
    "--sg-nav-title-glow": SKIN.gateTitleGlow,
    "--sg-nav-rail-bg": SKIN.gateRailBg,
    "--sg-nav-rail-border": SKIN.gateRailBorder,
    "--sg-nav-rail-inset": SKIN.gateRailInset,
    "--sg-nav-rail-divider": SKIN.gateRailDivider,
    "--sg-nav-rail-cap": SKIN.gateRailCap,
    "--sg-nav-tab-text": SKIN.gateTabText,
    "--sg-nav-tab-hover-bg": SKIN.gateTabHoverBg,
    "--sg-nav-tab-hover-edge": SKIN.gateTabHoverEdge,
    "--sg-nav-tab-hover-text": SKIN.gateTabHoverText,
    "--sg-nav-tab-active-top": SKIN.gateTabActiveTop,
    "--sg-nav-tab-active-bottom": SKIN.gateTabActiveBottom,
    "--sg-nav-tab-active-line": SKIN.gateTabActiveLine,
    "--sg-nav-tab-active-glow": SKIN.gateTabActiveGlow,
    "--sg-nav-tab-active-text": SKIN.gateTabActiveText,
    "--sg-nav-tab-locked-bg": SKIN.gateTabLockedBg,
    "--sg-nav-tab-locked-text": SKIN.gateTabLockedText,
    "--sg-nav-close-bg-top": SKIN.gateCloseBgTop,
    "--sg-nav-close-bg-bottom": SKIN.gateCloseBgBottom,
    "--sg-nav-close-edge": SKIN.gateCloseEdge,
    "--sg-nav-close-inner-edge": SKIN.gateCloseInnerEdge,
    "--sg-nav-close-text": SKIN.gateCloseText,
    "--sg-nav-close-hover-top": SKIN.gateCloseHoverTop,
    "--sg-nav-close-hover-bottom": SKIN.gateCloseHoverBottom,
    "--sg-nav-close-hover-edge": SKIN.gateCloseHoverEdge,
    "--sg-nav-close-hover-text": SKIN.gateCloseHoverText,
    "--sg-nav-dot-bg": SKIN.gateDotBg,
    "--sg-nav-dot-ring": SKIN.gateDotRing,
  } as CSSProperties
}

/** 將 SKIN 設計語彙匯出為北門「城防駐守」雙欄滑桿面板 CSS Variables（確保零硬編碼裸 hex）。 */
export function garrisonCssVars(): CSSProperties {
  return {
    "--sg-gar-outer-bg": SKIN.garOuterBg,
    "--sg-gar-outer-border": SKIN.garOuterBorder,
    "--sg-gar-status-bg": SKIN.garStatusBg,
    "--sg-gar-status-border": SKIN.garStatusBorder,
    "--sg-gar-status-text": SKIN.garStatusText,
    "--sg-gar-status-gold": SKIN.garStatusGold,
    "--sg-gar-seal-empty-bg": SKIN.garSealEmptyBg,
    "--sg-gar-seal-empty-edge": SKIN.garSealEmptyEdge,
    "--sg-gar-seal-steady-bg": SKIN.garSealSteadyBg,
    "--sg-gar-seal-steady-edge": SKIN.garSealSteadyEdge,
    "--sg-gar-seal-fort-bg": SKIN.garSealFortBg,
    "--sg-gar-seal-fort-edge": SKIN.garSealFortEdge,
    "--sg-gar-seal-text": SKIN.garSealText,
    "--sg-gar-card-header-bg": SKIN.garCardHeaderBg,
    "--sg-gar-card-header-edge": SKIN.garCardHeaderEdge,
    "--sg-gar-card-header-text": SKIN.garCardHeaderText,
    "--sg-gar-card-header-sub": SKIN.garCardHeaderSub,
    "--sg-gar-paper-bg": SKIN.garPaperBg,
    "--sg-gar-paper-alt": SKIN.garPaperAlt,
    "--sg-gar-paper-border": SKIN.garPaperBorder,
    "--sg-gar-paper-rule": SKIN.garPaperRule,
    "--sg-gar-ink-main": SKIN.garInkMain,
    "--sg-gar-ink-sub": SKIN.garInkSub,
    "--sg-gar-ink-muted": SKIN.garInkMuted,
    "--sg-gar-badge-gar-bg": SKIN.garBadgeGarBg,
    "--sg-gar-badge-gar-text": SKIN.garBadgeGarText,
    "--sg-gar-badge-exp-bg": SKIN.garBadgeExpBg,
    "--sg-gar-badge-exp-text": SKIN.garBadgeExpText,
    "--sg-gar-badge-idle-bg": SKIN.garBadgeIdleBg,
    "--sg-gar-badge-idle-text": SKIN.garBadgeIdleText,
    "--sg-gar-badge-busy-bg": SKIN.garBadgeBusyBg,
    "--sg-gar-badge-busy-text": SKIN.garBadgeBusyText,
    "--sg-gar-btn-dark-bg": SKIN.garBtnDarkBg,
    "--sg-gar-btn-dark-hover": SKIN.garBtnDarkHover,
    "--sg-gar-btn-dark-edge": SKIN.garBtnDarkEdge,
    "--sg-gar-btn-dark-text": SKIN.garBtnDarkText,
    "--sg-gar-btn-light-bg": SKIN.garBtnLightBg,
    "--sg-gar-btn-light-hover": SKIN.garBtnLightHover,
    "--sg-gar-btn-light-edge": SKIN.garBtnLightEdge,
    "--sg-gar-btn-light-text": SKIN.garBtnLightText,
    "--sg-gar-btn-danger-bg": SKIN.garBtnDangerBg,
    "--sg-gar-btn-danger-hover": SKIN.garBtnDangerHover,
    "--sg-gar-btn-danger-edge": SKIN.garBtnDangerEdge,
    "--sg-gar-btn-danger-text": SKIN.garBtnDangerText,
    "--sg-gar-btn-disabled-bg": SKIN.garBtnDisabledBg,
    "--sg-gar-btn-disabled-edge": SKIN.garBtnDisabledEdge,
    "--sg-gar-btn-disabled-text": SKIN.garBtnDisabledText,
    "--sg-gar-track-bg": SKIN.garTrackBg,
    "--sg-gar-track-edge": SKIN.garTrackEdge,
    "--sg-gar-fill-start": SKIN.garFillStart,
    "--sg-gar-fill-end": SKIN.garFillEnd,
    "--sg-gar-thumb-bg": SKIN.garThumbBg,
    "--sg-gar-thumb-inner": SKIN.garThumbInner,
    "--sg-gar-thumb-edge": SKIN.garThumbEdge,
    "--sg-gar-medal-bg": SKIN.garMedalBg,
    "--sg-gar-medal-edge": SKIN.garMedalEdge,
    "--sg-gar-cta-top": SKIN.garCtaTop,
    "--sg-gar-cta-bottom": SKIN.garCtaBottom,
    "--sg-gar-cta-edge": SKIN.garCtaEdge,
    "--sg-gar-cta-text": SKIN.garCtaText,
  } as CSSProperties
}

export interface GateTabLockInput {
  gateFacilityUnlocked: boolean
  gateFacilityReason: string
  gateLevel: number
  testUnlockAll: boolean
}

/**
 * 判定可見分頁是否處於「未解鎖（Locked）」狀態並回傳繁體書面語提示。
 * - `garrison`：北門塔尚未解鎖，或北門塔未達 Lv.2（非測試全開）時鎖定；
 * - `wall`：北門塔尚未解鎖時鎖定（如 ?dev=1 提早顯露全部頁籤）；
 * - `expedition`／`world`：可見即放行。
 */
export function gateTabLockReason(tabId: GateTabId, input: GateTabLockInput): string | null {
  if (tabId === "garrison") {
    if (!input.gateFacilityUnlocked) {
      return `北門塔尚未解鎖：${input.gateFacilityReason}`
    }
    if (!input.testUnlockAll && input.gateLevel < NORTHGATE_ALERT_GATE_LEVEL) {
      return `北門塔須達 Lv.${NORTHGATE_ALERT_GATE_LEVEL} 方啟城防駐守`
    }
    return null
  }
  if (tabId === "wall" && !input.gateFacilityUnlocked) {
    return `北門塔尚未解鎖：${input.gateFacilityReason}`
  }
  return null
}

export interface GateNavBadgesInput {
  internal: InternalState
  roster: Pick<RosterState, "northGateDefense" | "defenseMedal">
  progression?: ProgressionInput
  gateFacilityUnlocked: boolean
  gateLevel: number
  wallBuilding?: BuildingDef
  testUnlockAll?: boolean
}

export interface GateNavBadges {
  garrison: boolean
  wall: boolean
}

/**
 * 計算「城防駐守」與「城牆升級」分頁通知紅點：
 * - `garrison`：已啟城防（北門塔達 Lv.2 或測試全開）且有北門告急／巡城待辦，或城防空虛待派駐。
 * - `wall`：北門塔已解鎖、未達官府上限、未在施工中、營造隊列有空槽且當前資源足夠升階。
 */
export function gateNavBadges(input: GateNavBadgesInput): GateNavBadges {
  const { internal, roster, progression, gateFacilityUnlocked, gateLevel, wallBuilding, testUnlockAll = false } = input
  let garrison = false
  if (gateFacilityUnlocked && (testUnlockAll || gateLevel >= NORTHGATE_ALERT_GATE_LEVEL)) {
    const defense = northGateDefenseOf(roster)
    const tier = getNorthGateAlertTier(defense.garrisonGeneralId, defense.garrisonTroops)
    garrison = defense.pendingAlert !== null || tier.id === "empty"
  }

  let wall = false
  if (gateFacilityUnlocked && wallBuilding) {
    const govLevel = facilityLevel(internal.levels, "gov")
    const cap = capFor("gate_n", govLevel)
    const buildingNow = internal.slots.some((slot) => slot.kind === "gate_n" && slot.status !== "done")
    const hasFreeSlot = internal.slots.some((slot) => slot.kind === "")
    if (gateLevel < cap && !buildingNow && hasFreeSlot) {
      const next = gateLevel + 1
      const tutorialSpec = progression
        ? tutorialBuildSpec("gate_n", next, {
            step: progression.tutorialStep,
            completed: progression.tutorialCompleted,
          })
        : null
      const rawCost = (tutorialSpec?.cost ??
        buildCostForLevel(
          wallBuilding.cost as Record<string, number>,
          next,
          wallBuilding.kind,
          govLevel,
        )) as Partial<Record<ResourceKey, number>>
      const cost: Partial<Record<ResourceKey, number>> = { ...rawCost }
      if (cost.wood) cost.wood = applyWoodCost(cost.wood, loadMonarchBonus())
      wall = canPay(internal, cost)
    }
  }

  return { garrison, wall }
}

/** `role="tablist"` 鍵盤左右方向鍵（及 Home/End）循環焦點索引。 */
export function nextGateTabIndex(currentIndex: number, key: string, count: number): number | null {
  if (count <= 0) return null
  const clamped = ((currentIndex % count) + count) % count
  if (key === "ArrowRight") return (clamped + 1) % count
  if (key === "ArrowLeft") return (clamped - 1 + count) % count
  if (key === "Home") return 0
  if (key === "End") return count - 1
  return null
}
