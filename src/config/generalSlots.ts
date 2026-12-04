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

/** 四階段武將位（1–4）：傳入 progression 即以階段為準；否則先看測試全開，再看聲望階梯。 */
export function lineupCapOf(prestige: number, progression?: ProgressionInput): number {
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
