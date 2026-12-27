/**
 * 四階段成長：雙開局預設（單一真相）。
 *
 * - formal（預設新檔）：刀幣 300／糧 250／木 250／鐵 0／石 0，人口 20，
 *   七兵種全為 0，八棟基礎建築 Lv.1——白手興家：由五步墨翟引導逐步點亮，
 *   第 5 步親手徵召首批刀兵（不再白送 120 刀兵）。
 *   人口 20 對應 Lv.1 上限 80（官府 +60/級、民居 +80/級）。
 * - dev（`?dev=1` 控制台一鍵）：資源各 60,000（刀幣 30,000）、七兵種齊 3,961、
 *   官府 Lv.7＋核心建築跳級，方便驗收中後期與全階段功能；引導一律視為已完成。
 *
 * 純函數＋一個「寫檔」包裝；紅線 `data/generals.json` 零改動（開局兵力在此覆寫）。
 */
import {
  EMPTY_SLOT,
  GRID_CELLS,
  STARTER_GENERAL_ID,
  STARTER_GENERAL_NOTICE,
  createRoster,
  grantStarterGeneral,
  save as saveRoster,
} from "../general/engine.ts"
import { createState, save as saveInternal } from "../internal/engine.ts"
import type { RosterState, TutorialState } from "../general/types.ts"
import type { GeneralConfig } from "../general/types.ts"
import type { InternalConfig, InternalState } from "../internal/types.ts"
import { emptyNorthGateDefense } from "../config/northGateDefense.ts"
import { TUTORIAL_LAST_STEP } from "../config/tutorial.ts"

export { STARTER_GENERAL_ID, STARTER_GENERAL_NOTICE, grantStarterGeneral }

export type StartProfile = "formal" | "dev"

export interface StartSpec {
  resources: Record<string, number>
  /** 七兵種開局兵數；未列者為 0。 */
  troops: Record<string, number>
  /** 建築跳級（未列者保持 Lv.1）。 */
  buildings?: Record<string, number>
}

export const FORMAL_START: StartSpec = {
  // P0 平衡：開局對齊引導經濟「剛好夠造」（刀800／糧900／木600／鐵200／石300）；
  // 十步獎勵不變，引導完約刀3,660，夠即升官府 Lv.3，唔會呆等，亦唔會全程無紅字壓力。
  resources: { pop: 20, jade: 0, coin: 800, food: 900, wood: 600, iron: 200, stone: 300 },
  troops: {},
  // WP-76：正式局白手起家——八棟基礎設施一律 Lv.0（空地），引導逐棟由無到有建至 Lv.1。
  // WP-86 wave2：後期七棟（書院／市集／亭院／馬廐／酒館／工坊／寶塔）開局同樣 Lv.0 挂空地貼片。
  buildings: {
    gov: 0, house: 0, farm: 0, forest: 0, mine: 0, quarry: 0, barrack: 0, drill: 0,
    academy: 0, market: 0, pavilion: 0, stable: 0, tavern: 0, workshop: 0, shrine: 0,
  },
}

export const DEV_START: StartSpec = {
  resources: { pop: 320, jade: 6000, coin: 30000, food: 60000, wood: 60000, iron: 60000, stone: 60000 },
  troops: { blade: 1200, halberd: 800, bow: 960, shield: 640, cavalry: 320, scholar: 40, beast: 1 },
  buildings: { gov: 7, barrack: 10, stable: 3, academy: 3, workshop: 6, drill: 5, market: 5, tavern: 5, pavilion: 3 },
}

export function specOf(profile: StartProfile): StartSpec {
  return profile === "dev" ? DEV_START : FORMAL_START
}

/** 把開局兵力套落 roster（未列兵種歸 0；其他欄位不動）。 */
export function applyStartTroops(roster: RosterState, troops: Readonly<Record<string, number>>): RosterState {
  const next: Record<string, number> = {}
  for (const row of Object.keys(roster.troops)) next[row] = Math.max(0, Math.floor(troops[row] ?? 0))
  for (const row of Object.keys(troops)) if (!(row in next)) next[row] = Math.max(0, Math.floor(troops[row] ?? 0))
  return { ...roster, troops: next }
}

/** 把開局資源／建築套落內政（只覆蓋有列項）。 */
export function applyStartInternal(internal: InternalState, spec: StartSpec): InternalState {
  const resources = { ...internal.resources }
  for (const [key, value] of Object.entries(spec.resources)) {
    if (key in resources) (resources as Record<string, number>)[key] = value
  }
  const levels = { ...internal.levels }
  for (const [key, value] of Object.entries(spec.buildings ?? {})) levels[key] = value
  return { ...internal, resources, levels }
}

/** 開局引導狀態：正式檔由第 1 步開始；測試高庫存檔視為已完成。 */
export function tutorialForProfile(profile: StartProfile): TutorialState {
  return profile === "dev"
    ? { step: TUTORIAL_LAST_STEP, completed: true, skipped: false, claimedSteps: [] }
    : { step: 1, completed: false, skipped: false, claimedSteps: [] }
}

/**
 * 方案 A1：判斷當前狀態是否應自動發放入門白將「玄甲親衛長（g75_75）」。
 * 覆蓋：進入第 10 步「點兵入伍」、引導完成、跳過引導、測試全開，或已建成校場下打開點兵校場的兜底保護。
 */
export function shouldAutoGrantStarterGeneral(
  roster: RosterState,
  opts?: { testUnlockAll?: boolean; openingDrill?: boolean; drillLevel?: number },
): boolean {
  if (roster.generals.length > 0) return false
  if (opts?.testUnlockAll) return true
  if (opts?.openingDrill && (opts.drillLevel ?? 0) >= 1) return true
  const tutorial = roster.tutorial
  if (!tutorial) return true
  if (tutorial.completed || tutorial.skipped) return true
  return tutorial.step >= TUTORIAL_LAST_STEP
}

/** 跳過引導（純函式）：標記已完成＋已跳過，並立即冪等發放入門白將「玄甲親衛長（g75_75）」。 */
export function skipTutorial(
  roster: RosterState,
  now = Date.now(),
): { roster: RosterState; granted: boolean } {
  const prev = roster.tutorial
  const nextTutorial: TutorialState = {
    step: prev?.step ?? 1,
    completed: true,
    skipped: true,
    claimedSteps: prev?.claimedSteps ? [...prev.claimedSteps] : [],
    ...(prev?.guidedBuildings ? { guidedBuildings: [...prev.guidedBuildings] } : {}),
    ...(prev?.ackSteps ? { ackSteps: [...prev.ackSteps] } : {}),
    ...(prev?.unlockedUnits ? { unlockedUnits: [...prev.unlockedUnits] } : {}),
  }
  return grantStarterGeneral({ ...roster, tutorial: nextTutorial }, now)
}

/** 純函數：新開局（正式局 0 武將起步；開發高庫存檔自動配發入門白將玄甲親衛長）。 */
export function applyStartProfile(
  roster: RosterState,
  internal: InternalState,
  profile: StartProfile,
): { roster: RosterState; internal: InternalState } {
  const spec = specOf(profile)
  const startedAt = Number.isFinite(roster.clock) && roster.clock > 0 ? Math.floor(roster.clock) : Date.now()
  const initEvents = { lastTriggeredAt: startedAt, recentIds: [], activeBuffs: [] }
  const initNorthGate = emptyNorthGateDefense(startedAt)
  const cleanRoster: RosterState = {
    ...applyStartTroops(roster, spec.troops),
    generals: [],
    activeId: null,
    gear: {},
    formation: roster.formation.map(() => ({ ...EMPTY_SLOT })),
    grid: Array.from({ length: GRID_CELLS }, () => null),
    spirit: {},
    training: {},
    trainPlan: {},
    tutorial: tutorialForProfile(profile),
    cityEventState: initEvents,
    northGateDefense: initNorthGate,
    defenseMedal: 0,
  }
  const finalRoster = profile === "dev" ? grantStarterGeneral(cleanRoster, startedAt).roster : cleanRoster
  return {
    roster: finalRoster,
    internal: {
      ...applyStartInternal(internal, spec),
      cityEventState: initEvents,
      northGateDefense: initNorthGate,
      defenseMedal: 0,
    },
  }
}

/** 控制台一鍵：直接建新檔並寫入存檔（呼叫端通常跟住 reload）。 */
export function seedStartProfile(
  profile: StartProfile,
  generalConfig: GeneralConfig,
  internalConfig: InternalConfig,
  storage: Pick<Storage, "setItem"> = localStorage,
): { roster: RosterState; internal: InternalState } {
  const { roster, internal } = applyStartProfile(createRoster(generalConfig), createState(internalConfig), profile)
  saveRoster(roster, storage)
  saveInternal(internal, storage)
  return { roster, internal }
}
