/**
 * WP-37B：單機版開將聲望門檻（第 2／3／4 將）。
 *
 * 舊版只靠爵位表 `hireCapByRank`，第 2 將要 1,200 聲望，單機節奏太慢；
 * 現改為聲望直接卡位——與爵位上限取較嚴者（雙重保險，唔會因爵位跳級而多開）。
 *
 * 四階段制下，`lineupCapOf(prestige, progression)` 優先跟隨四階段武將位（1–4）；
 * 未傳 `progression` 時先看測試全開，再退回本檔的聲望階梯（舊測試與舊呼叫端不變）。
 */
import { isTestUnlockAll, unlockedGeneralSlots, type ProgressionInput } from "./progression.ts"

export const GENERAL_SLOT_PRESTIGE = [0, 200, 800, 2000] as const
export const GENERAL_SLOT_CAP = GENERAL_SLOT_PRESTIGE.length

/** 依聲望可得武將數（至少 1）。 */
export function generalSlotCap(prestige: number): number {
  const value = Math.max(0, Math.floor(prestige))
  let cap = 1
  for (let index = 0; index < GENERAL_SLOT_PRESTIGE.length; index += 1) {
    if (value >= GENERAL_SLOT_PRESTIGE[index]!) cap = index + 1
  }
  return cap
}

/** 四階段武將位（1–4）：傳入 tavernLevel 即純酒館等級；否則傳入 progression 以階段為準；皆無則看測試全開，最後退回聲望階梯。 */
export function lineupCapOf(prestige: number, progression?: ProgressionInput, tavernLevel?: number): number {
  if (typeof tavernLevel === "number" && Number.isFinite(tavernLevel)) {
    return Math.max(1, Math.min(GENERAL_SLOT_CAP, generalSlotCapByTavern(tavernLevel)))
  }
  if (progression) return Math.max(1, Math.min(GENERAL_SLOT_CAP, unlockedGeneralSlots(progression)))
  if (isTestUnlockAll()) return GENERAL_SLOT_CAP
  return generalSlotCap(prestige)
}

/** 下一將的門檻；已滿 4 將回 null。 */
export function nextGeneralSlot(prestige: number): { slot: number; need: number; remain: number } | null {
  const cap = generalSlotCap(prestige)
  if (cap >= GENERAL_SLOT_CAP) return null
  const need = GENERAL_SLOT_PRESTIGE[cap]!
  return { slot: cap + 1, need, remain: Math.max(0, need - Math.floor(prestige)) }
}

/** 官府／酒館共用一行提示。 */
export function nextGeneralSlotText(prestige: number): string {
  const next = nextGeneralSlot(prestige)
  if (!next) return "四將已齊（聲望 2,000 封頂）"
  return `第 ${next.slot} 將需聲望 ${next.need.toLocaleString()}（尚欠 ${next.remain.toLocaleString()}）`
}

/**
 * WP-63B：開將改為「純建築等級」——酒館等級決定可上陣武將數，完全不再卡聲望。
 *
 * 第 1 將開局即有；建成酒館 Lv.1 即可招並上陣第 2 將；
 * 第 3／4 將沿用既有官府／酒館階梯（酒館 Lv.5／Lv.9）。
 * `renown`（聲望）欄位與累積邏輯原樣保留，留待日後爵位／高階建築使用。
 */
export const GENERAL_SLOT_TAVERN_LEVEL = [0, 1, 5, 9] as const

/** 依酒館等級可得武將數（至少 1）。 */
export function generalSlotCapByTavern(tavernLevel: number): number {
  const level = Math.max(0, Math.floor(Number.isFinite(tavernLevel) ? tavernLevel : 0))
  let cap = 1
  for (let index = 0; index < GENERAL_SLOT_TAVERN_LEVEL.length; index += 1) {
    if (level >= GENERAL_SLOT_TAVERN_LEVEL[index]!) cap = index + 1
  }
  return cap
}

/** 該出戰位（1 起計）所需的酒館等級；第 1 位開局即有（0）。 */
export function generalSlotTavernNeed(slot: number): number {
  const index = Math.min(GENERAL_SLOT_CAP, Math.max(1, Math.floor(slot || 1))) - 1
  return GENERAL_SLOT_TAVERN_LEVEL[index] ?? 0
}

/** 該出戰位的一行解鎖條件（給名冊／酒館面板用）。 */
export function generalSlotRequirementText(slot: number): string {
  const need = generalSlotTavernNeed(slot)
  return need <= 0 ? "開局即有" : `需酒館 Lv.${need}`
}

/** 下一將的酒館等級需求；四將已齊回 null。 */
export function nextGeneralSlotByTavern(tavernLevel: number): { slot: number; tavernLevel: number } | null {
  const cap = generalSlotCapByTavern(tavernLevel)
  if (cap >= GENERAL_SLOT_CAP) return null
  return { slot: cap + 1, tavernLevel: GENERAL_SLOT_TAVERN_LEVEL[cap]! }
}

/** 下一將提示（酒館等級制）。 */
export function nextGeneralSlotTavernText(tavernLevel: number): string {
  const next = nextGeneralSlotByTavern(tavernLevel)
  if (!next) return "四將已齊"
  return `第 ${next.slot} 將需酒館 Lv.${next.tavernLevel}`
}
