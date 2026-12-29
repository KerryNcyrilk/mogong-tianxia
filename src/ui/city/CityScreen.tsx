import { lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { sysLog } from "@syslog"
import { BottomBar } from "./BottomBar.tsx"
import { CornerButtons } from "./CornerButtons.tsx"
import { LeftPanel } from "./LeftPanel.tsx"
import { GeneralPanel } from "./GeneralPanel.tsx"
import { TavernPanel } from "./TavernPanel.tsx"
import { DrillPanel } from "./DrillPanel.tsx"
import { MarketPanel } from "./MarketPanel.tsx"
import { ScenicPanel, type ScenicKind } from "./ScenicPanel.tsx"
import { StablePanel } from "./StablePanel.tsx"
import { TechPanel } from "./TechPanel.tsx"
import { ForgePanel } from "./ForgePanel.tsx"
import { WorldMapPanel } from "./WorldMapPanel.tsx"
import { isWorldScrollMapEnabled } from "../../config/worldMapFlags.ts"
import { WorldScrollMap } from "../../worldMap/WorldScrollMap.tsx"
import {
  claimAllWorldReports,
  claimWorldReport,
  collectWorldTribute,
  createInitialWorldMapState,
  dispatchWorldOrder,
  instantCompleteWorldOrders,
  loadWorldMapState,
  loadWorldReports,
  recallWorldOrder,
  saveWorldMapState,
  saveWorldReports,
  settleWorldOrders,
  type WorldMapState,
  type WorldReport,
} from "../../worldMap/engine.ts"
import { SectPanel } from "./SectPanel.tsx"
import { assignTroops, dismiss, feast, fillGeneral, fillUnitForGeneral, formationBlocker, recallGeneral, recallUnit, trainCollect, trainCost, trainStart, troopLinesWithCap } from "../../general/camp.ts"
import { GUARD_PREF_LOCK_TEXT, applyFormationPref } from "../../general/formationPref.ts"
import {
  STARTER_GENERAL_NOTICE,
  applyStartProfile,
  grantStarterGeneral,
  shouldAutoGrantStarterGeneral,
} from "../../general/startProfile.ts"
import { STABLE_DRAW_FOOD, stableAura, stableDraw, stableDrawLeft, stableDrawTaken } from "../../config/stable.ts"
import { MOCK_CHAT_SEED, MOCK_CHAT_TABS } from "./mock.ts"
import { cityFrame, profileOf, v3CoverFrame } from "./rects.ts"
import { V3_ART_SIZE as V3_ART, WIDE_WORLD } from "./rects.ts"
import { SPLIT_BASE, SPLIT_V2_BASE } from "../../demo/citySplit.ts"
import { asset } from "../../lib/asset.ts"
import { V3WorldLayer } from "./V3WorldLayer.tsx"
import { CityModal } from "./CityModal.tsx"
import { RecruitCancelConfirm } from "./RecruitCancelConfirm.tsx"
import {
  StarterGeneralIntroModal,
  isDevProfileSearch,
  markStarterGeneralIntroSeen,
  shouldOpenStarterGeneralIntro,
  starterGeneralIntroSeen,
} from "./StarterGeneralIntroModal.tsx"
import { UpgradeDialog } from "./UpgradeDialog.tsx"
const MochengChuliCutscene = lazy(() =>
  import("./MochengChuliCutscene.tsx").then((mod) => ({ default: mod.MochengChuliCutscene })),
)
import { prologueSeen } from "./mochengPrologue.ts"
import { ParchmentAcademyPanel } from "./skins/parchment/ParchmentAcademyPanel.tsx"
import { ParchmentNorthGatePanel } from "./skins/parchment/ParchmentNorthGatePanel.tsx"
import { ParchmentPagodaPanel } from "./skins/parchment/ParchmentPagodaPanel.tsx"
import { SanguoGovUpgradePanel } from "./skins/parchment/SanguoGovUpgradePanel.tsx"
import { SanguoFacilityUpgradePanel, isSanguoFacilityKind } from "./skins/parchment/SanguoFacilityUpgradePanel.tsx"
import { SanguoMarketPanel } from "./skins/parchment/SanguoMarketPanel.tsx"
import { SanguoRecruitPanel } from "./skins/parchment/SanguoRecruitPanel.tsx"
import { SanguoDrillPanel } from "./skins/parchment/SanguoDrillPanel.tsx"
import { SanguoTavernPanel } from "./skins/parchment/SanguoTavernPanel.tsx"
import { isSanguoHudActive, useUiSkinFlags } from "../../config/uiSkinFlags.ts"
import { ExpeditionView } from "../expedition/ExpeditionView.tsx"
const RealtimeSiegeView = lazy(() =>
  import("../battle/RealtimeSiegeView.tsx").then((mod) => ({ default: mod.RealtimeSiegeView })),
)
import { addDrops, lootOf, salvageItem, salvageUnequipped, takeOffGear, wearGear } from "../../engine/lootTable.ts"
import { TECH_TREE, applyTech, techCost, techLevelOf, techUnlockLevel } from "../../config/techTree.ts"
import { FORGE_MAX, forgeCost, forgeOnce, rollTargeted, TARGET_TIER_COST, type ForgeOutcome, type ForgeTier } from "../../config/forge.ts"
import { craftMoshouItem } from "../../config/moshouForge.ts"
import { GEARS, gearOf } from "../../config/equipment30.ts"
import { generateWorld, garrisonYield } from "../../config/worldMap.ts"
import { QUESTS, SIEGE_WAVES, defendPower, nextWave, resolveAutoDefend, siegeCountdown, siegePenalty, siegeUnlocked, type QuestReward, type SiegeWave } from "../../config/questsAndSiege.ts"
import { buildNorthGateSiegeStage, normalizeSiegeState, playerSiegeTroops, siegeDifficultyTier, siegeWallReductionWithSeason, type NorthGateSiegeBattlePlan } from "../../config/northGateSiege.ts"
import { NorthGateSiegeModal } from "./NorthGateSiegeModal.tsx"
import { NorthGateGarrisonPanel } from "./NorthGateGarrisonPanel.tsx"
import { SanguoNorthGateGarrisonPanel } from "./skins/parchment/SanguoNorthGateGarrisonPanel.tsx"
import { gateNavBadges, gateNavCssVars, gateTabLockReason, nextGateTabIndex, type GateTabId } from "./gateNav.ts"
import { NorthGateEmergencyModal, NorthGatePatrolModal } from "./NorthGateAlertModal.tsx"
import { SanguoNorthGateEmergencyModal, SanguoNorthGatePatrolModal } from "./skins/parchment/SanguoNorthGateAlertModal.tsx"
import {
  NORTHGATE_ALERT_GATE_LEVEL,
  adjustGarrisonTroop,
  assignGarrisonGeneral,
  avoidNorthGateSiege,
  calcGarrisonPower,
  canTriggerNorthGateAlert,
  fillAllUnlockedGarrisonTroops,
  getNorthGateAlertTier,
  northGateCooldownRemainMs,
  northGateDefenseOf,
  recallAllGarrisonTroops,
  returnGarrisonGeneralToLineup,
  rollNorthGateAlert,
  setGarrisonTroopCount,
  withdrawGarrisonGeneral,
} from "../../config/northGateDefense.ts"
import {
  applyPatrolSettlement,
  patrolEventOf,
  pickPatrolEvent,
  resolvePatrolEvent,
  type PatrolResolution,
} from "../../config/northGatePatrol.ts"
import { aggregateTech } from "../../config/techTree.ts"
import { RecruitPanel } from "../expedition/RecruitPanel.tsx"
import { StageMap } from "../expedition/StageMap.tsx"
import { SanguoStageMap } from "../expedition/SanguoStageMap.tsx"
import { weatherEffectsActive } from "../../config/godAltar.ts"
import { syncSeasonBoost } from "../../config/seasons.ts"
import { AltarPanel } from "./AltarPanel.tsx"
import { InfirmaryPanel } from "./InfirmaryPanel.tsx"
import {
  INFIRMARY,
  cancelHealJob,
  infirmaryBuildingDef,
  infirmaryLevelOf,
  infirmaryLockNotice,
  infirmaryUnlocked,
  infirmaryWoundedTotal,
  rushHealJob,
  settleInfirmaryJobs,
  startHeal,
  startHealAll,
} from "../../config/infirmary.ts"
import { freshBuildingGuides, freshUnitGuides, nextBuildingGuide, nextUnitGuide, type BuildingGuide } from "../../config/tutorialGuides.ts"
import { TutorialCompleteSeal, TutorialGuideCard, TutorialSpotlight, TutorialUnlockBurst } from "../../vfx/TutorialFocus.tsx"
import { TUTORIAL_FOCUS_BLOCK_NOTICE, tutorialFocusLockActive } from "./tutorialFocus.ts"
import { STYLE } from "./tokens.ts"
import { ACADEMY_NAME, isAcademyZone } from "./zoneName.ts"
import { HUD } from "./hudAssets.ts"
import { underDevOf, underDevText } from "./actions.ts"
import { getAudioSettings, playBgm, playSfx, setAudioMuted, setBgmVolume, setSfxVolume, subscribeAudio, type BgmScene } from "../../audio/audioManager.ts"
import { markSaved, persistPlayState, settleOffline, type OfflineReport } from "./persist.ts"
import { resetNewGameProgress } from "./newGameReset.ts"
import { INTERNAL_CONFIG } from "../../internal/config.ts"
import { commandCapByUnit, stats2009 } from "../../config/generals2009.ts"
import { popSpeedReduction } from "../../config/troopCaps.ts"
import { addPrestige, capFor, FACILITIES, facilityLevel, readPrestige, subscribePrestige, upgradePrestige } from "../../config/facilities.ts"
import {
  ALTAR,
  ALTAR_MAX_LEVEL,
  activateBlessing,
  altarLevelOf,
  altarLockNotice,
  altarUnlocked,
  altarUpgradeSpec,
  offerIncense,
  pray,
  redeemIncense,
  syncAltarSeasonCache,
  type BlessingUnit,
  type IncenseKey,
} from "../../config/altar.ts"
import {
  buildProgressionInput,
  canOpenFacilityPanel,
  currentStageLabel,
  currentStageOf,
  facilityIdForAction,
  facilityLockNotice,
  facilityUnlockInfo,
  featureUnlockInfo,
  isFacilityUnbuilt,
  isTestUnlockAll,
  subscribeTestUnlockAll,
  toggleTestUnlockAll,
  unitUnlockInfo,
  type ProgressionInput,
} from "../../config/progression.ts"
import { TUTORIAL_LAST_STEP, TUTORIAL_NEXT_GOAL, TUTORIAL_STEPS, tutorialGoalMet, tutorialRecruitCapSeconds, tutorialRewardText } from "../../config/tutorial.ts"
import { MoDiTutorialBar } from "./MoDiTutorialBar.tsx"
import { claimSalary, collectTax, coinCapFor, peerageOf, taxClaimable, readTaxStamp, wallDurability, wallReduction } from "../../config/economy.ts"
import { cancelRecruitJob, listRecruitQueue, planRecruitCancel, pushRecruitQueue, remainingOf, resetRecruitQueue, subscribeRecruitQueue, withRecruitSeason } from "../../config/recruitQueue.ts"
import { marketTick, pairRate, rotateQuotes, tradePrestige, tradeReceive, type MarketKey } from "../../config/market.ts"
import { pickPavilionEvent, pondFarmBonus } from "../../config/scenic.ts"
import { applyWoodCost, loadMonarch, resolveMonarch, saveMonarch, type Monarch } from "../../config/monarch.ts"
import { GameStartPanel } from "./GameStartPanel.tsx"
import { clearIntroParams } from "./lordIntro.ts"
import { createPortal } from "react-dom"
import { RosterPanel } from "./RosterPanel.tsx"
import { SkillPanel } from "./SkillPanel.tsx"
import { EquipPanel } from "./EquipPanel.tsx"
import { assignToSlot, benchFromSlot, lineupIds, lineupLimit } from "../../general/lineup.ts"
import { generalSlotRequirementText } from "../../config/generalSlots.ts"
import { BUILD_QUEUE_JADE_COST, BUILD_QUEUE_MAX, JADE_SCOUT_COST, jadeRushCost, treasureGoodOf } from "../../config/jadeSink.ts"
import {
  bumpMarketNonce,
  choosePavilion,
  fightTower,
  fishPond,
  forcePavilion,
  marketNonce,
  pavilionStatus,
  pondRemainingToday,
  resetPondForTest,
  rollPavilion,
  towerBest,
} from "../../city/scenic.ts"
import { consoleRequested, currentSeason, readOverrides, subscribeOverrides } from "../../dev/devOverrides.ts"
import { canPay, claim, createState, enqueue, load, moraleMultiplier, resourceCapFor, resourceRateFor, rollEvents, save, seasonYieldOf, setTax, tick, taxRate } from "../../internal/engine.ts"
import { SEASON_DURATION_MS, getSeasonAt, shiftSeason, type Season } from "../../config/seasons.ts"
import type { InternalState, TaxRate } from "../../internal/types.ts"
import { GENERAL_CONFIG } from "../../general/config.ts"
import {
  createRoster,
  equip as equipItem,
  expPct,
  formationSummary,
  gainExp,
  load as loadRoster,
  GRID_COLS,
  GRID_ROWS,
  recruit,
  refreshTavern,
  save as saveRoster,
  setActive,
  setFormation,
  statsOf,
} from "../../general/engine.ts"
import { TAVERN_PITY, formatCooldown, freeRefresh, freeRemainMs, jadeRefresh, paidRefresh } from "../../general/tavernRefresh.ts"
import type { RosterState } from "../../general/types.ts"
import { STAGE_FILE, stageById } from "../../demo/stages.ts"
import { slotsToDeploy } from "../../demo/squads.ts"
import { TreasuryPanel } from "./TreasuryPanel.tsx"
import { consumableOf } from "../../config/itemsConsumable.ts"
import { grantItems, itemCount, takeItems } from "../../general/treasury.ts"
import { CityAtmosphereCanvas } from "../../vfx/CityAtmosphereCanvas.tsx"
import { CityEventVfxOverlay } from "../../vfx/CityEventVfxOverlay.tsx"
import { resolveCityEventPresentation } from "../../vfx/cityEventVfx.ts"
import { CityEventBanner, CityEventModal } from "./CityEventModal.tsx"
import { SanguoCityEventBanner, SanguoCityEventModal } from "./skins/parchment/SanguoCityEventModal.tsx"
import {
  CITY_EVENT_COOLDOWN_MS,
  aggregateCityEventBuffs,
  applyCityEventChoice,
  canTriggerCityEvent,
  getEligibleCityEvents,
  isPavilionBuiltForCityEvents,
  normalizeCityEventState,
  pavilionBuiltLevel,
  pickCityEvent,
  pruneExpiredCityEventBuffs,
  type CityEventDef,
} from "../../config/cityEvents20.ts"
import { SeasonBadge } from "./SeasonBadge.tsx"
import { HudQueueCard } from "./HudQueueCard.tsx"
import {
  noteQueueDone,
  queueCardRows,
  queueCardVersion,
  resetQueueCard,
  subscribeQueueCard,
  type QueueCardRow,
} from "./queueCard.ts"
import { deficitsText, lineupOrdersOf, refillLineup } from "../../general/refill.ts"
import { centerOf, centerOfNode, emitJuice } from "../../vfx/JuiceLayer.tsx"
import { recruitTroops, troopCapOf } from "../../demo/recruit.ts"
import {
  bindCity,
  cityHasListeners,
  drillExpOf,
  finishBuildQueue,
  scaledTickSeconds,
  takeRecruitJobs,
  withResource,
  bumpCity,
} from "../../dev/devOverrides.ts"

const TAX_ORDER: TaxRate["id"][] = ["low", "mid", "high"]

type ChatId = (typeof MOCK_CHAT_TABS)[number]["id"]

function emptyChats(): Record<ChatId, string[]> {
  return {
    chat_all: [...MOCK_CHAT_SEED],
    chat_world: [...MOCK_CHAT_SEED],
    chat_party: [...MOCK_CHAT_SEED],
    chat_alliance: [...MOCK_CHAT_SEED],
    chat_dm: [...MOCK_CHAT_SEED],
  }
}

function param(name: string): string | null {
  return new URLSearchParams(window.location.search).get(name)
}

/** WP-62C：四田即時收成提示用的資源中文名（與升級面板同一套用語）。 */
const RESOURCE_LABEL: Record<"food" | "wood" | "iron" | "stone", string> = {
  food: "糧食",
  wood: "木材",
  iron: "生鐵",
  stone: "石頭",
}

function initialSkin(): "v3" | "box" {
  return param("skin") === "box" ? "box" : "v3"
}

/** 滿屏自適應：底欄固定 70 邏輯高，整塊按 viewport 高度等比縮放；左欄 276 同比例。 */
function useStage(): { vw: number; vh: number } {
  const [size, setSize] = useState({ vw: window.innerWidth, vh: window.innerHeight })
  useEffect(() => {
    const onResize = () => setSize({ vw: window.innerWidth, vh: window.innerHeight })
    window.addEventListener("resize", onResize)
    return () => window.removeEventListener("resize", onResize)
  }, [])
  return size
}

/** WP-79：延後彈出的事件票根。 */
type HeldEvent =
  | { kind: "city"; event: CityEventDef; season: Season; phase: "vfx" | "modal" }
  | { kind: "northgate" }
  | { kind: "defeatGuide" }

export function CityScreen() {
  const { vw, vh } = useStage()
  const [skin, setSkin] = useState<"v3" | "box">(initialSkin)
  const [focusId] = useState<string | null>(param("focus"))
  const [debug, setDebug] = useState<boolean>(param("debug") === "1")
  const [chatTab, setChatTab] = useState<ChatId>("chat_all")
  const [drafts, setDrafts] = useState<Record<ChatId, string>>({ chat_all: "", chat_world: "", chat_party: "", chat_alliance: "", chat_dm: "" })
  const [chats, setChats] = useState(emptyChats)
  const [mapOpen, setMapOpen] = useState(false)
  const [gateTab, setGateTab] = useState<GateTabId>("expedition")
  const gateTabRefs = useRef<Partial<Record<GateTabId, HTMLButtonElement | null>>>({})
  const [barrackOpen, setBarrackOpen] = useState(false)
  const [stageId, setStageId] = useState<string | null>(null)
  // P0：結算「再戰此關」用 key 重開同一關（重算陣容，唔會沿用舊快照）。
  const [stageNonce, setStageNonce] = useState(0)
  const stageRetryTimerRef = useRef<number | null>(null)
  useEffect(() => {
    return () => {
      if (stageRetryTimerRef.current !== null) {
        window.clearTimeout(stageRetryTimerRef.current)
        stageRetryTimerRef.current = null
      }
    }
  }, [])
  /** WP-37A：本輪是否一鍵掃蕩（不入棋盤，直出戰報）。 */
  const [stageSweep, setStageSweep] = useState(false)
  /** 北門烽火：獨立軍情彈窗＋守城戰役計畫（支援 WP-49B 即時馳援守城戰）。 */
  const [siegeOpen, setSiegeOpen] = useState(false)
  const [siegeRun, setSiegeRun] = useState<{ plan: NorthGateSiegeBattlePlan; nonce: number; mode?: "turn" | "realtime"; waveNumber?: number } | null>(null)
  const [northGateAlertOpen, setNorthGateAlertOpen] = useState(false)
  const [patrolResolution, setPatrolResolution] = useState<PatrolResolution | null>(null)
  /** 本波已看過軍情（保留跨次記憶紀錄）。 */
  const [, setSiegeSeen] = useState<number>(() => {
    try {
      const raw = Number(window.localStorage.getItem("mogong.siege.seen.v1"))
      return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0
    } catch {
      return 0
    }
  })
  const [recruitUnit, setRecruitUnit] = useState<string | null>(null)
  const [recruitNotice, setRecruitNotice] = useState("")
  // WP-53E：取消徵兵先彈二次確認，確認後才真正結算。
  const [cancelRecruitId, setCancelRecruitId] = useState<string | null>(null)
  const [log, setLog] = useState("MOCK_待命")
  const [toast, setToast] = useState<{ text: string; at: number } | null>(null)
  const [upgradeKind, setUpgradeKind] = useState<string | null>(param("dialog"))
  // WP-55B：起神壇建造面板。
  const [altarOpen, setAltarOpen] = useState(false)
  // item:56：墨城醫館面板。
  const [infirmaryOpen, setInfirmaryOpen] = useState(false)
  // WP-54A：升級面板皮膚開關；關閉時 100% 走原 UpgradeDialog。
  const uiSkin = useUiSkinFlags()
  const [audio, setAudioState] = useState(() => getAudioSettings())

  const [offline, setOffline] = useState<OfflineReport | null>(null)
  const [upgradePreview, setUpgradePreview] = useState<InternalState | null>(null)
  const [upgradeForce, setUpgradeForce] = useState<string | null>(null)
  const offlineDone = useRef(false)
  // WP-37B：真·新檔（兩邊都無存檔）才套「正式白手起家」；舊檔原封不動。
  const [boot] = useState(() => {
    const savedInternal = load(INTERNAL_CONFIG)
    const savedRoster = loadRoster(GENERAL_CONFIG)
    const fresh = !savedInternal && !savedRoster
    const firstInternal = savedInternal ?? createState(INTERNAL_CONFIG)
    let baseRoster = savedRoster ?? createRoster(GENERAL_CONFIG)
    if (!fresh) {
      const savedWorld = loadWorldMapState()
      const validIds = new Set(baseRoster.generals.map((g) => g.id))
      const reconciledBusy: Record<string, "world_march"> = { ...(baseRoster.busyReasons ?? {}) }
      let changed = false
      for (const order of savedWorld.orders) {
        if ((order.status === "marching" || order.status === "returning") && validIds.has(order.generalId)) {
          if (reconciledBusy[order.generalId] !== "world_march") {
            reconciledBusy[order.generalId] = "world_march"
            changed = true
          }
        }
      }
      if (changed) {
        baseRoster = {
          ...baseRoster,
          busyReasons: Object.keys(reconciledBusy).length > 0 ? reconciledBusy : undefined,
        }
      }
      return { internal: firstInternal, roster: baseRoster, fresh }
    }
    return { ...applyStartProfile(baseRoster, firstInternal, "formal"), fresh }
  })
  // WP-39C：開局立號——君主名號／頭像，只在真·新檔且未立號時彈面板。
  const [monarch, setMonarch] = useState<Monarch>(() => resolveMonarch(!boot.fresh))
  // WP-68 序章《墨城初立》：選角確認後、真入主城之前播一次。
  const [prologue, setPrologue] = useState<{ lord: { name: string; avatarId: string; system: string } } | null>(null)
  const [startOpen, setStartOpen] = useState<boolean>(() => boot.fresh && !loadMonarch())
  // WP-69：主城重開新局時，立號畫面要再播一次開場燃燒轉場（dev 亦然）。
  // WP-84：改為遞增序號，連按兩次重開局（面板已開著）亦會重播。
  const [introReplay, setIntroReplay] = useState(0)
  const [internal, setInternal] = useState<InternalState>(boot.internal)
  const [roster, setRoster] = useState<RosterState>(() =>
    refreshTavern(boot.roster, GENERAL_CONFIG, Date.now(), facilityLevel(boot.internal.levels, "tavern")),
  )
  const [panel, setPanel] = useState(false)
  const [tavernOpen, setTavernOpen] = useState(false)
  const [drillOpen, setDrillOpen] = useState(false)
  const [starterIntroOpen, setStarterIntroOpen] = useState(false)
  const starterIntroShownRef = useRef(false)
  const [drillAutoNote, setDrillAutoNote] = useState("")
  const [leftOpen, setLeftOpen] = useState(false)
  const [marketOpen, setMarketOpen] = useState(false)
  // WP-36A：墨城寶庫（道具庫）。
  const [treasuryOpen, setTreasuryOpen] = useState(false)
  const [scenicKind, setScenicKind] = useState<ScenicKind | null>(null)
  /** WP-37B：馬廄彈窗與相馬結果。 */
  const [stableOpen, setStableOpen] = useState(false)
  const [stableDrawText, setStableDrawText] = useState("")
  // WP-28A：書院科技（由寶塔面板進入）與工坊鍛造（含 WP-49A 墨守鍛造分頁）。
  const [techOpen, setTechOpen] = useState(false)
  const [forgeOpen, setForgeOpen] = useState(false)
  const [forgeTab, setForgeTab] = useState<"forge" | "moshou">("forge")
  // WP-39D：武將三頁分流——名冊／技能／裝備各自獨立面板。
  const [rosterOpen, setRosterOpen] = useState(false)
  const [skillOpen, setSkillOpen] = useState(false)
  const [equipOpen, setEquipOpen] = useState(false)
  // WP-28C：墨門卷宗（左上可收合）；關閉後本局不再彈出。
  const [sectOpen, setSectOpen] = useState(() => localStorage.getItem("mogong.sect.v1") !== "closed")
  // WP-48A/B：主城隨機奇遇（現場演出／快報橫幅／古風卷軸彈窗）。
  const [cityEventFlow, setCityEventFlow] = useState<{ event: CityEventDef; season: Season; phase: "vfx" | "modal" } | null>(null)
  // WP-79：彈出事件一律排隊，一次只出一個。離線收益／城池隨機事件／奇遇／
  // 北門告急／戰敗整軍指引同時觸發時，先入列，等前一個關掉再自動接上。
  const [heldEvents, setHeldEvents] = useState<HeldEvent[]>([])
  const enqueueHeldEvent = (ticket: HeldEvent) => setHeldEvents((prev) => [...prev, ticket])
  // 用 ref 判斷「現在畫面上有冇事件」：dev／排程回呼可能持有舊 render 的閉包，
  // 直接讀 state 會拿到開局時的 false，誤把正在顯示的事件清掉。
  const eventShowingRef = useRef(false)
  const [offlineSettled, setOfflineSettled] = useState(false)
  const pendingCityEventEntryRef = useRef(!boot.fresh)
  const prevInBattleRef = useRef(false)

  useEffect(() => subscribeAudio((next) => setAudioState(next)), [])
  /** 主城與所有建築／內政彈窗共用主 BGM；只有真正進入天下圖才切 worldmap。 */
  const townScene: BgmScene = mapOpen && gateTab === "world" ? "worldmap" : "city"
  useEffect(() => {
    // 北門守城戰開打後（siegeRun）由戰場獨佔 BGM，主城 effect 不可覆蓋 "battle"／"boss_siege"。
    if (stageId === null && siegeRun === null) playBgm(townScene)
  }, [townScene, stageId, siegeRun])

  /** WP-28A：扣多種資源；不足則整體不扣，回 false。 */
  const spendForStudy = (cost: { coin: number; wood?: number; stone?: number; iron?: number }): boolean => {
    const current = internalRef.current
    const res = current.resources
    if (res.coin < cost.coin) return false
    if ((cost.wood ?? 0) > res.wood || (cost.stone ?? 0) > res.stone || (cost.iron ?? 0) > res.iron) return false
    let next = withResource(current, INTERNAL_CONFIG, "coin", res.coin - cost.coin)
    if (cost.wood) next = withResource(next, INTERNAL_CONFIG, "wood", next.resources.wood - cost.wood)
    if (cost.stone) next = withResource(next, INTERNAL_CONFIG, "stone", next.resources.stone - cost.stone)
    if (cost.iron) next = withResource(next, INTERNAL_CONFIG, "iron", next.resources.iron - cost.iron)
    setInternal(next)
    save(next)
    markSaved()
    return true
  }

  const patchRoster = (fn: (row: RosterState) => RosterState) => {
    const next = fn(rosterRef.current)
    rosterRef.current = next
    setRoster(next)
    saveRoster(next)
    markSaved()
  }

  /** 書院研習：扣資源＋等級 +1（單機即時完成）。
   *  WP-36B：書院（stable）等級係 12 項科技嘅真實解鎖門檻，UI 之外再守一次。 */
  const studyTech = (id: string) => {
    const def = TECH_TREE.find((item) => item.id === id)
    if (!def) return
    const gate = facilityUnlockInfo("academy", progression)
    if (!gate.unlocked) {
      notify(`🔒 未解鎖：${gate.reason}`)
      return
    }
    const academy = facilityLevel(internalRef.current.levels, "academy")
    const need = techUnlockLevel(def)
    if (academy < need) {
      notify(`${def.name} 需書院 Lv.${need}（現 Lv.${academy}）`)
      return
    }
    const level = techLevelOf(rosterRef.current.tech, id)
    const cost = techCost(def, level)
    if (!spendForStudy(cost)) {
      notify(`資源不足：${def.name} 需刀 ${cost.coin}${cost.wood ? ` 木 ${cost.wood}` : ""}${cost.stone ? ` 石 ${cost.stone}` : ""}${cost.iron ? ` 鐵 ${cost.iron}` : ""}`)
      return
    }
    patchRoster((row) => ({ ...row, tech: applyTech(row.tech, id) }))
    playSfx("city_build")
    notify(`書院研習：${def.name} → Lv.${level + 1}`)
  }

  /** 工坊強化：不碎不降，失敗只累積祝福。 */
  const doForge = (uid: string) => {
    const gate = facilityUnlockInfo("workshop", progression)
    if (!gate.unlocked) {
      notify(`🔒 未解鎖：${gate.reason}`)
      return
    }
    const row = rosterRef.current
    const level = row.forge?.[uid] ?? 0
    const bless = row.bless?.[uid] ?? 0
    if (level >= FORGE_MAX) return
    const cost = forgeCost(level)
    if ((row.shards ?? 0) < cost.shard) {
      notify(`碎片不足：強化 +${level + 1} 需 ${cost.shard} 片（現 ${row.shards ?? 0}）`)
      return
    }
    if (!spendForStudy({ coin: cost.coin, iron: cost.iron })) {
      notify(`資源不足：強化 +${level + 1} 需鐵 ${cost.iron} · 刀 ${cost.coin}`)
      return
    }
    // WP-39C ④：工坊祝福符——有存量時本次必成（消耗 1 枚）。
    const favor = row.forgeFavor ?? 0
    const outcome: ForgeOutcome = favor > 0
      ? { ok: true, level: level + 1, bless: 0, guaranteed: true, message: `祝福符保底：必成 +${level + 1}` }
      : forgeOnce(level, bless, Math.random)
    patchRoster((current) => ({
      ...current,
      shards: Math.max(0, (current.shards ?? 0) - cost.shard),
      forge: { ...(current.forge ?? {}), [uid]: outcome.level },
      bless: { ...(current.bless ?? {}), [uid]: outcome.bless },
      forgeFavor: favor > 0 ? favor - 1 : (current.forgeFavor ?? 0),
    }))
    if (outcome.ok) playSfx("forge_hit")
    else playSfx("ui_denied")
    notify(outcome.message)
  }

  /** 定向鍛造：紅／金／暗金；暗金不重複已擁有款。 */
  const doTargetForge = (tier: ForgeTier) => {
    const gate = facilityUnlockInfo("workshop", progression)
    if (!gate.unlocked) {
      notify(`🔒 未解鎖：${gate.reason}`)
      return
    }
    const row = rosterRef.current
    const cost = TARGET_TIER_COST[tier]
    if ((row.shards ?? 0) < cost.shard) {
      notify(`碎片不足：${tier} 定向需 ${cost.shard} 片（現 ${row.shards ?? 0}）`)
      return
    }
    if (!spendForStudy({ coin: cost.coin, iron: cost.iron })) {
      notify(`資源不足：定向需鐵 ${cost.iron} · 刀 ${cost.coin}`)
      return
    }
    const pool = GEARS.filter((gear) => gear.tier === tier).map((gear) => gear.eid)
    const owned = new Set<string>()
    for (const item of row.loot?.items ?? []) owned.add(item.eid)
    for (const gearRow of Object.values(row.gear ?? {})) {
      for (const eid of Object.values(gearRow)) if (typeof eid === "string") owned.add(eid)
    }
    const eid = rollTargeted(tier, pool, owned, Math.random)
    if (!eid) {
      // 池空：退回本次資源（只補碎片，鐵刀已扣亦一併退回）
      const back = internalRef.current
      let next = withResource(back, INTERNAL_CONFIG, "coin", back.resources.coin + cost.coin)
      next = withResource(next, INTERNAL_CONFIG, "iron", next.resources.iron + cost.iron)
      setInternal(next)
      save(next)
      markSaved()
      notify(`暗金已集齊，本次未扣資源`)
      return
    }
    patchRoster((current) => ({
      ...current,
      shards: Math.max(0, (current.shards ?? 0) - cost.shard),
      loot: addDrops(current.loot ?? { items: [], pity: 0, counter: 0, seq: 0 }, [eid]),
    }))
    const name = GEARS.find((gear) => gear.eid === eid)?.name ?? eid
    playSfx("forge_hit")
    notify(`定向鍛造出爐：${name}（${eid}）`)
  }

  /** WP-28B：世界地圖（同 seed 常數，重繪不變）。 */
  const world = useMemo(() => generateWorld(), [])
  /** WP-38：山河卷總開關（?worldMap=0 回退 40×40 舊版網格）。 */
  const worldScrollEnabled = useMemo(() => isWorldScrollMapEnabled(), [])
  const [worldScrollState, setWorldScrollState] = useState<WorldMapState>(() => loadWorldMapState())
  const [worldReports, setWorldReports] = useState<WorldReport[]>(() => loadWorldReports())
  const worldScrollRef = useRef(worldScrollState)
  const worldReportsRef = useRef(worldReports)
  useEffect(() => {
    worldScrollRef.current = worldScrollState
  }, [worldScrollState])
  useEffect(() => {
    worldReportsRef.current = worldReports
  }, [worldReports])

  const worldMarchFactor = useMemo(
    () => aggregateTech(roster.tech).marchFactor * (1 - stableAura(facilityLevel(internal.levels, "stable")).marchCut),
    [roster.tech, internal.levels],
  )

  const grantWorldLoot = (loot: Readonly<Record<string, number>>) => {
    let next = internalRef.current
    let internalChanged = false
    const directMap: Record<string, "coin" | "food" | "wood" | "iron" | "stone" | "jade"> = {
      coins: "coin",
      coin: "coin",
      food: "food",
      wood: "wood",
      iron: "iron",
      stone: "stone",
      jade: "jade",
    }
    const nextResources = { ...next.resources }
    for (const [k, rawVal] of Object.entries(loot)) {
      const amt = typeof rawVal === "number" && Number.isFinite(rawVal) ? Math.max(0, Math.floor(rawVal)) : 0
      if (amt <= 0) continue
      const resKey = directMap[k]
      if (resKey) {
        // WP-38 規格：首通與急報封賞可突破倉容上限
        nextResources[resKey] = Math.max(0, Math.floor((nextResources[resKey] ?? 0) + amt))
        internalChanged = true
      }
    }
    if (internalChanged) {
      next = { ...next, resources: nextResources }
      internalRef.current = next
      setInternal(next)
      save(next)
    }
    const shards = typeof loot.shards === "number" && loot.shards > 0 ? Math.floor(loot.shards) : 0
    if (shards > 0) {
      patchRoster((row) => ({ ...row, shards: (row.shards ?? 0) + shards }))
    }
    const prestigeGain = typeof loot.prestige === "number" && loot.prestige > 0 ? Math.floor(loot.prestige) : 0
    if (prestigeGain > 0) addPrestige(prestigeGain)
    markSaved()
  }

  const settleWorldScrollNow = (ts = Date.now()) => {
    if (!worldScrollEnabled) return
    const curWorld = worldScrollRef.current
    const curReports = worldReportsRef.current
    const curRoster = rosterRef.current
    const govLv = facilityLevel(internalRef.current.levels, "gov")
    const hasDueOrder = curWorld.orders.some(
      (o) => (o.status === "marching" || o.status === "returning") && ts >= o.arriveAt,
    )
    const hasEmergencyDue = Boolean(curWorld.emergency && ts >= curWorld.emergency.expiresAt)
    const maybeSpawnEmergency = !curWorld.emergency && govLv >= 5 && ts >= curWorld.nextEmergencyAt
    if (!hasDueOrder && !hasEmergencyDue && !maybeSpawnEmergency) return
    const res = settleWorldOrders(curWorld, curReports, curRoster, GENERAL_CONFIG, ts, govLv)
    worldScrollRef.current = res.worldState
    worldReportsRef.current = res.reports
    setWorldScrollState(res.worldState)
    setWorldReports(res.reports)
    saveWorldMapState(res.worldState)
    saveWorldReports(res.reports)
    if (res.settledCount > 0) {
      rosterRef.current = res.roster
      setRoster(res.roster)
      saveRoster(res.roster)
      markSaved()
      notify(`山河卷捷報抵城（${res.settledCount} 份）`)
    }
  }

  useEffect(() => {
    if (!worldScrollEnabled) return
    settleWorldScrollNow(Date.now())
    const timer = window.setInterval(() => settleWorldScrollNow(Date.now()), 5000)
    return () => window.clearInterval(timer)
  }, [worldScrollEnabled])

  const doWorldDispatch = (payload: { nodeId: string; generalId: string; troops: Record<string, number> }): boolean => {
    const res = dispatchWorldOrder(worldScrollRef.current, rosterRef.current, {
      ...payload,
      marchFactor: worldMarchFactor,
      now: Date.now(),
      prestige,
      progression: liveProgression(),
    })
    if (!res.ok) return false
    worldScrollRef.current = res.worldState
    rosterRef.current = res.roster
    setWorldScrollState(res.worldState)
    setRoster(res.roster)
    saveWorldMapState(res.worldState)
    saveRoster(res.roster)
    markSaved()
    playSfx("ui_click")
    return true
  }

  const doWorldRecall = (orderId: string) => {
    const res = recallWorldOrder(worldScrollRef.current, rosterRef.current, orderId)
    if (!res.ok) return
    worldScrollRef.current = res.worldState
    rosterRef.current = res.roster
    setWorldScrollState(res.worldState)
    setRoster(res.roster)
    saveWorldMapState(res.worldState)
    saveRoster(res.roster)
    markSaved()
    playSfx("ui_click")
  }

  const doWorldCollectTribute = () => {
    const res = collectWorldTribute(worldScrollRef.current, Date.now())
    worldScrollRef.current = res.worldState
    setWorldScrollState(res.worldState)
    saveWorldMapState(res.worldState)
    grantWorldLoot(res.granted)
    playSfx("city_coin")
  }

  const doWorldClaimReport = (reportId: string) => {
    const res = claimWorldReport(worldReportsRef.current, reportId, Date.now())
    if (!res.claimed) return
    worldReportsRef.current = res.reports
    setWorldReports(res.reports)
    saveWorldReports(res.reports)
    grantWorldLoot(res.granted)
    playSfx("city_coin")
  }

  const doWorldClaimAllReports = () => {
    const res = claimAllWorldReports(worldReportsRef.current, Date.now())
    if (res.claimedCount <= 0) return
    worldReportsRef.current = res.reports
    setWorldReports(res.reports)
    saveWorldReports(res.reports)
    grantWorldLoot(res.granted)
    playSfx("city_coin")
  }

  const doWorldDevInstantComplete = (): number => {
    const govLv = facilityLevel(internalRef.current.levels, "gov")
    const res = instantCompleteWorldOrders(
      worldScrollRef.current,
      worldReportsRef.current,
      rosterRef.current,
      GENERAL_CONFIG,
      Date.now(),
      govLv,
    )
    worldScrollRef.current = res.worldState
    worldReportsRef.current = res.reports
    setWorldScrollState(res.worldState)
    setWorldReports(res.reports)
    saveWorldMapState(res.worldState)
    saveWorldReports(res.reports)
    if (res.settledCount > 0) {
      rosterRef.current = res.roster
      setRoster(res.roster)
      saveRoster(res.roster)
      markSaved()
      playSfx("city_coin")
    }
    return res.settledCount
  }

  const doClaim = (x: number, y: number) => {
    const key = `${x},${y}`
    patchRoster((row) => ({ ...row, claims: { ...(row.claims ?? {}), [key]: Date.now() } }))
    playSfx("ui_click")
    notify(`已派兵佔領 (${x}, ${y})，駐守上限 12 小時`)
  }

  const doCollect = (x: number, y: number) => {
    const key = `${x},${y}`
    const at = rosterRef.current.claims?.[key]
    const tile = world[y]?.[x]
    if (!at || !tile) return
    const hours = Math.max(0, (Date.now() - at) / 3_600_000)
    const gain = garrisonYield(tile, hours)
    let next = internalRef.current
    const keys = ["food", "wood", "iron", "stone", "coin"] as const
    for (const k of keys) {
      if (gain[k] > 0) next = withResource(next, INTERNAL_CONFIG, k, next.resources[k] + gain[k])
    }
    setInternal(next)
    save(next)
    markSaved()
    patchRoster((row) => ({ ...row, claims: { ...(row.claims ?? {}), [key]: Date.now() } }))
    playSfx("city_coin")
    notify(`駐守收取：糧 ${gain.food} 木 ${gain.wood} 鐵 ${gain.iron} 石 ${gain.stone} 刀 ${gain.coin}`)
  }

  const doAbandon = (x: number, y: number) => {
    const key = `${x},${y}`
    patchRoster((row) => {
      const next = { ...(row.claims ?? {}) }
      delete next[key]
      return { ...row, claims: next }
    })
    notify(`已撤守 (${x}, ${y})`)
  }

  // ——— WP-28C：卷宗獎勵與北門烽火 ———
  const grantQuestReward = (reward: QuestReward) => {
    let next = internalRef.current
    const resKeys = ["coin", "food", "wood", "iron", "stone"] as const
    for (const key of resKeys) {
      const amount = reward[key]
      if (amount) next = withResource(next, INTERNAL_CONFIG, key, next.resources[key] + amount)
    }
    setInternal(next)
    save(next)
    const gear = reward.gear
    const shards = reward.shards ?? 0
    const troops = reward.troops ?? 0
    patchRoster((row) => {
      const t = { ...row.troops }
      if (troops > 0) {
        const unit = Object.keys(t)[0] ?? "blade"
        t[unit] = (t[unit] ?? 0) + troops
      }
      return {
        ...row,
        shards: (row.shards ?? 0) + shards,
        troops: t,
        loot: gear ? addDrops(row.loot ?? { items: [], pity: 0, counter: 0, seq: 0 }, [gear]) : row.loot,
      }
    })
    if (reward.prestige) addPrestige(reward.prestige)
    markSaved()
  }

  const claimQuest = (id: string) => {
    const quest = QUESTS.find((item) => item.id === id)
    if (!quest || (rosterRef.current.claimedQuests ?? []).includes(id)) return
    grantQuestReward(quest.reward)
    patchRoster((row) => ({ ...row, claimedQuests: [...(row.claimedQuests ?? []), id] }))
    playSfx("quest_complete")
    notify(`卷宗獎勵已入庫：${quest.id} ${quest.title}`)
  }

  const goZone = (zone: string) => {
    const targetId = isAcademyZone(zone) ? "academy" : zone
    if (targetId === INFIRMARY.id) {
      const barrackLv = facilityLevel(internalRef.current.levels, "barrack")
      if (!infirmaryUnlocked(liveProgression(), barrackLv)) {
        notify(infirmaryLockNotice(barrackLv))
        playSfx("ui_denied")
        return
      }
      if (infirmaryLevelOf(internalRef.current) <= 0) {
        openUpgrade(INFIRMARY.id)
        notify(`營建：${INFIRMARY.label}`)
        return
      }
      closeModals()
      setInfirmaryOpen(true)
      notify(`前往：${INFIRMARY.label}`)
      return
    }
    // 硬性守衛：未解鎖建築禁止打開任何介面（出征選關另計引導條件）。
    if (targetId === "gate_n") {
      if (expeditionDenied()) return
    } else if (FACILITIES.some((item) => item.id === targetId) && facilityDenied(targetId)) {
      return
    }
    // Item 59：所有已解鎖但尚未營建（Lv.0，含亭院缺鍵／0 級）設施一律先開「營建」卷宗（Lv.0 → Lv.1）。
    if (
      targetId !== "gate_n" &&
      FACILITIES.some((item) => item.id === targetId) &&
      isFacilityUnbuilt(internalRef.current.levels, targetId)
    ) {
      openUpgrade(targetId)
      notify(`營建：${FACILITIES.find((item) => item.id === targetId)?.label ?? targetId}`)
      return
    }
    closeModals()
    if (targetId === "tavern") setTavernOpen(true)
    else if (targetId === "drill") {
      ensureStarterForDrill()
      setDrillOpen(true)
    } else if (targetId === "barrack") setBarrackOpen(true)
    else if (targetId === "gate_n") setMapOpen(true)
    else if (targetId === "workshop") setForgeOpen(true)
    else if (targetId === "market") setMarketOpen(true)
    else if (targetId === "stable") setStableOpen(true)
    else if (targetId === "pond" || targetId === "pavilion" || targetId === "shrine") setScenicKind(targetId)
    // WP-36B：獨立第 17 區 `academy`（墨家書院）熱區，點擊直接開科技樹。
    else if (isAcademyZone(zone)) setTechOpen(true)
    else openUpgrade(targetId)
    notify(`前往：${isAcademyZone(zone) ? ACADEMY_NAME : zone}`)
  }

  const siegeOf = () => normalizeSiegeState(rosterRef.current.siege, Date.now())

  /** 當前可戰波次（未解鎖或五波已盡回 null）。 */
  const currentSiegeWave = (): SiegeWave | null => {
    if (!siegeUnlocked(rosterRef.current.clearedStages ?? [])) return null
    return nextWave(siegeOf().clearedWaves)
  }

  /** 以最新兵力與城牆等級重建本波守城戰役。 */
  const buildSiegePlan = (): NorthGateSiegeBattlePlan | null => {
    const wave = currentSiegeWave()
    if (!wave) return null
    return buildNorthGateSiegeStage(wave, playerSiegeTroops(rosterRef.current), facilityLevel(internalRef.current.levels, "gate_n"), currentSeason(), liveEventBuffs().siegeDefenseBonus)
  }

  const rememberSiegeSeen = (wave: number) => {
    setSiegeSeen(wave)
    try {
      window.localStorage.setItem("mogong.siege.seen.v1", String(wave))
    } catch {
      /* 私隱模式：只失去跨次記憶 */
    }
  }

  /** 關窗／暫緩應戰：記住本波已看過，入口火光紅點仍然常駐。 */
  const closeSiegeModal = () => {
    const wave = currentSiegeWave()
    if (wave) rememberSiegeSeen(wave.wave)
    setSiegeOpen(false)
  }

  const doAutoDefend = () => {
    const wave = currentSiegeWave()
    if (!wave) {
      notify(siegeUnlocked(rosterRef.current.clearedStages ?? []) ? "五波已盡，北門暫安" : "北門烽火未開：先通關兩場")
      return
    }
    const level = facilityLevel(internalRef.current.levels, "gate_n")
    const troopsTotal = Object.values(rosterRef.current.troops).reduce((sum, n) => sum + n, 0)
    const power = defendPower(troopsTotal, level, siegeWallReductionWithSeason(wallReduction(level) + aggregateTech(rosterRef.current.tech).wallReduce, currentSeason(), liveEventBuffs().siegeDefenseBonus))
    const win = resolveAutoDefend(power, wave)
    rememberSiegeSeen(wave.wave)
    setSiegeOpen(false)
    if (win) {
      grantQuestReward(wave.reward)
      patchRoster((row) => ({ ...row, siege: { clearedWaves: (row.siege?.clearedWaves ?? 0) + 1, lastAt: Date.now() } }))
      playSfx("quest_complete")
      notify(`擊退 ${wave.name}（戰力 ${power} ≥ ${wave.power}）`)
      return
    }
    const res = internalRef.current.resources
    const cut = siegePenalty({ coin: res.coin, food: res.food, wood: res.wood, stone: res.stone })
    let next = internalRef.current
    for (const key of ["coin", "food", "wood", "stone"] as const) {
      if (cut[key] > 0) next = withResource(next, INTERNAL_CONFIG, key, next.resources[key] - cut[key])
    }
    setInternal(next)
    save(next)
    markSaved()
    patchRoster((row) => ({ ...row, siege: { clearedWaves: row.siege?.clearedWaves ?? 0, lastAt: Date.now() } }))
    notify(`北門失守（戰力 ${power} < ${wave.power}）：扣刀 ${cut.coin} 糧 ${cut.food}`)
  }

  /** 親自迎擊：直接切北門守城戰場（點兵校場未編隊時由 ExpeditionView 防呆）。 */
  const doDefendInPerson = () => {
    const plan = buildSiegePlan()
    if (!plan) {
      notify(siegeUnlocked(rosterRef.current.clearedStages ?? []) ? "五波已盡，北門暫安" : "北門烽火未開：先通關兩場")
      return
    }
    rememberSiegeSeen(plan.wave.wave)
    setSiegeOpen(false)
    setSiegeRun({ plan, nonce: Date.now() })
    notify(`親臨北門：第 ${plan.wave.wave} 波 ${plan.wave.name} 壓境，據城牆死守！`)
  }

  /** WP-49A：墨守鍛造捷徑（嚴守工坊解鎖與未建檢查）。 */
  const openMoshouForge = () => {
    if (facilityDenied("workshop")) return
    if (isFacilityUnbuilt(internalRef.current.levels, "workshop")) {
      openUpgrade("workshop")
      notify("營建：工坊")
      return
    }
    closeModals()
    setForgeTab("moshou")
    setForgeOpen(true)
    notify("工坊 · 墨守鍛造")
  }

  /** WP-49A：工坊【墨守鍛造】實際打造／兌換。 */
  const doCraftMoshou = (recipeId: string) => {
    if (facilityDenied("workshop")) return
    const result = craftMoshouItem(rosterRef.current, internalRef.current, INTERNAL_CONFIG, recipeId)
    if (!result.ok) {
      playSfx("ui_denied")
      notify(result.message)
      return
    }
    applySettlement({ roster: result.roster, internal: result.internal })
    markSaved()
    playSfx("forge_hit")
    notify(result.message)
  }

  /** WP-49A：觸發巡城攔截事件（?dev=1 強制測試或 120 分鐘警戒命中）。 */
  const launchNorthGatePatrol = (force = false): { ok: boolean; title?: string; reason?: string } => {
    const nowMs = Date.now()
    const event = pickPatrolEvent()
    const defense = northGateDefenseOf(rosterRef.current)
    const nextDefense = {
      ...defense,
      lastAlertAt: nowMs,
      pendingAlert: { kind: "patrol" as const, eventId: event.id, triggeredAt: nowMs },
    }
    const nextRoster: RosterState = {
      ...rosterRef.current,
      northGateDefense: nextDefense,
      defenseMedal: nextDefense.defenseMedals,
    }
    const nextInternal: InternalState = {
      ...internalRef.current,
      northGateDefense: nextDefense,
      defenseMedal: nextDefense.defenseMedals,
    }
    applySettlement({ roster: nextRoster, internal: nextInternal })
    markSaved()
    if (force && !eventShowingRef.current) closeModals()
    setPatrolResolution(null)
    // WP-79：北門告急同樣入列，避免與離線收益／城池事件同時彈。
    enqueueHeldEvent({ kind: "northgate" })
    playSfx("ui_click")
    return { ok: true, title: event.title }
  }

  /** WP-49B：觸發北門告急預警（?dev=1 強制測試或 120 分鐘警戒命中）。 */
  const launchNorthGateEmergency = (force = false): { ok: boolean; reason?: string } => {
    // WP-59C：北門塔 Lv.1 只作城牆，Lv.2 啟用城門駐防後才可觸發告急（測試全開不繞過）。
    if (facilityLevel(internalRef.current.levels, "gate_n") < NORTHGATE_ALERT_GATE_LEVEL) {
      notify(`北門告急未啟：北門塔需升至 Lv.${NORTHGATE_ALERT_GATE_LEVEL}`)
      return { ok: false, reason: "gate-level" }
    }
    const nowMs = Date.now()
    const waveNo = Math.max(1, (rosterRef.current.siege?.clearedWaves ?? 0) + 1)
    const defense = northGateDefenseOf(rosterRef.current)
    const nextDefense = {
      ...defense,
      lastAlertAt: nowMs,
      pendingAlert: { kind: "siege" as const, wave: waveNo, triggeredAt: nowMs },
    }
    const nextRoster: RosterState = {
      ...rosterRef.current,
      northGateDefense: nextDefense,
      defenseMedal: nextDefense.defenseMedals,
    }
    const nextInternal: InternalState = {
      ...internalRef.current,
      northGateDefense: nextDefense,
      defenseMedal: nextDefense.defenseMedals,
    }
    applySettlement({ roster: nextRoster, internal: nextInternal })
    markSaved()
    if (force && !eventShowingRef.current) closeModals()
    setPatrolResolution(null)
    // WP-79：北門告急同樣入列，避免與離線收益／城池事件同時彈。
    enqueueHeldEvent({ kind: "northgate" })
    playSfx("ui_click")
    return { ok: true }
  }

  /** WP-49B：進入 60–90 秒獨立即時馳援守城戰。 */
  const enterRealtimeSiege = (waveNo: number) => {
    const gateLv = facilityLevel(internalRef.current.levels, "gate_n")
    const wave = currentSiegeWave() ?? SIEGE_WAVES[0]!
    const plan = buildNorthGateSiegeStage(
      wave,
      playerSiegeTroops(rosterRef.current),
      gateLv,
      currentSeason(),
      liveEventBuffs().siegeDefenseBonus,
    )
    closeModals()
    setSiegeRun({ plan, nonce: Date.now(), mode: "realtime", waveNumber: Math.max(1, waveNo) })
    notify(`北門告急！親率援軍出城禦敵（第 ${Math.max(1, waveNo)} 輪）`)
  }

  const [marketNonceState, setMarketNonceState] = useState<number>(() => marketNonce())
  const [lastFish, setLastFish] = useState("")
  const [lastPavilion, setLastPavilion] = useState("")
  const [lastTower, setLastTower] = useState("")
  const [now, setNow] = useState(Date.now())
  const devOverrides = useSyncExternalStore(subscribeOverrides, readOverrides, readOverrides)
  const overrideSeason: Season | null = devOverrides?.season ?? null
  // WP-57B：祈天轉季後天時往後推 N 季（模組快取由 syncAltarSeasonCache 同步）。
  const activeSeason: Season = shiftSeason(getSeasonAt(now, overrideSeason))
  // WP-55B：起神壇未建成前，季節只顯示名稱，一切數值加成／粒子走中性。
  const effectSeason: Season | null = weatherEffectsActive(internal) ? activeSeason : null
  useEffect(() => {
    syncSeasonBoost(weatherEffectsActive(internalRef.current))
    syncAltarSeasonCache(internalRef.current)
  }, [internal])
  const deadlines = useRef<Map<string, { remaining: number; at: number }>>(new Map())
  const internalRef = useRef(internal)
  const rosterRef = useRef(roster)
  internalRef.current = internal
  rosterRef.current = roster

  function liveEventBuffs(nowMs = Date.now()) {
    return aggregateCityEventBuffs(rosterRef.current.cityEventState?.activeBuffs, nowMs)
  }
  const activeEventBuffs = useMemo(
    () => aggregateCityEventBuffs(roster.cityEventState?.activeBuffs, now),
    [roster.cityEventState?.activeBuffs, now],
  )

  // 真·新檔套用正式開局後立刻寫入內政與名冊，避免只留在記憶體。
  useEffect(() => {
    if (!boot.fresh) return
    persistPlayState(internalRef.current, rosterRef.current)
  }, [boot.fresh])

  // Item 39：若反序列化已為已完成／跳過引導的 0 武將存檔補發玄甲親衛長，即時同步回寫 localStorage。
  useEffect(() => {
    if (boot.fresh || rosterRef.current.generals.length === 0) return
    try {
      const raw = window.localStorage.getItem("mogong.general.v1")
      if (!raw) return
      const parsed = JSON.parse(raw) as { state?: { generals?: unknown[] } }
      if (Array.isArray(parsed?.state?.generals) && parsed.state.generals.length === 0) {
        saveRoster(rosterRef.current)
      }
    } catch {
      /* 忽略 */
    }
  }, [boot.fresh])

  // WP-49A：北門駐防動態四檔警戒觸發（>=120 分鐘冷卻防洗版；新檔首屏、新手引導與任何彈窗阻塞期間禁止自動彈窗）。
  const siegeModalBlocked =
    mapOpen ||
    barrackOpen ||
    startOpen ||
    starterIntroOpen ||
    drillOpen ||
    tavernOpen ||
    marketOpen ||
    treasuryOpen ||
    techOpen ||
    forgeOpen ||
    rosterOpen ||
    skillOpen ||
    equipOpen ||
    panel ||
    Boolean(upgradeKind) ||
    Boolean(stableOpen) ||
    Boolean(scenicKind) ||
    recruitUnit !== null ||
    Boolean(offline) ||
    cityEventFlow !== null ||
    northGateAlertOpen
  useEffect(() => {
    if (!offlineSettled || siegeModalBlocked || siegeOpen || siegeRun || stageId) return
    const tState = rosterRef.current.tutorial
    const tutActive = Boolean(tState && !tState.completed && !tState.skipped && !isTestUnlockAll())
    const defense = northGateDefenseOf(rosterRef.current)
    const prog = liveProgression()
    if (!canTriggerNorthGateAlert({
      defense,
      progression: prog,
      nowMs: now,
      anyModalOpen: siegeModalBlocked || siegeOpen || siegeRun !== null || stageId !== null,
      tutorialActive: tutActive,
      inBattle: stageId !== null || siegeRun !== null,
      isFreshStart: boot.fresh,
      gateLevel: facilityLevel(internalRef.current.levels, "gate_n"),
    })) return
    const tier = getNorthGateAlertTier(defense.garrisonGeneralId, defense.garrisonTroops)
    const outcome = rollNorthGateAlert(tier)
    if (outcome === "siege") {
      launchNorthGateEmergency(false)
      return
    }
    if (outcome === "patrol") {
      launchNorthGatePatrol(false)
      return
    }
    const nextDefense = { ...defense, lastAlertAt: now }
    const nextRoster: RosterState = {
      ...rosterRef.current,
      northGateDefense: nextDefense,
      defenseMedal: nextDefense.defenseMedals,
    }
    const nextInternal: InternalState = {
      ...internalRef.current,
      northGateDefense: nextDefense,
      defenseMedal: nextDefense.defenseMedals,
    }
    applySettlement({ roster: nextRoster, internal: nextInternal })
    markSaved()
    notify("北門巡哨回報：四境平安，冷卻重計")
  }, [now, offlineSettled, boot.fresh, roster.northGateDefense, roster.clearedStages, siegeModalBlocked, siegeOpen, siegeRun, stageId])

  // 開發者工具列：?debug=1 或 Ctrl+Shift+D
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "d") setDebug((current) => !current)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  function notify(text: string) {
    setToast({ text, at: Date.now() })
    setLog(text)
  }

  /** 即時重建 progression（點擊時以最新存檔為準，避免閉包舊值）。 */
  function liveProgression(): ProgressionInput {
    return buildProgressionInput(internalRef.current, rosterRef.current, readPrestige(), isTestUnlockAll())
  }

  /** 硬性互動守衛：未解鎖建築一律只提示並拒絕開啟任何面板。 */
  function facilityDenied(id: string): boolean {
    const gate = canOpenFacilityPanel(id, liveProgression())
    if (gate.allowed) return false
    notify(gate.notice)
    playSfx("ui_denied")
    return true
  }

  /** 出征選關入口：引導未完成（且未開測試全開）時禁止出城。 */
  function expeditionDenied(): boolean {
    const live = liveProgression()
    if (live.tutorialCompleted !== false || live.testUnlockAll === true) return false
    notify("🔒 出征選關未解鎖：請先完成新手引導第 10 步「點兵入伍」")
    playSfx("ui_denied")
    return true
  }

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  // 離線收益：進城即結算（上限 12 小時），彈窗展示。
  useEffect(() => {
    if (offlineDone.current) return
    offlineDone.current = true
    // 證據／開發用：?offline=<分鐘> 模擬上一次存檔時間，方便截離線收益彈窗。
    const minutes = Number(param("offline") ?? 0)
    if (minutes > 0) markSaved(Date.now() - minutes * 60_000)
    const report = settleOffline(internal, buildProgressionInput(internal, rosterRef.current, readPrestige(), isTestUnlockAll()), currentSeason(), aggregateTech(rosterRef.current.tech), liveEventBuffs())
    if (!report) {
      setOfflineSettled(true)
      return
    }
    setInternal(report.state)
    save(report.state)
    setOffline(report)
    setOfflineSettled(true)
  }, [])

  // 內政 tick：1 秒結算；每 60 秒成長＋事件；完工自動入級。
  // 時間倍率為 1 時走原來的 ticks % 60；大於 1 才按遊戲秒累積。
  useEffect(() => {
    let ticks = 0
    let bank = 0
    let expBank = 0
    const takeMinutes = (seconds: number) => {
      bank += seconds
      const whole = Math.floor(bank / 60)
      if (whole > 0) bank -= whole * 60
      return whole
    }
    const timer = window.setInterval(() => {
      const current = internalRef.current
      const seconds = scaledTickSeconds(INTERNAL_CONFIG.tickSeconds)
      // 未解鎖資源設施產率歸 0：每次 tick 以最新存檔重建 progression（閉包內不得用舊值）。
      const live = buildProgressionInput(current, rosterRef.current, readPrestige(), isTestUnlockAll())
      let next = tick(current, INTERNAL_CONFIG, seconds, aggregateTech(rosterRef.current.tech), live, currentSeason(), liveEventBuffs())
      ticks += 1
      let prestigeGained = 0
      const claimedNotes: string[] = []
      for (const slot of next.slots) {
        if (slot.status === "done") {
          const result = claim(next, slot.id)
          if (result.ok) {
            next = result.state
            const gained = upgradePrestige(slot.levelAtStart + 1)
            prestigeGained += gained
            noteQueueDone({ kind: "build", target: slot.kind, title: slot.label })
            const nextLevel = slot.levelAtStart + 1
            // WP-62C：四田完工即時收成浮動提示（在線／離線完工共用同一入賬）。
            claimedNotes.push(
              result.reward
                ? `${slot.label}升至 ${nextLevel} 級，即時收成 +${result.reward.amount.toLocaleString()} ${RESOURCE_LABEL[result.reward.key]}（聲望 +${gained}）`
                : `${slot.label} 升至 Lv.${nextLevel}　聲望 +${gained}`,
            )
          }
        }
      }
      const pulses = seconds === INTERNAL_CONFIG.tickSeconds ? (ticks % 60 === 0 ? 1 : 0) : takeMinutes(seconds)
      let expGrant = 0
      let rolledEvents: { id: string; label: string; at: number }[] = []
      if (pulses > 0) {
        // WP-13：點兵校場列陣經驗按 B6 規格每小時 +12，唔再係每分鐘 +12。
        expBank += pulses
        const grants = Math.floor(expBank / 60)
        if (grants > 0) expBank -= grants * 60
        expGrant = drillExpOf(12) * grants
        const rolled = rollEvents(next, INTERNAL_CONFIG, pulses)
        next = rolled.state
        rolledEvents = rolled.events
      }
      // item:56：同步結算已到期之醫館治療佇列，傷兵歸還徵兵營兵池。
      const healed = settleInfirmaryJobs(next, rosterRef.current.troops, Date.now())
      if (healed.changed) {
        next = healed.internal
        if (healed.completed.length > 0) {
          const updatedRoster = { ...rosterRef.current, troops: healed.troops }
          rosterRef.current = updatedRoster
          setRoster(updatedRoster)
          saveRoster(updatedRoster)
          save(next)
          for (const done of healed.completed) {
            const uname = GENERAL_CONFIG.troops.find((t) => t.id === done.unit)?.name ?? done.unit
            notify(`醫館治療完成：${uname} +${done.men.toLocaleString()} 名已歸營`)
          }
        }
      }
      internalRef.current = next
      setInternal(next)
      if (prestigeGained > 0) addPrestige(prestigeGained)
      for (const msg of claimedNotes) notify(msg)
      if (expGrant > 0) {
        let grown = rosterRef.current
        for (const slot of grown.formation) {
          if (slot.generalId) grown = gainExp(grown, slot.generalId, expGrant, GENERAL_CONFIG).state
        }
        rosterRef.current = grown
        setRoster(grown)
        saveRoster(grown)
      }
      if (__SYSLOG__ && pulses > 0) {
        for (const event of rolledEvents) sysLog.warn("internal", "internal.event.fire", event)
        sysLog.info("internal", "internal.tick", { clock: next.clock, morale: next.morale, tax: next.tax })
      }
      if (ticks % 15 === 0) {
        persistPlayState(next, rosterRef.current)
      }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    return bindCity({
      resources: () => internalRef.current.resources,
      slots: () => internalRef.current.slots,
      setResource: (key, value) => {
        setInternal((current) => {
          const next = withResource(current, INTERNAL_CONFIG, key, value)
          save(next)
          markSaved()
          return next
        })
      },
      addResource: (key, delta) => {
        setInternal((current) => {
          const next = withResource(current, INTERNAL_CONFIG, key, current.resources[key] + delta)
          save(next)
          markSaved()
          return next
        })
      },
      finishBuild: () => {
        setInternal((current) => {
          const result = finishBuildQueue(current)
          if (result.finished === 0) return current
          save(result.state)
          markSaved()
          return result.state
        })
      },
      finishRecruit: () => {
        const pending = takeRecruitJobs()
        if (pending.length === 0) return
        let roster = rosterRef.current
        let nextInternal = internalRef.current
        for (const job of pending) {
          const live = buildProgressionInput(nextInternal, roster, readPrestige())
          const result = recruitTroops(roster, nextInternal, GENERAL_CONFIG, INTERNAL_CONFIG, job.unit, job.amount, undefined, undefined, live, currentSeason())
          if (!result.ok) continue
          roster = result.roster
          nextInternal = result.internal
        }
        setRoster(roster)
        saveRoster(roster)
        setInternal(nextInternal)
        save(nextInternal)
        markSaved()
      },
      simulateOffline: (seconds) => {
        const current = internalRef.current
        const live = buildProgressionInput(current, rosterRef.current, readPrestige(), isTestUnlockAll())
        const next = tick(current, INTERNAL_CONFIG, seconds, aggregateTech(rosterRef.current.tech), live, currentSeason(), liveEventBuffs())
        const rows = INTERNAL_CONFIG.resources
          .map((def) => ({
            key: def.key,
            label: def.name,
            gain: Math.floor(next.resources[def.key] - current.resources[def.key]),
          }))
          .filter((row) => row.gain > 0)
        setInternal(next)
        setOffline({ seconds, rows, state: next })
        save(next)
        markSaved()
      },
      newGame: () => {
        if (stageRetryTimerRef.current !== null) {
          window.clearTimeout(stageRetryTimerRef.current)
          stageRetryTimerRef.current = null
        }
        // WP-55A：先徹底清上一局進度（聲望、三景、時鐘、徵兵隊列、北門／關卡紀錄等），
        // 只保留音量／皮膚／特效／手繪熱區等純設定。
        resetNewGameProgress()
        const freshWorld = createInitialWorldMapState(Date.now())
        worldScrollRef.current = freshWorld
        worldReportsRef.current = []
        setWorldScrollState(freshWorld)
        setWorldReports([])
        // WP-56A：正式開新局只套 FORMAL_START（刀 300／糧 250／木 250），
        // 絕不疊 DevConsole 的「開局資源」覆寫，避免一開局就 60,000 爆倉。
        const base = applyStartProfile(createRoster(GENERAL_CONFIG), createState(INTERNAL_CONFIG), "formal")
        const fresh = base.internal
        const nextRoster = refreshTavern(base.roster, GENERAL_CONFIG, Date.now(), facilityLevel(fresh.levels, "tavern"))
        internalRef.current = fresh
        rosterRef.current = nextRoster
        setInternal(fresh)
        setRoster(nextRoster)
        save(fresh)
        saveRoster(nextRoster)
        markSaved()
        setHeldEvents([])
        setCityEventFlow(null)
        setOffline(null)
        setDefeatGuideOpen(false)
        setOutboundOpen(false)
        setOutboundArmed(false)
        setEpilogueOpen(false)
        setPrologue(null)
        setSiegeRun(null)
        setStageId(null)
        closeModals()
        // WP-63A：新局清空佇列牌完工牌與徵兵佇列，避免上一局殘留。
        resetQueueCard()
        resetRecruitQueue()
        // WP-39C：重開新檔同樣走一次「開局立號」。
        // WP-69／WP-84：重開局要重播開場燃燒轉場（dev 版不再被「不自動播」擋掉）。
        setIntroReplay((n) => n + 1)
        setStartOpen(true)
      },
      notify: (text) => notify(text),
      previewUpgrade: (mode) => {
        void import("../../dev/v2b/upgradePreview.ts").then(({ buildUpgradePreview }) => {
          const preview = buildUpgradePreview(internalRef.current, mode)
          setUpgradePreview(preview.state)
          setUpgradeForce(preview.forceReason)
          setUpgradeKind(preview.kind)
        })
      },
      triggerCityEvent: () => launchCityEvent(true),
      resetCityEventCooldown: () => {
        const nextRoster = {
          ...rosterRef.current,
          cityEventState: {
            ...normalizeCityEventState(rosterRef.current.cityEventState),
            lastTriggeredAt: 0,
          },
        }
        const nextInternal = {
          ...internalRef.current,
          cityEventState: {
            ...normalizeCityEventState(internalRef.current.cityEventState),
            lastTriggeredAt: 0,
          },
        }
        applySettlement({ roster: nextRoster, internal: nextInternal })
        markSaved()
        notify("奇遇冷卻已重置（可立即觸發）")
      },
      cityEventStatus: () => {
        const nowMs = Date.now()
        const state = normalizeCityEventState(rosterRef.current.cityEventState)
        const cooldownRemainMs =
          state.lastTriggeredAt === 0 ? 0 : Math.max(0, CITY_EVENT_COOLDOWN_MS - (nowMs - state.lastTriggeredAt))
        const pavilionLevel = pavilionBuiltLevel(internalRef.current.levels)
        return {
          cooldownRemainMs,
          activeBuffCount: pruneExpiredCityEventBuffs(state.activeBuffs, nowMs).length,
          recentIds: state.recentIds,
          pavilionLevel,
          pavilionReady: isPavilionBuiltForCityEvents(pavilionLevel),
        }
      },
      triggerNorthGateSiege: () => launchNorthGateEmergency(true),
      triggerNorthGatePatrol: () => launchNorthGatePatrol(true),
      resetNorthGateCooldown: () => {
        const defense = northGateDefenseOf(rosterRef.current)
        const nextDefense = { ...defense, lastAlertAt: 0, pendingAlert: null }
        const nextRoster: RosterState = {
          ...rosterRef.current,
          northGateDefense: nextDefense,
          defenseMedal: nextDefense.defenseMedals,
        }
        const nextInternal: InternalState = {
          ...internalRef.current,
          northGateDefense: nextDefense,
          defenseMedal: nextDefense.defenseMedals,
        }
        applySettlement({ roster: nextRoster, internal: nextInternal })
        markSaved()
        notify("北門警戒冷卻已重置（120 分鐘已就緒）")
      },
      northGateStatus: () => {
        const nowMs = Date.now()
        const defense = northGateDefenseOf(rosterRef.current)
        const tier = getNorthGateAlertTier(defense.garrisonGeneralId, defense.garrisonTroops)
        return {
          cooldownRemainMs: northGateCooldownRemainMs(defense, nowMs),
          tierLabel: tier.label,
          garrisonTotal: tier.garrisonTotal,
          medals: defense.defenseMedals,
          hasPending: Boolean(defense.pendingAlert),
        }
      },
    })
  }, [])

  useEffect(() => {
    if (!cityHasListeners()) return
    bumpCity()
  }, [internal, roster])

  // 250ms 心跳：讓倒數以 endTime 為準平滑遞減（每秒一跳，唔再 2 秒跳一次）。
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [])

  // WP-19：徵兵隊列完成即入兵額（受單兵種上限約束）。收兵掣共用同一支邏輯。
  const recruitJobs = useSyncExternalStore(subscribeRecruitQueue, listRecruitQueue, listRecruitQueue)
  useEffect(() => {
    const timer = window.setInterval(() => {
      collectReadyIntoRoster(true)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [])

  function addClampedResource(state: InternalState, key: keyof InternalState["resources"], delta: number): InternalState {
    if (!Number.isFinite(delta) || delta <= 0) return state
    const cap = resourceCapFor(state, INTERNAL_CONFIG, key)
    const before = Number(state.resources[key] ?? 0)
    const after = Number.isFinite(cap) ? Math.min(cap, before + delta) : before + delta
    return { ...state, resources: { ...state.resources, [key]: after } }
  }

  const MONARCH_BLADE_BONUS_KEY = "mogong.monarchBladeBonus.v1"

  function readPendingBladeBonus(jobId: string): number {
    try {
      const raw = localStorage.getItem(MONARCH_BLADE_BONUS_KEY) ?? ""
      if (!raw.startsWith("pending:")) return 0
      const parts = raw.split(":")
      if (parts[1] !== jobId) return 0
      const bonus = Number(parts[2])
      return Number.isFinite(bonus) && bonus > 0 ? Math.floor(bonus) : 0
    } catch {
      return 0
    }
  }

  /** 把到期批次入兵額；先檢查兵種上限再移出隊列，滿額保留或退還溢額資源，絕不靜默吞兵。 */
  function collectReadyIntoRoster(silent: boolean): number {
    const nowMs = Date.now()
    const ready = listRecruitQueue().filter((job) => job.status === "building" && remainingOf(job, nowMs) === 0)
    if (ready.length === 0) return 0
    let collected = 0
    let nextRoster = rosterRef.current
    let nextInternal = internalRef.current
    let rosterChanged = false
    let internalChanged = false
    for (const job of ready) {
      const cap = troopCapOf(
        GENERAL_CONFIG,
        job.unit,
        facilityLevel(nextInternal.levels, "barrack"),
        nextInternal.resources.pop,
      )
      const have = Math.floor(nextRoster.troops[job.unit] ?? 0)
      const room = Number.isFinite(cap) ? Math.max(0, Math.floor(cap) - have) : job.men
      if (room <= 0) {
        if (!silent) notify(`兵種上限已滿：${job.unit} ×${job.men} 暫留徵兵隊列`)
        continue
      }
      const taken = cancelRecruitJob(job.id)
      if (!taken) continue
      const add = Math.min(taken.men, room)
      const overflow = Math.max(0, taken.men - add)
      // 墨翟首批 +10 刀兵加成突破基礎上限，不觸發溢額截斷與誤退費。
      const bonus = taken.unit === "blade" ? readPendingBladeBonus(taken.id) : 0
      if (bonus > 0) {
        try { localStorage.setItem(MONARCH_BLADE_BONUS_KEY, "1") } catch { /* 忽略 */ }
      }
      nextRoster = { ...nextRoster, troops: { ...nextRoster.troops, [taken.unit]: have + add + bonus } }
      rosterChanged = true
      noteQueueDone({
        kind: "recruit",
        target: taken.unit,
        title: GENERAL_CONFIG.troops.find((row) => row.id === taken.unit)?.name ?? taken.unit,
      })
      collected += add + bonus
      if (overflow > 0 && taken.men > 0) {
        const ratio = overflow / taken.men
        const keys = ["coin", "food", "iron", "wood", "stone", "jade"] as const
        for (const key of keys) {
          const refundVal = Math.round((taken.cost?.[key] ?? 0) * ratio)
          if (refundVal > 0) {
            nextInternal = addClampedResource(nextInternal, key, refundVal)
            internalChanged = true
          }
        }
        notify(`已收兵：${taken.unit} +${add}${bonus > 0 ? ` +${bonus}（墨翟加成）` : ""}（兵種上限，溢額 ${overflow} 已按比例退費）`)
      } else if (!silent || bonus > 0) {
        notify(`已收兵：${taken.unit} +${add}${bonus > 0 ? ` +${bonus}（墨翟加成）` : ""}`)
      }
    }
    if (rosterChanged) {
      rosterRef.current = nextRoster
      setRoster(nextRoster)
      saveRoster(nextRoster)
    }
    if (internalChanged) {
      internalRef.current = nextInternal
      setInternal(nextInternal)
      save(nextInternal)
    }
    if (rosterChanged || internalChanged) markSaved()
    return collected
  }

  const rate = taxRate(internal, INTERNAL_CONFIG)
  const prestige = useSyncExternalStore(subscribePrestige, readPrestige, readPrestige)
  // 四階段單一真相：官府＋北門烽火／主線里程碑＋測試一鍵全開。
  const testUnlockAll = useSyncExternalStore(subscribeTestUnlockAll, isTestUnlockAll, isTestUnlockAll)
  const progression: ProgressionInput = useMemo(
    () => buildProgressionInput(internal, roster, prestige, testUnlockAll),
    [internal, roster, prestige, testUnlockAll],
  )
  const stageNow = currentStageOf(progression)

  // ————— 五步墨翟新手引導：條狀提示、目標高亮、自動偵測發賞 —————
  const tutorial = roster.tutorial
  const tutorialActive = Boolean(tutorial && !tutorial.completed && !tutorial.skipped && !testUnlockAll)
  const tutorialStep = tutorial?.step ?? TUTORIAL_LAST_STEP
  const tutorialDef = tutorialActive ? TUTORIAL_STEPS[tutorialStep - 1] ?? null : null
  const tutorialTargets: readonly string[] = tutorialDef ? tutorialDef.targets : []
  // WP-66：玩家按過「明白」＝已讀過這一步的說明。卡退場，改由聚光燈金框把視線帶到目標建築，
  // 升級面板改回玩家自己點熱區開啟（不再由卡片按鈕代勞）。
  const tutorialAcked = Boolean(tutorial?.ackSteps?.includes(tutorialStep))
  // WP-53C：引導期間，世界層只亮出已輪到的建築（完成過的步驟保持亮）。
  const [burstKey, setBurstKey] = useState(0)
  const [sealKey, setSealKey] = useState(0)
  const [guideQueue, setGuideQueue] = useState<BuildingGuide[]>([])
  const activeGuide = guideQueue[0] ?? null
  const buildingGuide = activeGuide?.kind === "building" ? activeGuide : null
  const prevTutorialRef = useRef<{ step: number; completed: boolean } | null>(null)
  const prevUnlockedRef = useRef<ReadonlySet<string> | null>(null)
  const prevUnitsRef = useRef<ReadonlySet<string> | null>(null)
  const tutorialRevealed: readonly string[] | null = tutorialActive
    ? TUTORIAL_STEPS.slice(0, tutorialStep).flatMap((def) => def.targets)
    : null

  // WP-63B：引導「開營徵兵」步——除聚光燈 Focus 框內唯一操作目標外，全站控制項一律禁用並攔截點擊。
  // 只在徵兵營面板已開、Focus 目標確實在畫面上時才鎖；面板未開時仍可正常點熱區入內。
  // 玩家已下刀兵徵兵單（或兵已入營）即視為本步完成，鎖掣即時解除，不會阻斷收兵與關閉。
  const recruitBladeOrdered = (roster.troops.blade ?? 0) > 0 || recruitJobs.some((job) => job.unit === "blade")
  const recruitFocusLock =
    (barrackOpen || recruitUnit !== null) &&
    tutorialFocusLockActive(tutorial, { testUnlockAll, bladeRecruited: recruitBladeOrdered })
  useEffect(() => {
    if (!recruitFocusLock) return
    const block = (event: Event) => {
      const target = event.target as HTMLElement | null
      if (!target || typeof target.closest !== "function") return
      if (target.closest('[data-tutorial-lock-exempt="true"]')) return
      if (target.closest('[data-tutorial-focus="true"]')) return
      event.preventDefault()
      event.stopPropagation()
      notify(TUTORIAL_FOCUS_BLOCK_NOTICE)
      playSfx("ui_denied")
    }
    document.addEventListener("click", block, true)
    document.addEventListener("pointerdown", block, true)
    return () => {
      document.removeEventListener("click", block, true)
      document.removeEventListener("pointerdown", block, true)
    }
  }, [recruitFocusLock])

  // WP-62D：墨門卷宗延後到新手引導結束才彈出——引導期由女俠對話框與金框獨佔視線，
  // 卷宗若同時展開會與對話框搶位（桌面左上角亦被壓住）。引導一完成即自動展開；
  // 本機曾手動關閉過卷宗者維持關閉，尊重玩家選擇。
  /**
   * 引導收尾「接住」分兩拍：
   * ① 出城：八步做完先請玩家打第一戰（野村），不丟死文字；
   * ② 終章：打完野村回城才播終章一拍（青禾收圖卷、交印），按鈕開墨門宗卷。
   * 兩個旗標重開局由 newGameReset 清掉。
   */
  const OUTBOUND_KEY = "mogong.tutorial.outbound.v1"
  const EPILOGUE_KEY = "mogong.epilogue.v1"
  const [outboundOpen, setOutboundOpen] = useState(false)
  const [epilogueOpen, setEpilogueOpen] = useState(false)
  /** 已按「出征野村」但未通關：城中保留小條提醒＋出征地圖「首戰」金標，重載後仍在。 */
  const [outboundArmed, setOutboundArmed] = useState(() => localStorage.getItem(OUTBOUND_KEY) === "armed")
  const yecunCleared = Boolean(roster.clearedStages?.includes("s_yecun"))
  const firstFightHint = outboundArmed && !yecunCleared
  useEffect(() => {
    if (tutorialActive || !tutorial?.completed) return
    if (!yecunCleared) {
      // 首次用整卡；已按過「出征野村」改由城中常駐小條接住，避免關掉地圖後引導斷鏈。
      if (localStorage.getItem(OUTBOUND_KEY) !== "armed") setOutboundOpen(true)
      return
    }
    setOutboundOpen(false)
    setOutboundArmed(false)
    localStorage.setItem(OUTBOUND_KEY, "done")
    if (localStorage.getItem(EPILOGUE_KEY) !== "seen") setEpilogueOpen(true)
  }, [tutorialActive, tutorial?.completed, yecunCleared])
  const sectDismissedRef = useRef(localStorage.getItem("mogong.sect.v1") === "closed")
  useEffect(() => {
    if (tutorialActive) {
      setSectOpen(false)
      return
    }
    // 終章卡片先接住玩家出征第一關；卷宗待出征歸來、終章收起後才展開，
    // 免得卷宗與終章對話框同時搶左下視線。
    if (outboundOpen || epilogueOpen || outboundArmed) {
      setSectOpen(false)
      return
    }
    if (!sectDismissedRef.current) setSectOpen(true)
  }, [tutorialActive, outboundOpen, epilogueOpen, outboundArmed])

  useEffect(() => {
    const row = rosterRef.current
    const state = row.tutorial
    if (!state || state.completed || state.skipped) return
    if (isTestUnlockAll()) return
    if (state.claimedSteps.includes(state.step)) return
    if (!tutorialGoalMet(state.step, internalRef.current.levels, row)) return
    // 新手引導 WP-85：第 8 步（徵召刀兵）與第 10 步（點兵入伍）達標後不即時推進，
    // 要等玩家按面板「關閉」回城才算完成，避免玩家按完確認就卡在面板裡。
    if (state.step === 8 && barrackOpen) return
    if (state.step === 10 && drillOpen) return
    const def = TUTORIAL_STEPS[state.step - 1]
    if (!def) return
    let nextInternal = internalRef.current
    for (const key of ["coin", "food", "wood", "iron", "stone"] as const) {
      const amount = def.reward[key] ?? 0
      if (amount > 0) nextInternal = withResource(nextInternal, INTERNAL_CONFIG, key, nextInternal.resources[key] + amount)
    }
    const claimed = [...state.claimedSteps, state.step]
    let totalPrestige = def.reward.prestige ?? 0
    // WP-53C：完成即連續追趕——有界於 TUTORIAL_LAST_STEP（10），並發放跳過步賞賜。
    let nextStep: number = state.step
    let nextClaimed = claimed
    let nextCompleted = state.step >= TUTORIAL_LAST_STEP
    while (!nextCompleted) {
      const candidate = nextStep + 1
      if (candidate > TUTORIAL_LAST_STEP) {
        nextCompleted = true
        break
      }
      if (!tutorialGoalMet(candidate, nextInternal.levels, { ...row, troops: row.troops })) {
        nextStep = candidate
        break
      }
      nextStep = candidate
      if (!nextClaimed.includes(candidate)) {
        nextClaimed = [...nextClaimed, candidate]
        const skippedDef = TUTORIAL_STEPS[candidate - 1]
        if (skippedDef) {
          for (const key of ["coin", "food", "wood", "iron", "stone"] as const) {
            const amount = skippedDef.reward[key] ?? 0
            if (amount > 0) nextInternal = withResource(nextInternal, INTERNAL_CONFIG, key, nextInternal.resources[key] + amount)
          }
          totalPrestige += skippedDef.reward.prestige ?? 0
        }
      }
      if (candidate >= TUTORIAL_LAST_STEP) {
        nextCompleted = true
        break
      }
    }
    const nextTutorial = nextCompleted
      ? { step: 10 as const, completed: true, skipped: false, claimedSteps: nextClaimed }
      : {
          step: nextStep as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10,
          completed: false,
          skipped: false,
          claimedSteps: nextClaimed,
        }
    let nextRoster: RosterState = { ...row, tutorial: nextTutorial }
    const prevGeneralCount = row.generals.length
    let starterGranted = false
    if ((nextCompleted || nextTutorial.step >= TUTORIAL_LAST_STEP) && nextRoster.generals.length === 0) {
      const granted = grantStarterGeneral(nextRoster, Date.now())
      nextRoster = granted.roster
      starterGranted = granted.granted
    }
    internalRef.current = nextInternal
    rosterRef.current = nextRoster
    setInternal(nextInternal)
    save(nextInternal)
    setRoster(nextRoster)
    saveRoster(nextRoster)
    markSaved()
    if (starterGranted) maybeOpenStarterIntro(prevGeneralCount, nextRoster.generals.length, nextRoster.tutorial)
    if (totalPrestige > 0) addPrestige(totalPrestige)
    playSfx("quest_complete")
    // P1 引導減負：完成一步只關掉舊面板，女俠對話框隨即彈回並提示下一步；
    // 下一步的目標面板改由玩家按「前往目標」或自行點建築開啟——若在此自動開窗，
    // 新規則下對話框會立即因「升級中讓位」而收起，玩家反而看不到獎賞與說明。
    // 只收本步目標建築的升級彈窗；不可用 closeModals()——它會連玩家剛打開的徵兵營／點兵校場一併關掉，
    // 且若玩家已在 350ms 內開啟下一步建築的營建卷宗，亦不可把新開啟的卷宗誤關。
    const completedTargets = def.targets
    window.setTimeout(() => {
      setUpgradeKind((current) => (current && completedTargets.includes(current) ? null : current))
    }, 350)
    const stepNotice =
      state.step >= TUTORIAL_LAST_STEP
        ? `第 10 步「${def.title}」完成：${tutorialRewardText(def.reward)}`
        : `第 ${state.step} 步「${def.title}」完成：賞賜 ${tutorialRewardText(def.reward)}`
    notify(starterGranted ? `${stepNotice}｜${STARTER_GENERAL_NOTICE}` : stepNotice)
  }, [internal, roster, barrackOpen, drillOpen])

  /** 若於正常引導第 10 步達成武將 0 → 1，僅觸發一次玄甲親衛長請纓登場儀式。 */
  function maybeOpenStarterIntro(
    prevGeneralCount: number,
    nextGeneralCount: number,
    tutorialState: RosterState["tutorial"],
  ): boolean {
    if (starterIntroShownRef.current) return false
    if (
      !shouldOpenStarterGeneralIntro(prevGeneralCount, nextGeneralCount, {
        tutorial: tutorialState,
        testUnlockAll: isTestUnlockAll(),
        devMode: isDevProfileSearch(),
        alreadyShown: starterGeneralIntroSeen(),
      })
    ) {
      return false
    }
    starterIntroShownRef.current = true
    markStarterGeneralIntroSeen()
    setStarterIntroOpen(true)
    return true
  }

  /** Item 39（方案 A1）：打開點兵校場前同步兜底發放入門白將玄甲親衛長（嚴格冪等）。 */
  function ensureStarterForDrill(): { granted: boolean; introOpened: boolean } {
    const current = rosterRef.current
    const drillLv = facilityLevel(internalRef.current.levels, "drill")
    if (!shouldAutoGrantStarterGeneral(current, { testUnlockAll, openingDrill: true, drillLevel: drillLv })) {
      return { granted: false, introOpened: false }
    }
    const prevGeneralCount = current.generals.length
    const granted = grantStarterGeneral(current, Date.now())
    if (!granted.granted) return { granted: false, introOpened: false }
    rosterRef.current = granted.roster
    setRoster(granted.roster)
    saveRoster(granted.roster)
    markSaved()
    const introOpened = maybeOpenStarterIntro(prevGeneralCount, granted.roster.generals.length, granted.roster.tutorial)
    return { granted: true, introOpened }
  }

  // Item 39（方案 A1）：進入第 10 步「點兵入伍」、跳過／完成引導、測試全開或開點兵校場時自動請纓入陣。
  useEffect(() => {
    const current = rosterRef.current
    const drillLv = facilityLevel(internalRef.current.levels, "drill")
    if (!shouldAutoGrantStarterGeneral(current, { testUnlockAll, openingDrill: drillOpen, drillLevel: drillLv })) {
      return
    }
    const prevGeneralCount = current.generals.length
    const granted = grantStarterGeneral(current, Date.now())
    if (!granted.granted) return
    rosterRef.current = granted.roster
    setRoster(granted.roster)
    saveRoster(granted.roster)
    markSaved()
    maybeOpenStarterIntro(prevGeneralCount, granted.roster.generals.length, granted.roster.tutorial)
    notify(STARTER_GENERAL_NOTICE)
  }, [
    drillOpen,
    roster.generals.length,
    roster.tutorial?.step,
    roster.tutorial?.completed,
    roster.tutorial?.skipped,
    testUnlockAll,
  ])

  /**
   * WP-66：卡上「明白」＝玩家表示已讀。
   * 只做兩件事：本步記 ack（卡退場）、下一拍改由聚光燈金框指住目標建築。
   * 不再代玩家開面板——升級／徵兵／點兵校場一律由玩家自己點熱區開啟，這樣教的是「去點那棟」，
   * 而不是「按一個按鈕就有人替你做完」。
   */
  function ackTutorialStep() {
    const row = rosterRef.current
    const state = row.tutorial
    if (!state || state.completed) return
    const ackSteps = Array.from(new Set([...(state.ackSteps ?? []), state.step])).sort((a, b) => a - b)
    const next: RosterState = { ...row, tutorial: { ...state, ackSteps } }
    setRoster(next)
    saveRoster(next)
    markSaved()
  }

  // 新手引導不設跳過：玩家須跟足八步完成（女俠對話框無跳過掣）。

  function tutorialProgressText(step: number): string {
    const lv = (id: string) => facilityLevel(internal.levels, id)
    // WP-76：全城由空地建起，進度一律顯示「未建 → Lv.1」。
    const goal = (id: string) => (lv(id) <= 0 ? "未建 → Lv.1" : `Lv.${lv(id)} → Lv.${lv(id) + 1}`)
    if (step === 1) return `進度：官府 ${goal("gov")}（建成才有中樞）`
    if (step === 2) return `進度：農田 ${goal("farm")}`
    if (step === 3) return `進度：森林 ${goal("forest")}`
    if (step === 4) return `進度：石窟 ${goal("quarry")}`
    if (step === 5) return `進度：礦山 ${goal("mine")}`
    if (step === 6) return `進度：民居 ${goal("house")}（人口上限 20 → 80）`
    const bladeInArmy = Math.floor(roster.troops.blade ?? 0)
    const bladeInLine = roster.formation.reduce((sum, slot) => (slot.generalId && slot.unit === "blade" ? sum + slot.count : sum), 0)
    const leaderName = activeGeneral?.name ?? monarch?.name ?? "主將"
    if (step === 7) return `進度：徵兵營 ${goal("barrack")}`
    if (step === 8) return `進度：已徵刀兵 ${bladeInArmy}／100（於徵兵營移至滿額徵召）`
    if (step === 9) return `進度：點兵校場 ${goal("drill")}`
    return `進度：麾下刀兵 ${bladeInLine}／已徵刀兵 ${bladeInArmy}（於點兵校場編入${leaderName}麾下）`
  }

  // WP-53D：步進播金光破霧、完成播印章；後期建築解鎖自動單步引導（每座只教一次）。
  useEffect(() => {
    if (!tutorial) return
    const prev = prevTutorialRef.current
    prevTutorialRef.current = { step: tutorial.step, completed: Boolean(tutorial.completed) }
    if (!prev) return
    if (tutorial.step > prev.step) setBurstKey((key) => key + 1)
    // 紅印留到打完第一戰、終章按下「開啟墨門宗卷」時才蓋——那才是引導真正圓滿的一刻。
  }, [tutorial?.step, tutorial?.completed])

  // 墨氏·青禾對話框已逐步解說，引導期書面解說卡全面停用（唔再彈出擋女俠／Focus 金框）；
  // 新建築／新兵種解說卡（buildingGuide／unitGuide）引導後照常。

  function enqueueGuides(incoming: readonly BuildingGuide[]) {
    if (incoming.length === 0) return
    setGuideQueue((prev) => {
      const seen = new Set(prev.map((item) => item.id))
      const additions = incoming.filter((item) => !seen.has(item.id))
      return additions.length > 0 ? [...prev, ...additions] : prev
    })
  }

  function setUnitGuide(guide: BuildingGuide | null) {
    if (guide) enqueueGuides([guide])
  }

  useEffect(() => {
    const unlocked = progression
      ? FACILITIES.filter((item) => facilityUnlockInfo(item.id, progression).unlocked).map((item) => item.id)
      : []
    // WP-59C：起神壇不在 FACILITIES（由 altar.ts 掌管），解鎖後同樣出解說卡。
    if (progression && altarUnlocked(progression, internal.levels.gov ?? 1) && !unlocked.includes(ALTAR.id)) {
      unlocked.push(ALTAR.id)
    }
    // item:56：墨城醫館不在 FACILITIES（由 infirmary.ts 掌管），徵兵營 Lv.3 解鎖後同樣出解說卡。
    if (progression && infirmaryUnlocked(progression, facilityLevel(internal.levels, "barrack")) && !unlocked.includes(INFIRMARY.id)) {
      unlocked.push(INFIRMARY.id)
    }
    // 引導期間不記「已解鎖」快照，否則引導內解鎖的建築（如升官府開市集）永遠輪不到解說。
    if (tutorialActive || !progression) return
    // 只教「今次新解鎖」的建築，避免引導一完成就連環彈多張卡；同次多座解鎖全數入列依序展示。
    const prev = prevUnlockedRef.current
    prevUnlockedRef.current = new Set(unlocked)
    if (!prev) return
    const fresh = unlocked.filter((id) => !prev.has(id))
    const guided = roster.tutorial?.guidedBuildings ?? []
    const next = nextBuildingGuide(fresh, guided)
    if (next) enqueueGuides(freshBuildingGuides(fresh, guided))
  }, [tutorialActive, progression, roster.tutorial?.guidedBuildings])

  // WP-59D：七兵種純建築解鎖——解鎖當下彈一次定位解說，持久化去重；併入同一 FIFO 隊列不重疊。
  useEffect(() => {
    if (tutorialActive || !progression) return
    const open = GENERAL_CONFIG.troops
      .map((row) => row.id)
      .filter((unit) => unitUnlockInfo(unit, progression).unlocked)
    const prev = prevUnitsRef.current
    prevUnitsRef.current = new Set(open)
    if (!prev) return
    const fresh = open.filter((unit) => !prev.has(unit))
    const guided = roster.tutorial?.unlockedUnits ?? []
    const next = nextUnitGuide(fresh, guided)
    if (next) setUnitGuide(next)
    const more = freshUnitGuides(fresh, guided).slice(1)
    if (more.length > 0) enqueueGuides(more)
  }, [tutorialActive, progression, roster.tutorial?.unlockedUnits])

  function dismissActiveGuide() {
    const guide = activeGuide
    if (!guide) return
    setGuideQueue((prev) => prev.filter((item) => item.id !== guide.id))
    const row = rosterRef.current
    if (!row.tutorial) return
    const saved: RosterState =
      guide.kind === "unit"
        ? {
            ...row,
            tutorial: {
              ...row.tutorial,
              unlockedUnits: Array.from(new Set([...(row.tutorial.unlockedUnits ?? []), guide.id])),
            },
          }
        : {
            ...row,
            tutorial: {
              ...row.tutorial,
              guidedBuildings: Array.from(new Set([...(row.tutorial.guidedBuildings ?? []), guide.id])),
            },
          }
    rosterRef.current = saved
    setRoster(saved)
    saveRoster(saved)
    markSaved()
  }

  // 未解鎖資源設施 → 產率歸 0（與 tick 同一真相）；玉石自然產率恆為 0。
  const resourceFacilityId: Record<string, string> = { food: "farm", wood: "forest", iron: "mine", stone: "quarry" }
  const resourceView: Record<string, { value: string; yieldText: string; amount: number; cap: number | null }> = {}
  for (const def of INTERNAL_CONFIG.resources) {
    // WP-57A：倉容一律走 `resourceCapFor` 單一真相（糧／木／鐵／石改由建築與官府等級決定）。
    const capRaw = resourceCapFor(internal, INTERNAL_CONFIG, def.key)
    const cap = Number.isFinite(capRaw) ? capRaw : null
    const raw = Math.floor(internal.resources[def.key])
    const full = cap !== null && raw >= cap
    // WP-39A：滿倉時亦必須保留「現值 / 上限」，只加「滿」標記，禁止退化成單一數字。
    const shown = `${raw.toLocaleString()}/${cap !== null ? cap.toLocaleString() : "—"}${full ? " 滿" : ""}`
    const gateId = resourceFacilityId[def.key]
    const gated = def.key === "jade" || (gateId !== undefined && !facilityUnlockInfo(gateId, progression).unlocked)
    resourceView[def.id] = {
      value: shown,
      amount: raw,
      cap,
      yieldText: gated
        ? "+0/時"
        : `${cap !== null && raw >= cap ? "滿" : `+${Math.round(resourceRateFor(internal, INTERNAL_CONFIG, def.key) * (def.key === "food" ? 1 + pondFarmBonus(facilityLevel(internal.levels, "pond")) : 1) * moraleMultiplier(internal, INTERNAL_CONFIG) * seasonYieldOf(def.key, effectSeason) * (def.taxable ? rate.tax * 5 : 1))}/時`}`,
    }
  }
  const queueView = internal.slots.map((slot, index) => {
    const seen = deadlines.current.get(slot.id)
    if (!seen || seen.remaining !== slot.remaining) deadlines.current.set(slot.id, { remaining: slot.remaining, at: now })
    const entry = deadlines.current.get(slot.id)!
    const drift = (Date.now() - entry.at) / 1000
    return {
      id: `queue_${["farm", "storage", "wait"][index] ?? index}`,
      name: slot.kind ? slot.label : "空位",
      level: slot.kind ? slot.levelAtStart + 1 : 0,
      from: slot.kind ? slot.levelAtStart : 0,
      kind: slot.kind,
      total: slot.seconds,
      fraction:
        slot.status === "queued"
          ? 0
          : slot.seconds > 0
            ? Math.min(1, Math.max(0, (slot.seconds - Math.max(0, slot.remaining - drift)) / slot.seconds))
            : 0,
      seconds: slot.status === "queued" ? Math.floor(slot.remaining) : Math.max(0, Math.ceil(slot.remaining - drift)),
      status: (slot.status === "queued" ? "queued" : "building") as "building" | "queued",
      slotId: slot.id,
    }
  })

  useEffect(() => {
    if (__SYSLOG__) sysLog.info("city", "camera.move", { skin, vw, vh })
  }, [skin, vw, vh])

  // WP-53E：確認後才真正取消——按時間比例入列，未徵／溢額部分連同木／石／玉按倉容上限退還。
  function performCancelRecruit(id: string) {
    setCancelRecruitId(null)
    const job = cancelRecruitJob(id)
    if (!job) return
    if (readPendingBladeBonus(job.id) > 0) {
      try { localStorage.removeItem(MONARCH_BLADE_BONUS_KEY) } catch { /* 忽略 */ }
    }
    const curRoster = rosterRef.current
    const curInternal = internalRef.current
    const plan = planRecruitCancel(job)
    const barrack = facilityLevel(curInternal.levels, "barrack")
    const cap = troopCapOf(GENERAL_CONFIG, job.unit, barrack, curInternal.resources.pop)
    const have = Math.floor(curRoster.troops[job.unit] ?? 0)
    const add = Math.min(plan.completed, Math.max(0, Number.isFinite(cap) ? Math.floor(cap) - have : plan.completed))
    const refund = (value?: number) => Math.round((value ?? 0) * plan.refundRatio)
    const extraRatio = job.men > 0 ? Math.max(0, plan.completed - add) / job.men : 0
    const extraRefund = (value?: number) => (extraRatio > 0 ? Math.round((value ?? 0) * extraRatio) : 0)
    const coin = refund(job.cost?.coin) + extraRefund(job.cost?.coin)
    const food = refund(job.cost?.food) + extraRefund(job.cost?.food)
    const iron = refund(job.cost?.iron) + extraRefund(job.cost?.iron)
    const wood = refund(job.cost?.wood) + extraRefund(job.cost?.wood)
    const stone = refund(job.cost?.stone) + extraRefund(job.cost?.stone)
    const jade = refund(job.cost?.jade) + extraRefund(job.cost?.jade)
    let nextInternal = curInternal
    nextInternal = addClampedResource(nextInternal, "coin", coin)
    nextInternal = addClampedResource(nextInternal, "food", food)
    nextInternal = addClampedResource(nextInternal, "iron", iron)
    nextInternal = addClampedResource(nextInternal, "wood", wood)
    nextInternal = addClampedResource(nextInternal, "stone", stone)
    nextInternal = addClampedResource(nextInternal, "jade", jade)
    applySettlement({
      roster: add > 0 ? { ...curRoster, troops: { ...curRoster.troops, [job.unit]: have + add } } : curRoster,
      internal: nextInternal,
    })
    markSaved()
    const extra = [
      iron > 0 ? `鐵${iron}` : "",
      wood > 0 ? `木${wood}` : "",
      stone > 0 ? `石${stone}` : "",
      jade > 0 ? `玉${jade}` : "",
    ].filter(Boolean).join(" ")
    notify(
      `取消徵兵 ${job.unit}：入列 ${add}／${job.men}（${Math.round(plan.progress * 100)}%），退回 刀幣${coin} 糧${food}${extra ? ` ${extra}` : ""}`,
    )
  }

  const recruitJobView = recruitJobs.map((job) => {
    const remaining = remainingOf(job, now)
    return {
      id: job.id,
      unit: job.unit,
      label: GENERAL_CONFIG.troops.find((row) => row.id === job.unit)?.name ?? job.unit,
      men: job.men,
      seconds: remaining,
      total: job.seconds,
      fraction: job.seconds > 0 ? Math.min(1, Math.max(0, (job.seconds - remaining) / job.seconds)) : 0,
    }
  })

  function collectHouseTax(origin?: HTMLElement | null) {
    const house = facilityLevel(internal.levels, "house")
    const picked = collectTax(house, Date.now(), effectSeason, activeEventBuffs.coinTaxMult)
    if (picked.coin <= 0) {
      notify("城稅未滿 4 小時，暫無可收")
      return
    }
    // WP-60C：刀幣倉容跟官府等級。
    const cap = coinCapFor(facilityLevel(internal.levels, "gov"))
    const next = { ...internal, resources: { ...internal.resources, coin: Math.min(cap, internal.resources.coin + picked.coin) } }
    applySettlement({ roster, internal: next })
    playSfx("city_coin")
    // WP-44 ④：由點擊「立即收稅」按鈕起飛；找不到按鈕時退回房屋熱區。
    emitJuice({ kind: "coin", amount: picked.coin, from: centerOfNode(origin) ?? centerOf('[data-zone-id="house"]') ?? undefined })
    notify(`收城稅 ${picked.coin} 刀幣（${picked.batches} 筆）`)
  }

  function claimDailySalary(origin?: HTMLElement | null) {
    const row = peerageOf(prestige)
    const picked = claimSalary(row.rank)
    if (!picked.ok) {
      notify("今日俸祿已領，明日再來")
      return
    }
    const salaryFrom = centerOfNode(origin) ?? centerOf('[data-zone-id="gov"]') ?? undefined
    emitJuice({ kind: "coin", amount: picked.coin, from: salaryFrom })
    if (picked.jade) emitJuice({ kind: "jade", amount: picked.jade, from: salaryFrom })
    const next = {
      ...internal,
      resources: { ...internal.resources, coin: internal.resources.coin + picked.coin, jade: internal.resources.jade + picked.jade },
    }
    applySettlement({ roster, internal: next })
    playSfx("city_coin")
    notify(`${row.name} 俸祿：刀幣 +${picked.coin}／玉石 +${picked.jade}`)
  }

  const activeGeneral = roster.generals.find((item) => item.id === roster.activeId) ?? roster.generals[0]
  const activeSix = activeGeneral ? stats2009(activeGeneral, GENERAL_CONFIG) : null
  const commandCaps = activeSix ? commandCapByUnit(activeSix.cmd, aggregateTech(roster.tech).command, facilityLevel(internal.levels, "drill")) : null
  // WP-29：左下角 4 格頭像槽資料（前 4 位非北門駐防武將）。
  // WP-39D：出戰位 1–4 由建築解鎖；WP-63B 起改由酒館等級決定（第 1 將開局即有、酒館 Lv.1 開第 2 將）。
  const tavernLv = facilityLevel(internal.levels, "tavern")
  const lineupCap = lineupLimit(prestige, progression, tavernLv)
  const fieldLineup = lineupIds(roster, prestige, progression, tavernLv)
  const leftGenerals = Array.from({ length: 4 }, (_, index) => {
    const locked = index >= lineupCap
    const lineupId = fieldLineup[index]
    const row = lineupId ? roster.generals.find((item) => item.id === lineupId) ?? null : null
    // WP-60B：鎖定與否只看 progression（官府門檻），不因名冊剛好有第 2 位武將就當已解鎖。
    // 此前 `!row && locked` 令開局（官府 Lv.1、名冊已有 2 將）時 2 號位直接顯示「在陣」。
    if (locked) {
      return {
        id: row?.id ?? `locked_${index}`,
        name: "未開啟",
        level: 0,
        pct: 0,
        status: generalSlotRequirementText(index + 1),
        archetype: "commander",
        tier: null,
        locked: true,
        needPrestige: 0,
      }
    }
    if (!row) {
      return {
        id: `empty_${index}`,
        name: "空位",
        level: 0,
        pct: 0,
        status: roster.generals.length === 0 ? "完成徵兵後，守城親衛長將請纓入陣" : "待上陣",
        archetype: "commander",
        tier: null,
        empty: true,
      }
    }
    return {
      id: row.id,
      name: row.name,
      level: row.level,
      pct: expPct(row, GENERAL_CONFIG),
      status: locked ? "階段未解鎖" : roster.training?.[row.id] ? "修煉中" : row.id === roster.activeId ? "在陣" : "待命",
      archetype: row.archetype,
      tier: row.tier75 ?? null,
    }
  })
  const generalView = activeGeneral && activeSix
    ? {
        name: activeGeneral.name,
        level: activeGeneral.level,
        expPct: expPct(activeGeneral, GENERAL_CONFIG),
        stat: `攻 ${statsOf(activeGeneral, GENERAL_CONFIG).atk} 防 ${statsOf(activeGeneral, GENERAL_CONFIG).def} · ${activeSix.tier.label}階`,
        status: roster.formation.some((slot) => slot?.generalId === activeGeneral.id) ? "點兵校場列陣" : "待命",
        troopLine: `統 ${activeSix.cmd}　帶兵上限 步 ${commandCaps?.blade ?? 0}／騎 ${commandCaps?.cavalry ?? 0}／學 ${commandCaps?.scholar ?? 0}／獸 ${commandCaps?.beast ?? 0}`,
      }
    : null
  const troopView = troopLinesWithCap(roster, GENERAL_CONFIG, facilityLevel(internal.levels, "drill"))
  const wallet = { coin: internal.resources.coin, jade: internal.resources.jade }
  const pavilionInfo = pavilionStatus(now)
  /** 北門城牆減傷（城牆等級＋書院科技＋天時＋奇遇增益），軍情彈窗與守城戰場共用同一口徑。 */
  const siegeWallReduce = siegeWallReductionWithSeason(wallReduction(facilityLevel(internal.levels, "gate_n")) + aggregateTech(roster.tech).wallReduce, effectSeason, activeEventBuffs.siegeDefenseBonus)

  /** 主彈窗一次只開一個：開新的先收起舊的，唔會左上／中上／偏右疊三層。 */
  function closeModals() {
    // HOTFIX-SYMPTOM：compact 下左欄遮罩（inset 0／z28）會蓋住所有彈窗，令點兵校場「點唔到武將、點唔到格」。
    // 開任何彈窗前一律收左欄，遮罩即消失。
    setLeftOpen(false)
    setSiegeOpen(false)
    setDrillOpen(false)
    setTavernOpen(false)
    setMapOpen(false)
    setMarketOpen(false)
    setTreasuryOpen(false)
    setScenicKind(null)
    setStableOpen(false)
    setTechOpen(false)
    setForgeOpen(false)
    setRosterOpen(false)
    setSkillOpen(false)
    setEquipOpen(false)
    setStartOpen(false)
    setPanel(false)
    setRecruitUnit(null)
    setUpgradeKind(null)
    setUpgradePreview(null)
    setUpgradeForce(null)
    setAltarOpen(false)
    setInfirmaryOpen(false)
    setCityEventFlow(null)
    setNorthGateAlertOpen(false)
    setPatrolResolution(null)
  }

  function openUpgrade(kind: string) {
    if (kind === INFIRMARY.id) {
      const barrackLv = facilityLevel(internal.levels, "barrack")
      if (!infirmaryUnlocked(liveProgression(), barrackLv)) {
        notify(infirmaryLockNotice(barrackLv))
        playSfx("ui_denied")
        return
      }
      closeModals()
      setUpgradePreview(null)
      setUpgradeForce(null)
      setUpgradeKind(kind)
      return
    }
    const building = INTERNAL_CONFIG.buildings.find((item) => item.kind === kind)
    if (!building) return
    // 硬性互動守衛：未解鎖建築（含 gate_n 城牆強化）一律禁開升級彈窗。
    if (facilityDenied(kind)) return
    closeModals()
    setUpgradePreview(null)
    setUpgradeForce(null)
    setUpgradeKind(kind)
  }

  /** WP-54B：羊皮紙寶塔面板可直接傳入設施 id，不必先開舊升級彈窗。 */
  function confirmUpgrade(kindArg?: string): boolean {
    // WP-55A：onClick 會把 MouseEvent 當第一個參數傳入；只接受字串，否則是事件／物件。
    const kind = typeof kindArg === "string" ? kindArg : upgradeKind
    if (!kind) return false
    // 邏輯層雙重守衛：未解鎖設施一律拒絕（唔扣資源、唔入隊列）。
    if (kind === ALTAR.id) {
      if (!altarUnlocked(progression, internal.levels.gov ?? 1)) {
        notify(altarLockNotice(progression, internal.levels.gov ?? 1))
        playSfx("ui_denied")
        return false
      }
    } else if (kind === INFIRMARY.id) {
      const barrackLv = facilityLevel(internal.levels, "barrack")
      if (!infirmaryUnlocked(progression, barrackLv)) {
        notify(infirmaryLockNotice(barrackLv))
        playSfx("ui_denied")
        return false
      }
    } else {
      const info = facilityUnlockInfo(kind, progression)
      if (!info.unlocked) {
        notify(facilityLockNotice(kind, progression))
        playSfx("ui_denied")
        return false
      }
    }
    const result = enqueue(internal, INTERNAL_CONFIG, kind, progression)
    if (!result.ok) {
      notify(
        result.reason === "not-enough-resource"
          ? "資源不足"
          : result.reason === "queue-full"
            ? "營造隊列已滿"
            : result.reason === "max-level"
              ? "已達當前等級上限（需先升官府）"
              : result.reason === "locked"
                ? result.lockText ?? "官府等級未解鎖此設施"
                : result.reason === "gov-prereq"
                  ? result.lockText ?? "四田等級未達官府升級前置"
                  : "無法升級",
      )
      return false
    }
    setInternal(result.state)
    save(result.state)
    markSaved()
    playSfx("city_build")
    notify(`${kind === ALTAR.id ? ALTAR.label : kind === INFIRMARY.id ? INFIRMARY.label : INTERNAL_CONFIG.buildings.find((item) => item.kind === kind)?.label ?? ""} 開始升級`)
    setUpgradeKind(null)
    return true
  }

  function leftAction(message: string) {
    // 硬性互動守衛：全部 MOCK_* 入口先映射至建築 id；未解鎖只提示、絕不開任何面板。
    const actionFacility = facilityIdForAction(message)
    if (actionFacility === "gate_n") {
      if (expeditionDenied()) return
    } else if (actionFacility && facilityDenied(actionFacility)) {
      return
    }
    // Item 59：所有已解鎖但仍未營建（Lv.0，含亭院缺鍵／0 級）之設施一律開 openUpgrade(id)。
    if (
      actionFacility &&
      actionFacility !== "gate_n" &&
      FACILITIES.some((item) => item.id === actionFacility) &&
      isFacilityUnbuilt(internalRef.current.levels, actionFacility)
    ) {
      openUpgrade(actionFacility)
      notify(`營建：${FACILITIES.find((item) => item.id === actionFacility)?.label ?? actionFacility}`)
      return
    }
    // WP-21：市集 zone 嘅 action 仍係 MOCK_升級:market（紅線檔唔改），UI 層改開交易彈窗。
    if (message === "MOCK_升級:market" || message === "MOCK_市集") {
      closeModals()
      setMarketOpen(true)
      notify("市集 · 行情／兌換")
      return
    }
    if (message === "MOCK_池塘") {
      closeModals()
      setScenicKind("pond")
      notify("池塘 · 垂釣／糧產加成")
      return
    }
    if (message === "MOCK_亭院") {
      closeModals()
      setScenicKind("pavilion")
      notify("亭院 · 名士來訪")
      return
    }
    if (message === "MOCK_寶庫") {
      closeModals()
      setTreasuryOpen(true)
      notify("墨城寶庫 · 道具庫")
      return
    }
    if (message === "MOCK_書院" || message === "MOCK_墨家書院") {
      // WP-36B：獨立第 17 區 `academy` 熱區，點擊直接開墨家書院科技樹。
      closeModals()
      setTechOpen(true)
      notify("墨家書院 · 研習墨經")
      return
    }
    if (message === "MOCK_寶塔") {
      closeModals()
      setScenicKind("shrine")
      notify("寶塔 · 登塔試煉")
      return
    }
    if (message === "MOCK_招賢") {
      if (facilityLevel(internal.levels, "tavern") <= 0) {
        openUpgrade("tavern")
        return
      }
      closeModals()
      setTavernOpen(true)
      notify("酒館 · 招賢納士")
      return
    }
    if (message === "MOCK_徵兵營") {
      // WP-76：未建時先走營建流程，否則 Lv.0 徵兵營會直接開徵兵面板。
      if (facilityLevel(internal.levels, "barrack") <= 0) {
        openUpgrade("barrack")
        return
      }
      closeModals()
      setBarrackOpen(true)
      notify("徵兵營 · 補充兵力")
      return
    }
    if (message.startsWith("MOCK_槽位鎖:")) {
      const [, slotNo = ""] = message.split(":")
      const slot = Number(slotNo)
      const text = generalSlotRequirementText(Number.isFinite(slot) && slot > 0 ? slot : 2)
      notify(`🔒 第 ${slotNo} 武將欄未開啟：${text}`)
      return
    }
    if (message.startsWith("MOCK_鎖定武將位:")) {
      const slot = Number(message.slice("MOCK_鎖定武將位:".length))
      const text = generalSlotRequirementText(Number.isFinite(slot) ? slot : 2)
      notify(`🔒 第 ${Number.isFinite(slot) ? slot : 2} 武將位未解鎖：${text}`)
      return
    }
    if (message.startsWith("MOCK_選將:")) {
      const id = message.slice("MOCK_選將:".length)
      if (rosterRef.current.generals.some((row) => row.id === id)) {
        patchRoster((row) => ({ ...row, activeId: id }))
        notify("已切換檢視武將")
      }
      return
    }
    if (message.startsWith("MOCK_升級:")) {
      openUpgrade(message.slice("MOCK_升級:".length))
      return
    }
    if (message.startsWith("MOCK_資源:")) {
      // WP-18：四項資源設施（農田／森林／礦山／石窟）一律開真升級彈窗，睇現階→下階產出。
      const kind = message.slice("MOCK_資源:".length)
      const facility = FACILITIES.find((item) => item.id === kind)
      if (facility?.product) {
        openUpgrade(kind)
        return
      }
      notify(underDevOf(message))
      return
    }
    if (message === "MOCK_酒館") {
      if (facilityLevel(internal.levels, "tavern") <= 0) {
        openUpgrade("tavern")
        return
      }
      closeModals()
      setTavernOpen(true)
      notify("酒館 · 尋訪／招募／設宴")
      return
    }
    if (message === "MOCK_列陣" || message === "MOCK_點兵校場") {
      if (facilityLevel(internal.levels, "drill") <= 0) {
        openUpgrade("drill")
        return
      }
      const starterResult = ensureStarterForDrill()
      closeModals()
      if (starterResult.introOpened) {
        notify(STARTER_GENERAL_NOTICE)
        return
      }
      setDrillOpen(true)
      if (starterResult.granted) notify(STARTER_GENERAL_NOTICE)
      return
    }
    if (message === "MOCK_裝備") {
      if (rosterRef.current.generals.length === 0) {
        playSfx("ui_denied")
        notify("尚未任命武將，完成徵兵入伍後即可開啟技能與裝備")
        return
      }
      closeModals()
      setEquipOpen(true)
      notify("武將裝備 · 穿戴／替換／分解")
      return
    }
    if (message === "MOCK_技能") {
      if (rosterRef.current.generals.length === 0) {
        playSfx("ui_denied")
        notify("尚未任命武將，完成徵兵入伍後即可開啟技能與裝備")
        return
      }
      closeModals()
      setSkillOpen(true)
      notify("武將技能 · 該將主動／被動技")
      return
    }
    if (message === "MOCK_麾下") {
      if (rosterRef.current.generals.length === 0) {
        playSfx("ui_denied")
        notify("尚未任命武將，完成徵兵入伍後即可開啟技能與裝備")
        return
      }
      closeModals()
      setRosterOpen(true)
      notify("麾下武將 · 換將／解僱")
      return
    }
    if (message === "MOCK_出城") {
      closeModals()
      setGateTab("expedition")
      setMapOpen(true)
      notify("北門塔 · 出征選關")
      return
    }
    if (message === "MOCK_徵兵") {
      // WP-76：熱區實際派發的是 MOCK_徵兵；未建時先開營建卷宗，Lv.0 不可直接徵兵。
      if (facilityLevel(internal.levels, "barrack") <= 0) {
        openUpgrade("barrack")
        return
      }
      // WP-19B：徵兵營（≠點兵場）開收兵表，唔再跳徵兵。
      closeModals()
      setBarrackOpen(true)
      notify("徵兵營 收兵")
      return
    }
    if (message === "MOCK_點兵場") {
      closeModals()
      setRecruitUnit("")
      setRecruitNotice("")
      notify("點兵場 徵兵")
      return
    }
    if (message.startsWith("MOCK_徵兵:")) {
      closeModals()
      setRecruitUnit(message.slice("MOCK_徵兵:".length))
      setRecruitNotice("")
      return
    }
    if (message === "MOCK_馬廐") {
      closeModals()
      setStableOpen(true)
      notify("馬廄 · 騎兵馴養")
      return
    }
    if (message === "MOCK_工坊") {
      closeModals()
      setForgeTab("forge")
      setForgeOpen(true)
      notify("工坊 · 鍛造與墨守鍛造")
      return
    }
    // WP-15：其餘未開放入口（池塘／亭院／寶塔…）一律有回應。
    notify(underDevOf(message))
  }

  function applySettlement(result: { roster: RosterState; internal: InternalState }) {
    rosterRef.current = result.roster
    internalRef.current = result.internal
    setRoster(result.roster)
    saveRoster(result.roster)
    setInternal(result.internal)
    save(result.internal)
  }

  function launchCityEvent(force = false): { ok: boolean; title?: string; reason?: string } {
    if (!isPavilionBuiltForCityEvents(internalRef.current.levels)) {
      return { ok: false, reason: "須先建成亭院（Lv.1）後方可觸發主城隨機事件" }
    }
    const nowMs = Date.now()
    const seasonNow = currentSeason(nowMs)
    const eligible = getEligibleCityEvents({
      levels: internalRef.current.levels,
      season: seasonNow,
      progression: liveProgression(),
    })
    if (eligible.length === 0) {
      return { ok: false, reason: "目前無符合建築與季節條件之奇遇" }
    }
    const eventState = normalizeCityEventState(rosterRef.current.cityEventState)
    const picked = pickCityEvent(eligible, eventState.recentIds)
    if (!picked) {
      return { ok: false, reason: "目前無可用奇遇" }
    }
    if (force && !eventShowingRef.current) closeModals()
    const nextEventState = {
      lastTriggeredAt: nowMs,
      recentIds: eventState.recentIds,
      activeBuffs: pruneExpiredCityEventBuffs(eventState.activeBuffs, nowMs),
    }
    const nextRoster = { ...rosterRef.current, cityEventState: nextEventState }
    const nextInternal = { ...internalRef.current, cityEventState: nextEventState }
    applySettlement({ roster: nextRoster, internal: nextInternal })
    markSaved()
    const presentation = resolveCityEventPresentation(picked.vfxCue)
    // WP-79：已有事件面板佔用畫面時先排隊，別兩個彈窗疊在一起。
    enqueueHeldEvent({
      kind: "city",
      event: picked,
      season: seasonNow,
      phase: presentation.playVfx ? "vfx" : "modal",
    })
    playSfx("ui_click")
    return { ok: true, title: picked.title }
  }

  function handleCityEventChoice(choiceIndex: 0 | 1, origin?: HTMLElement | null) {
    if (!cityEventFlow) return
    const nowMs = Date.now()
    const result = applyCityEventChoice(
      { internal: internalRef.current, roster: rosterRef.current, nowMs },
      cityEventFlow.event,
      choiceIndex,
    )
    if (!result.ok) {
      playSfx("ui_denied")
      notify(result.summaryText)
      return
    }
    applySettlement({ roster: result.roster, internal: result.internal })
    markSaved()
    if (result.prestigeDelta > 0) addPrestige(result.prestigeDelta)
    playSfx("quest_complete")
    const from = centerOfNode(origin) ?? centerOf('[data-ui-id="city_event_modal"]') ?? undefined
    for (const [key, amount] of Object.entries(result.resourceGains)) {
      if (!amount || amount <= 0) continue
      if (key === "coin" || key === "food" || key === "wood" || key === "iron" || key === "stone" || key === "jade") {
        emitJuice({ kind: key, amount, from })
      }
    }
    setCityEventFlow(null)
    notify(result.summaryText)
  }

  /** WP-39C：扣玉（不足即回 false，不扣任何資源）。 */
  const spendJade = (amount: number): boolean => {
    const current = internalRef.current
    if (current.resources.jade < amount) return false
    const next: InternalState = { ...current, resources: { ...current.resources, jade: current.resources.jade - amount } }
    internalRef.current = next
    setInternal(next)
    save(next)
    markSaved()
    return true
  }

  /** WP-39C ①：玉石速成——營造槽按剩餘秒計價（每 10 分鐘 2 玉，未滿亦計 2 玉），即時完工。 */
  const jadeRushSlot = (slotId: string, seconds: number) => {
    const cost = jadeRushCost(seconds)
    if (cost <= 0) return
    if (!spendJade(cost)) {
      notify(`玉不足：速成需 ${cost} 玉（現 ${Math.floor(internalRef.current.resources.jade)}）`)
      return
    }
    const current = internalRef.current
    const nowMs = Date.now()
    const slots = current.slots.map((slot) =>
      slot.id === slotId && slot.status !== "done"
        ? { ...slot, remaining: 0, elapsed: slot.seconds, endsAt: nowMs, status: "done" as const }
        : slot,
    )
    const next: InternalState = { ...current, slots }
    internalRef.current = next
    setInternal(next)
    save(next)
    playSfx("city_build")
    notify(`玉石速成：營造即時完工（-${cost} 玉）`)
  }

  /** WP-39C ①：玉石速成——徵兵批次按剩餘秒計價，先檢兵種上限再扣玉移隊，溢額按比例退費。 */
  const jadeRushRecruit = (jobId: string, seconds: number) => {
    const cost = jadeRushCost(seconds)
    if (cost <= 0) return
    const job = listRecruitQueue().find((item) => item.id === jobId)
    if (!job) return
    const curInternal = internalRef.current
    const curRoster = rosterRef.current
    const cap = troopCapOf(
      GENERAL_CONFIG,
      job.unit,
      facilityLevel(curInternal.levels, "barrack"),
      curInternal.resources.pop,
    )
    const have = Math.floor(curRoster.troops[job.unit] ?? 0)
    const room = Number.isFinite(cap) ? Math.max(0, Math.floor(cap) - have) : job.men
    if (room <= 0) {
      notify(`兵種上限已滿：${job.unit} 暫不可速成（未扣玉）`)
      return
    }
    if (!spendJade(cost)) {
      notify(`玉不足：速成需 ${cost} 玉（現 ${Math.floor(internalRef.current.resources.jade)}）`)
      return
    }
    const taken = cancelRecruitJob(jobId)
    if (!taken) return
    const add = Math.min(taken.men, room)
    const overflow = Math.max(0, taken.men - add)
    const bonus = taken.unit === "blade" ? readPendingBladeBonus(taken.id) : 0
    if (bonus > 0) {
      try { localStorage.setItem(MONARCH_BLADE_BONUS_KEY, "1") } catch { /* 忽略 */ }
    }
    const nextRoster: RosterState = { ...curRoster, troops: { ...curRoster.troops, [taken.unit]: have + add + bonus } }
    let nextInternal = internalRef.current
    if (overflow > 0 && taken.men > 0) {
      const ratio = overflow / taken.men
      for (const key of ["coin", "food", "iron", "wood", "stone", "jade"] as const) {
        const refundVal = Math.round((taken.cost?.[key] ?? 0) * ratio)
        if (refundVal > 0) nextInternal = addClampedResource(nextInternal, key, refundVal)
      }
      internalRef.current = nextInternal
      setInternal(nextInternal)
      save(nextInternal)
    }
    rosterRef.current = nextRoster
    setRoster(nextRoster)
    saveRoster(nextRoster)
    markSaved()
    playSfx("city_recruit")
    notify(`玉石速成徵兵：${taken.unit} +${add}${bonus > 0 ? ` +${bonus}（墨翟加成）` : ""}${overflow > 0 ? `（兵種上限，溢額 ${overflow} 已按比例退費）` : ""}（-${cost} 玉）`)
  }

  /** WP-39C ③：100 玉永久增開第 2 條建造佇列。 */
  const unlockBuildQueue = () => {
    const current = internalRef.current
    if (Math.max(1, current.buildQueueCap ?? 1) >= BUILD_QUEUE_MAX) {
      notify("工部已開通 2 條營造佇列")
      return
    }
    if (current.resources.jade < BUILD_QUEUE_JADE_COST) {
      notify(`玉不足：增開佇列需 ${BUILD_QUEUE_JADE_COST} 玉（現 ${Math.floor(current.resources.jade)}）`)
      return
    }
    const next: InternalState = {
      ...current,
      buildQueueCap: BUILD_QUEUE_MAX,
      resources: { ...current.resources, jade: current.resources.jade - BUILD_QUEUE_JADE_COST },
    }
    setInternal(next)
    save(next)
    markSaved()
    playSfx("city_build")
    notify(`工部增開第 2 條營造佇列（永久，-${BUILD_QUEUE_JADE_COST} 玉）`)
  }

  /** WP-39C ④：寶庫珍寶兌換——扣玉後即時生效。 */
  const buyTreasure = (goodId: string) => {
    const gate = featureUnlockInfo("treasury_premium", progression)
    if (!gate.unlocked) {
      notify(`🔒 未解鎖：${gate.reason}`)
      return
    }
    const good = treasureGoodOf(goodId)
    if (!good) return
    if (!spendJade(good.jade)) {
      notify(`玉不足：「${good.name}」需 ${good.jade} 玉（現 ${Math.floor(internalRef.current.resources.jade)}）`)
      return
    }
    if (good.id === "spirit_pill") {
      // 回神丹：清空精神力記錄＝全員回滿（spiritOf 缺項視為滿值）。
      const next: RosterState = { ...rosterRef.current, spirit: {} }
      rosterRef.current = next
      setRoster(next)
      saveRoster(next)
      markSaved()
    } else if (good.id === "forge_favor") {
      const next: RosterState = { ...rosterRef.current, forgeFavor: (rosterRef.current.forgeFavor ?? 0) + 1 }
      rosterRef.current = next
      setRoster(next)
      saveRoster(next)
      markSaved()
    } else {
      const next = grantItems(rosterRef.current, good.id, 1)
      rosterRef.current = next
      setRoster(next)
      saveRoster(next)
      markSaved()
    }
    playSfx("city_coin")
    notify(`珍寶兌換：${good.name}（-${good.jade} 玉）`)
  }

  /** WP-35A-C：隊列旁急築令——對首個營造工程施用一枚。 */
  function rushFirstJob() {
    const have = itemCount(rosterRef.current, "item_rush_order")
    if (have <= 0) {
      notify("寶庫無急築令：關卡首通、古塔首通可得")
      return
    }
    consumeTreasuryItem("item_rush_order", 1)
  }

  /** WP-36A：寶庫使用道具——資源箱入庫（按倉容封頂）、經驗書發經驗、急築令扣減營造建造工時並同步 endsAt。 */
  function consumeTreasuryItem(id: string, count: number) {
    const def = consumableOf(id)
    if (!def) return
    const curInternal = internalRef.current
    if (def.rushSeconds) {
      const busy = curInternal.slots.filter((slot) => slot.status === "building")
      if (busy.length === 0) {
        notify("營造隊列暫無工程，急築令無處施用")
        return
      }
      const taken = takeItems(rosterRef.current, id, count)
      if (taken.taken <= 0) {
        notify("寶庫已無急築令")
        return
      }
      const rush = def.rushSeconds
      const nowMs = Date.now()
      let left = taken.taken * rush
      const slots = curInternal.slots.map((slot) => {
        if (left <= 0 || slot.status !== "building") return slot
        const used = Math.min(left, slot.remaining)
        left -= used
        const nextRemaining = Math.max(0, slot.remaining - used)
        const nextEndsAt =
          typeof slot.endsAt === "number"
            ? Math.max(nowMs, slot.endsAt - used * 1000)
            : nowMs + nextRemaining * 1000
        return {
          ...slot,
          remaining: nextRemaining,
          elapsed: slot.elapsed + used,
          endsAt: nextEndsAt,
          status: nextRemaining <= 0 ? ("done" as const) : slot.status,
        }
      })
      applySettlement({ roster: taken.state, internal: { ...curInternal, slots } })
      markSaved()
      playSfx("city_build")
      notify(`急築令 ×${taken.taken}：建造工時扣減 ${Math.round((taken.taken * rush) / 60)} 分鐘`)
      return
    }
    if (def.grant) {
      const grant = def.grant
      const rowDef = INTERNAL_CONFIG.resources.find((row) => row.key === grant.resource)
      const cap = resourceCapFor(curInternal, INTERNAL_CONFIG, grant.resource)
      const before = curInternal.resources[grant.resource] ?? 0
      if (Number.isFinite(cap) && before >= cap) {
        notify(`${rowDef?.name ?? grant.resource}倉容已滿，暫不可開啟 ${def.name}`)
        return
      }
      const taken = takeItems(rosterRef.current, id, count)
      if (taken.taken <= 0) {
        notify("寶庫已無此物")
        return
      }
      const after = Number.isFinite(cap)
        ? Math.min(cap, before + grant.amount * taken.taken)
        : before + grant.amount * taken.taken
      applySettlement({
        roster: taken.state,
        internal: { ...curInternal, resources: { ...curInternal.resources, [grant.resource]: after } },
      })
      markSaved()
      playSfx("city_build")
      notify(`開啟 ${def.name} ×${taken.taken}：${rowDef?.name ?? grant.resource} +${Math.max(0, Math.round(after - before))}`)
      return
    }
    if (def.exp) {
      const row = rosterRef.current
      const target = row.activeId ?? row.generals[0]?.id ?? null
      if (!target) {
        notify("麾下尚無武將，經驗書暫無可授")
        return
      }
      const taken = takeItems(row, id, count)
      if (taken.taken <= 0) {
        notify("寶庫已無經驗書")
        return
      }
      const gained = gainExp(taken.state, target, def.exp * taken.taken, GENERAL_CONFIG)
      applySettlement({ roster: gained.state, internal: curInternal })
      markSaved()
      playSfx("city_build")
      const name = row.generals.find((item) => item.id === target)?.id ?? target
      notify(`經驗書 ×${taken.taken}：${name} 經驗 +${def.exp * taken.taken}${gained.levels > 0 ? ` · 升 ${gained.levels} 級` : ""}`)
      return
    }
    notify(`${def.name} 須於對應場景使用`)
  }

  const devOn = consoleRequested(window.location.search)

  function tradeMarket(from: MarketKey, to: MarketKey, amount: number) {
    const gate = facilityUnlockInfo("market", progression)
    if (!gate.unlocked) {
      notify(`🔒 未解鎖：${gate.reason}`)
      return
    }
    if (from === to) {
      notify("同一種資源不可互兌")
      return
    }
    const curInternal = internalRef.current
    const level = facilityLevel(curInternal.levels, "market")
    const quotes = rotateQuotes(marketTick(Date.now()), marketNonceState)
    // WP-83：與面板同一條成對匯率，避免 UI 顯示 1.70 而實際按 2.00 結算。
    const rate = pairRate(from, to, quotes, level, effectSeason, activeEventBuffs.marketRateMult)
    const receive = tradeReceive(amount, rate)
    const stock = Math.floor(curInternal.resources[from] ?? 0)
    if (amount < 10 || receive <= 0) {
      notify("兌換量太低，最少 10 單位")
      return
    }
    if (stock < amount) {
      notify("付出資源不足")
      return
    }
    const toCap = resourceCapFor(curInternal, INTERNAL_CONFIG, to)
    const toBefore = Number(curInternal.resources[to] ?? 0)
    if (Number.isFinite(toCap) && toBefore >= toCap) {
      notify("目標資源倉容已滿，請先消耗後再兌換")
      return
    }
    const toAfter = Number.isFinite(toCap) ? Math.min(toCap, toBefore + receive) : toBefore + receive
    const actualGain = Math.max(0, Math.round(toAfter - toBefore))
    const resources = { ...curInternal.resources, [from]: stock - amount, [to]: toAfter }
    applySettlement({ roster: rosterRef.current, internal: { ...curInternal, resources } })
    markSaved()
    addPrestige(tradePrestige(amount))
    playSfx("city_coin")
    notify(`市集兌換 ${amount} → ${actualGain}${actualGain < receive ? "（倉容封頂）" : ""}（${rate.toFixed(2)}:1）`)
  }

  function doFish() {
    const gate = facilityUnlockInfo("pond", progression)
    if (!gate.unlocked) {
      notify(`🔒 未解鎖：${gate.reason}`)
      return
    }
    const level = facilityLevel(internal.levels, "pond")
    const result = fishPond(internal, roster, GENERAL_CONFIG, level)
    if (!result.ok) {
      notify(result.text)
      return
    }
    applySettlement({ roster: result.roster, internal: result.internal })
    setLastFish(result.text)
    playSfx("city_coin")
    notify(result.text)
  }

  function doRollPavilion(force = false) {
    const gate = facilityUnlockInfo("pavilion", progression)
    if (!gate.unlocked) {
      notify(`🔒 未解鎖：${gate.reason}`)
      return
    }
    if (!isPavilionBuiltForCityEvents(internalRef.current.levels)) {
      notify("須先建成亭院（Lv.1）後方可迎名士入席")
      return
    }
    if (force) forcePavilion()
    const result = rollPavilion()
    notify(result.text)
  }

  function doChoosePavilion(optionId: string) {
    const gate = facilityUnlockInfo("pavilion", progression)
    if (!gate.unlocked) {
      notify(`🔒 未解鎖：${gate.reason}`)
      return
    }
    if (!isPavilionBuiltForCityEvents(internalRef.current.levels)) {
      notify("須先建成亭院（Lv.1）後方可進行名士雅集")
      return
    }
    const result = choosePavilion(optionId, internal, roster, GENERAL_CONFIG)
    if (!result.ok) {
      notify(result.text)
      return
    }
    applySettlement({ roster: result.roster, internal: result.internal })
    setLastPavilion(result.text)
    playSfx("ui_click")
    notify(result.text)
  }

  function doFightTower(floor: number) {
    const gate = facilityUnlockInfo("shrine", progression)
    if (!gate.unlocked) {
      notify(`🔒 未解鎖：${gate.reason}`)
      return
    }
    const towerLevel = facilityLevel(internal.levels, "shrine")
    const bestBefore = towerBest()
    const result = fightTower(floor, internal, roster, GENERAL_CONFIG, towerLevel)
    if (!result.ok) {
      notify(result.text)
      return
    }
    // WP-35A-C：古塔新層首通發一枚急築令（同一層重複登塔不再發）。
    const firstClear = result.win && towerBest() > bestBefore
    const nextRoster = firstClear ? grantItems(result.roster, "item_rush_order", 1) : result.roster
    applySettlement({ roster: nextRoster, internal: result.internal })
    setLastTower(result.text)
    if (result.win) playSfx("quest_complete")
    else playSfx("ui_denied")
    notify(firstClear ? `${result.text}　·　首通賞急築令 ×1` : result.text)
  }

  function sendChat() {
    const text = drafts[chatTab].trim()
    if (!text) return
    setChats((current) => ({ ...current, [chatTab]: [...current[chatTab], text].slice(-12) }))
    setDrafts((current) => ({ ...current, [chatTab]: "" }))
    notify(`MOCK_發送${MOCK_CHAT_TABS.find((item) => item.id === chatTab)?.label ?? ""}`)
  }

  // 版面：寬 ≥ 900 用橫向版（左欄 276＋底欄 70）；窄屏地圖鋪滿、左欄收抽屜、底欄兩排。
  const { compact, scale, leftW, barH, mapW, mapH, drawerScale } = cityFrame(vw, vh)
  // 任何彈窗開住時，入口掣一律讓位（唔好浮在彈窗上面擋住左上角）。
  const anyModalOpen =
    drillOpen || tavernOpen || mapOpen || panel || barrackOpen || marketOpen || treasuryOpen || techOpen || stableOpen || forgeOpen || rosterOpen || skillOpen || equipOpen || starterIntroOpen || startOpen || prologue !== null || scenicKind !== null || recruitUnit !== null || upgradeKind !== null || stageId !== null || siegeOpen || siegeRun !== null || cityEventFlow !== null || northGateAlertOpen || altarOpen || infirmaryOpen
  // WP-88：玩家揀中（面板開緊）嘅建築 id——主城該棟保持微高亮，關閉面板即熄。
  const selectedZoneId: string | null =
    upgradeKind ??
    (barrackOpen
      ? "barrack"
      : drillOpen
        ? "drill"
        : marketOpen
          ? "market"
          : altarOpen
            ? "altar"
            : infirmaryOpen
              ? "infirmary"
              : techOpen
              ? "academy"
              : tavernOpen
                ? "tavern"
                : stableOpen
                  ? "stable"
                  : forgeOpen
                    ? "workshop"
                    : scenicKind)
  //  wp65 引導讓位：有任何營造工程施工中，女俠對話框暫時收起，待工程完成才彈回，
  //  避免對話框壓住升級彈窗下方的成本列與「確認升級」按鈕。
  const buildInProgress = internal.slots.some((slot) => slot.kind !== "" && slot.remaining > 0)
  /**
   * HUD 內層永遠用 1280 座標再靠 transform:scale 放大。
   * 之前 vh>950 揀 1920 檔（本身已 ×1.5），落入 276×720 的縮放框就變 2.25 倍，
   * 左欄武將卡被截、底欄待建格擠疊——這就係 Kerry 見到嘅「底圖拉大後 HUD 偏差」。
   */
  // WP-47：v3 底圖左右各留 800px 的「同場景延伸段」（4096×1440），核心 2496×1440 置中。
  // 世界層仍然用原本的 contain 框（17 個熱區座標不動），只係把延伸段鋪在下面，
  // 令超寬屏的左右帶係真風景，而唔係模糊色塊。
  const profile = profileOf(1280)
  const v3frame = v3CoverFrame(0.4, { ...profile, screenW: mapW, screenH: mapH, safe: { x: 0, y: 0, w: mapW, h: mapH } })
  // WP-74：`?split=1` 走 v1（原底圖裁切）、`?split=2` 走 v2（AI 重繪）分層渲染，兩者都是試玩通道。
  const splitParam = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("split") : null
  const splitMode: "v1" | "v2" | null = splitParam === "1" ? "v1" : splitParam === "2" ? "v2" : null
  const wideArt = asset(
    splitMode === "v2" ? SPLIT_V2_BASE.pano : splitMode === "v1" ? SPLIT_BASE.pano : WIDE_WORLD.src,
  )
  const worldK = v3frame.w / V3_ART.w

  const v3WideFrame = {
    x: v3frame.x - WIDE_WORLD.margin * worldK,
    y: v3frame.y - WIDE_WORLD.padTop * worldK,
    w: WIDE_WORLD.w * worldK,
    h: WIDE_WORLD.h * worldK,
  }
  const upgradeBuilding = upgradeKind
    ? upgradeKind === INFIRMARY.id
      ? infirmaryBuildingDef(infirmaryLevelOf(internal))
      : INTERNAL_CONFIG.buildings.find((item) => item.kind === upgradeKind)
    : undefined
  const infirmaryLv = infirmaryLevelOf(internal)
  const infirmaryUpgradeReason = internal.slots.some((slot) => slot.kind === INFIRMARY.id)
    ? "醫館已在營造"
    : infirmaryLv >= INFIRMARY.maxLevel
      ? "醫館已達最高等級"
      : null
  // WP-57B：神壇可由 Lv.1 逐級升至 Lv.5；造價按等級查表。
  const altarLevel = altarLevelOf(internal)
  const altarNext = altarUpgradeSpec(Math.min(ALTAR_MAX_LEVEL, altarLevel + 1))
  // 資源判斷同 enqueue 實扣同源（含公輸般木材 -3%）。
  const altarCost = { ...(altarNext.cost as Record<string, number>) }
  if (altarCost.wood) altarCost.wood = applyWoodCost(altarCost.wood)
  const altarReason = internal.slots.some((slot) => slot.kind === "altar")
    ? "起神壇已在營造"
    : altarLevel >= ALTAR_MAX_LEVEL
      ? "神壇已達最高等級"
      : !canPay(internal, altarCost)
        ? "資源不足"
        : null

  // WP-63A：主城「營造令」佇列牌——建造與徵募合流兩三行，完工由事件推送即時亮暗金。
  const queueDoneVersion = useSyncExternalStore(subscribeQueueCard, queueCardVersion, () => 0)
  const queueRows = useMemo(
    () =>
      queueCardRows({
        internal,
        jobs: recruitJobs,
        config: GENERAL_CONFIG,
        now,
        limit: compact ? 2 : 3,
      }),
    // queueDoneVersion 只作重算觸發器：完工牌本身住在 queueCard 的事件表內。
    [internal, recruitJobs, now, compact, queueDoneVersion],
  )

  /** 點佇列牌：建造直開升級卷宗（神壇開專屬祭殿面板），徵募直開徵兵營（未建 Lv.0 先導營建），免玩家自己再翻。 */
  function openQueueRow(row: QueueCardRow): void {
    if (row.kind === "build") {
      if (row.target === ALTAR.id) {
        if (!altarUnlocked(liveProgression(), internalRef.current.levels.gov ?? 1)) {
          notify(altarLockNotice(liveProgression(), internalRef.current.levels.gov ?? 1))
          playSfx("ui_denied")
          return
        }
        closeModals()
        setAltarOpen(true)
        return
      }
      openUpgrade(row.target)
      return
    }
    if (facilityDenied("barrack")) return
    if (isFacilityUnbuilt(internalRef.current.levels, "barrack")) {
      openUpgrade("barrack")
      return
    }
    closeModals()
    setBarrackOpen(true)
    notify("徵兵營 · 徵募佇列")
  }

  const inBattle = stageId !== null || siegeRun !== null

  // 引導聚焦時鎖定互動：聚光燈外一律攔下點擊，免得玩家亂點打斷引導或誤開其他面板。
  // 放行：當前步驟目標熱區、開局選角面板、引導卡、升級／徵兵／點兵校場／音量／開發台等面板內操作。
  const lastBlockedAtRef = useRef(0)
  useEffect(() => {
    if (!tutorialActive || inBattle || prologue !== null) return
    // WP-66：面板開着（升級／徵兵／點兵校場）時，世界層熱區一個都不放行——連本步目標那棟也鎖，
    // 玩家只能先完成面板內這一步，避免亂點別處把流程帶歪。
    const zones = anyModalOpen ? [] : tutorialTargets.map((id) => `[data-zone-id="${id}"]`)
    const ALLOW_PREFIX = [
      "game_start_",
      "lord_intro_",
      "mocheng_prologue",
      "starter_general_",
      "upgrade",
      "recruit",
      "drill",
      "audio",
      "ring_sound",
      "dev",
      "tutorial_",
      "epilogue_",
      "modi_",
      "works_",
      "queue_live",
      "bottom_chat",
      "chat_",
      "gov_claim_salary",
      "house_collect_tax",
      "test_unlock_all_toggle",
      "city_left_toggle",
      "city_left_drawer",
      "city_left_close",
    ]

    const allowed = (element: HTMLElement) => {
      if (zones.some((selector) => element.closest(selector))) return true
      const node = element.closest("[data-ui-id]") as HTMLElement | null
      const id = node?.dataset.uiId ?? ""
      return id !== "" && ALLOW_PREFIX.some((prefix) => id.startsWith(prefix))
    }
    const block = (event: Event) => {
      const element = event.target as HTMLElement | null
      if (!element || allowed(element)) return
      event.stopPropagation()
      const now = Date.now()
      if (now - lastBlockedAtRef.current > 3000) {
        lastBlockedAtRef.current = now
        notify(anyModalOpen ? "先按住面板上的掣，別處先別動" : "先跟著青禾：點她指的那棟")
      }
    }
    window.addEventListener("click", block, true)
    window.addEventListener("pointerdown", block, true)
    return () => {
      window.removeEventListener("click", block, true)
      window.removeEventListener("pointerdown", block, true)
    }
  }, [tutorialActive, tutorialTargets, anyModalOpen, inBattle, prologue])

  // 戰敗整軍指引：結算頁按下「回城整軍」時寫入 pending，回城由青禾接住。
  // 只引路一次（關卡即記 seen），勝／撤退不觸發。
  const [defeatGuideOpen, setDefeatGuideOpen] = useState(false)

  // 亭院建成門檻：未達 Lv.1 時禁止任何主城隨機事件觸發、排隊或顯示橫幅／彈窗。
  const pavilionReadyForEvents = isPavilionBuiltForCityEvents(internal.levels)

  // 已在畫面上的事件（任一存在即佔用畫面）。
  const eventShowing = offline !== null || cityEventFlow !== null || northGateAlertOpen || defeatGuideOpen
  useEffect(() => {
    eventShowingRef.current = eventShowing
  }, [eventShowing])
  useEffect(() => {
    if (pavilionReadyForEvents) return
    if (cityEventFlow !== null) setCityEventFlow(null)
    setHeldEvents((prev) => (prev.some((item) => item.kind === "city") ? prev.filter((item) => item.kind !== "city") : prev))
  }, [pavilionReadyForEvents, cityEventFlow])
  useEffect(() => {
    if (eventShowing || heldEvents.length === 0) return
    const [next, ...rest] = heldEvents
    if (!next) return
    setHeldEvents(rest)
    if (next.kind === "city") {
      if (!isPavilionBuiltForCityEvents(internalRef.current.levels)) return
      setCityEventFlow({ event: next.event, season: next.season, phase: next.phase })
    }
    else if (next.kind === "northgate") setNorthGateAlertOpen(true)
    else setDefeatGuideOpen(true)
    // 每一輪只放一個；下一個由 effect 再觸發。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventShowing, heldEvents])

  // 青禾對話卡是否正顯示：卡在講話時，世界層不再「只亮當前目標」，
  // 因為卡與背景高亮同時搶視線會令玩家不知看哪裡；改為背景全亮，只留點擊鎖定與卡上的「前往目標」。
  // WP-85：十步引導。第 1–7、9 步是「營造」步（7＝徵兵營、9＝點兵校場），第 8 步徵兵、第 10 步編隊。
  // 拆步理由：玩家要在第 7 步先把營建完，第 8 步才見徵兵介面，不會一開步就被叫去徵兵。
  const tutorialBuildStep = tutorialStep <= 7 || tutorialStep === 9
  const tutorialBarShown =
    tutorialActive && tutorialDef !== null && !inBattle && !buildInProgress && !tutorialAcked && (!anyModalOpen || barrackOpen || drillOpen)

  // WP-66：玩家沒按「明白」就自己點開了本步面板，視為已讀（不逼他補按一次按鈕），
  // 否則面板關掉後卡又彈回同一段話，像「講完又講」。
  useEffect(() => {
    if (!tutorialActive || tutorialAcked) return
    const panelOpenForStep =
      (upgradeKind !== null && tutorialBuildStep) ||
      (barrackOpen && tutorialStep === 8) ||
      (drillOpen && tutorialStep === 10)
    if (panelOpenForStep) ackTutorialStep()
  }, [tutorialActive, tutorialAcked, upgradeKind, barrackOpen, drillOpen, tutorialStep, tutorialBuildStep])
  useEffect(() => {
    if (startOpen || inBattle || anyModalOpen || defeatGuideOpen) return
    try {
      if (window.localStorage.getItem("mogong.defeatGuide.v1") !== "pending") return
    } catch {
      return
    }
    // 先標 shown，避免關掉別的面板又重彈。
    try {
      window.localStorage.setItem("mogong.defeatGuide.v1", "shown")
    } catch { /* 忽略 */ }
    enqueueHeldEvent({ kind: "defeatGuide" })
  }, [startOpen, inBattle, anyModalOpen, defeatGuideOpen])

  const closeDefeatGuide = () => {
    setDefeatGuideOpen(false)
    try {
      window.localStorage.setItem("mogong.defeatGuide.v1", "seen")
    } catch { /* 忽略 */ }
  }


  // 新手引導 P1：第 7 步徵兵、第 8 步編隊達標後，女俠改為指著「關閉」，
  // 玩家收起面板才推進——把「看完結果、按關閉回城」也教一遍。
  const tutorialRecruited = tutorialStep === 8 && Object.values(roster.troops ?? {}).some((count) => (count ?? 0) > 0)
  // WP-78：刀兵已下單、仍在倒數——此時滑桿與確認鍵已被進度條取代，金框要改跟倒數條。
  const bladeRecruiting = tutorialStep === 8 && recruitJobView.some((job) => job.unit === "blade" && job.seconds > 0)
  const tutorialAssigned = tutorialStep === 10 && roster.formation.some((slot) => slot.generalId && slot.unit === "blade" && slot.count > 0)
  const tutorialCloseAsk = (tutorialRecruited && barrackOpen) || (tutorialAssigned && drillOpen)
  // WP-81：徵兵營／點兵校場可能早已 Lv.1（舊存檔或玩家先建過），引導不能再叫他「營建空地」，
  // 否則玩家照字面去開卷宗，只會見到 Lv.2 升級價，付不起就卡死。
  const barrackBuilt = facilityLevel(internal.levels, "barrack") >= 1
  const drillBuilt = facilityLevel(internal.levels, "drill") >= 1

  // Focus 聚光燈金框：無面板框建築；面板內框操作掣（升級確認／徵兵拉條+確認／點兵校場拉條+補兵／關閉）。
  const tutorialFocus =
    !tutorialActive || !tutorialDef || startOpen || inBattle
      ? null
      : barrackOpen && tutorialStep === 8
        ? tutorialRecruited
          ? { selector: '[data-ui-id="recruit_close"]', hint: "按「關閉」回城" }
          : bladeRecruiting
            ? { selector: ['[data-ui-id="recruit-progress-blade"]', '[data-ui-id="recruit-timer-blade"]'], hint: "等倒數完，刀兵自動入營" }
            : {
                selector: ['[data-ui-id="recruit-slider-blade"]', '[data-ui-id="recruit-confirm-blade"]'],
                hint: "移至滿額",
                hints: ["移至滿額", "確認徵召"],
              }
        : drillOpen && tutorialStep === 10
          ? tutorialAssigned
            ? { selector: '[data-ui-id="drill_close"]', hint: "按「關閉」回城" }
            : {
                selector: ['[data-ui-id="drill_slider_blade"]', '[data-ui-id="drill_assign_blade"]'],
                hint: "移至滿額",
                hints: ["移至滿額", "編入陣中"],
              }
          : upgradeKind !== null && tutorialBuildStep
            ? { selector: '[data-ui-id="upgrade_confirm"]', hint: "確認營造" }
            // WP-70：有營造工程施工中就不再用聚光燈催點建築——此刻點下去只有升級面板，
            // 同一棟亦不能再入隊；等工程完成、卡彈回再接下一步，玩家視線才不會被亂帶。
            : !anyModalOpen && !tutorialBarShown && !buildInProgress
              ? {
                  targetId: tutorialDef.targets[0] ?? null,
                  hint:
                    tutorialStep === 8 && barrackBuilt
                      ? "點此開徵兵介面"
                      : tutorialStep === 10 && drillBuilt
                        ? "點此開點兵介面"
                        : "點此營建",
                }
              : null

  // 面板內完成後，女俠台詞改為叫他按「關閉」，而不是停留在原本的操作說明；
  // 其餘步驟一律直接沿用 TUTORIAL_STEPS 定稿文案。
  const tutorialDialogue = tutorialCloseAsk
    ? tutorialRecruited
      ? "兵已入冊。面板還開著——按右上「關閉」回到城中，這一步才算做完。"
      : "編隊已成。按面板右上「關閉」回到城中，我還有一句話要說。"
    : tutorialDef?.dialogue ?? ""

  // 回城偵測：戰鬥結束返回主城時標記一次奇遇檢核。
  useEffect(() => {
    if (prevInBattleRef.current && !inBattle) {
      pendingCityEventEntryRef.current = true
    }
    prevInBattleRef.current = inBattle
  }, [inBattle])

  // 僅在進城／回城時檢查亭院建成門檻與 120 分鐘奇遇冷卻；亭院未建成、新局首屏與新手引導期間絕不誤彈。
  useEffect(() => {
    if (!offlineSettled || !pendingCityEventEntryRef.current) return
    if (inBattle || offline || startOpen) return
    pendingCityEventEntryRef.current = false
    const nowMs = Date.now()
    if (!canTriggerCityEvent({
      state: rosterRef.current.cityEventState,
      levels: internalRef.current.levels,
      nowMs,
      anyModalOpen,
      tutorialActive,
      inBattle,
      isFreshStart: boot.fresh,
    })) return
    launchCityEvent(false)
  }, [offlineSettled, boot.fresh, startOpen, offline, inBattle, anyModalOpen, tutorialActive, pavilionReadyForEvents])

  return (
    <div style={{ width: "100vw", height: "100vh", position: "relative", overflow: "hidden", background: STYLE.border, color: STYLE.text }}>
      {compact || inBattle ? null : (
      <div data-ui-id="city_left_panel" style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: leftW, overflow: "hidden" }}>
          <div style={{ position: "absolute", left: 0, top: 0, width: 276, height: 720, transform: `scale(${scale})`, transformOrigin: "0 0" }}>
            <LeftPanel
              profile={profile}
              log={log}
              onAction={leftAction}
              resources={resourceView}
              prestige={prestige}
              morale={Math.round(internal.morale)}
              taxLabel={rate.label}
              general={generalView}
              troops={troopView}
              generals={leftGenerals}
              activeId={roster.activeId}
              monarch={monarch}
              progression={progression}
            />
          </div>
        </div>
      )}
      {compact && !inBattle ? (
        <>
          {leftOpen && !drillOpen && !tavernOpen && !mapOpen && !panel && !barrackOpen && !marketOpen && !treasuryOpen && !techOpen && !stableOpen && !forgeOpen && !rosterOpen && !skillOpen && !equipOpen && !startOpen && scenicKind === null && recruitUnit === null && upgradeKind === null && stageId === null && !siegeOpen && siegeRun === null && cityEventFlow === null && !northGateAlertOpen ? (
            <button
              type="button"
              aria-label="收起內政"
              onClick={() => setLeftOpen(false)}
              style={{ position: "absolute", inset: 0, zIndex: 28, background: "transparent", border: 0, padding: 0 }}
            />
          ) : null}
          {leftOpen ? (
            <div
              data-ui-id="city_left_drawer"
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                width: 276 * drawerScale,
                height: 720 * drawerScale,
                zIndex: 30,
                overflow: "hidden",
                boxShadow: `4px 0 10px ${STYLE.border}`,
              }}
            >
              <button
                type="button"
                data-ui-id="city_left_close"
                onClick={() => setLeftOpen(false)}
                style={{
                  position: "absolute",
                  right: 4,
                  top: 4,
                  zIndex: 1,
                  background: STYLE.border,
                  color: STYLE.gold,
                  border: `1px solid ${STYLE.gold}`,
                  fontFamily: STYLE.fontTitle,
                  fontSize: 12,
                  lineHeight: 1,
                  padding: "6px 9px",
                  cursor: "pointer",
                }}
              >
                收起
              </button>
              <div style={{ position: "absolute", left: 0, top: 0, width: 276, height: 720, transform: `scale(${drawerScale})`, transformOrigin: "0 0" }}>
                <LeftPanel
                  profile={profile}
                  log={log}
                  onAction={leftAction}
                  resources={resourceView}
                  prestige={prestige}
                  morale={Math.round(internal.morale)}
                  taxLabel={rate.label}
                  general={generalView}
                  troops={troopView}
                  generals={leftGenerals}
                  activeId={roster.activeId}
                  monarch={monarch}
                  progression={progression}
                />
              </div>
            </div>
          ) : null}
          {!leftOpen && !anyModalOpen ? (
            <button
              type="button"
              data-ui-id="city_left_toggle"
              onClick={() => setLeftOpen(true)}
              style={{
                position: "absolute",
                left: 8,
                top: 8,
                zIndex: 60,
                background: STYLE.panel,
                color: STYLE.gold,
                border: `2px solid ${STYLE.gold}`,
                boxShadow: `inset 0 0 0 2px ${STYLE.border}`,
                fontFamily: STYLE.fontTitle,
                fontSize: 14,
                lineHeight: 1,
                padding: "10px 14px",
                cursor: "pointer",
              }}
            >
              內政
            </button>
          ) : null}
        </>
      ) : null}
      <div
        style={{
          position: "absolute",
          left: leftW,
          top: 0,
          width: mapW,
          height: mapH,
          overflow: "hidden",
          // 底圖改 contain：上下帶用底圖邊緣同色漸變（頂＝天空 223,241,250；底＝土 125,120,90）。
          background: "linear-gradient(180deg, rgb(223,241,250) 0%, rgb(201,216,206) 34%, rgb(142,138,110) 68%, rgb(125,120,90) 100%)",
        }}
      >
          {skin === "v3" ? (
            <>
            {/* 超寬屏左右帶：bleed 改用同一張延伸底圖（pano）鋪滿容器，只做柔化，
                不再用 v11 核心圖＋brightness 0.78（那會令左右帶比核心暗一截，接縫現硬邊）。 */}
            <div
              aria-hidden
              data-ui-id="v3_world_bleed"
              style={{
                position: "absolute",
                inset: 0,
                backgroundImage: `url(${wideArt})`,
                backgroundSize: "cover",
                backgroundPosition: "center",
                transform: "scale(1.06)",
                filter: "blur(20px) brightness(1) saturate(1)",
                pointerEvents: "none",
              }}
            />
            {/* WP-47：超寬屏左右帶改成真風景延伸段（核心區與世界層完全重合）。 */}
            <img
              aria-hidden
              data-ui-id="v3_world_wide"
              src={wideArt}
              alt=""
              style={{
                position: "absolute",
                left: v3frame.x - WIDE_WORLD.margin * worldK,
                top: v3frame.y - WIDE_WORLD.padTop * worldK,
                width: WIDE_WORLD.w * worldK,
                height: WIDE_WORLD.h * worldK,
                maxWidth: "none",
                pointerEvents: "none",
                userSelect: "none",
              }}
            />
            <V3WorldLayer
              frame={v3frame}
              internal={internal}
              onAction={leftAction}
              scale={scale}
              focusId={focusId}
              selectedId={selectedZoneId}
              progression={progression}
              onLockedNotice={(text) => notify(text)}
              // 卡在時由世界層金框（tutorial_zone_*）指目標；卡退後改由聚光燈 targetId 指，
              // 此時世界層金框收起，免得兩層框疊在同一棟；面板開時一律不畫世界層框。
              // WP-70：施工中連世界層「★ 指引」金框一併收起，否則聚光燈退了，框還在催玩家點。
              tutorialTargets={anyModalOpen || buildInProgress || (tutorialFocus !== null && "targetId" in tutorialFocus) ? [] : tutorialTargets}
              revealedIds={tutorialBarShown ? null : tutorialRevealed}
              wide={{ frame: v3WideFrame, margin: WIDE_WORLD.margin, padTop: WIDE_WORLD.padTop, w: WIDE_WORLD.w, h: WIDE_WORLD.h }}
              split={splitMode}
              altar={{
                visible: altarUnlocked(progression, internal.levels.gov ?? 1),
                built: weatherEffectsActive(internal),
                level: altarLevelOf(internal),
              }}
              onAltarClick={() => {
                if (!altarUnlocked(progression, internal.levels.gov ?? 1)) {
                  notify(altarLockNotice(progression, internal.levels.gov ?? 1))
                  playSfx("ui_denied")
                  return
                }
                closeModals()
                setAltarOpen(true)
              }}
              infirmary={{
                // WP-63B：未達解鎖門檻前，主城底圖完全不顯示醫館名牌與熱區（與其他未解鎖建築一致）。
                visible: infirmaryUnlocked(progression, facilityLevel(internal.levels, "barrack")),
                unlocked: infirmaryUnlocked(progression, facilityLevel(internal.levels, "barrack")),
                level: infirmaryLv,
                wounded: infirmaryWoundedTotal(internal),
              }}
              onInfirmaryClick={() => {
                const barrackLv = facilityLevel(internal.levels, "barrack")
                if (!infirmaryUnlocked(progression, barrackLv)) {
                  notify(infirmaryLockNotice(barrackLv))
                  playSfx("ui_denied")
                  return
                }
                if (infirmaryLv <= 0) {
                  openUpgrade(INFIRMARY.id)
                  return
                }
                closeModals()
                setInfirmaryOpen(true)
              }}
            />
            <CityAtmosphereCanvas
              frame={v3frame}
              bounds={{ w: mapW, h: mapH }}
              season={activeSeason}
              weather={weatherEffectsActive(internal)}
            />
            {tutorialFocus ? <TutorialSpotlight {...tutorialFocus} /> : null}
            {/* WP-71：第 9 步「出城」只有對話卡，前八步那種金框在此斷了鏈——北門熱區補一圈聚光燈；
                卡在與「已按出征、未通關」小條兩種形態都指同一個出口，玩家不必自己找北門。 */}
            {!tutorialActive &&
            tutorial?.completed &&
            !yecunCleared &&
            !inBattle &&
            !startOpen &&
            !anyModalOpen &&
            (outboundOpen || outboundArmed) ? (
              <TutorialSpotlight targetId="gate_n" hint="按此城門出征" />
            ) : null}
            {buildingGuide && !startOpen && !inBattle && !anyModalOpen && !tutorialBarShown ? (
              <TutorialSpotlight targetId={buildingGuide.id} hint="新解鎖建築" />
            ) : null}
            {activeGuide && !startOpen && !inBattle && !anyModalOpen && !tutorialBarShown ? (
              <TutorialGuideCard
                guide={activeGuide}
                remainingCount={Math.max(0, guideQueue.length - 1)}
                useSanguoSkin={isSanguoHudActive(uiSkin)}
                onClose={dismissActiveGuide}
              />
            ) : null}
            <TutorialUnlockBurst trigger={burstKey} />
            <TutorialCompleteSeal trigger={sealKey} />
            {tutorialBarShown ? (
              <MoDiTutorialBar
                step={tutorialStep}
                title={tutorialDef.title}
                goal={tutorialDef.goal}
                hint={tutorialDef.hint}
                rewardText={tutorialRewardText(tutorialDef.reward)}
                progressText={tutorialProgressText(tutorialStep)}
                scale={scale}
                compact={vw <= 480}
                ctaLabel="明白"
                onGo={ackTutorialStep}
                dialogue={tutorialDialogue}
              />
            ) : null}
            {!tutorialActive && outboundOpen && !offline && !defeatGuideOpen && tutorial?.completed && !yecunCleared && !inBattle && !startOpen && !anyModalOpen ? (
              <MoDiTutorialBar
                final
                step={10}
                title="出城"
                goal="出征野村"
                hint=""
                rewardText=""
                progressText={TUTORIAL_NEXT_GOAL}
                scale={scale}
                compact={vw <= 480}
                dataUiId="modi_outbound_bar"
                ctaLabel="出征野村"
                dialogue={"十步引導已畢，八處基業皆立。只是還有一件事沒交代——野村的糧道上，有一支散兵在搶糧。\n跟我走一趟。打完這第一仗，我才好把老師留下的圖卷交給你。"}
                onGo={() => {
                  localStorage.setItem(OUTBOUND_KEY, "armed")
                  setOutboundOpen(false)
                  setOutboundArmed(true)
                  setMapOpen(true)
                }}
              />
            ) : null}
            {!tutorialActive && epilogueOpen && tutorial?.completed && yecunCleared && !inBattle && !startOpen && !anyModalOpen ? (
              <MoDiTutorialBar
                final
                step={10}
                title="終章・城已立"
                goal="開啟墨門宗卷"
                hint=""
                rewardText=""
                progressText=""
                scale={scale}
                compact={vw <= 480}
                dataUiId="modi_epilogue_bar"
                ctaLabel="開啟墨門宗卷"
                dialogue={"野村打完了。第一仗贏得不漂亮，但夠了——今晚城裡的人，能睡得著。\n老師的圖，我收好了。往後的路，主公自己走；這一卷，該由你來翻。"}
                onGo={() => {
                  localStorage.setItem(EPILOGUE_KEY, "seen")
                  localStorage.removeItem("mogong.sect.v1")
                  setEpilogueOpen(false)
                  setSectOpen(true)
                  setSealKey((key) => key + 1)
                }}
              />
            ) : null}
            {defeatGuideOpen && !inBattle && !startOpen && !anyModalOpen && !tutorialActive ? (
              <MoDiTutorialBar
                final
                step={10}
                title="惜敗・整軍"
                goal="升資源、開兵種"
                hint=""
                rewardText=""
                footerNote="整軍一事，主公自決"
                progressText={`農田 Lv.${facilityLevel(internal.levels, "farm")} · 徵兵營 Lv.${facilityLevel(internal.levels, "barrack")}`}
                scale={scale}
                compact={vw <= 480}
                dataUiId="modi_defeat_bar"
                dialogue={"輸得不冤——糧只夠養兩輪兵，兵種又只有刀兵一種。\n先把農田升一級，木場、礦山跟著補；再把徵兵營往上推：Lv.2 出盾兵，Lv.3 出弓兵。\n下次再來，對面就不是這個打法了。"}
                actions={[
                  { id: "defeat_guide_farm", label: "先升農田", onClick: () => { closeDefeatGuide(); setUpgradeKind("farm") } },
                  { id: "defeat_guide_barrack", label: "升徵兵營", onClick: () => { closeDefeatGuide(); setUpgradeKind("barrack") } },
                  { id: "defeat_guide_close", label: "知道了", muted: true, onClick: closeDefeatGuide },
                ]}
                onGo={closeDefeatGuide}
              />
            ) : null}
          {!inBattle && !sectOpen && !anyModalOpen && !tutorialActive ? (
            <button
              type="button"
              data-ui-id="sect_dock"
              className={isSanguoHudActive(uiSkin) ? "sg-sect-dock" : undefined}
              onClick={() => {
                setSectOpen(true)
                localStorage.removeItem("mogong.sect.v1")
              }}
              title="重新顯示墨門卷宗"
              style={{
                position: "absolute",
                left: 10,
                top: 96,
                zIndex: 46,
                width: 118,
                height: 34,
                background: STYLE.panel,
                color: STYLE.gold,
                border: `2px solid ${STYLE.border}`,
                boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                fontFamily: STYLE.fontTitle,
                fontSize: Math.max(10, Math.round(11 * scale)),
                letterSpacing: 2,
                cursor: "pointer",
              }}
            >
              <span>墨門卷宗</span>
              {isSanguoHudActive(uiSkin) ? <span className="sg-mini-chop" aria-hidden="true">卷</span> : null}
            </button>
          ) : null}
          {!inBattle && sectOpen && !anyModalOpen ? (
            <SectPanel
              ctx={{
                govLevel: facilityLevel(internal.levels, "gov"),
                levels: Object.fromEntries(FACILITIES.map((fac) => [fac.id, facilityLevel(internal.levels, fac.id)])),
                clearedStages: roster.clearedStages ?? [],
                troops: Object.values(roster.troops).reduce((sum, n) => sum + n, 0),
                generals: roster.generals.length,
                techTotal: Object.values(roster.tech ?? {}).reduce((sum, n) => sum + n, 0),
                forgeMax: Math.max(0, ...Object.values(roster.forge ?? {})),
              }}
              claimed={roster.claimedQuests ?? []}
              onClaim={claimQuest}
              onGo={goZone}
              onClose={() => {
                sectDismissedRef.current = true
                setSectOpen(false)
                localStorage.setItem("mogong.sect.v1", "closed")
              }}
            />
          ) : null}
            </>
          ) : (
            <div style={{ position: "absolute", inset: 0, background: STYLE.grass, display: "grid", placeItems: "center", color: STYLE.textMuted }}>
              灰盒預覽已切走；?skin=v3 為主城寫實版
            </div>
          )}
          {!inBattle ? (
            <>
              {!anyModalOpen || altarOpen ? (
                <div
                  data-ui-id="city_hud_deck"
                  style={{
                    position: "absolute",
                    left: Math.round((compact ? 82 : 10) * scale),
                    top: Math.round((compact ? 40 : 8) * scale),
                    zIndex: 42,
                    display: "flex",
                    // 窄屏空間不足，節氣牌與佇列牌改直向堆疊，避免橫向撐出視口。
                    flexDirection: compact ? "column" : "row",
                    flexWrap: compact ? "nowrap" : "wrap",
                    alignItems: "flex-start",
                    gap: Math.round((compact ? 4 : 6) * scale),
                    maxWidth: compact ? Math.round(Math.min(330, vw - 24)) : 780,
                  }}
                >
                  <SeasonBadge
                    season={activeSeason}
                    nowMs={now + (Number(internal.altarSeasonShift) || 0) * SEASON_DURATION_MS}
                    scale={scale}
                    compact={compact}
                    overridden={Boolean(overrideSeason) || (Number(internal.altarSeasonShift) || 0) > 0}
                    altarBuilt={weatherEffectsActive(internal)}
                    anchored={false}
                  />
                  <HudQueueCard rows={queueRows} scale={scale} onOpen={openQueueRow} compact={compact} />
                </div>
              ) : null}
              {/* 北門城防：主城右上獨立入口（取消玩家隨時演練入口，改為城防駐守狀態／真實警戒）。 */}
              {(() => {
                const defense = northGateDefenseOf(roster)
                const alertTier = getNorthGateAlertTier(defense.garrisonGeneralId, defense.garrisonTroops)
                const pending = defense.pendingAlert
                const gateOpen = facilityUnlockInfo("gate_n", progression).unlocked
                // WP-53B：北門駐防入口要等北門塔升到 Lv.2 才出現（告急／巡城事件照樣彈）。
                const gateLv = facilityLevel(internal.levels, "gate_n")
                const alert = pending !== null
                const entryLabel = pending?.kind === "siege"
                  ? "北門告急"
                  : pending?.kind === "patrol"
                    ? "巡城攔截"
                    : "北門駐防"
                const subLabel = pending
                  ? "待處置"
                  : !gateOpen
                    ? "未啟"
                    : alertTier.label
                // WP-59C：北門塔 Lv.1 只作城牆，連告急紅框都不得出現。
                if (!gateOpen || gateLv < NORTHGATE_ALERT_GATE_LEVEL) return null
                return (
                  <button
                    type="button"
                    data-ui-id="northgate_siege_entry"
                    className={alert ? "mg-beacon-alert" : undefined}
                    title={
                      pending
                        ? `${entryLabel}：點擊立即處置`
                        : gateOpen
                          ? `北門城防警戒「${alertTier.label}」· 點擊管理駐防`
                          : "北門塔尚未解鎖"
                    }
                    onClick={() => {
                      playSfx("ui_click")
                      if (pending) {
                        if (!eventShowingRef.current) closeModals()
                        setPatrolResolution(null)
                        enqueueHeldEvent({ kind: "northgate" })
                        return
                      }
                      if (facilityDenied("gate_n")) return
                      closeModals()
                      setGateTab("garrison")
                      setMapOpen(true)
                    }}
                    style={{
                      position: "absolute",
                      right: Math.round(188 * scale),
                      top: Math.round(8 * scale),
                      zIndex: 45,
                      minWidth: Math.round(108 * scale),
                      minHeight: Math.round(30 * scale),
                      padding: "2px 8px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 6,
                      background: STYLE.panel,
                      color: alert ? STYLE.cinnabar : STYLE.gold,
                      border: `2px solid ${alert ? STYLE.cinnabar : STYLE.border}`,
                      boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                      fontFamily: STYLE.fontTitle,
                      fontSize: Math.max(10, Math.round(12 * scale)),
                      letterSpacing: 1,
                      cursor: "pointer",
                    }}
                  >
                    <span>{entryLabel}</span>
                    <span style={{ color: alert ? STYLE.gold : STYLE.textMuted, fontSize: 10 }}>{subLabel}</span>
                    {alert ? (
                      <span data-ui-id="northgate_siege_dot" style={{ width: 8, height: 8, background: STYLE.cinnabar, boxShadow: `0 0 0 1px ${STYLE.border}` }} />
                    ) : null}
                  </button>
                )
              })()}
              <CornerButtons
            scale={scale}
            outside={mapOpen}
            stageTitle={currentStageLabel(progression)}
            testUnlockAll={testUnlockAll}
            onToggleTestUnlock={() => {
              const next = toggleTestUnlockAll()
              notify(next ? "🔓 測試全開：已開啟（設施／兵種／武將位全解鎖，不覆寫引導存檔）" : "測試全開：已關閉（恢復四階段真實判定）")
            }}
            onToggleExit={() => {
              if (!mapOpen && expeditionDenied()) return
              setMapOpen((current) => !current)
              notify(mapOpen ? "回城" : "出征選關")
            }}
            onExplore={() => {
              // HOTFIX-FORMATION-EXPEDITION：「探險」唔再只彈「開發中」——
              // 未編隊直接送玩家去點兵校場（有原因），已編隊直接開出征選關。
              if (expeditionDenied()) return
              const blocker = formationBlocker(roster, GENERAL_CONFIG)
              if (blocker) {
                if (facilityDenied("drill")) return
                setMapOpen(false)
                if (isFacilityUnbuilt(internalRef.current.levels, "drill")) {
                  openUpgrade("drill")
                  notify(`探險要先營建點兵校場：${blocker}`)
                  return
                }
                setDrillOpen(true)
                notify(`探險要先編隊：${blocker}`)
                return
              }
              setMapOpen(true)
              notify("出征選關：揀關卡即刻入 12×8 棋盤")
            }}
            onIntel={() => notify(underDevText("情報"))}
            muted={audio.muted}
            bgm={audio.bgm}
            sfx={audio.sfx}
            onBgmVolume={(value) => setBgmVolume(value)}
            onSfxVolume={(value) => setSfxVolume(value)}
            onToggleMute={() => {
              const next = !audio.muted
              setAudioMuted(next)
              if (!next) playSfx("ui_click")
              notify(next ? "已靜音" : "音效已開")
            }}
          />
            </>
          ) : null}
          {siegeOpen ? (
            <CityModal label="northgate_siege" onClose={closeSiegeModal}>
              {(() => {
                const wave = currentSiegeWave()
                if (!wave) {
                  const unlocked = siegeUnlocked(roster.clearedStages ?? [])
                  return (
                    <div data-ui-id="northgate_siege_modal" style={{ width: 520, maxWidth: "100%", background: STYLE.panel, padding: 16, boxSizing: "border-box", color: STYLE.textMuted, fontFamily: STYLE.fontTitle }}>
                      {unlocked ? "五波已盡，北門暫安。" : "北門烽火未啟：通關兩場戰役後，秦軍將叩北門。"}
                      <div style={{ marginTop: 10 }}>
                        <button
                          type="button"
                          data-ui-id="siege_close"
                          onClick={closeSiegeModal}
                          style={{
                            minHeight: Math.round(34 * scale),
                            padding: "4px 18px",
                            background: STYLE.panelRaise,
                            color: STYLE.gold,
                            border: 0,
                            boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                            fontFamily: STYLE.fontTitle,
                            fontSize: Math.round(13 * scale),
                            letterSpacing: 2,
                            cursor: "pointer",
                          }}
                        >
                          關 閉
                        </button>
                      </div>
                    </div>
                  )
                }
                const plan = buildSiegePlan()
                if (!plan) return null
                return (
                  <NorthGateSiegeModal
                    scale={scale}
                    wave={wave}
                    tier={siegeDifficultyTier(wave.wave)}
                    plan={plan}
                    clearedWaves={siegeOf().clearedWaves}
                    countdownMs={siegeCountdown(siegeOf().lastAt, now)}
                    wallLevel={plan.wallLevel}
                    wallReduce={siegeWallReduce}
                    season={effectSeason}
                    power={defendPower(
                      Object.values(roster.troops).reduce((sum, n) => sum + n, 0),
                      facilityLevel(internal.levels, "gate_n"),
                      siegeWallReduce,
                    )}
                    lineup={lineupIds(roster, prestige, progression, tavernLv).map((id, index) => {
                      const row = id ? roster.generals.find((item) => item.id === id) ?? null : null
                      if (!row) return null
                      const troops = roster.formation
                        .filter((cell) => cell?.generalId === row.id)
                        .reduce((sum, cell) => sum + Math.floor((cell?.count as number) ?? 0), 0)
                      return { slot: index, id: row.id, name: row.name, troops, archetype: row.archetype }
                    })}
                    lineupTroops={lineupIds(roster, prestige, progression, tavernLv).reduce((sum, id) => {
                      const row = id ? roster.generals.find((item) => item.id === id) ?? null : null
                      if (!row) return sum
                      return (
                        sum +
                        roster.formation
                          .filter((cell) => cell?.generalId === row.id)
                          .reduce((cellSum, cell) => cellSum + Math.floor((cell?.count as number) ?? 0), 0)
                      )
                    }, 0)}
                    onDeploy={() => {
                      closeSiegeModal()
                      if (facilityDenied("drill")) return
                      if (isFacilityUnbuilt(internalRef.current.levels, "drill")) {
                        openUpgrade("drill")
                        return
                      }
                      setDrillOpen(true)
                    }}
                    onFight={doDefendInPerson}
                    onAuto={doAutoDefend}
                    onPostpone={closeSiegeModal}
                  />
                )
              })()}
            </CityModal>
          ) : null}
          {mapOpen ? (() => {
            const unlockedUnits = progression
              ? GENERAL_CONFIG.troops
                  .map((row) => row.id)
                  .filter((unit) => unitUnlockInfo(unit, progression).unlocked)
              : undefined
            const handleStagePick = (id: string) => {
              // 金標由 outboundArmed 推導：野村未通關就一直亮，輸了回城再打仍認得路。
              setMapOpen(false)
              setStageSweep(false)
              setStageNonce((value) => value + 1)
              setStageId(id)
            }
            const handleStageSweep = (id: string) => {
              setMapOpen(false)
              setStageSweep(true)
              setStageNonce((value) => value + 1)
              setStageId(id)
              notify("一鍵掃蕩：大軍出城，戰報即回")
            }
            const handleStageGoDrill = () => {
              if (facilityDenied("drill")) return
              setMapOpen(false)
              setDrillOpen(true)
              notify("前往點兵校場：揀武將 → 揀兵種 → 按「一鍵自動編隊」")
            }
            // WP-63A：全軍補滿——只由徵兵營現有庫存按出征陣容缺口撥兵，嚴格對齊點兵校場統率上限與兵力守恆。
            const stageDrillLevel = facilityLevel(internal.levels, "drill")
            const handleFillAll = () => {
              const result = refillLineup(
                rosterRef.current,
                GENERAL_CONFIG,
                lineupOrdersOf(rosterRef.current),
                liveProgression(),
                facilityLevel(internalRef.current.levels, "drill"),
              )
              if (result.added > 0) {
                rosterRef.current = result.state
                setRoster(result.state)
                saveRoster(result.state)
                markSaved()
                playSfx("city_recruit")
                notify(
                  result.deficits.length > 0
                    ? `已盡補 ${result.added} 兵：${deficitsText(result.deficits)}`
                    : `全軍補滿：由徵兵營撥補 ${result.added} 兵`,
                )
              } else if (result.deficits.length > 0) {
                playSfx("ui_denied")
                notify(`徵兵營庫存不足：${deficitsText(result.deficits)}`)
              }
              return { added: result.added, deficits: result.deficits }
            }
            // WP-63A：缺口時的「前往徵兵」入口（嚴守未建 Lv.0 先導營建）。
            const handleGoRecruit = () => {
              if (facilityDenied("barrack")) return
              if (isFacilityUnbuilt(internalRef.current.levels, "barrack")) {
                openUpgrade("barrack")
                return
              }
              closeModals()
              setBarrackOpen(true)
              notify("徵兵營 · 補兵徵募")
            }
            const expeditionReady = slotsToDeploy(roster.formation, STAGE_FILE.attacker.positions.length).length > 0
            const expeditionFormation = formationSummary(roster, GENERAL_CONFIG)
            const expeditionBlocker = formationBlocker(roster, GENERAL_CONFIG)
            const handleAssignGarrison = (generalId: string) => {
              const res = assignGarrisonGeneral(
                rosterRef.current,
                generalId,
                prestige,
                liveProgression(),
                facilityLevel(internalRef.current.levels, "tavern"),
              )
              if (!res.ok) {
                playSfx("ui_denied")
                notify(
                  res.reason === "world-march"
                    ? "該將正奉命遠征山河卷，請先鳴金召回"
                    : res.reason === "in-expedition"
                      ? "該將已佔用左下出征格，嚴禁重疊兼駐"
                      : res.reason === "in-training"
                        ? "修煉中之武將不可派駐北門"
                        : "指派駐防武將失敗",
                )
                return
              }
              setRoster(res.state)
              saveRoster(res.state)
              markSaved()
              playSfx("ui_click")
              const gName = res.state.generals.find((g) => g.id === generalId)?.name ?? "武將"
              notify(
                (res.returned ?? 0) > 0
                  ? `已調離【${gName}】出戰位並指派駐守北門（殘兵 ${res.returned} 無損退回徵兵營）`
                  : `已指派【${gName}】駐守北門`,
              )
            }
            const handleWithdrawGarrison = () => {
              const res = withdrawGarrisonGeneral(rosterRef.current, false)
              if (!res.ok) return
              setRoster(res.state)
              saveRoster(res.state)
              markSaved()
              playSfx("ui_click")
              notify("已撤回北門駐防武將（轉為閒置）")
            }
            const handleReturnGarrisonToLineup = () => {
              const snapshot = rosterRef.current
              const garrisonId = northGateDefenseOf(snapshot).garrisonGeneralId
              const gName = snapshot.generals.find((g) => g.id === garrisonId)?.name ?? "武將"
              const res = returnGarrisonGeneralToLineup(
                snapshot,
                prestige,
                liveProgression(),
                facilityLevel(internalRef.current.levels, "tavern"),
              )
              if (!res.ok) {
                playSfx("ui_denied")
                notify(
                  res.reason === "lineup-full"
                    ? "出戰格已滿：請先於麾下名冊撤下其他出戰武將"
                    : res.reason === "world-march"
                      ? "該將正奉命遠征山河卷，請先鳴金召回"
                      : res.reason === "in-training"
                        ? "修煉中之武將不可調回出戰"
                        : "調回出戰失敗",
                )
                return
              }
              setRoster(res.state)
              saveRoster(res.state)
              markSaved()
              playSfx("ui_click")
              notify(`已將【${gName}】調回出戰位`)
            }
            const handleSetGarrisonTroop = (unit: string, targetCount: number) => {
              const res = setGarrisonTroopCount(rosterRef.current, unit, targetCount)
              if (!res.ok) {
                playSfx("ui_denied")
                notify(res.reason === "not-enough-troops" ? "徵兵營可用庫存不足" : "調整駐軍失敗")
                return
              }
              if (res.delta === 0) return
              setRoster(res.state)
              saveRoster(res.state)
              markSaved()
            }
            const handleFillAllGarrisonTroops = (unlockedIds: readonly string[]) => {
              const res = fillAllUnlockedGarrisonTroops(rosterRef.current, unlockedIds)
              if (res.added <= 0) return
              setRoster(res.state)
              saveRoster(res.state)
              markSaved()
              playSfx("city_recruit")
              notify(`已一鍵滿配 ${res.added.toLocaleString()} 名已解鎖兵力至北門駐防`)
            }
            const handleRecallAllGarrisonTroops = () => {
              const res = recallAllGarrisonTroops(rosterRef.current)
              if (res.returned <= 0) return
              setRoster(res.state)
              saveRoster(res.state)
              markSaved()
              playSfx("city_recruit")
              notify(`已全數撤回 ${res.returned.toLocaleString()} 名駐軍回徵兵營`)
            }
            const handleOpenRosterFromGate = () => {
              closeModals()
              setRosterOpen(true)
            }
            const handleOpenTavernFromGate = () => {
              if (facilityDenied("tavern")) return
              if (isFacilityUnbuilt(internalRef.current.levels, "tavern")) {
                openUpgrade("tavern")
                return
              }
              closeModals()
              setTavernOpen(true)
            }
            const subPanel =
              gateTab === "garrison" ? (
                uiSkin.parchmentUpgradeUi ? (
                  <SanguoNorthGateGarrisonPanel
                    roster={roster}
                    config={GENERAL_CONFIG}
                    prestige={prestige}
                    progression={progression}
                    tavernLevel={facilityLevel(internal.levels, "tavern")}
                    levels={internal.levels}
                    wallLevel={facilityLevel(internal.levels, "gate_n")}
                    season={effectSeason}
                    eventDefenseBonus={activeEventBuffs.siegeDefenseBonus}
                    nowMs={now}
                    onAssignGeneral={handleAssignGarrison}
                    onWithdrawGeneral={handleWithdrawGarrison}
                    onReturnGeneralToLineup={handleReturnGarrisonToLineup}
                    onSetTroop={handleSetGarrisonTroop}
                    onFillAllTroops={handleFillAllGarrisonTroops}
                    onRecallAllTroops={handleRecallAllGarrisonTroops}
                    onGoMoshouForge={openMoshouForge}
                    onOpenRoster={handleOpenRosterFromGate}
                    onOpenTavern={handleOpenTavernFromGate}
                  />
                ) : (
                  <NorthGateGarrisonPanel
                    roster={roster}
                    config={GENERAL_CONFIG}
                    prestige={prestige}
                    progression={progression}
                    tavernLevel={facilityLevel(internal.levels, "tavern")}
                    wallLevel={facilityLevel(internal.levels, "gate_n")}
                    season={effectSeason}
                    eventDefenseBonus={activeEventBuffs.siegeDefenseBonus}
                    nowMs={now}
                    onAssignGeneral={handleAssignGarrison}
                    onWithdrawGeneral={handleWithdrawGarrison}
                    onReturnGeneralToLineup={handleReturnGarrisonToLineup}
                    onAdjustTroop={(unit, delta) => {
                      const res = adjustGarrisonTroop(rosterRef.current, unit, delta)
                      if (!res.ok) {
                        playSfx("ui_denied")
                        notify(res.reason === "not-enough-troops" ? "徵兵營可用庫存不足" : "調整駐軍失敗")
                        return
                      }
                      setRoster(res.state)
                      saveRoster(res.state)
                      markSaved()
                      playSfx("city_recruit")
                      notify(res.delta > 0 ? `已調撥 ${res.delta} 兵至北門駐防` : `已無損撤回 ${Math.abs(res.delta)} 兵回徵兵營`)
                    }}
                    onRecallAllTroops={handleRecallAllGarrisonTroops}
                    onGoMoshouForge={openMoshouForge}
                    onOpenRoster={handleOpenRosterFromGate}
                    onOpenTavern={handleOpenTavernFromGate}
                  />
                )
              ) : gateTab === "world" ? (
                <WorldMapPanel
                  world={world}
                  claims={roster.claims ?? {}}
                  govLevel={facilityLevel(internal.levels, "gov")}
                  supplyFactor={aggregateTech(roster.tech).marchFactor * (1 - stableAura(facilityLevel(internal.levels, "stable")).marchCut)}
                  now={now}
                  onClaim={doClaim}
                  onCollect={doCollect}
                  onAbandon={doAbandon}
                  onClose={() => setMapOpen(false)}
                />
              ) : (
                <div data-ui-id="wall_defence_panel" style={{ color: STYLE.text, fontFamily: STYLE.fontTitle }}>
                  {(() => {
                    const level = facilityLevel(internal.levels, "gate_n")
                    const next = level + 1
                    const cap = capFor("gate_n", facilityLevel(internal.levels, "gov"))
                    const wallBuilding = INTERNAL_CONFIG.buildings.find((item) => item.kind === "gate_n")
                    const blocked = level >= cap ? `已達目前上限 Lv.${cap}（需升官府）` : ""
                    return (
                      <>
                        <div style={{ display: "flex", gap: 18, flexWrap: "wrap", fontFamily: STYLE.fontValue, fontSize: Math.round(13 * scale), padding: "6px 4px" }}>
                          <span>北門城牆 Lv.{level} → Lv.{next}</span>
                          <span>耐久 {wallDurability(level).toLocaleString()} → {wallDurability(next).toLocaleString()}</span>
                          <span>守城減傷 {(wallReduction(level) * 100).toFixed(1)}% → {(wallReduction(next) * 100).toFixed(1)}%</span>
                        </div>
                        <p style={{ margin: "4px 0 10px", color: STYLE.textMuted, fontSize: Math.round(12 * scale) }}>
                          耐久公式 1,000×Lv^1.45；減傷每級 +2.5%（Lv.20 封頂 50%）。升級走同一條營造隊列，完成後自動生效。
                        </p>
                        <button
                          type="button"
                          data-ui-id="wall_upgrade_button"
                          disabled={Boolean(blocked) || !wallBuilding}
                          onClick={() => {
                            if (blocked || !wallBuilding) return
                            setMapOpen(false)
                            openUpgrade("gate_n")
                          }}
                          style={{
                            width: "100%",
                            minHeight: Math.round(36 * scale),
                            background: blocked ? STYLE.queued : STYLE.gold,
                            backgroundImage: `url(${blocked ? HUD.btnDisabled : HUD.btnPrimary})`,
                            backgroundSize: "100% 100%",
                            color: blocked ? STYLE.textMuted : STYLE.border,
                            border: 0,
                            fontFamily: STYLE.fontTitle,
                            fontSize: Math.round(14 * scale),
                            cursor: blocked ? "not-allowed" : "pointer",
                          }}
                        >
                          {blocked || "前往升級（查看費用與建造工時）"}
                        </button>
                      </>
                    )
                  })()}
                </div>
              )
            if (gateTab === "world" && worldScrollEnabled) {
              return (
                <WorldScrollMap
                  worldState={worldScrollState}
                  reports={worldReports}
                  roster={roster}
                  config={GENERAL_CONFIG}
                  marchFactor={worldMarchFactor}
                  prestige={prestige}
                  progression={progression}
                  now={now}
                  onDispatch={doWorldDispatch}
                  onRecall={doWorldRecall}
                  onCollectTribute={doWorldCollectTribute}
                  onClaimReport={doWorldClaimReport}
                  onClaimAllReports={doWorldClaimAllReports}
                  onDevInstantComplete={doWorldDevInstantComplete}
                  onClose={() => {
                    setGateTab("expedition")
                    setMapOpen(false)
                  }}
                />
              )
            }
            const gateFacilityInfo = facilityUnlockInfo("gate_n", progression)
            const gateLevel = facilityLevel(internal.levels, "gate_n")
            const gateWallBuilding = INTERNAL_CONFIG.buildings.find((item) => item.kind === "gate_n")
            const gateBadges = gateNavBadges({
              internal,
              roster,
              progression,
              gateFacilityUnlocked: gateFacilityInfo.unlocked,
              gateLevel,
              wallBuilding: gateWallBuilding,
              testUnlockAll,
            })
            const visibleGateTabs = [
              { id: "expedition" as const, label: "出征選關" },
              { id: "garrison" as const, label: "城防駐守" },
              { id: "wall" as const, label: "城牆升級" },
              { id: "world" as const, label: "天下圖" },
            ].filter((tab) => {
              if (tab.id === "expedition" || testUnlockAll || devOn) return true
              if (tab.id === "garrison" || tab.id === "wall") return facilityUnlockInfo("gate_n", progression).unlocked
              if (tab.id === "world") return stageNow >= 2 || facilityLevel(internal.levels, "gov") >= 3 || (roster.clearedStages?.length ?? 0) >= 1
              return true
            })
            const hasActiveVisibleTab = visibleGateTabs.some((tab) => tab.id === gateTab)
            return (
              <CityModal label="expedition" frame={{ left: leftW, bottom: barH }} hideModalClose={uiSkin.parchmentUpgradeUi} onClose={() => setMapOpen(false)}>
                {uiSkin.parchmentUpgradeUi ? (
                  <div
                    data-ui-id="gate_modal"
                    data-skin="sanguo-ink"
                    className="sg-gate-modal"
                    style={{
                      ...gateNavCssVars(scale),
                      width: scale >= 1 ? "min(1160px, 94vw)" : Math.round(940 * Math.min(scale, 1)),
                      maxWidth: "100%",
                      boxSizing: "border-box",
                    }}
                  >
                    <header className="sg-gate-banner">
                      <div
                        className="sg-gate-banner-center-bg"
                        style={HUD.stageBanner ? { backgroundImage: `url(${HUD.stageBanner})` } : undefined}
                        aria-hidden="true"
                      />
                      <div
                        className="sg-gate-banner-cap-left"
                        style={HUD.stageBanner ? { backgroundImage: `url(${HUD.stageBanner})` } : undefined}
                        aria-hidden="true"
                      />
                      <div
                        className="sg-gate-banner-cap-right"
                        style={HUD.stageBanner ? { backgroundImage: `url(${HUD.stageBanner})` } : undefined}
                        aria-hidden="true"
                      />
                      <div className="sg-gate-banner-content">
                        <div className="sg-gate-banner-title-wrap">
                          <div className="sg-gate-banner-seal" aria-hidden="true">
                            <span>北</span>
                            <span>門</span>
                          </div>
                          <h3 className="sg-gate-banner-h1">北門出征</h3>
                        </div>
                        <div
                          className="sg-gate-banner-nav"
                          role="tablist"
                          aria-label="北門功能分頁"
                          data-ui-id="gate_tablist"
                          data-tab-count={visibleGateTabs.length}
                          onKeyDown={(event) => {
                            const focusedIdx = visibleGateTabs.findIndex(
                              (item) => gateTabRefs.current[item.id] === document.activeElement,
                            )
                            const fallbackIdx = Math.max(
                              0,
                              visibleGateTabs.findIndex((item) => item.id === gateTab),
                            )
                            const nextIdx = nextGateTabIndex(
                              focusedIdx >= 0 ? focusedIdx : fallbackIdx,
                              event.key,
                              visibleGateTabs.length,
                            )
                            if (nextIdx === null) return
                            event.preventDefault()
                            const nextTab = visibleGateTabs[nextIdx]
                            if (nextTab) gateTabRefs.current[nextTab.id]?.focus()
                          }}
                        >
                          {visibleGateTabs.map((tab, tabIndex) => {
                            const isActive = gateTab === tab.id
                            const lockReason = gateTabLockReason(tab.id, {
                              gateFacilityUnlocked: gateFacilityInfo.unlocked,
                              gateFacilityReason: gateFacilityInfo.reason,
                              gateLevel,
                              testUnlockAll,
                            })
                            const isLocked = lockReason !== null
                            const hasDot =
                              !isLocked &&
                              ((tab.id === "garrison" && gateBadges.garrison) ||
                                (tab.id === "wall" && gateBadges.wall))
                            const tabClass = [
                              "sg-gate-tab-pill",
                              isActive ? "is-active" : "",
                              isLocked ? "is-locked" : "",
                            ]
                              .filter(Boolean)
                              .join(" ")
                            return (
                              <button
                                key={tab.id}
                                ref={(node) => {
                                  gateTabRefs.current[tab.id] = node
                                }}
                                type="button"
                                role="tab"
                                aria-selected={isActive}
                                aria-disabled={isLocked || undefined}
                                tabIndex={isActive || (!hasActiveVisibleTab && tabIndex === 0) ? 0 : -1}
                                data-ui-id={`gate_tab_${tab.id}`}
                                data-active={isActive ? "true" : "false"}
                                data-locked={isLocked ? "true" : "false"}
                                title={lockReason ?? undefined}
                                className={tabClass}
                                onClick={() => {
                                  // 北門塔城防駐守／強化頁籤嚴格受守衛：未解鎖只提示，不切入。
                                  if (tab.id === "wall" && facilityDenied("gate_n")) return
                                  if (tab.id === "garrison" && facilityDenied("gate_n")) return
                                  if (isLocked && lockReason) {
                                    playSfx("ui_denied")
                                    notify(lockReason)
                                    return
                                  }
                                  setGateTab(tab.id)
                                }}
                              >
                                {isLocked ? (
                                  <svg
                                    className="sg-gate-tab-lock-icon"
                                    viewBox="0 0 12 12"
                                    width="11"
                                    height="11"
                                    aria-hidden="true"
                                  >
                                    <rect
                                      x="2"
                                      y="5.5"
                                      width="8"
                                      height="5.5"
                                      rx="1"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="1.3"
                                    />
                                    <path
                                      d="M4 5.5V3.8a2 2 0 0 1 4 0v1.7"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="1.3"
                                    />
                                  </svg>
                                ) : null}
                                <span className="sg-gate-tab-label">{tab.label}</span>
                                {hasDot ? (
                                  <span
                                    className="sg-gate-tab-dot"
                                    data-ui-id={`gate_tab_dot_${tab.id}`}
                                    aria-hidden="true"
                                  />
                                ) : null}
                              </button>
                            )
                          })}
                        </div>
                        <div className="sg-gate-banner-actions">
                          <button
                            type="button"
                            data-ui-id="expedition_modal_close"
                            aria-label="關閉"
                            title="關閉"
                            className="sg-gate-close-btn"
                            onClick={() => setMapOpen(false)}
                          >
                            <svg
                              className="sg-gate-close-icon"
                              viewBox="0 0 14 14"
                              width="14"
                              height="14"
                              aria-hidden="true"
                            >
                              <path
                                d="M2.5 2.5L11.5 11.5M11.5 2.5L2.5 11.5"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                strokeLinecap="square"
                              />
                            </svg>
                          </button>
                        </div>
                      </div>
                    </header>
                    <div className="sg-gate-body">
                      {gateTab === "expedition" ? (
                        <SanguoStageMap
                          focusStage={firstFightHint ? "s_yecun" : undefined}
                          unlockedUnits={unlockedUnits}
                          file={STAGE_FILE}
                          formation={expeditionFormation}
                          ready={expeditionReady}
                          blocker={expeditionBlocker}
                          roster={roster}
                          config={GENERAL_CONFIG}
                          onPick={handleStagePick}
                          onSweep={handleStageSweep}
                          onGoDrill={handleStageGoDrill}
                          onClose={() => setMapOpen(false)}
                          onFillAll={handleFillAll}
                          onGoRecruit={handleGoRecruit}
                          drillLevel={stageDrillLevel}
                          scale={scale}
                        />
                      ) : gateTab === "garrison" ? (
                        subPanel
                      ) : (
                        <div className="sg-gate-subpanel">{subPanel}</div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div data-ui-id="gate_modal" style={{ width: "100%", maxWidth: 760, maxHeight: "min(64vh, 560px)", overflow: "auto", background: STYLE.panel, padding: 10, boxSizing: "border-box" }}>
                    <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
                      {[
                        { id: "expedition" as const, label: "出征選關（S1–S3）" },
                        { id: "garrison" as const, label: "城防駐守" },
                        { id: "wall" as const, label: "城牆防禦升級" },
                        { id: "world" as const, label: "天下圖（40×40）" },
                      ]
                        .filter((tab) => {
                          if (tab.id === "expedition" || testUnlockAll || devOn) return true
                          if (tab.id === "garrison" || tab.id === "wall") return facilityUnlockInfo("gate_n", progression).unlocked
                          if (tab.id === "world") return stageNow >= 2 || facilityLevel(internal.levels, "gov") >= 3 || (roster.clearedStages?.length ?? 0) >= 1
                          return true
                        })
                        .map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          data-ui-id={`gate_tab_${tab.id}`}
                          onClick={() => {
                            // 北門塔城防駐守／強化頁籤嚴格受守衛：未解鎖只提示，不切入。
                            if (tab.id === "wall" && facilityDenied("gate_n")) return
                            if (tab.id === "garrison" && facilityDenied("gate_n")) return
                            setGateTab(tab.id)
                          }}
                          style={{
                            flex: 1,
                            minHeight: Math.round(30 * scale),
                            background: gateTab === tab.id ? STYLE.gold : STYLE.panelRaise,
                            backgroundImage: `url(${gateTab === tab.id ? HUD.btnPrimary : HUD.btnDisabled})`,
                            backgroundSize: "100% 100%",
                            color: gateTab === tab.id ? STYLE.border : STYLE.textMuted,
                            border: 0,
                            boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                            fontFamily: STYLE.fontTitle,
                            fontSize: Math.round(13 * scale),
                            cursor: "pointer",
                          }}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                    {gateTab === "expedition" ? (
                      <StageMap
                        focusStage={firstFightHint ? "s_yecun" : undefined}
                        unlockedUnits={unlockedUnits}
                        file={STAGE_FILE}
                        formation={expeditionFormation}
                        ready={expeditionReady}
                        blocker={expeditionBlocker}
                        roster={roster}
                        config={GENERAL_CONFIG}
                        onPick={handleStagePick}
                        onSweep={handleStageSweep}
                        onGoDrill={handleStageGoDrill}
                        onClose={() => setMapOpen(false)}
                        onFillAll={handleFillAll}
                        onGoRecruit={handleGoRecruit}
                        drillLevel={stageDrillLevel}
                      />
                    ) : subPanel}
                  </div>
                )}
              </CityModal>
            )
          })() : null}
          {barrackOpen ? (() => {
            const barrackProps = {
              roster,
              levels: internal.levels,
              progression,
              internal,
              barrackLevel: facilityLevel(internal.levels, "barrack"),
              drillLevel: facilityLevel(internal.levels, "drill"),
              season: effectSeason,
              eventRecruitTimeMult: activeEventBuffs.recruitTimeMult,
              notice: recruitNotice,
              tutorialStep7: tutorialActive && tutorialStep === 8,
              focusLock: recruitFocusLock,
              jobs: recruitJobView,
              pending: recruitJobView.length,
              pendingReady: recruitJobView.filter((job) => job.seconds === 0).length,
              onUpgradeBarrack: () => {
                setBarrackOpen(false)
                setUpgradeKind("barrack")
              },
              onCancelJob: (id: string) => setCancelRecruitId(id),
              onCollect: () => {
                const added = collectReadyIntoRoster(false)
                notify(added > 0 ? `一鍵收兵完成 +${added}` : "暫無到期批次")
                if (added > 0) playSfx("city_recruit")
              },
              onRecruit: (unit: string, amount: number) => {
                const barrack = facilityLevel(internal.levels, "barrack")
                const pop = internal.resources.pop
                const result = recruitTroops(roster, internal, GENERAL_CONFIG, INTERNAL_CONFIG, unit, amount, barrack, pop, progression, effectSeason)
                if (!result.ok) {
                  notify(
                    result.reason === "locked"
                      ? `🔒 未解鎖：${result.lockText ?? ""}`
                      : result.reason === "pop-cap" ? "徵兵失敗：已達兵種上限" : "徵兵失敗：資源不足",
                  )
                  return
                }
                const drill = facilityLevel(internal.levels, "drill")
                // P0 主公可見化：墨翟首批徵兵額外 +10 刀兵（只限引導第 8 步、只派一次，突破基礎上限不觸發溢額退費）。
                let bonusMen = 0
                let canRecordBonus = false
                if (unit === "blade" && tutorialActive && tutorialStep === 8 && loadMonarch()?.avatarId === "g75_01") {
                  try {
                    if (!localStorage.getItem(MONARCH_BLADE_BONUS_KEY)) {
                      bonusMen = 10
                      canRecordBonus = true
                    }
                  } catch { bonusMen = 0 }
                }
                const job = withRecruitSeason(effectSeason, () => pushRecruitQueue(unit, result.added ?? 0, drill, barrack, Date.now(), popSpeedReduction(pop), result.cost, tutorialRecruitCapSeconds(roster.tutorial) ?? undefined), liveEventBuffs().recruitTimeMult)
                if (canRecordBonus && bonusMen > 0) {
                  try { localStorage.setItem(MONARCH_BLADE_BONUS_KEY, `pending:${job.id}:${bonusMen}`) } catch { /* 忽略 */ }
                }
                applySettlement({ roster, internal: result.internal })
                playSfx("city_recruit")
                markSaved()
                notify(`徵兵 ${unit} ×${result.added ?? 0}${bonusMen ? ` +${bonusMen}（墨翟加成）` : ""} 已入隊列（${job.seconds}s）`)
              },
              onClose: () => setBarrackOpen(false),
            }
            return (
            <CityModal label="barrack" frame={{ left: leftW, bottom: barH }} hideModalClose={uiSkin.parchmentUpgradeUi} onClose={() => setBarrackOpen(false)}>
              {uiSkin.parchmentUpgradeUi ? (
                <SanguoRecruitPanel {...barrackProps} jobs={recruitJobView} onUpgradeBarrack={barrackProps.onUpgradeBarrack} onCancelJob={(id) => setCancelRecruitId(id)} scale={scale} />
              ) : (
                <RecruitPanel {...barrackProps} jobs={recruitJobView} onUpgradeBarrack={barrackProps.onUpgradeBarrack} onCancelJob={(id) => setCancelRecruitId(id)} />
              )}
            </CityModal>
            )
          })() : null}
          {startOpen ? (
            createPortal(
            <div
              data-ui-id="game_start_backdrop"
              // WP-63C：主城左右欄與底部頻道欄在另一個堆疊層，容器內提升 zIndex 蓋不過；
              // 改掛 document.body 全屏 fixed（zIndex 9000），選角必在最上，蓋住底欄與開發控制台。
              style={{ position: "fixed", inset: 0, display: "grid", placeItems: "center", background: STYLE.border, zIndex: 9000 }}
            >
              <GameStartPanel
                dev={devOn}
                replayIntro={introReplay}
                onConfirm={(picked) => {
                  const next = saveMonarch(picked)
                  setMonarch(next)
                  setIntroReplay(0)
                  // 選角完成直接連入墨氏·青禾新手引導第一步：
                  // 清走離線收益彈窗、墨門卷宗保持收起，不設中間彈窗。
                  setOffline(null)
                  setSectOpen(false)
                  setStartOpen(false)
                  // WP-68：立號後先播序章（?prologue=1 強制重播），播完才提示入城。
                  const forcePrologue =
                    typeof window !== "undefined" && new URLSearchParams(window.location.search).has("prologue")
                  // WP-69：由開發控制台「重開新局」帶 `?intro=1` 進場者，開場與序章都要重播一次。
                  const replayIntro =
                    typeof window !== "undefined" && new URLSearchParams(window.location.search).has("intro")
                  if (forcePrologue || replayIntro || (!devOn && !prologueSeen())) {
                    setPrologue({ lord: next })
                  } else {
                    notify(`已立號：${next.name}`)
                  }
                  // 立號後清走調參參數，免得之後每次刷新都重播前奏。
                  if (typeof window !== "undefined") {
                    window.history.replaceState(null, "", clearIntroParams(window.location.href))
                  }
                }}
              />
            </div>,
            document.body,
            )
          ) : null}
          {prologue ? (
            <Suspense fallback={<div style={{ position: "fixed", inset: 0, zIndex: 9001, background: STYLE.border }} />}>
              <MochengChuliCutscene
                lord={prologue.lord}
                backdrop={wideArt}
                onDone={() => {
                  const name = prologue.lord.name
                  setPrologue(null)
                  notify(`已立號：${name}`)
                }}
              />
            </Suspense>
          ) : null}
          {starterIntroOpen ? (
            createPortal(
              <StarterGeneralIntroModal
                useSanguoSkin={isSanguoHudActive(uiSkin)}
                onAccept={() => {
                  markStarterGeneralIntroSeen()
                  setStarterIntroOpen(false)
                  closeModals()
                  setDrillOpen(true)
                  notify("點兵校場 · 主將／調兵／陣勢")
                }}
                onClose={() => {
                  markStarterGeneralIntroSeen()
                  setStarterIntroOpen(false)
                }}
              />,
              document.body,
            )
          ) : null}
          {offline && !tutorialActive && !startOpen && !outboundOpen && !epilogueOpen && !defeatGuideOpen ? (
            <div
              data-ui-id="offline_report"
              style={{
                position: "absolute",
                left: "50%",
                top: "42%",
                transform: "translate(-50%, -50%)",
                width: Math.round(420 * scale),
                background: STYLE.panel,
                boxShadow: `inset 0 0 0 2px ${STYLE.gold}, inset 0 0 0 4px ${STYLE.border}`,
                fontFamily: STYLE.fontTitle,
                color: STYLE.text,
                padding: Math.round(14 * scale),
                zIndex: 12,
              }}
            >
              <p style={{ margin: 0, color: STYLE.gold, fontSize: Math.round(15 * scale) }}>
                離線收益：{Math.floor(offline.seconds / 3600)} 時 {Math.floor((offline.seconds % 3600) / 60)} 分
              </p>
              <div style={{ margin: `${Math.round(8 * scale)}px 0`, display: "grid", gap: 4 }}>
                {(offline.rows.length ? offline.rows : [{ key: "none", label: "倉庫已滿，無新增", gain: 0 }]).map((row) => (
                  <div key={row.key} style={{ display: "flex", justifyContent: "space-between", fontSize: Math.round(13 * scale) }}>
                    <span>{row.label}</span>
                    <span style={{ color: STYLE.complete }}>{row.gain > 0 ? `+${row.gain}` : "—"}</span>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setOffline(null)}
                style={{
                  width: "100%",
                  background: STYLE.gold,
                  color: STYLE.border,
                  border: 0,
                  fontFamily: STYLE.fontTitle,
                  fontSize: Math.round(13 * scale),
                  padding: `${Math.round(8 * scale)}px 0`,
                  cursor: "pointer",
                }}
              >
                收下
              </button>
            </div>
          ) : null}
          {toast ? (
            <div
              data-ui-id="toast"
              style={{
                position: "absolute",
                left: "50%",
                top: Math.round(18 * scale),
                transform: "translate(-50%, 0)",
                background: STYLE.border,
                color: STYLE.gold,
                boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                padding: `${Math.round(6 * scale)}px ${Math.round(14 * scale)}px`,
                fontFamily: STYLE.fontTitle,
                fontSize: Math.round(13 * scale),
                zIndex: 12,
                whiteSpace: "nowrap",
                pointerEvents: "none",
              }}
            >
              {toast.text}
            </div>
          ) : null}
          {!inBattle && pavilionReadyForEvents && cityEventFlow && cityEventFlow.phase === "vfx" ? (
            <>
              <CityEventVfxOverlay
                frame={v3frame}
                cue={cityEventFlow.event.vfxCue}
                onComplete={() =>
                  setCityEventFlow((current) => (current && current.phase === "vfx" ? { ...current, phase: "modal" } : current))
                }
              />
              {uiSkin.parchmentUpgradeUi ? (
                <SanguoCityEventBanner
                  event={cityEventFlow.event}
                  season={cityEventFlow.season}
                  scale={scale}
                  onSkipWait={() =>
                    setCityEventFlow((current) => (current ? { ...current, phase: "modal" } : current))
                  }
                />
              ) : (
                <CityEventBanner
                  event={cityEventFlow.event}
                  season={cityEventFlow.season}
                  scale={scale}
                  onSkipWait={() =>
                    setCityEventFlow((current) => (current ? { ...current, phase: "modal" } : current))
                  }
                />
              )}
            </>
          ) : null}
        </div>
      {inBattle ? null : (
      <div data-ui-id="city_bottom_bar" style={{ position: "absolute", left: leftW, bottom: 0, width: mapW, height: barH }}>
        {!tutorialActive && outboundArmed && !offline && !defeatGuideOpen && tutorial?.completed && !yecunCleared && !inBattle && !startOpen && !anyModalOpen ? (
          <div
            data-ui-id="modi_outbound_hint"
            style={{
              position: "absolute",
              left: Math.round(12 * scale),
              bottom: "100%",
              marginBottom: Math.round(8 * scale),
              width: Math.min(Math.round(680 * scale), mapW - 24),
              display: "flex",
              alignItems: "center",
              gap: Math.round(10 * scale),
              padding: `${Math.round(8 * scale)}px ${Math.round(10 * scale)}px`,
              background: STYLE.panelRaise,
              border: `${Math.max(2, Math.round(3 * scale))}px solid ${STYLE.border}`,
              boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
              boxSizing: "border-box",
              fontFamily: STYLE.fontTitle,
              color: STYLE.text,
              zIndex: 80,
            }}
          >
            <span
              style={{
                flex: "0 0 auto",
                padding: `${Math.round(2 * scale)}px ${Math.round(8 * scale)}px`,
                background: STYLE.border,
                color: STYLE.gold,
                boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                fontSize: Math.max(11, Math.round(12 * scale)),
                fontWeight: 700,
                letterSpacing: 2,
              }}
            >
              首戰
            </span>
            <div style={{ flex: "1 1 auto", minWidth: 0 }}>
              <div style={{ fontSize: Math.max(12, Math.round(13 * scale)), fontWeight: 700, letterSpacing: 1 }}>
                野村糧道未通
              </div>
              <div style={{ fontSize: Math.max(11, Math.round(12 * scale)), lineHeight: 1.4, color: STYLE.textMuted }}>
                按「前往野村」打完這第一仗，回城才收得到老師的圖卷。
              </div>
            </div>
            <button
              type="button"
              data-ui-id="outbound_hint_go"
              onClick={() => setMapOpen(true)}
              style={{
                flex: "0 0 auto",
                minHeight: Math.max(30, Math.round(34 * scale)),
                padding: `0 ${Math.round(18 * scale)}px`,
                background: STYLE.border,
                color: STYLE.gold,
                border: `1px solid ${STYLE.gold}`,
                fontFamily: STYLE.fontTitle,
                fontSize: Math.max(12, Math.round(13 * scale)),
                fontWeight: 700,
                letterSpacing: 2,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              前往野村
            </button>
          </div>
        ) : null}
        {compact ? (
          <CompactBar
            onAction={(message) => {
              const actionFacility = facilityIdForAction(message)
              if (actionFacility === "gate_n") {
                if (expeditionDenied()) return
              } else if (actionFacility && facilityDenied(actionFacility)) {
                return
              }
              if (message === "MOCK_內政") {
                closeModals()
                setLeftOpen(true)
                return
              }
              if (message === "MOCK_建築") {
                openUpgrade("house")
                return
              }
              if (message === "MOCK_競技") {
                window.location.assign(`${import.meta.env.BASE_URL}#battle`)
                return
              }
              if (message === "MOCK_裝備") {
                if (rosterRef.current.generals.length === 0) {
                  playSfx("ui_denied")
                  notify("尚未任命武將，完成徵兵入伍後即可開啟技能與裝備")
                  return
                }
                closeModals()
                setEquipOpen(true)
                notify("武將裝備 · 穿戴／替換／分解")
                return
              }
              if (message === "MOCK_技能") {
                if (rosterRef.current.generals.length === 0) {
                  playSfx("ui_denied")
                  notify("尚未任命武將，完成徵兵入伍後即可開啟技能與裝備")
                  return
                }
                closeModals()
                setSkillOpen(true)
                notify("武將技能 · 該將主動／被動技")
                return
              }
              if (message === "MOCK_麾下") {
                if (rosterRef.current.generals.length === 0) {
                  playSfx("ui_denied")
                  notify("尚未任命武將，完成徵兵入伍後即可開啟技能與裝備")
                  return
                }
                closeModals()
                setRosterOpen(true)
                notify("麾下武將 · 換將／解僱")
                return
              }
              notify(underDevOf(message))
            }}
          />
        ) : (
        <BottomBar
          scale={scale}
          chatTab={chatTab}
          messages={chats[chatTab]}
          draft={drafts[chatTab]}
          queueSlots={queueView}
          jobs={queueView.filter((slot) => slot.kind !== "" && (slot.status === "building" || slot.status === "queued"))}
          recruits={recruitJobView}
          onCancelRecruit={(id) => setCancelRecruitId(id)}
          onChatTab={(id) => {
            setChatTab(id as ChatId)
            const label = MOCK_CHAT_TABS.find((item) => item.id === id)?.label ?? ""
            notify(underDevText(`聊天-${label}`))
          }}
          onDraft={(value) => setDrafts((current) => ({ ...current, [chatTab]: value }))}
          onSend={sendChat}
          onRush={rushFirstJob}
          rushCount={itemCount(roster, "item_rush_order")}
          jade={internal.resources.jade}
          onJadeRush={jadeRushSlot}
          onJadeRushRecruit={jadeRushRecruit}
          queueCap={Math.max(1, internal.buildQueueCap ?? 1)}
          onUnlockQueue={unlockBuildQueue}
          onAction={(message) => {
            const actionFacility = facilityIdForAction(message)
            if (actionFacility === "gate_n") {
              if (expeditionDenied()) return
            } else if (actionFacility && facilityDenied(actionFacility)) {
              return
            }
            if (message === "MOCK_建築") {
              openUpgrade("house")
              return
            }
            if (message.startsWith("MOCK_加刀幣")) {
              const curInternal = internalRef.current
              const index = TAX_ORDER.indexOf(curInternal.tax)
              const next = TAX_ORDER[(index + 1) % TAX_ORDER.length]
              const nextInternal = setTax(curInternal, next)
              internalRef.current = nextInternal
              setInternal(nextInternal)
              save(nextInternal)
              markSaved()
              notify(`稅率切至 ${INTERNAL_CONFIG.tax.rates.find((item) => item.id === next)?.label ?? next}`)
              return
            }
            if (message === "MOCK_裝備") {
              if (rosterRef.current.generals.length === 0) {
                playSfx("ui_denied")
                notify("尚未任命武將，完成徵兵入伍後即可開啟技能與裝備")
                return
              }
              closeModals()
              setEquipOpen(true)
              notify("武將裝備 · 穿戴／替換／分解")
              return
            }
            if (message === "MOCK_技能") {
              if (rosterRef.current.generals.length === 0) {
                playSfx("ui_denied")
                notify("尚未任命武將，完成徵兵入伍後即可開啟技能與裝備")
                return
              }
              closeModals()
              setSkillOpen(true)
              notify("武將技能 · 該將主動／被動技")
              return
            }
            if (message === "MOCK_麾下") {
              if (rosterRef.current.generals.length === 0) {
                playSfx("ui_denied")
                notify("尚未任命武將，完成徵兵入伍後即可開啟技能與裝備")
                return
              }
              closeModals()
              setRosterOpen(true)
              notify("麾下武將 · 換將／解僱")
              return
            }
            if (message === "MOCK_競技") {
              window.location.assign(`${import.meta.env.BASE_URL}#battle`)
              return
            }
            notify(underDevOf(message))
          }}
        />
        )}
      </div>
      )}
      {siegeRun ? (
        <div data-ui-id="battle_fullscreen_host" style={{ position: "absolute", inset: 0, zIndex: 100 }}>
          {siegeRun.mode === "realtime" ? (
            <Suspense fallback={<div style={{ position: "absolute", inset: 0, background: STYLE.panel, color: STYLE.text, display: "grid", placeItems: "center", fontFamily: STYLE.fontTitle }}>載入北門守城戰中…</div>}>
              <RealtimeSiegeView
                key={`rt-siege-${siegeRun.waveNumber ?? 1}-${siegeRun.nonce}`}
                waveNumber={siegeRun.waveNumber ?? 1}
                gateLevel={facilityLevel(internal.levels, "gate_n")}
                season={effectSeason}
                eventDefenseBonus={activeEventBuffs.siegeDefenseBonus}
                roster={roster}
                internal={internal}
                generalConfig={GENERAL_CONFIG}
                internalConfig={INTERNAL_CONFIG}
                getLatestRoster={() => rosterRef.current}
                getLatestInternal={() => internalRef.current}
                onApply={(settled) => {
                  applySettlement(settled)
                  markSaved()
                }}
                onGoMoshouForge={() => {
                  setSiegeRun(null)
                  openMoshouForge()
                }}
                onClose={() => {
                  setSiegeRun(null)
                  notify("北門守城戰結束，已返回主城")
                }}
                onLog={setLog}
              />
            </Suspense>
          ) : (
          <ExpeditionView
            key={`siege-${siegeRun.plan.wave.wave}-${siegeRun.nonce}`}
            stage={siegeRun.plan.stage}
            file={STAGE_FILE}
            roster={roster}
            internal={internal}
            onApply={applySettlement}
            siegePlan={siegeRun.plan}
            wallReduce={siegeWallReduce}
            season={effectSeason}
            onRetry={(freshRoster) => {
              // P0：先落實上一場戰後殘兵並同步 ref，再用同一份 roster 重開，嚴禁沿用開戰前快照。
              rosterRef.current = freshRoster
              setRoster(freshRoster)
              saveRoster(freshRoster)
              const fresh = buildSiegePlan() ?? siegeRun.plan
              setSiegeRun({ plan: fresh, nonce: Date.now() })
              notify(`再戰北門：第 ${fresh.wave.wave} 波 ${fresh.wave.name}`)
            }}
            onGoDrill={() => {
              if (facilityDenied("drill")) return
              setSiegeRun(null)
              if (isFacilityUnbuilt(internalRef.current.levels, "drill")) {
                openUpgrade("drill")
                return
              }
              setDrillOpen(true)
              notify("回城：點兵校場已開，按「一鍵自動編隊」即刻入陣")
            }}
            onClose={() => {
              setSiegeRun(null)
              notify("守城結束 回城")
            }}
            onLog={setLog}
          />
          )}
        </div>
      ) : null}
      {stageId ? (
        <div data-ui-id="battle_fullscreen_host" style={{ position: "absolute", inset: 0, zIndex: 100 }}>
          <ExpeditionView
            key={`${stageId}-${stageNonce}-${stageSweep ? "sweep" : "play"}`}
            stage={stageById(stageId) ?? STAGE_FILE.stages[0]}
            autoResolve={stageSweep}
            file={STAGE_FILE}
            roster={roster}
            internal={internal}
            onApply={applySettlement}
            season={effectSeason}
            onRetry={(freshRoster) => {
              // P0：再戰只可用戰後真實殘兵；先寫回 roster 與 ref，並以 ref 管轄重開 timer。
              rosterRef.current = freshRoster
              setRoster(freshRoster)
              saveRoster(freshRoster)
              const id = stageId
              setStageId(null)
              setStageSweep(false)
              setStageNonce((value) => value + 1)
              if (stageRetryTimerRef.current !== null) window.clearTimeout(stageRetryTimerRef.current)
              stageRetryTimerRef.current = window.setTimeout(() => {
                stageRetryTimerRef.current = null
                setStageId(id)
              }, 0)
            }}
            onNextStage={(freshRoster) => {
              // WP-63A：補滿後直接切到下一已解鎖關卡（按關卡表次序；無下一關或未解鎖則留在本關再戰）。
              rosterRef.current = freshRoster
              setRoster(freshRoster)
              saveRoster(freshRoster)
              markSaved()
              const currentId = stageId
              const index = STAGE_FILE.stages.findIndex((item) => item.id === currentId)
              const next = index >= 0 ? STAGE_FILE.stages[index + 1] : undefined
              const nextUnlocked =
                Boolean(next) &&
                (isTestUnlockAll() || (currentId !== null && (freshRoster.clearedStages ?? []).includes(currentId)))
              const targetStageId = next && nextUnlocked ? next.id : currentId
              if (!next) {
                notify("已是最後一關，改以補滿再戰")
              } else if (!nextUnlocked) {
                notify(`尚未通關本關，改以補滿再戰`)
              } else {
                notify(`補滿完成：進軍 ${next.name}`)
              }
              setStageId(null)
              setStageSweep(false)
              setStageNonce((value) => value + 1)
              if (stageRetryTimerRef.current !== null) window.clearTimeout(stageRetryTimerRef.current)
              stageRetryTimerRef.current = window.setTimeout(() => {
                stageRetryTimerRef.current = null
                setStageId(targetStageId)
              }, 0)
            }}
            onGoRecruit={() => {
              if (stageRetryTimerRef.current !== null) {
                window.clearTimeout(stageRetryTimerRef.current)
                stageRetryTimerRef.current = null
              }
              setStageId(null)
              if (facilityDenied("barrack")) return
              if (isFacilityUnbuilt(internalRef.current.levels, "barrack")) {
                openUpgrade("barrack")
                return
              }
              closeModals()
              setBarrackOpen(true)
              notify("徵兵營 · 補兵徵募")
            }}
            onGoDrill={() => {
              if (facilityDenied("drill")) return
              if (stageRetryTimerRef.current !== null) {
                window.clearTimeout(stageRetryTimerRef.current)
                stageRetryTimerRef.current = null
              }
              setStageId(null)
              if (isFacilityUnbuilt(internalRef.current.levels, "drill")) {
                openUpgrade("drill")
                return
              }
              setDrillOpen(true)
              notify("回城：點兵校場已開，按「一鍵自動編隊」即刻入陣")
            }}
            onClose={() => {
              if (stageRetryTimerRef.current !== null) {
                window.clearTimeout(stageRetryTimerRef.current)
                stageRetryTimerRef.current = null
              }
              setStageId(null)
              notify("出征結束 回城")
            }}
            onLog={setLog}
          />
        </div>
      ) : null}
          {rosterOpen ? (
            <CityModal label="roster" hideModalClose onClose={() => setRosterOpen(false)}>
              <RosterPanel
                roster={roster}
                prestige={prestige}
                progression={progression}
                tavernLevel={tavernLv}
                onClose={() => setRosterOpen(false)}
                onAssign={(id, slotIndex) => {
                  const result = assignToSlot(rosterRef.current, id, slotIndex, prestige, progression, facilityLevel(internalRef.current.levels, "tavern"))
                  if (!result.ok) {
                    notify(
                      result.reason === "locked-slot"
                        ? `🔒 出戰位 ${slotIndex + 1} 未解鎖：${generalSlotRequirementText(slotIndex + 1)}`
                        : result.reason === "garrisoned"
                          ? "該將正駐防北門，請先撤回駐防再調入出戰格"
                          : result.reason === "world-march"
                            ? "該將正奉命遠征山河卷，請先鳴金召回"
                            : result.reason === "same-slot"
                              ? "該將已在此出戰位"
                              : "換將失敗",
                    )
                    return
                  }
                  setRoster(result.state)
                  saveRoster(result.state)
                  markSaved()
                  notify((result.returned ?? 0) > 0
                    ? `已換將上陣（原將殘兵 ${result.returned} 無損退回徵兵營並轉為閒置）`
                    : "已換將上陣")
                }}
                onBench={(slotIndex) => {
                  const result = benchFromSlot(rosterRef.current, slotIndex)
                  if (!result.ok) {
                    notify("此位暫無武將")
                    return
                  }
                  setRoster(result.state)
                  saveRoster(result.state)
                  markSaved()
                  playSfx("city_recruit")
                  notify(`已撤下出戰：將領轉為閒置，殘兵 ${result.returned} 全數退回兵營可用兵額`)
                }}
                onDismiss={(id) => {
                  const result = dismiss(rosterRef.current, id, GENERAL_CONFIG)
                  if (!result.ok) {
                    const msg =
                      result.reason === "last-general"
                        ? "至少保留一名武將"
                        : result.reason === "world-march"
                          ? "該將正奉命遠征山河卷，請先鳴金召回再解僱"
                          : result.reason === "in-training"
                            ? "該將正於亭院修煉中，請先結算再解僱"
                            : "解僱失敗"
                    notify(msg)
                    return
                  }
                  setRoster(result.state)
                  saveRoster(result.state)
                  markSaved()
                  notify("已解僱武將")
                }}
              />
            </CityModal>
          ) : null}
          {skillOpen ? (
            <CityModal label="skill" hideModalClose onClose={() => setSkillOpen(false)}>
              <SkillPanel
                roster={roster}
                config={GENERAL_CONFIG}
                generalId={roster.activeId}
                onClose={() => setSkillOpen(false)}
                onOpenRoster={() => {
                  setSkillOpen(false)
                  setRosterOpen(true)
                }}
              />
            </CityModal>
          ) : null}
          {equipOpen ? (
            <CityModal label="equip" hideModalClose onClose={() => setEquipOpen(false)}>
              <EquipPanel
                roster={roster}
                config={GENERAL_CONFIG}
                generalId={roster.activeId}
                onClose={() => setEquipOpen(false)}
                onWear={(generalId, eid) => {
                  const next = wearGear(rosterRef.current, generalId, eid)
                  setRoster(next)
                  saveRoster(next)
                  markSaved()
                  playSfx("forge_hit")
                  notify("已穿戴裝備")
                }}
                onTakeOff={(generalId, slot) => {
                  const next = takeOffGear(rosterRef.current, generalId, slot)
                  setRoster(next)
                  saveRoster(next)
                  markSaved()
                  notify("已卸下，裝備回到行囊")
                }}
                onSalvage={(uid) => {
                  const result = salvageItem(rosterRef.current, uid)
                  if (!result.ok) {
                    notify(result.reason === "equipped" ? "已穿戴的同款装备不可分解" : "行囊無此件")
                    return
                  }
                  const nextRoster = { ...result.state, shards: (result.state.shards ?? 0) + result.shard }
                  setRoster(nextRoster)
                  saveRoster(nextRoster)
                  const nextInternal = {
                    ...internalRef.current,
                    resources: {
                      ...internalRef.current.resources,
                      coin: internalRef.current.resources.coin + result.coin,
                      iron: internalRef.current.resources.iron + result.iron,
                    },
                  }
                  setInternal(nextInternal)
                  save(nextInternal)
                  markSaved()
                  notify(`分解回收：刀幣 +${result.coin}　生鐵 +${result.iron}${result.shard > 0 ? `　碎片 +${result.shard}` : ""}`)
                }}
                onGoForge={() => {
                  if (facilityDenied("workshop")) return
                  setEquipOpen(false)
                  if (isFacilityUnbuilt(internalRef.current.levels, "workshop")) {
                    openUpgrade("workshop")
                    return
                  }
                  setForgeTab("forge")
                  setForgeOpen(true)
                  notify("工坊 · 強化與定向鍛造")
                }}
              />
            </CityModal>
          ) : null}
          {panel ? (
          <CityModal label="general" hideModalClose onClose={() => setPanel(false)}>
            <GeneralPanel
              roster={roster}
              config={GENERAL_CONFIG}
              wallet={wallet}
              onClose={() => setPanel(false)}
              onActive={(id) => setRoster((current) => setActive(current, id).state)}
              onRecruit={(id) => {
                const result = recruit(roster, GENERAL_CONFIG, id, wallet)
                if (!result.ok) {
                  notify(
                    result.reason === "not-enough-resource"
                      ? "刀幣或玉石不足，無法招募"
                      : result.reason === "already-recruited"
                        ? "該名將已在麾下"
                        : "酒館招募失敗：候選已刷新",
                  )
                  return
                }
                setRoster(result.state ?? roster)
                saveRoster(result.state)
                const cost = result.cost ?? { coin: 0, jade: 0 }
                setInternal((current) => {
                  const next = { ...current, resources: { ...current.resources } }
                  next.resources.coin -= cost.coin
                  next.resources.jade -= cost.jade
                  save(next)
                  return next
                })
                notify("酒館 新武將入麾下")
              }}
              onEquip={(itemId) => {
                if (!activeGeneral) return
                const result = equipItem(roster, activeGeneral.id, itemId, GENERAL_CONFIG)
                if (result.ok) {
                  setRoster(result.state)
                  saveRoster(result.state)
                  notify("裝備已換")
                }
              }}
              onSlot={(index, id, unit, count) => {
                const result = setFormation(roster, GENERAL_CONFIG, index, id, unit, count)
                if (!result.ok) {
                  notify(
                    result.reason === "garrisoned"
                      ? "該將正駐防北門，不可編入出征格"
                      : result.reason === "world-march"
                        ? "該將正奉命遠征山河卷，不可編入出征格"
                        : result.reason === "in-training"
                          ? "該將正於亭院修煉中，不可編入出征格"
                          : result.reason === "general-busy"
                            ? "該將已佔用其他編隊格"
                            : "編隊不成立：請檢查兵力與統率上限",
                  )
                  return
                }
                setRoster(result.state)
                saveRoster(result.state)
                notify("點兵校場編隊已更新")
              }}
              onWear={(generalId, eid) => {
                const next = wearGear(roster, generalId, eid)
                if (next === roster) {
                  notify("穿戴失敗：行囊內已無此件，或同部位已是同一件")
                  return
                }
                setRoster(next)
                saveRoster(next)
                notify("已換裝（同部位舊件已回行囊）")
              }}
              onTakeOff={(generalId, slot) => {
                const next = takeOffGear(roster, generalId, slot)
                if (next === roster) return
                setRoster(next)
                saveRoster(next)
                notify("已卸下，回行囊")
              }}
              onSalvage={() => {
                const result = salvageUnequipped(roster, ["white", "green"])
                if (result.count === 0) {
                  notify("行囊內無可分解的白／綠裝（已穿戴一律保護）")
                  return
                }
                setRoster(result.state)
                saveRoster(result.state)
                if (result.coin > 0 || result.iron > 0 || result.shard > 0) {
                  setInternal((current) => {
                    const next = { ...current, resources: { ...current.resources } }
                    next.resources.coin += result.coin
                    next.resources.iron += result.iron
                    const shards = (next.resources as Record<string, number>).shard ?? 0
                    ;(next.resources as Record<string, number>).shard = shards + result.shard
                    save(next)
                    return next
                  })
                }
                notify(`分解 ${result.count} 件：刀幣 +${result.coin}　生鐵 +${result.iron}${result.shard > 0 ? `　碎片 +${result.shard}` : ""}`)
              }}
            />
          </CityModal>
          ) : null}
          {tavernOpen ? (() => {
            const tavernProps = {
              roster,
              config: GENERAL_CONFIG,
              wallet,
              rank: peerageOf(prestige).rank,
              prestige,
              lineupCap: lineupLimit(prestige, progression, tavernLv),
              tavernLevel: facilityLevel(internal.levels, "tavern"),
              now,
              locked: !facilityUnlockInfo("tavern", progression).unlocked,
              lockReason: facilityUnlockInfo("tavern", progression).reason,
              onClose: () => setTavernOpen(false),
              onUpgrade: () => {
                setTavernOpen(false)
                openUpgrade("tavern")
              },
              onRefresh: () => {
                const level = facilityLevel(internal.levels, "tavern")
                const next = freeRefresh(rosterRef.current, GENERAL_CONFIG, Date.now(), level)
                if (!next) {
                  notify(`免費尋訪冷卻中（${formatCooldown(freeRemainMs(rosterRef.current, Date.now()))}）`)
                  return
                }
                setRoster(next)
                saveRoster(next)
                notify("酒館已尋訪新候選")
              },
              onOpenRoster: () => {
                setTavernOpen(false)
                setRosterOpen(true)
              },
              onRefreshJade: () => {
                if (internalRef.current.resources.jade < JADE_SCOUT_COST) {
                  notify(`玉不足：玉石尋訪需 ${JADE_SCOUT_COST} 玉（現 ${Math.floor(internalRef.current.resources.jade)}）`)
                  return
                }
                if (!spendJade(JADE_SCOUT_COST)) {
                  notify(`玉不足：玉石尋訪需 ${JADE_SCOUT_COST} 玉`)
                  return
                }
                const level = facilityLevel(internalRef.current.levels, "tavern")
                const result = jadeRefresh(rosterRef.current, GENERAL_CONFIG, Date.now(), level)
                setRoster(result.state)
                saveRoster(result.state)
                notify(`玉石尋訪（${JADE_SCOUT_COST} 玉）· 必出紅將以上，已累計 ${result.state.tavern.pity ?? 0}/${TAVERN_PITY} 刷未見紅`)
              },
              onRefreshPaid: () => {
                const cost = GENERAL_CONFIG.tavern.cost.coin
                if (internalRef.current.resources.coin < cost) {
                  notify(`刀幣不足（需 ${cost}），無法即刷`)
                  return
                }
                if (!spendForStudy({ coin: cost })) {
                  notify("刀幣不足，無法即刷")
                  return
                }
                const level = facilityLevel(internalRef.current.levels, "tavern")
                const result = paidRefresh(rosterRef.current, GENERAL_CONFIG, Date.now(), level)
                setRoster(result.state)
                saveRoster(result.state)
                notify(
                  result.pityHit
                    ? `花 ${cost} 刀幣刷新 · 十刷保底觸發，必出紅將以上`
                    : `花 ${cost} 刀幣刷新 · 已累計 ${result.state.tavern.pity ?? 0}/${TAVERN_PITY} 刷未見紅`,
                )
              },
              onRecruit: (id: string) => {
                // WP-39D：酒館招募不設人數上限（聲望只限制同時出戰位），只擋重複與資源不足。
                const gate = facilityUnlockInfo("tavern", progression)
                if (!gate.unlocked) {
                  notify(`🔒 未解鎖：${gate.reason}`)
                  return
                }
                const curRoster = rosterRef.current
                const curInternal = internalRef.current
                const liveWallet = { coin: curInternal.resources.coin, jade: curInternal.resources.jade }
                const result = recruit(curRoster, GENERAL_CONFIG, id, liveWallet)
                if (!result.ok) {
                  notify(
                    result.reason === "not-enough-resource"
                      ? "刀幣或玉石不足，無法招募"
                      : result.reason === "already-recruited"
                        ? "該名將已在麾下"
                        : "酒館招募失敗：候選已刷新",
                  )
                  return
                }
                const cost = result.cost ?? { coin: 0, jade: 0 }
                const nextInternal: InternalState = {
                  ...curInternal,
                  resources: {
                    ...curInternal.resources,
                    coin: Math.max(0, curInternal.resources.coin - cost.coin),
                    jade: Math.max(0, curInternal.resources.jade - cost.jade),
                  },
                }
                applySettlement({ roster: result.state ?? curRoster, internal: nextInternal })
                markSaved()
                notify("成功招募武將")
              },
              onDismiss: (id: string) => {
                const curRoster = rosterRef.current
                const result = dismiss(curRoster, id, GENERAL_CONFIG)
                if (!result.ok) {
                  notify(
                    result.reason === "last-general"
                      ? "至少保留一名武將"
                      : result.reason === "world-march"
                        ? "該將正奉命遠征山河卷，請先鳴金召回再解僱"
                        : result.reason === "in-training"
                          ? "該將正於亭院修煉中，請先結算再解僱"
                          : "解僱失敗",
                  )
                  return
                }
                rosterRef.current = result.state
                setRoster(result.state)
                saveRoster(result.state)
                markSaved()
                notify("已解僱武將")
              },
              onFeast: (id: string) => {
                const curRoster = rosterRef.current
                const curInternal = internalRef.current
                const liveWallet = { coin: curInternal.resources.coin, jade: curInternal.resources.jade }
                const record = curRoster.generals.find((item) => item.id === id)
                const result = feast(curRoster, id, GENERAL_CONFIG, liveWallet)
                if (!result.ok) {
                  notify(result.reason === "spirit-full" ? `${record?.name ?? "武將"} 精神力已滿` : result.reason === "not-enough-coin" ? "刀幣不足" : "設宴失敗")
                  return
                }
                const cost = result.cost ?? { coin: 0, jade: 0 }
                const nextInternal: InternalState = {
                  ...curInternal,
                  resources: {
                    ...curInternal.resources,
                    coin: Math.max(0, curInternal.resources.coin - cost.coin),
                    jade: Math.max(0, curInternal.resources.jade - cost.jade),
                  },
                }
                applySettlement({ roster: result.state, internal: nextInternal })
                markSaved()
                notify(`${record?.name ?? "武將"} 設宴回滿精神力（+${result.filled}）`)
              },
            }
            return (
            <CityModal label="tavern" frame={{ left: leftW, bottom: barH }} hideModalClose={uiSkin.parchmentUpgradeUi} onClose={() => setTavernOpen(false)}>
              {uiSkin.parchmentUpgradeUi ? <SanguoTavernPanel {...tavernProps} scale={scale} /> : <TavernPanel {...tavernProps} />}
            </CityModal>
            )
          })() : null}
          {drillOpen ? (() => {
            const drillProps = {
              roster,
              config: GENERAL_CONFIG,
              drillLevel: facilityLevel(internal.levels, "drill"),
              infirmaryLevel: infirmaryLv,
              note: drillAutoNote,
              onUpgrade: () => openUpgrade("drill"),
              progression,
              onGoRecruit: () => {
                if (facilityDenied("barrack")) return
                setDrillOpen(false)
                if (isFacilityUnbuilt(internalRef.current.levels, "barrack")) {
                  openUpgrade("barrack")
                  return
                }
                setBarrackOpen(true)
              },
              onClose: () => setDrillOpen(false),
              onActive: (id: string) => {
                const result = setActive(roster, id)
                if (!result.ok) {
                  notify(
                    result.reason === "garrisoned"
                      ? "該將正駐防北門，不可指派為主將"
                      : result.reason === "world-march"
                        ? "該將正奉命遠征山河卷，不可指派為主將"
                        : result.reason === "in-training"
                          ? "該將正於亭院修煉中，不可指派為主將"
                          : "指派失敗：武將不存在",
                  )
                  return
                }
                setRoster(result.state)
                saveRoster(result.state)
                notify("已指派出戰主將")
              },
              onAssign: (slotIndex: number, id: string, unit: string, count: number) => {
                const record = roster.generals.find((item) => item.id === id)
                const result = assignTroops(roster, GENERAL_CONFIG, id, unit, count, slotIndex, progression, facilityLevel(internalRef.current.levels, "drill"))
                if (!result.ok) {
                  const reason =
                    result.reason === "locked"
                      ? `🔒 未解鎖：${unitUnlockInfo(unit, progression).reason}`
                      : result.reason === "garrisoned"
                        ? "該將正駐防北門，請至北門塔「城防駐守」調兵"
                        : result.reason === "world-march"
                          ? "該將正奉命遠征山河卷，請先鳴金召回"
                          : result.reason === "in-training"
                            ? "該將正於亭院掛機修煉，不可調兵出陣"
                            : result.reason === "over-cap"
                              ? `統率上限不足：${record?.name ?? "武將"} 上限 ${result.cap ?? 0}`
                              : result.reason === "not-enough-troops"
                                ? "兵營存量不足"
                                : result.reason === "unit-busy"
                                  ? "該將已有同兵種一隊"
                                  : result.reason === "bad-count"
                                    ? `兵數需 ≥ ${GENERAL_CONFIG.formation.minCount}`
                                    : "調兵失敗"
                  notify(reason)
                  return
                }
                setRoster(result.state)
                saveRoster(result.state)
                notify("調兵完成")
              },
              onRecallUnit: (id: string, unit: string) => {
                const result = recallUnit(roster, id, unit)
                if (!result.ok) {
                  notify("此兵種未有麾下兵力")
                  return
                }
                setRoster(result.state)
                saveRoster(result.state)
                notify(`已遣返 ${result.returned ?? 0} 兵回兵營`)
              },
              onRecallAll: (id: string) => {
                const result = recallGeneral(roster, id)
                if (!result.ok) {
                  notify("遣返失敗")
                  return
                }
                setRoster(result.state)
                saveRoster(result.state)
                notify(`已遣返 ${result.returned ?? 0} 兵回兵營`)
              },
              onFill: (id: string) => {
                const result = fillGeneral(roster, id, GENERAL_CONFIG, progression, facilityLevel(internalRef.current.levels, "drill"))
                if (!result.ok) {
                  const msg =
                    result.reason === "garrisoned"
                      ? "該將正駐防北門，請至北門塔「城防駐守」調兵"
                      : result.reason === "world-march"
                        ? "該將正奉命遠征山河卷，請先鳴金召回"
                        : result.reason === "in-training"
                          ? "該將正於亭院掛機修煉，不可補兵出陣"
                          : "兵營無可撥兵力：先去軍營徵兵"
                  setDrillAutoNote(msg)
                  notify(result.reason === "no-troops" || !result.reason ? "一鍵補滿失敗：兵營無兵" : msg)
                  return
                }
                setRoster(result.state)
                saveRoster(result.state)
                setDrillAutoNote(`已為該將補入 ${result.added ?? 0} 兵（按統率上限）`)
                notify(`補兵 ${result.added ?? 0}`)
              },
              onFillUnit: (id: string, unit: string) => {
                const result = fillUnitForGeneral(roster, GENERAL_CONFIG, id, unit, progression, facilityLevel(internalRef.current.levels, "drill"))
                if (!result.ok) {
                  setDrillAutoNote(
                    result.reason === "garrisoned"
                      ? "該將正駐防北門，請至北門塔「城防駐守」調兵"
                      : result.reason === "world-march"
                        ? "該將正奉命遠征山河卷，請先鳴金召回"
                        : result.reason === "in-training"
                          ? "該將正於亭院掛機修煉，不可補兵出陣"
                          : result.reason === "locked"
                            ? `🔒 未解鎖：${unitUnlockInfo(unit, progression).reason}`
                            : result.reason === "full"
                              ? "此兵種已達統率上限"
                              : result.reason === "bad-count"
                                ? "兵營存量不足以成隊"
                                : "兵營無此兵種：先去軍營徵兵",
                  )
                  return
                }
                setRoster(result.state)
                saveRoster(result.state)
                setDrillAutoNote(`已補滿 ${unit}: +${result.added ?? 0}（上限 ${result.cap ?? 0}）`)
                notify(`補滿一隊：+${result.added ?? 0}`)
              },
              onPref: (pref: "balance" | "spear" | "guard") => {
                const result = applyFormationPref(roster, pref, { cols: GRID_COLS, rows: GRID_ROWS }, {
                  infirmaryLevel: infirmaryLevelOf(internalRef.current),
                })
                if (result.blocked === "guard-locked") {
                  setDrillAutoNote(GUARD_PREF_LOCK_TEXT)
                  notify(GUARD_PREF_LOCK_TEXT)
                  playSfx("ui_denied")
                  return
                }
                setRoster(result.state)
                saveRoster(result.state)
                markSaved()
                setDrillAutoNote(result.placed > 0 ? `已套用陣勢並排定 ${result.placed} 人出發位` : "已記下陣勢；未有麾下兵力，出征前先補兵")
                notify("已套用陣勢")
              },
            }
            return (
            <CityModal label="drill" frame={{ left: leftW, bottom: barH }} hideModalClose={uiSkin.parchmentUpgradeUi} onClose={() => setDrillOpen(false)}>
              {uiSkin.parchmentUpgradeUi ? (
                <SanguoDrillPanel {...drillProps} mustFillAll={tutorialActive && tutorialStep === 10} onFillUnit={drillProps.onFillUnit} scale={scale} />
              ) : (
                <DrillPanel {...drillProps} mustFillAll={tutorialActive && tutorialStep === 10} onFillUnit={drillProps.onFillUnit} />
              )}
            </CityModal>
            )
          })() : null}
          {cancelRecruitId !== null ? (() => {
            const job = recruitJobs.find((item) => item.id === cancelRecruitId)
            if (!job) return null
            const plan = planRecruitCancel(job)
            const unitName = GENERAL_CONFIG.troops.find((row) => row.id === job.unit)?.name ?? job.unit
            return (
              <RecruitCancelConfirm
                unitName={unitName}
                progress={plan.progress}
                completed={plan.completed}
                men={job.men}
                onConfirm={() => performCancelRecruit(job.id)}
                onClose={() => setCancelRecruitId(null)}
              />
            )
          })() : null}
          {recruitUnit !== null ? (() => {
            const recruitProps = {
              roster,
              levels: internal.levels,
              progression,
              internal,
              barrackLevel: facilityLevel(internal.levels, "barrack"),
              drillLevel: facilityLevel(internal.levels, "drill"),
              season: effectSeason,
              eventRecruitTimeMult: activeEventBuffs.recruitTimeMult,
              notice: recruitNotice,
              focusLock: recruitFocusLock,
              jobs: recruitJobView,
              pending: recruitJobView.length,
              pendingReady: recruitJobView.filter((job) => job.seconds === 0).length,
              onUpgradeBarrack: () => {
                setRecruitUnit(null)
                setUpgradeKind("barrack")
              },
              onCancelJob: (id: string) => setCancelRecruitId(id),
              onRecruit: (unit: string, amount: number) => {
                const barrack = facilityLevel(internal.levels, "barrack")
                const pop = internal.resources.pop
                // P0：人口只作正面加成（上限＋縮短徵兵耗時），不再扣除、不再鎖死徵兵。
                const result = recruitTroops(roster, internal, GENERAL_CONFIG, INTERNAL_CONFIG, unit, amount, barrack, pop, progression, effectSeason)
                if (!result.ok) {
                  if (result.reason === "locked") {
                    const lockedText = `🔒 未解鎖：${result.lockText ?? ""}`
                    setRecruitNotice(lockedText)
                    notify(lockedText)
                    return
                  }
                  const ironNote = result.cost?.iron ? `／生鐵 ${result.cost.iron}` : ""
                  setRecruitNotice(`徵兵失敗：${result.reason === "no-resource" ? "資源不足" : result.reason === "pop-cap" ? "已達兵種上限" : "未知兵種"}（需刀幣 ${result.cost?.coin ?? 0}／糧 ${result.cost?.food ?? 0}${ironNote}）`)
                  notify(result.reason === "pop-cap" ? "徵兵失敗：已達兵種上限" : "徵兵失敗：資源不足")
                  return
                }
                const drill = facilityLevel(internal.levels, "drill")
                const job = withRecruitSeason(effectSeason, () => pushRecruitQueue(unit, result.added ?? 0, drill, barrack, Date.now(), popSpeedReduction(pop), result.cost, tutorialRecruitCapSeconds(roster.tutorial) ?? undefined), liveEventBuffs().recruitTimeMult)
                applySettlement({ roster, internal: result.internal })
                playSfx("city_recruit")
                markSaved()
                setRecruitNotice(`已下單 ${result.added} 兵（點兵場 Lv.${drill} 徵兵耗時 ${Math.round(job.seconds / 60 * 10) / 10} 分，人口加速 -${Math.round(popSpeedReduction(pop) * 100)}%），完成後入兵額；扣刀幣 ${result.cost?.coin}／糧 ${result.cost?.food}`)
                notify(`徵兵 ${unit} ×${result.added ?? 0} 已入隊列（${job.seconds}s）`)
              },
              onClose: () => setRecruitUnit(null),
            }
            return (
            <CityModal label="recruit" frame={{ left: leftW, bottom: barH }} hideModalClose={uiSkin.parchmentUpgradeUi} onClose={() => setRecruitUnit(null)}>
              {uiSkin.parchmentUpgradeUi ? <SanguoRecruitPanel {...recruitProps} onCancelJob={(id) => setCancelRecruitId(id)} scale={scale} /> : <RecruitPanel {...recruitProps} onCancelJob={(id) => setCancelRecruitId(id)} />}
            </CityModal>
            )
          })() : null}
          {upgradeBuilding ? (
          <CityModal
            label="upgrade"
            frame={{ left: leftW, bottom: barH }}
            hideModalClose
            onClose={() => {
              // WP-66：引導第 1–6 步的升級中，點背景不關面板（面板右上「關閉」仍可自願收）。
              // 否則玩家在世界層亂點一下，面板就消失，等於整步白教。
              if (tutorialActive && tutorialBuildStep) {
                notify("先按「確認營造」，別處先別動")
                return
              }
              setUpgradeKind(null)
              setUpgradePreview(null)
              setUpgradeForce(null)
            }}>
            {upgradeBuilding.kind === "gate_n" && uiSkin.parchmentUpgradeUi ? (
              <ParchmentNorthGatePanel
                building={upgradeBuilding}
                internal={upgradePreview ?? internal}
                scale={scale}
                progression={progression}
                forceReason={upgradeForce}
                season={effectSeason}
                onConfirm={() => confirmUpgrade()}
                onClose={() => {
                  setUpgradeKind(null)
                  setUpgradePreview(null)
                  setUpgradeForce(null)
                }}
              />
            ) : upgradeBuilding.kind === "gov" && uiSkin.parchmentUpgradeUi ? (
              <SanguoGovUpgradePanel
                building={upgradeBuilding}
                internal={upgradePreview ?? internal}
                scale={scale}
                progression={progression}
                forceReason={upgradeForce}
                onConfirm={() => confirmUpgrade()}
                onClaimSalary={claimDailySalary}
                onFocusFacility={(id) => {
                  // WP-62C：四田軟前置未達標 → 一鍵跳轉至該資源田升級卷宗。
                  setUpgradePreview(null)
                  setUpgradeForce(null)
                  setUpgradeKind(id)
                }}
                peerage={peerageOf(prestige)}
                prestige={prestige}
                onClose={() => {
                  setUpgradeKind(null)
                  setUpgradePreview(null)
                  setUpgradeForce(null)
                }}
              />
            ) : isSanguoFacilityKind(upgradeBuilding.kind) && uiSkin.parchmentUpgradeUi ? (
              <SanguoFacilityUpgradePanel
                building={upgradeBuilding}
                internal={upgradePreview ?? internal}
                scale={scale}
                progression={progression}
                forceReason={upgradeForce}
                onConfirm={() => confirmUpgrade()}
                onCollectTax={collectHouseTax}
                taxReady={taxClaimable(facilityLevel(internal.levels, "house"), readTaxStamp(), now, effectSeason, activeEventBuffs.coinTaxMult).batches}
                tech={aggregateTech(roster.tech)}
                season={effectSeason}
                eventCoinTaxMult={activeEventBuffs.coinTaxMult}
                onClose={() => {
                  setUpgradeKind(null)
                  setUpgradePreview(null)
                  setUpgradeForce(null)
                }}
              />
            ) : (
            <UpgradeDialog
              guideText={tutorialActive && tutorialBuildStep ? tutorialDialogue.split("\n")[0] : undefined}
              building={upgradeBuilding}
              internal={upgradePreview ?? internal}
              scale={scale}
              progression={progression}
              forceReason={upgradeForce}
              onConfirm={() => confirmUpgrade()}
              onCollectTax={collectHouseTax}
              onClaimSalary={claimDailySalary}
              taxReady={taxClaimable(facilityLevel(internal.levels, "house"), readTaxStamp(), now, effectSeason, activeEventBuffs.coinTaxMult).batches}
              peerage={peerageOf(prestige)}
              tech={aggregateTech(roster.tech)}
              prestige={prestige}
              season={effectSeason}
              eventCoinTaxMult={activeEventBuffs.coinTaxMult}
              onClose={() => {
                setUpgradeKind(null)
                setUpgradePreview(null)
                setUpgradeForce(null)
              }}
            />
            )}
          </CityModal>
          ) : null}
          {marketOpen ? (
          <CityModal label="market" frame={{ left: leftW, bottom: barH }} hideModalClose={uiSkin.parchmentUpgradeUi} onClose={() => setMarketOpen(false)}>
            {uiSkin.parchmentUpgradeUi ? (
              <SanguoMarketPanel
                levels={internal.levels}
                resources={internal.resources}
                now={now}
                nonce={marketNonceState}
                dev={devOn}
                locked={!facilityUnlockInfo("market", progression).unlocked}
                lockReason={facilityUnlockInfo("market", progression).reason}
                season={effectSeason}
                eventMarketRateMult={activeEventBuffs.marketRateMult}
                scale={scale}
                progression={progression}
                onTrade={tradeMarket}
                onUpgrade={() => openUpgrade("market")}
                onRefreshQuotes={() => {
                  const next = bumpMarketNonce()
                  setMarketNonceState(next)
                  notify("市集行情已重擲")
                }}
                onClose={() => setMarketOpen(false)}
              />
            ) : (
            <MarketPanel
              levels={internal.levels}
              resources={internal.resources}
              now={now}
              nonce={marketNonceState}
              dev={devOn}
              locked={!facilityUnlockInfo("market", progression).unlocked}
              lockReason={facilityUnlockInfo("market", progression).reason}
              season={effectSeason}
              eventMarketRateMult={activeEventBuffs.marketRateMult}
              onTrade={tradeMarket}
              onUpgrade={() => openUpgrade("market")}
              onRefreshQuotes={() => {
                const next = bumpMarketNonce()
                setMarketNonceState(next)
                notify("市集行情已重擲")
              }}
              onClose={() => setMarketOpen(false)}
            />
            )}
          </CityModal>
          ) : null}
          {treasuryOpen ? (
          <CityModal label="treasury" hideModalClose onClose={() => setTreasuryOpen(false)}>
            <TreasuryPanel
              roster={roster}
              onUse={consumeTreasuryItem}
              jade={internal.resources.jade}
              locked={!featureUnlockInfo("treasury_premium", progression).unlocked}
              lockReason={featureUnlockInfo("treasury_premium", progression).reason}
              onBuyTreasure={buyTreasure}
              onClose={() => setTreasuryOpen(false)}
              onGo={(where) => {
                if (where === "forge" && facilityDenied("workshop")) return
                if (where === "forge" && isFacilityUnbuilt(internalRef.current.levels, "workshop")) {
                  openUpgrade("workshop")
                  return
                }
                closeModals()
                if (where === "forge") {
                  setForgeTab("forge")
                  setForgeOpen(true)
                  notify("工坊 · 強化與定向鍛造")
                  return
                }
                notify("營造隊列位於主城底欄，可直接施用急築令")
              }}
              onLockedNotice={(text) => {
                notify(text)
                playSfx("ui_denied")
              }}
            />
          </CityModal>
          ) : null}
          {stableOpen ? (
            <CityModal label="stable" hideModalClose onClose={() => setStableOpen(false)}>
              <StablePanel
                level={facilityLevel(internal.levels, "stable")}
                drawLeft={stableDrawLeft(now)}
                lastDraw={stableDrawText}
                food={internal.resources.food}
                canUpgrade={facilityLevel(internal.levels, "stable") < capFor("stable", facilityLevel(internal.levels, "gov"))}
                locked={!facilityUnlockInfo("stable", progression).unlocked}
                lockReason={facilityUnlockInfo("stable", progression).reason}
                onUpgrade={() => openUpgrade("stable")}
                onDraw={() => {
                  const gate = facilityUnlockInfo("stable", progression)
                  if (!gate.unlocked) {
                    notify(`🔒 未解鎖：${gate.reason}`)
                    return
                  }
                  const level = facilityLevel(internal.levels, "stable")
                  if (stableDrawLeft(Date.now()) <= 0) {
                    notify("今日相馬已滿 3 次，明日再來")
                    return
                  }
                  if (internal.resources.food < STABLE_DRAW_FOOD) {
                    notify(`糧食不足 ${STABLE_DRAW_FOOD}，無法相馬`)
                    return
                  }
                  const reward = stableDraw(level)
                  let nextRoster = rosterRef.current
                  const nextInternal = {
                    ...internalRef.current,
                    resources: { ...internalRef.current.resources, food: internalRef.current.resources.food - STABLE_DRAW_FOOD },
                  }
                  if (reward.kind === "coin" && reward.coin) {
                    nextInternal.resources.coin = nextInternal.resources.coin + reward.coin
                  } else if (reward.kind === "shard" && reward.shard) {
                    nextRoster = { ...nextRoster, shards: (nextRoster.shards ?? 0) + reward.shard }
                  } else if (reward.kind === "mount" && reward.eid) {
                    nextRoster = { ...nextRoster, loot: addDrops(lootOf(nextRoster), [reward.eid]) }
                  }
                  stableDrawTaken(Date.now())
                  applySettlement({ roster: nextRoster, internal: nextInternal })
                  setStableDrawText(`伯樂相馬：${reward.label}`)
                  notify(`伯樂相馬 · ${reward.label}`)
                }}
                onClose={() => setStableOpen(false)}
              />
            </CityModal>
          ) : null}
          {scenicKind ? (
          <CityModal label="scenic" frame={{ left: leftW, bottom: barH }} hideModalClose onClose={() => setScenicKind(null)}>
            {scenicKind === "shrine" && uiSkin.parchmentUpgradeUi ? (
              <ParchmentPagodaPanel
                building={INTERNAL_CONFIG.buildings.find((item) => item.kind === "shrine") ?? INTERNAL_CONFIG.buildings[0]!}
                internal={internal}
                scale={scale}
                progression={progression}
                towerBest={towerBest()}
                lastTower={lastTower}
                locked={!facilityUnlockInfo("shrine", progression).unlocked}
                lockReason={facilityUnlockInfo("shrine", progression).reason}
                dev={devOn}
                onFightTower={doFightTower}
                onUpgrade={() => {
                  confirmUpgrade("shrine")
                }}
                onClose={() => setScenicKind(null)}
              />
            ) : (
            <ScenicPanel
              kind={scenicKind}
              level={scenicKind === "pavilion" ? pavilionBuiltLevel(internal.levels) : facilityLevel(internal.levels, scenicKind)}
              cap={capFor(scenicKind, facilityLevel(internal.levels, "gov"))}
              now={now}
              dev={devOn}
              locked={!facilityUnlockInfo(scenicKind, progression).unlocked}
              lockReason={facilityUnlockInfo(scenicKind, progression).reason}
              fishLeft={pondRemainingToday(now)}
              lastFish={lastFish}
              pavilionReadyAtMs={pavilionInfo.readyAt}
              pendingEvent={pavilionInfo.pending ? pickPavilionEvent(0, pavilionInfo.pending) : null}
              lastPavilion={lastPavilion}
              towerBest={towerBest()}
              lastTower={lastTower}
              onFish={doFish}
              onRollPavilion={() => doRollPavilion(false)}
              onForcePavilion={() => doRollPavilion(true)}
              onChoosePavilion={doChoosePavilion}
              onFightTower={doFightTower}
              onUpgrade={() => openUpgrade(scenicKind)}
              onResetPond={() => {
                resetPondForTest()
                notify("今日垂釣已重置（測試）")
                setLastFish("")
              }}
              roster={roster}
              config={GENERAL_CONFIG}
              drillLevel={facilityLevel(internal.levels, "drill")}
              wallet={{ food: internal.resources.food, coin: internal.resources.coin }}
              sanguoSkin={uiSkin.parchmentUpgradeUi}
              scale={scale}
              onTrainStart={(id: string, hours: number) => {
                const cost = trainCost(hours)
                const current = internalRef.current
                if (current.resources.food < cost.food || current.resources.coin < cost.coin) {
                  notify(`資源不足：${hours} 小時修煉需 ${cost.food} 糧、${cost.coin} 刀幣`)
                  return
                }
                const result = trainStart(rosterRef.current, id, hours)
                if (!result.ok) {
                  const label =
                    result.reason === "garrisoned"
                      ? "北門駐防武將不可派遣修煉"
                      : result.reason === "world-march"
                        ? "該將正奉命遠征山河卷，不可派遣修煉"
                        : result.reason === "is-active"
                          ? "主將不可修煉"
                          : result.reason === "in-formation"
                            ? "麾下有兵的武將不可修煉（先全部遣返）"
                            : result.reason === "already-training"
                              ? "已在修煉"
                              : "派遣失敗"
                  notify(label)
                  return
                }
                let next = withResource(current, INTERNAL_CONFIG, "food", current.resources.food - cost.food)
                next = withResource(next, INTERNAL_CONFIG, "coin", next.resources.coin - cost.coin)
                setInternal(next)
                save(next)
                setRoster(result.state)
                saveRoster(result.state)
                markSaved()
                notify(`已派遣修煉 ${hours} 小時，耗 ${cost.food} 糧、${cost.coin} 刀幣`)
              }}
              onTrainCollect={(id: string) => {
                const record = roster.generals.find((item) => item.id === id)
                const result = trainCollect(
                  roster,
                  id,
                  GENERAL_CONFIG,
                  facilityLevel(internal.levels, "drill"),
                  Date.now(),
                  pavilionBuiltLevel(internal.levels),
                )
                if (!result.ok) {
                  notify(result.reason === "too-short" ? "修煉未滿 1 小時" : "尚未處於修煉中")
                  return
                }
                setRoster(result.state)
                saveRoster(result.state)
                notify(`${record?.name ?? "武將"} 修煉 ${result.hours} 小時，+${result.exp} 經驗`)
              }}
              onClose={() => setScenicKind(null)}
            />
            )}
          </CityModal>
          ) : null}
          {infirmaryOpen ? (
            <CityModal label="infirmary" frame={{ left: leftW, bottom: barH }} hideModalClose onClose={() => setInfirmaryOpen(false)}>
              <InfirmaryPanel
                internal={internal}
                nowMs={now}
                scale={scale}
                sanguoSkin={uiSkin.parchmentUpgradeUi}
                upgradeReason={infirmaryUpgradeReason}
                onHeal={(unit, men) => {
                  const res = startHeal(internalRef.current, unit, men, Date.now())
                  if (!res.ok) {
                    notify(res.reason === "not-enough-resource" ? "刀幣或糧食不足" : "無可治療傷兵")
                    playSfx("ui_denied")
                    return
                  }
                  internalRef.current = res.state
                  setInternal(res.state)
                  save(res.state)
                  markSaved()
                  const uname = GENERAL_CONFIG.troops.find((t) => t.id === unit)?.name ?? unit
                  notify(`已送入醫館治療：${uname} ${men.toLocaleString()} 名`)
                }}
                onHealAll={() => {
                  const res = startHealAll(internalRef.current, Date.now())
                  if (!res.ok) {
                    notify(res.reason === "not-enough-resource" ? `資源不足（需刀幣 ${res.cost.coin.toLocaleString()} · 糧食 ${res.cost.food.toLocaleString()}）` : "目前無待治傷兵")
                    playSfx("ui_denied")
                    return
                  }
                  internalRef.current = res.state
                  setInternal(res.state)
                  save(res.state)
                  markSaved()
                  notify(`一鍵全治已入列：共 ${res.totalMen.toLocaleString()} 名傷兵`)
                }}
                onCancelJob={(jobId) => {
                  const res = cancelHealJob(internalRef.current, jobId, Date.now())
                  if (!res.ok) return
                  internalRef.current = res.state
                  setInternal(res.state)
                  save(res.state)
                  markSaved()
                  notify(`已取消治療，傷兵退回病床（退刀幣 ${res.refunded.coin} · 糧食 ${res.refunded.food}）`)
                }}
                onRushJob={(jobId) => {
                  const res = rushHealJob(internalRef.current, rosterRef.current.troops, jobId, Date.now())
                  if (!res.ok) {
                    notify(res.reason === "not-enough-resource" ? "玉石不足，無法速成治療" : "無法速成")
                    playSfx("ui_denied")
                    return
                  }
                  const updatedRoster = { ...rosterRef.current, troops: res.troops }
                  rosterRef.current = updatedRoster
                  setRoster(updatedRoster)
                  saveRoster(updatedRoster)
                  internalRef.current = res.internal
                  setInternal(res.internal)
                  save(res.internal)
                  markSaved()
                  if (res.completed) {
                    const uname = GENERAL_CONFIG.troops.find((t) => t.id === res.completed?.unit)?.name ?? res.completed.unit
                    notify(`玉石速成完成（-${res.jadeSpent} 玉）：${uname} +${res.completed.men.toLocaleString()} 名歸營`)
                  }
                }}
                onUpgrade={() => openUpgrade(INFIRMARY.id)}
                onClose={() => setInfirmaryOpen(false)}
              />
            </CityModal>
          ) : null}
          {altarOpen ? (
            <CityModal label="altar" frame={{ left: leftW, bottom: barH }} hideModalClose onClose={() => setAltarOpen(false)}>
              <AltarPanel
                internal={internal}
                season={activeSeason}
                scale={scale}
                reason={altarReason}
                nowMs={now}
                onConfirm={() => {
                  if (confirmUpgrade("altar")) setAltarOpen(false)
                }}
                onClose={() => setAltarOpen(false)}
                onPray={() => {
                  const out = pray(internalRef.current, Date.now())
                  if (!out.ok) {
                    notify(out.reason === "cooldown" ? "祈天轉季尚在冷卻" : out.reason === "locked" ? "神壇 Lv.3 解鎖祈天轉季" : "祭品不足")
                    playSfx("ui_denied")
                    return
                  }
                  setInternal(out.state)
                  syncAltarSeasonCache(out.state)
                  notify("祈天轉季：天時已轉入下一季")
                }}
                onOffer={(key: IncenseKey) => {
                  const out = offerIncense(internalRef.current, key)
                  if (!out.ok) {
                    notify(out.reason === "locked" ? "神壇 Lv.4 解鎖香火獻祭" : "奉獻資源不足")
                    playSfx("ui_denied")
                    return
                  }
                  setInternal(out.state)
                  notify(`香火 +${out.gained}`)
                }}
                onRedeem={(optionId: string) => {
                  const out = redeemIncense(internalRef.current, rosterRef.current, optionId)
                  if (!out.ok) {
                    notify(out.reason === "locked" ? "神壇 Lv.4 解鎖香火兌換" : "香火尚未滿格")
                    playSfx("ui_denied")
                    return
                  }
                  setInternal(out.state)
                  setRoster(out.roster)
                  notify("香火已兌換，獎賞入庫")
                }}
                onBless={(unit: BlessingUnit) => {
                  const out = activateBlessing(internalRef.current, unit, Date.now())
                  if (!out.ok) {
                    notify(out.reason === "locked" ? "神壇 Lv.5 解鎖神獸祝福" : "香火尚未滿格")
                    playSfx("ui_denied")
                    return
                  }
                  setInternal(out.state)
                  notify("神獸祝福已降臨")
                }}
              />
            </CityModal>
          ) : null}
          {techOpen ? (
          <CityModal label="tech" frame={{ left: leftW, bottom: barH }} hideModalClose onClose={() => setTechOpen(false)}>
            {uiSkin.parchmentUpgradeUi ? (
              <ParchmentAcademyPanel
                building={INTERNAL_CONFIG.buildings.find((item) => item.kind === "academy") ?? INTERNAL_CONFIG.buildings[0]!}
                internal={internal}
                scale={scale}
                progression={progression}
                tech={roster.tech ?? {}}
                locked={!facilityUnlockInfo("academy", progression).unlocked}
                lockReason={facilityUnlockInfo("academy", progression).reason}
                onStudy={studyTech}
                onUpgrade={() => {
                  confirmUpgrade("academy")
                }}
                onClose={() => setTechOpen(false)}
              />
            ) : (
            <TechPanel
              tech={roster.tech ?? {}}
              coin={internal.resources.coin}
              wood={internal.resources.wood}
              stone={internal.resources.stone}
              iron={internal.resources.iron}
              onStudy={studyTech}
              academyLevel={facilityLevel(internal.levels, "academy")}
              academyCap={FACILITIES.find((item) => item.id === "academy")?.maxLevel ?? 15}
              locked={!facilityUnlockInfo("academy", progression).unlocked}
              lockReason={facilityUnlockInfo("academy", progression).reason}
              onUpgradeAcademy={() => {
                setTechOpen(false)
                openUpgrade("academy")
              }}
              onClose={() => setTechOpen(false)}
            />
            )}
          </CityModal>
          ) : null}
          {forgeOpen ? (
          <CityModal label="forge" hideModalClose onClose={() => setForgeOpen(false)}>
            <ForgePanel
              items={(roster.loot?.items ?? []).filter((item) => Boolean(gearOf(item.eid)))}
              forge={roster.forge ?? {}}
              bless={roster.bless ?? {}}
              shards={roster.shards ?? 0}
              iron={internal.resources.iron}
              coin={internal.resources.coin}
              defenseMedals={northGateDefenseOf(roster).defenseMedals}
              initialTab={forgeTab}
              locked={!facilityUnlockInfo("workshop", progression).unlocked}
              lockReason={facilityUnlockInfo("workshop", progression).reason}
              onForge={doForge}
              onTarget={doTargetForge}
              onCraftMoshou={doCraftMoshou}
              onClose={() => setForgeOpen(false)}
            />
          </CityModal>
          ) : null}
          {northGateAlertOpen && (northGateDefenseOf(roster).pendingAlert || patrolResolution) ? (
          <CityModal
            label="northgate_alert"
            frame={{ left: leftW, bottom: barH }}
            hideModalClose={uiSkin.parchmentUpgradeUi}
            onClose={() => {
              setNorthGateAlertOpen(false)
              setPatrolResolution(null)
            }}
          >
            {(() => {
              const defense = northGateDefenseOf(roster)
              const pending = defense.pendingAlert
              const gateLv = facilityLevel(internal.levels, "gate_n")
              if (patrolResolution || pending?.kind === "patrol") {
                const ev =
                  patrolResolution?.event ??
                  (pending?.kind === "patrol" ? patrolEventOf(pending.eventId) : null) ??
                  pickPatrolEvent(() => 0)
                const power = calcGarrisonPower(roster, GENERAL_CONFIG, gateLv, effectSeason, activeEventBuffs.siegeDefenseBonus)
                const patrolProps = {
                  event: ev,
                  garrisonPower: power,
                  resolution: patrolResolution,
                  onEngage: () => {
                    const raw = resolvePatrolEvent(power, ev)
                    const settled = applyPatrolSettlement(rosterRef.current, internalRef.current, INTERNAL_CONFIG, raw, Date.now())
                    applySettlement({ roster: settled.roster, internal: settled.internal })
                    markSaved()
                    setPatrolResolution(settled.resolution)
                    playSfx(settled.resolution.success ? "quest_complete" : "ui_click")
                    notify(`巡城捷報：墨守勳章 +${settled.resolution.medalsEarned}`)
                  },
                  onGoMoshouForge: openMoshouForge,
                  onClose: () => {
                    setPatrolResolution(null)
                    setNorthGateAlertOpen(false)
                  },
                }
                return uiSkin.parchmentUpgradeUi ? (
                  <SanguoNorthGatePatrolModal {...patrolProps} scale={scale} />
                ) : (
                  <NorthGatePatrolModal {...patrolProps} />
                )
              }
              if (!pending) return null
              const emergencyProps = {
                waveNumber: pending.wave,
                gateLevel: gateLv,
                season: effectSeason,
                eventDefenseBonus: activeEventBuffs.siegeDefenseBonus,
                roster,
                onFightRealtime: () => enterRealtimeSiege(pending.wave),
                onAvoid: () => {
                  const res = avoidNorthGateSiege(rosterRef.current, internalRef.current, Date.now())
                  applySettlement({ roster: res.roster, internal: res.internal })
                  markSaved()
                  setNorthGateAlertOpen(false)
                  playSfx("ui_denied")
                  notify(res.summaryText)
                },
                onGoGarrison: () => {
                  if (facilityDenied("gate_n")) return
                  closeModals()
                  setGateTab("garrison")
                  setMapOpen(true)
                },
                onGoMoshouForge: openMoshouForge,
                onPostpone: () => setNorthGateAlertOpen(false),
              }
              return uiSkin.parchmentUpgradeUi ? (
                <SanguoNorthGateEmergencyModal {...emergencyProps} scale={scale} />
              ) : (
                <NorthGateEmergencyModal {...emergencyProps} />
              )
            })()}
          </CityModal>
          ) : null}
          {pavilionReadyForEvents && cityEventFlow && cityEventFlow.phase === "modal" ? (
          <CityModal
            label="city_event"
            frame={{ left: leftW, bottom: barH }}
            hideModalClose={uiSkin.parchmentUpgradeUi}
            onClose={() => setCityEventFlow(null)}
          >
            {uiSkin.parchmentUpgradeUi ? (
              <SanguoCityEventModal
                event={cityEventFlow.event}
                season={cityEventFlow.season}
                internal={internal}
                roster={roster}
                scale={scale}
                onChoose={handleCityEventChoice}
                onClose={() => setCityEventFlow(null)}
              />
            ) : (
              <CityEventModal
                event={cityEventFlow.event}
                season={cityEventFlow.season}
                internal={internal}
                roster={roster}
                scale={scale}
                onChoose={handleCityEventChoice}
                onClose={() => setCityEventFlow(null)}
              />
            )}
          </CityModal>
          ) : null}
      {debug ? (
        <div style={{ position: "fixed", left: 8, top: 8, display: "flex", gap: 6, zIndex: 20, fontFamily: STYLE.fontTitle, fontSize: 12 }}>
          <button type="button" onClick={() => setSkin((current) => (current === "v3" ? "box" : "v3"))} style={chromeButton(false)}>
            {skin === "v3" ? "切灰盒" : "切 v3"}
          </button>
          <span style={{ color: STYLE.textMuted, background: STYLE.border, padding: "8px 10px" }}>
            {Math.round(vw)}×{Math.round(vh)} · scale {scale.toFixed(2)} · 階段 {stageNow}
          </span>
        </div>
      ) : null}
    </div>
  )
}

/** 窄屏底欄：兩排精簡格，唔再放 391 寬聊天欄同隊列，全部塞得入 320–900 寬。 */
function CompactBar({ onAction }: { onAction: (message: string) => void }) {
  const rows: readonly (readonly { label: string; message: string }[])[] = [
    [
      { label: "內政", message: "MOCK_內政" },
      { label: "任務", message: "MOCK_任務" },
      { label: "建築", message: "MOCK_建築" },
      { label: "競技", message: "MOCK_競技" },
      { label: "師徒", message: "MOCK_師徒" },
    ],
    [
      { label: "武將", message: "MOCK_技能" },
      { label: "論壇", message: "MOCK_論壇" },
      { label: "幫助", message: "MOCK_幫助" },
      { label: "充值", message: "MOCK_充值" },
      { label: "商城", message: "MOCK_商城" },
    ],
  ]
  return (
    <div data-ui-id="city_compact_bar" style={{ display: "grid", gap: 4, padding: 4, height: "100%", boxSizing: "border-box", background: STYLE.panel, boxShadow: `inset 0 1px 0 ${STYLE.gold}` }}>
      {rows.map((row, index) => (
        <div key={index} style={{ display: "grid", gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))`, gap: 4 }}>
          {row.map((cell) => (
            <button
              key={cell.label}
              type="button"
              onClick={() => onAction(cell.message)}
              style={{
                background: STYLE.panelRaise,
                color: STYLE.text,
                border: `1px solid ${STYLE.gold}`,
                fontFamily: STYLE.fontValue,
                fontSize: 12,
                lineHeight: 1.2,
                padding: "6px 0",
                cursor: "pointer",
              }}
            >
              {cell.label}
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}

function chromeButton(active: boolean) {
  return {
    background: active ? STYLE.gold : STYLE.panel,
    color: active ? STYLE.border : STYLE.text,
    border: `1px solid ${STYLE.gold}`,
    fontFamily: STYLE.fontValue,
    fontSize: 13,
    lineHeight: 1,
    padding: "8px 12px",
    cursor: "pointer",
  }
}
