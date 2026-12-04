/**
 * 四階段成長型解鎖系統：單一真相來源。
 *
 * 以「官府等級（govLevel）＋北門烽火（siegeClearedWaves）／主線里程碑
 * （clearedStages、claimedQuests、prestige）」驅動四階段漸進解鎖：
 *
 * - 階段一・立基（官府 Lv.1–2）：官府、農田、森林、民居、徵兵營、點兵校場；刀兵；1 個武將位。
 * - 階段二・固城（官府 Lv.3–4）：礦山、石窟、北門、書院、市集、池塘；弓兵、盾兵；2 個武將位。
 * - 階段三・強兵（官府 Lv.5–6）：馬廐、工坊、酒館、亭院；戟兵、騎兵；3 個武將位。
 * - 階段四・墨攻（官府 Lv.7+／晉爵）：寶塔、高階寶庫；學者、神獸；4 個武將位。
 *
 * `testUnlockAll` 為測試／驗收一鍵全開開關（預設關閉，持久化於 localStorage），
 * 訂閱模式參照 `src/config/vfxFlags.ts` 的 `useSyncExternalStore` 寫法。
 */
import type { RosterState } from "../general/types.ts"
import type { InternalState } from "../internal/types.ts"

export type ProgressionStage = 1 | 2 | 3 | 4

export interface ProgressionInput {
  govLevel: number
  clearedStages?: readonly string[]
  claimedQuests?: readonly string[]
  siegeClearedWaves?: number
  prestige?: number
  /** 未傳時自動讀取全域 testUnlockAll 開關 */
  testUnlockAll?: boolean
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
    facilities: ["gov", "farm", "forest", "house", "barrack", "drill"],
    units: ["blade"],
    generalSlots: 1,
  },
  {
    stage: 2,
    title: "階段二・固城",
    short: "固城",
    minGov: 3,
    requirement: "官府 Lv.3 且通關第 1 關（或完成 3 步主線）",
    facilities: ["mine", "quarry", "gate_n", "academy", "market", "pond"],
    units: ["bow", "shield"],
    generalSlots: 2,
  },
  {
    stage: 3,
    title: "階段三・強兵",
    short: "強兵",
    minGov: 5,
    requirement: "官府 Lv.5 且擊退北門烽火 1 波（或通關 3 關）",
    facilities: ["stable", "workshop", "tavern", "pavilion"],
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

/** 設施 id → 所屬階段（17 棟設施＋高階寶庫功能）。 */
export const FACILITY_STAGE: Readonly<Record<string, ProgressionStage>> = (() => {
  const table: Record<string, ProgressionStage> = {}
  for (const def of PROGRESSION_STAGES) for (const id of def.facilities) table[id] = def.stage
  return table
})()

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
  const unlocked = bypassed || (govMet && milestoneMet)
  return {
    unlocked,
    stage,
    title: def.title,
    govMet,
    milestoneMet,
    minGov: def.minGov,
    reason: unlocked ? "" : `${def.title}：${def.requirement}`,
    bypassed,
  }
}

export function currentStageOf(input: ProgressionInput): ProgressionStage {
  if (unlockedFlag(input)) return 4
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

export function facilityUnlockInfo(id: string, input: ProgressionInput): UnlockInfo {
  const stage = FACILITY_STAGE[id] ?? 1
  return infoFor(stage, input)
}

export function unitUnlockInfo(unit: string, input: ProgressionInput): UnlockInfo {
  const stage = UNIT_STAGE[unit] ?? 1
  return infoFor(stage, input)
}

/** slotIndex 以 1 起計（第 1–4 個武將位）。 */
export function generalSlotUnlockInfo(slotIndex: number, input: ProgressionInput): UnlockInfo {
  const slot = Math.min(4, Math.max(1, Math.floor(slotIndex || 1)))
  const stage = GENERAL_SLOT_STAGE[slot] ?? 4
  return infoFor(stage, input)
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
  return facilityUnlockInfo(feature, input)
}

/** 由內政／名冊存檔組出判定輸入（缺欄一律安全補預設）。 */
export function buildProgressionInput(
  internal: InternalState,
  roster: RosterState,
  prestige: number,
  testUnlockAll?: boolean,
): ProgressionInput {
  return {
    govLevel: internal.levels.gov ?? 1,
    clearedStages: roster.clearedStages ?? [],
    claimedQuests: roster.claimedQuests ?? [],
    siegeClearedWaves: roster.siege?.clearedWaves ?? 0,
    prestige,
    testUnlockAll,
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
