/**
 * WP-36B：點兵校場提示與掛機修煉倒數（純函數，供 DrillPanel 與 headless 測試共用）。
 */
import type { RosterState } from "./types.ts"

/** 一小時為可領門檻（與 `trainCollect` 的 too-short 判定同源）。 */
export const TRAIN_MIN_MS = 3_600_000

/** 兵營未編入 + 各將麾下皆 0。 */
export function hasAnyTroops(roster: RosterState): boolean {
  const barracks = Object.values(roster.troops ?? {}).reduce((sum, value) => sum + Math.max(0, Math.floor(value ?? 0)), 0)
  if (barracks > 0) return true
  const formed = (roster.formation ?? []).reduce((sum, slot) => sum + Math.max(0, Math.floor(slot?.count ?? 0)), 0)
  return formed > 0
}

export interface TrainCountdown {
  /** 距可領剩餘毫秒（已可領為 0）。 */
  remainMs: number
  /** 是否已過 1 小時門檻。 */
  collectable: boolean
  elapsedMs: number
}

export function trainCountdown(since: number | undefined, now: number): TrainCountdown {
  if (since == null || !Number.isFinite(since)) return { remainMs: TRAIN_MIN_MS, collectable: false, elapsedMs: 0 }
  const elapsedMs = Math.max(0, now - since)
  const remainMs = Math.max(0, TRAIN_MIN_MS - elapsedMs)
  return { remainMs, collectable: remainMs === 0, elapsedMs }
}

/** HH:MM:SS（秒向上取整，避免顯示 00:00:00 卻仍不可領）。 */
export function hms(totalMs: number): string {
  const seconds = Math.max(0, Math.ceil(totalMs / 1000))
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return [h, m, s].map((part) => String(part).padStart(2, "0")).join(":")
}

/** 修煉行文案：倒數中／已可領取。 */
export function trainLine(since: number | undefined, now: number): string {
  const state = trainCountdown(since, now)
  if (state.collectable) return `已可領取（已修煉 ${hms(state.elapsedMs)}）`
  return `修煉中　可領倒數 ${hms(state.remainMs)}`
}

export const NO_TROOPS_HINT = "目前城中與武將麾下皆無兵力，請先前往徵兵營募卒"
