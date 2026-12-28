/**
 * 四階段成長型解鎖系統：單一真相來源。
 *
 * 以「官府等級（govLevel）＋北門烽火（siegeClearedWaves）／主線里程碑
 * （clearedStages、claimedQuests、prestige）＋新手引導進度（tutorialStep／tutorialCompleted）」
 * 驅動四階段漸進解鎖：
 *
 * - 基礎建築 8 棟（階段一・立基，新手引導十步內逐步點亮）：
 *   官府（第 1 步）、農田（第 2 步）、森林（第 3 步）、石窟（第 4 步）、礦山（第 5 步）、
 *   民居（第 6 步）、徵兵營（第 7 步）、點兵校場（第 9 步）。
 * - 階段二・固城（官府 Lv.3–4）：市集、北門塔、墨家書院、池塘；盾兵、弓兵；2 個武將位。
 * - 階段三・強兵（官府 Lv.5–6）：工坊、馬廐、酒館、亭院；戟兵、騎兵；3 個武將位。
 * - 階段四・墨攻（官府 Lv.7+／晉爵）：寶塔、高階寶庫；神獸；4 個武將位。（學者已下放至書院 Lv.3，見 UNIT_BUILDING_UNLOCK。）
 *
 * `testUnlockAll` 為測試／驗收一鍵全開開關（預設關閉，持久化於 localStorage），
 * 訂閱模式參照 `src/config/vfxFlags.ts` 的 `useSyncExternalStore` 寫法。
 */
import type { RosterState } from "../general/types.ts"
import type { InternalState } from "../internal/types.ts"
import { TUTORIAL_LAST_STEP } from "./tutorial.ts"

export type ProgressionStage = 1 | 2 | 3 | 4

export interface ProgressionInput {
  govLevel: number
  clearedStages?: readonly string[]
  claimedQuests?: readonly string[]
  siegeClearedWaves?: number
  prestige?: number
  /** 未傳時自動讀取全域 testUnlockAll 開關 */
  testUnlockAll?: boolean
  /** 新手引導目前步驟（1–5）；未傳時視為已完成（向下相容）。 */
  tutorialStep?: number
  /** 新手引導是否已完成／跳過；未傳時預設 `true`（舊存檔、舊測試一律視為已完成）。 */
  tutorialCompleted?: boolean
  /** WP-59D：當前建築實際等級（供七兵種「純建築解鎖」判定）。未傳時退回舊四階段語意。 */
  levels?: Readonly<Record<string, number>>
  /** WP-59D：起神壇等級（神獸解鎖用；神壇不在 levels 表）。 */
  altarLevel?: number
}

export interface ProgressionStageDef {
  stage: ProgressionStage
  /** 例：`階段一・立基` */
  title: string
  /** 短名，例：`立基` */
  short: string
  minGov: number
  /** 完整解鎖條件文案（鎖定提示直接用此句） */
  requirement: string
  facilities: readonly string[]
  units: readonly string[]
  generalSlots: number
}

export const PROGRESSION_STAGES: readonly ProgressionStageDef[] = [
  {
    stage: 1,
    title: "階段一・立基",
    short: "立基",
    minGov: 1,
    requirement: "開局預設（官府 Lv.1）",
    facilities: ["gov", "house", "farm", "forest", "barrack", "drill"],
    units: ["blade"],
    generalSlots: 1,
  },
  {
    stage: 2,
    title: "階段二・固城",
    short: "固城",
    minGov: 3,
    requirement: "官府 Lv.3 且通關第 1 關（或完成 3 步主線）",
    facilities: ["market", "gate_n", "academy", "pond"],
    units: ["bow", "shield"],
    generalSlots: 2,
  },
  {
    stage: 3,
    title: "階段三・強兵",
    short: "強兵",
    minGov: 5,
    requirement: "官府 Lv.5 且擊退北門烽火 1 波（或通關 3 關）",
    facilities: ["workshop", "stable", "tavern", "pavilion"],
    units: ["halberd", "cavalry"],
    generalSlots: 3,
  },
  {
    stage: 4,
    title: "階段四・墨攻",
    short: "墨攻",
    minGov: 7,
    requirement: "官府 Lv.7 且擊退烽火 3 波／聲望 2,000 晉爵（或通關 5 關）",
    facilities: ["shrine", "treasury_premium"],
    units: ["scholar", "beast"],
    generalSlots: 4,
  },
] as const

function stageDef(stage: ProgressionStage): ProgressionStageDef {
  return PROGRESSION_STAGES[stage - 1]!
}

/** 基礎建築 8 棟：新手引導內由少到多逐步點亮。 */
export const BASIC_FACILITY_IDS = ["gov", "house", "farm", "forest", "mine", "quarry", "barrack", "drill"] as const

/** 後期開放 9 棟：完成新手引導後分三層解鎖。 */
export const LATE_FACILITY_IDS = ["market", "gate_n", "academy", "pond", "workshop", "stable", "tavern", "pavilion", "shrine"] as const

/** 基礎建築各自所處階段（礦山／石窟屬階段二官府 Lv.2，其餘屬階段一）。 */
const BASIC_STAGE: Readonly<Record<string, ProgressionStage>> = {
  gov: 1,
  house: 1,
  farm: 1,
  forest: 1,
  barrack: 1,
  drill: 1,
  mine: 2,
  quarry: 2,
}

/** 設施 id → 所屬階段（17 棟設施＋高階寶庫功能）。 */
export const FACILITY_STAGE: Readonly<Record<string, ProgressionStage>> = (() => {
  const table: Record<string, ProgressionStage> = {}
  for (const def of PROGRESSION_STAGES) for (const id of def.facilities) table[id] = def.stage
  for (const [id, stage] of Object.entries(BASIC_STAGE)) table[id] = stage
  return table
})()

/**
 * WP-59C：設施自身的官府等級門檻（與四階段並行；設施一經達標即開，不再等主線里程碑）。
 * 節奏：Lv.1 基礎資源＋民居＋徵兵營＋校場｜Lv.2 市集＋酒館｜Lv.3 工坊＋北門塔｜
 * Lv.4 馬廄＋亭院｜Lv.5 墨家書院＋池塘＋寶塔｜Lv.6 起神壇（由 `altar.ts` 掌管）。
 */
export const FACILITY_GOV: Readonly<Record<string, number>> = {
  gov: 1,
  house: 1,
  farm: 1,
  forest: 1,
  barrack: 1,
  drill: 1,
  mine: 2,
  quarry: 2,
  market: 2,
  tavern: 3,
  workshop: 3,
  gate_n: 3,
  stable: 4,
  pavilion: 4,
  academy: 5,
  pond: 5,
  shrine: 5,
}

/** 設施解鎖所需官府等級（未列表者回 1）。 */
export function facilityGovLevel(id: string): number {
  return FACILITY_GOV[id] ?? 1
}

/** 四格出征位：第 1 位隨官府 Lv.1；第 2 位要官府 Lv.3 建成酒館；第 3、4 位 Lv.4／Lv.5。 */
export const GENERAL_SLOT_GOV: Readonly<Record<number, number>> = { 1: 1, 2: 3, 3: 4, 4: 5 }

export function generalSlotGovLevel(slotIndex: number): number {
  const slot = Math.min(4, Math.max(1, Math.floor(slotIndex || 1)))
  return GENERAL_SLOT_GOV[slot] ?? 5
}

const UNIT_LABEL: Readonly<Record<string, string>> = {
  blade: "刀兵",
  bow: "弓兵",
  shield: "盾兵",
  halberd: "戟兵",
  cavalry: "騎兵",
  scholar: "學者",
  beast: "神獸",
}

/** 兵種 id → 所屬階段。 */
export const UNIT_STAGE: Readonly<Record<string, ProgressionStage>> = (() => {
  const table: Record<string, ProgressionStage> = {}
  for (const def of PROGRESSION_STAGES) for (const unit of def.units) table[unit] = def.stage
  return table
})()

/** 武將位（1 起計）→ 所屬階段。 */
export const GENERAL_SLOT_STAGE: Readonly<Record<number, ProgressionStage>> = {
  1: 1,
  2: 2,
  3: 3,
  4: 4,
}

// ————————————————— 測試一鍵全開開關（持久化＋訂閱） —————————————————

export const TEST_UNLOCK_ALL_KEY = "mogong.testUnlockAll.v1"

type StorageLike = Pick<Storage, "getItem" | "setItem">

let unlockAll = false
let hydrated = false
const listeners = new Set<() => void>()

function storageOf(storage?: StorageLike | null): StorageLike | null {
  if (storage) return storage
  try {
    if (typeof localStorage !== "undefined") return localStorage
  } catch {
    return null
  }
  return null
}

function parseFlag(raw: string | null | undefined): boolean {
  if (!raw) return false
  const text = raw.trim().toLowerCase()
  return text === "1" || text === "true" || text === '"true"'
}

function emit(): void {
  for (const listener of listeners) {
    try {
      listener()
    } catch {
      /* 單一訂閱者出錯不影響其他 */
    }
  }
}

/** 首次呼叫才讀 localStorage；之後用記憶體值，切換即時生效。 */
export function isTestUnlockAll(storage?: StorageLike | null): boolean {
  if (storage) {
    try {
      return parseFlag(storage.getItem(TEST_UNLOCK_ALL_KEY))
    } catch {
      return false
    }
  }
  if (!hydrated) {
    const box = storageOf()
    if (box) {
      try {
        unlockAll = parseFlag(box.getItem(TEST_UNLOCK_ALL_KEY))
      } catch {
        unlockAll = false
      }
    }
    hydrated = true
  }
  return unlockAll
}

export function setTestUnlockAll(enabled: boolean, storage?: StorageLike | null): boolean {
  unlockAll = enabled !== false
  hydrated = true
  const box = storageOf(storage)
  if (box) {
    try {
      box.setItem(TEST_UNLOCK_ALL_KEY, unlockAll ? "1" : "0")
    } catch {
      /* 私隱模式等寫入失敗：靜默，記憶體值仍可用 */
    }
  }
  emit()
  return unlockAll
}

export function toggleTestUnlockAll(storage?: StorageLike | null): boolean {
  return setTestUnlockAll(!isTestUnlockAll(), storage)
}

export function subscribeTestUnlockAll(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** 測試用：回到未 hydrate 狀態並清空訂閱。 */
export function resetTestUnlockAllForTest(): void {
  unlockAll = false
  hydrated = false
  listeners.clear()
}

// ————————————————— 四階段判定 —————————————————

function unlockedFlag(input: ProgressionInput): boolean {
  return input.testUnlockAll === undefined ? isTestUnlockAll() : input.testUnlockAll === true
}

/** 新手引導是否已完成／跳過（未傳欄位一律視為已完成，向下相容）。 */
function tutorialDone(input: ProgressionInput): boolean {
  return input.tutorialCompleted !== false
}

function tutorialStepOf(input: ProgressionInput): number {
  const raw = Math.round(input.tutorialStep ?? TUTORIAL_LAST_STEP)
  return Math.min(TUTORIAL_LAST_STEP, Math.max(1, Number.isFinite(raw) ? raw : TUTORIAL_LAST_STEP))
}

function govMetOf(stage: ProgressionStage, input: ProgressionInput): boolean {
  return Math.max(1, Math.floor(input.govLevel || 0)) >= stageDef(stage).minGov
}

function milestoneMetOf(stage: ProgressionStage, input: ProgressionInput): boolean {
  const cleared = input.clearedStages?.length ?? 0
  const quests = input.claimedQuests?.length ?? 0
  const waves = Math.max(0, Math.floor(input.siegeClearedWaves ?? 0))
  const prestige = Math.max(0, Math.floor(input.prestige ?? 0))
  switch (stage) {
    case 1:
      return true
    case 2:
      return cleared >= 1 || quests >= 3
    case 3:
      return waves >= 1 || cleared >= 3
    case 4:
      return waves >= 3 || prestige >= 2000 || cleared >= 5
  }
}

export interface StageRequirementStatus {
  unlocked: boolean
  stage: ProgressionStage
  title: string
  govMet: boolean
  milestoneMet: boolean
  minGov: number
  reason: string
  bypassed: boolean
}

export function stageRequirementStatus(stage: ProgressionStage, input: ProgressionInput): StageRequirementStatus {
  const def = stageDef(stage)
  const bypassed = unlockedFlag(input)
  const govMet = govMetOf(stage, input)
  const milestoneMet = milestoneMetOf(stage, input)
  const tutorialMet = tutorialDone(input) || bypassed || stage === 1
  const unlocked = bypassed || (tutorialMet && govMet && milestoneMet)
  const reason = unlocked
    ? ""
    : tutorialMet
      ? `${def.title}：${def.requirement}`
      : `${def.title}：先完成新手引導，並${def.requirement}`
  return {
    unlocked,
    stage,
    title: def.title,
    govMet,
    milestoneMet,
    minGov: def.minGov,
    reason,
    bypassed,
  }
}

export function currentStageOf(input: ProgressionInput): ProgressionStage {
  if (unlockedFlag(input)) return 4
  if (!tutorialDone(input)) return 1
  const gov = Math.max(1, Math.floor(input.govLevel || 0))
  let best: ProgressionStage = 1
  for (const def of PROGRESSION_STAGES) {
    if (gov >= def.minGov && milestoneMetOf(def.stage, input)) best = def.stage
  }
  return best
}

export interface UnlockInfo {
  unlocked: boolean
  stage: ProgressionStage
  stageTitle: string
  reason: string
  bypassed: boolean
}

function infoFor(stage: ProgressionStage, input: ProgressionInput): UnlockInfo {
  const status = stageRequirementStatus(stage, input)
  return {
    unlocked: status.unlocked,
    stage,
    stageTitle: status.title,
    reason: status.reason,
    bypassed: status.bypassed,
  }
}

/** 基礎建築 8 棟的逐步點亮規則（未解鎖時 reason 一律正式書面繁體中文）。 */
function basicUnlockInfo(id: string, input: ProgressionInput): UnlockInfo {
  const stage: ProgressionStage = BASIC_STAGE[id] ?? 1
  const stageTitle = stageDef(stage).title
  const bypassed = unlockedFlag(input)
  const completed = tutorialDone(input) || bypassed
  const step = tutorialStepOf(input)

  if (bypassed) {
    return { unlocked: true, stage, stageTitle, reason: "", bypassed: true }
  }

  switch (id) {
    case "gov":
      return { unlocked: true, stage: 1, stageTitle, reason: "", bypassed: false }
    case "farm":
      return completed || step >= 2
        ? { unlocked: true, stage, stageTitle, reason: "", bypassed: false }
        : { unlocked: false, stage, stageTitle, reason: "新手引導第 2 步「開墾農田」時開放", bypassed: false }
    case "forest":
      return completed || step >= 3
        ? { unlocked: true, stage, stageTitle, reason: "", bypassed: false }
        : { unlocked: false, stage, stageTitle, reason: "新手引導第 3 步「闢建林場」時開放", bypassed: false }
    case "quarry":
      return completed || step >= 4
        ? { unlocked: true, stage, stageTitle, reason: "", bypassed: false }
        : { unlocked: false, stage, stageTitle, reason: "新手引導第 4 步「開鑿石窟」時開放", bypassed: false }
    case "mine":
      return completed || step >= 5
        ? { unlocked: true, stage, stageTitle, reason: "", bypassed: false }
        : { unlocked: false, stage, stageTitle, reason: "新手引導第 5 步「開採礦山」時開放", bypassed: false }
    case "house":
      return completed || step >= 6
        ? { unlocked: true, stage, stageTitle, reason: "", bypassed: false }
        : { unlocked: false, stage, stageTitle, reason: "新手引導第 6 步「安民收稅」時開放", bypassed: false }
    case "barrack":
      return completed || step >= 7
        ? { unlocked: true, stage, stageTitle, reason: "", bypassed: false }
        : { unlocked: false, stage, stageTitle, reason: "新手引導第 7 步「營建徵兵營」時開放", bypassed: false }
    case "drill":
      return completed || step >= 9
        ? { unlocked: true, stage, stageTitle, reason: "", bypassed: false }
        : { unlocked: false, stage, stageTitle, reason: "新手引導第 9 步「營建點兵校場」時開放", bypassed: false }
    default:
      return { unlocked: false, stage, stageTitle, reason: "尚未開放", bypassed: false }
  }
}

export function facilityUnlockInfo(id: string, input: ProgressionInput): UnlockInfo {
  if (BASIC_FACILITY_IDS.includes(id as (typeof BASIC_FACILITY_IDS)[number])) {
    return basicUnlockInfo(id, input)
  }
  // WP-59C：後期設施改以「官府等級門檻」為單一條件（四階段只留兵種與武將位）。
  const stage = FACILITY_STAGE[id] ?? 4
  const stageTitle = stageDef(stage).title
  const bypassed = unlockedFlag(input)
  if (bypassed) return { unlocked: true, stage, stageTitle, reason: "", bypassed: true }
  const need = facilityGovLevel(id)
  const gov = Math.max(1, Math.floor(input.govLevel || 0))
  if (!tutorialDone(input)) {
    return { unlocked: false, stage, stageTitle, reason: `${FACILITY_NAMES[id] ?? "此建築"}：先完成新手引導，官府升至 Lv.${need} 後開放`, bypassed: false }
  }
  if (gov < need) {
    return { unlocked: false, stage, stageTitle, reason: `${FACILITY_NAMES[id] ?? "此建築"}：官府升至 Lv.${need} 後開放`, bypassed: false }
  }
  return { unlocked: true, stage, stageTitle, reason: "", bypassed: false }
}

/**
 * WP-59D：七兵種「純建築等級解鎖」單一真相（零烽火／聲望／通關附加條件）。
 * 刀＝徵兵營 Lv.1；盾＝Lv.2；弓＝Lv.3；戟＝Lv.4；騎＝馬廄 Lv.1；學者＝書院 Lv.3；神獸＝起神壇 Lv.1。
 */
export const UNIT_BUILDING_UNLOCK: Readonly<Record<string, { building: string; level: number; label: string }>> = {
  blade: { building: "barrack", level: 1, label: "徵兵營" },
  bow: { building: "barrack", level: 3, label: "徵兵營" },
  shield: { building: "barrack", level: 2, label: "徵兵營" },
  halberd: { building: "barrack", level: 4, label: "徵兵營" },
  cavalry: { building: "stable", level: 1, label: "馬廄" },
  scholar: { building: "academy", level: 3, label: "墨家書院" },
  beast: { building: "altar", level: 1, label: "起神壇" },
}

export function unitUnlockInfo(unit: string, input: ProgressionInput): UnlockInfo {
  const stage = UNIT_STAGE[unit] ?? 1
  const stageTitle = stageDef(stage).title
  const spec = UNIT_BUILDING_UNLOCK[unit]
  // 有實際建築等級 → 純建築判定（不看烽火／聲望／通關）。
  if (spec && input.levels) {
    if (unlockedFlag(input)) return { unlocked: true, stage, stageTitle, reason: "", bypassed: true }
    // 純建築解鎖：不看引導進度、烽火、聲望或通關數。
    const have = spec.building === "altar"
      ? Math.max(0, Math.floor(input.altarLevel ?? 0))
      : Math.max(0, Math.floor(input.levels[spec.building] ?? 0))
    if (have < spec.level) {
      return { unlocked: false, stage, stageTitle, reason: `${UNIT_LABEL[unit] ?? "此兵種"}：${spec.label}升至 Lv.${spec.level} 後解鎖`, bypassed: false }
    }
    return { unlocked: true, stage, stageTitle, reason: "", bypassed: false }
  }
  return infoFor(stage, input)
}

/** slotIndex 以 1 起計（第 1–4 個武將位）。 */
export function generalSlotUnlockInfo(slotIndex: number, input: ProgressionInput): UnlockInfo {
  const slot = Math.min(4, Math.max(1, Math.floor(slotIndex || 1)))
  const stage = GENERAL_SLOT_STAGE[slot] ?? 4
  const stageTitle = stageDef(stage).title
  if (unlockedFlag(input)) return { unlocked: true, stage, stageTitle, reason: "", bypassed: true }
  const need = generalSlotGovLevel(slot)
  const gov = Math.max(1, Math.floor(input.govLevel || 0))
  if (!tutorialDone(input)) {
    return { unlocked: false, stage, stageTitle, reason: `第 ${slot} 出戰位：先完成新手引導，官府升至 Lv.${need} 後開放`, bypassed: false }
  }
  if (gov < need) {
    return { unlocked: false, stage, stageTitle, reason: `第 ${slot} 出戰位：官府升至 Lv.${need} 後開放`, bypassed: false }
  }
  // 第 2 位改由酒館開張解鎖：官府 Lv.3 只負責把酒館放出來，真正起用第二位武將
  // 要等酒館建成（Lv.1），免得玩家一升官府就多帶一將、跳過招將這一段。
  if (slot === 2) {
    const tavern = Math.max(0, Math.floor(Number((input.levels as Record<string, number> | undefined)?.["tavern"] ?? 0)))
    if (tavern < 1) {
      return { unlocked: false, stage, stageTitle, reason: `第 2 出戰位：官府升至 Lv.${need} 建成酒館後開放`, bypassed: false }
    }
  }
  return { unlocked: true, stage, stageTitle, reason: "", bypassed: false }
}

export function unlockedGeneralSlots(input: ProgressionInput): number {
  if (unlockedFlag(input)) return 4
  let open = 0
  for (let slot = 1; slot <= 4; slot += 1) {
    if (generalSlotUnlockInfo(slot, input).unlocked) open = slot
    else break
  }
  return Math.max(1, open)
}

export function featureUnlockInfo(feature: "treasury_premium", input: ProgressionInput): UnlockInfo {
  // 高階寶庫仍屬階段四（官府 Lv.7 ＋ 烽火／聲望／通關里程碑），不隨設施官府門檻改版。
  if (feature === "treasury_premium") return infoFor(4, input)
  return facilityUnlockInfo(feature, input)
}

// ————————————————— 硬性互動守衛（未解鎖一律禁止開介面） —————————————————

const FACILITY_NAMES: Readonly<Record<string, string>> = {
  gov: "官府",
  house: "民居",
  farm: "農田",
  forest: "森林",
  mine: "礦山",
  quarry: "石窟",
  barrack: "徵兵營",
  drill: "點兵校場",
  market: "市集",
  gate_n: "北門塔",
  academy: "墨家書院",
  pond: "池塘",
  workshop: "工坊",
  stable: "馬廐",
  tavern: "酒館",
  pavilion: "亭院",
  shrine: "寶塔",
  altar: "起神壇",
  infirmary: "醫館",
  treasury_premium: "高階寶庫",
}

/** 建築 id → 玩家可見正式名稱。WP-55A：容錯物件輸入，杜絕 `[object Object]` 外洩。 */
export function facilityDisplayName(id: string): string {
  if (typeof id !== "string") {
    const raw = id as unknown as { id?: unknown; kind?: unknown; label?: unknown; name?: unknown } | null
    const fallback = raw?.label ?? raw?.name ?? raw?.id ?? raw?.kind
    return typeof fallback === "string" && fallback ? (FACILITY_NAMES[fallback] ?? fallback) : "此設施"
  }
  return FACILITY_NAMES[id] ?? id
}

/** 未解鎖時的正式鎖定提示；已解鎖回空字串。 */
export function facilityLockNotice(id: string, input: ProgressionInput): string {
  const info = facilityUnlockInfo(id, input)
  if (info.unlocked) return ""
  return `🔒 ${facilityDisplayName(id)}未解鎖：${info.reason}`
}

/** UI 入口統一守衛：allowed=false 時只可顯示 notice，絕不可開啟面板。 */
export function canOpenFacilityPanel(id: string, input: ProgressionInput): { allowed: boolean; notice: string } {
  const notice = facilityLockNotice(id, input)
  return { allowed: notice === "", notice }
}

const ACTION_FACILITY: Readonly<Record<string, string>> = {
  MOCK_列陣: "drill",
  MOCK_點兵校場: "drill",
  MOCK_點兵場: "barrack",
  MOCK_出城: "gate_n",
  MOCK_徵兵: "barrack",
  MOCK_徵兵營: "barrack",
  MOCK_招賢: "tavern",
  MOCK_酒館: "tavern",
  MOCK_馬廐: "stable",
  MOCK_工坊: "workshop",
  MOCK_書院: "academy",
  MOCK_墨家書院: "academy",
  MOCK_市集: "market",
  MOCK_池塘: "pond",
  MOCK_亭院: "pavilion",
  MOCK_寶塔: "shrine",
}

/** 把 `MOCK_*`／`MOCK_升級:xx`／`MOCK_資源:xx`／`MOCK_徵兵:xx` 入口映射至對應建築 id；非建築入口回 null。 */
export function facilityIdForAction(message: string): string | null {
  const fixed = ACTION_FACILITY[message]
  if (fixed) return fixed
  if (message.startsWith("MOCK_升級:")) {
    const id = message.slice("MOCK_升級:".length)
    return id || null
  }
  if (message.startsWith("MOCK_資源:")) {
    const id = message.slice("MOCK_資源:".length)
    return id || null
  }
  if (message.startsWith("MOCK_徵兵:")) {
    return "barrack"
  }
  return null
}

/** 具專屬內部玩法／選擇介面之 10 棟設施（未建 Lv.0 時一律先開營建卷宗 openUpgrade）。 */
export const FEATURE_FACILITY_IDS = [
  "pavilion",
  "pond",
  "shrine",
  "market",
  "academy",
  "stable",
  "workshop",
  "tavern",
  "barrack",
  "drill",
] as const

const LEVEL_ALIAS: Readonly<Record<string, string>> = { storage: "house", gate: "gate_n" }

/**
 * Item 59：讀取設施實際建成等級（與地圖名牌／主城奇遇守衛同一真相）。
 * - `pavilion`（亭院）：缺鍵、0 級或異常值一律為 0（未建）；
 * - 其餘設施：顯式 0 級為 0（未建），舊存檔缺鍵維持回退 Lv.1。
 */
export function effectiveFacilityBuiltLevel(
  levels: Readonly<Record<string, number>> | null | undefined,
  id: string,
): number {
  if (!levels) return 0
  if (id === "pavilion") {
    const raw = levels.pavilion
    return typeof raw === "number" && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0
  }
  const alias = LEVEL_ALIAS[id] ?? id
  const raw = levels[id] ?? levels[alias] ?? 1
  return typeof raw === "number" && Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0
}

/** Item 59：設施是否仍處於未營建狀態（Lv.0）。 */
export function isFacilityUnbuilt(
  levels: Readonly<Record<string, number>> | null | undefined,
  id: string,
): boolean {
  return effectiveFacilityBuiltLevel(levels, id) <= 0
}

export type FacilityEntryRoute =
  | { kind: "locked"; facilityId: string; notice: string }
  | { kind: "upgrade"; facilityId: string }
  | { kind: "feature"; facilityId: string }

/**
 * Item 59：設施點擊／任務前往統一路由裁決。
 * 1) 未解鎖 → 只出鎖定提示，禁開任何面板；
 * 2) 已解鎖但仍為 Lv.0（未建）或純升級建築 → 一律開 openUpgrade(id)（Lv.0 → Lv.1）；
 * 3) 已解鎖且已建成（Lv.>=1）之功能建築 → 開啟其專屬玩法面板。
 */
export function resolveFacilityEntryRoute(
  facilityId: string,
  levels: Readonly<Record<string, number>> | null | undefined,
  input: ProgressionInput,
): FacilityEntryRoute {
  const gate = canOpenFacilityPanel(facilityId, input)
  if (!gate.allowed) return { kind: "locked", facilityId, notice: gate.notice }
  const hasFeatureUi = (FEATURE_FACILITY_IDS as readonly string[]).includes(facilityId)
  if (!hasFeatureUi || isFacilityUnbuilt(levels, facilityId)) {
    return { kind: "upgrade", facilityId }
  }
  return { kind: "feature", facilityId }
}

/** 由內政／名冊存檔組出判定輸入（缺欄一律安全補預設）。 */
export function buildProgressionInput(
  internal: InternalState,
  roster: RosterState,
  prestige: number,
  testUnlockAll?: boolean,
): ProgressionInput {
  const tutorial = roster.tutorial
  // FORMAL_START／舊存檔省略 tavern 鍵時，facilityLevel("tavern") 視作 Lv.1；
  // 若顯式寫入 0（未建空地）則必須保持 0，故僅在 undefined 時正規化為 1。
  const levels =
    internal.levels.tavern === undefined
      ? { ...internal.levels, tavern: 1 }
      : internal.levels
  return {
    govLevel: internal.levels.gov ?? 1,
    clearedStages: roster.clearedStages ?? [],
    claimedQuests: roster.claimedQuests ?? [],
    siegeClearedWaves: roster.siege?.clearedWaves ?? 0,
    prestige,
    testUnlockAll,
    // 舊存檔缺 tutorial 欄 → 視為已完成引導（向下相容）。
    tutorialStep: tutorial?.step ?? TUTORIAL_LAST_STEP,
    tutorialCompleted: tutorial ? tutorial.completed || tutorial.skipped : true,
    levels,
    altarLevel: internal.altarLevel ?? 0,
  }
}

/** 階段短名，供 HUD／提示用。 */
export function stageShortName(stage: ProgressionStage): string {
  return stageDef(stage).short
}

/** 目前階段標題（測試全開時回 `🔓 測試全開`）。 */
export function currentStageLabel(input: ProgressionInput): string {
  if (unlockedFlag(input)) return "🔓 測試全開"
  return stageDef(currentStageOf(input)).title
}
