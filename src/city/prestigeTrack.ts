/**
 * WP-27C：S1–S10 首通聲望正式入帳。
 *
 * 舊行為：出征勝場固定 +30、首通再固定 +60（只記在 localStorage `mogong.stages.cleared.v1`），
 * S6–S10 派單指定嘅 `stage.prestige`（180／240／320／420／650）從未入帳。
 * 本層改為「存檔為真相」：
 * - `RosterState.clearedStages` 記已首通關卡 id（存檔持久化，deserialize 舊檔自動補空）；
 * - 首通只領一次（重複通關只領保底 +30）；
 * - 舊 localStorage 紀錄以 `mergeLegacyCleared` 併入，避免老玩家首通被重複派彩；
 * - 聲望仍以 `addPrestige` 為唯一寫入點，`peerageOf` 即時推動 9 階爵位與帶將上限。
 */
import type { RosterState } from "../general/types.ts"
import type { Stage } from "../demo/types.ts"
import { peerageOf } from "../config/economy.ts"
import { STAGE_WIN_PRESTIGE } from "../config/facilities.ts"

/** 舊版已通關紀錄 key（保留兼容；新紀錄以存檔 `clearedStages` 為真相）。 */
export const LEGACY_CLEARED_KEY = "mogong.stages.cleared.v1"

/**
 * S1–S5 首通聲望（派單未指定，按 S6–S10 梯度前段定檔）：
 * 野村 60／山口 90／秦營 120／函谷 150／咸陽 180。S6–S10 一律讀 `stage.prestige`。
 */
export const STAGE_FIRST_PRESTIGE_BY_ID: Readonly<Record<string, number>> = {
  s_yecun: 60,
  s_shankou: 90,
  s_qinying: 120,
  s_hangu: 150,
  s_xianyang: 180,
}

/** 首通聲望：關卡自帶 `prestige` 優先，否則查 S1–S5 表，最後回 60。 */
export function firstClearPrestigeOf(stage: Pick<Stage, "id"> & { prestige?: number }): number {
  if (typeof stage.prestige === "number" && Number.isFinite(stage.prestige)) {
    return Math.max(0, Math.round(stage.prestige))
  }
  return STAGE_FIRST_PRESTIGE_BY_ID[stage.id] ?? 60
}

/** 已首通清單（舊存檔缺欄即空）。 */
export function clearedStagesOf(roster: RosterState): string[] {
  return [...(roster.clearedStages ?? [])]
}

export function isStageCleared(roster: RosterState, stageId: string): boolean {
  return (roster.clearedStages ?? []).includes(stageId)
}

/** 把舊 localStorage 紀錄併入存檔（純函式；不動原 state）。 */
export function mergeLegacyCleared(roster: RosterState, legacy: readonly string[]): RosterState {
  const current = roster.clearedStages ?? []
  const merged = [...current]
  for (const id of legacy) {
    if (typeof id !== "string" || merged.includes(id)) continue
    merged.push(id)
  }
  if (merged.length === current.length) return roster
  return { ...roster, clearedStages: merged }
}

/** 標記首通：已存在即回 `first=false`（不重複派首通聲望）。 */
export function markStageCleared(
  roster: RosterState,
  stageId: string,
  now = Date.now(),
): { roster: RosterState; first: boolean } {
  if (isStageCleared(roster, stageId)) return { roster, first: false }
  void now
  return { roster: { ...roster, clearedStages: [...(roster.clearedStages ?? []), stageId] }, first: true }
}

/** 本次勝場應加聲望（首通＝保底 + 首通值；重複＝保底）。 */
export function stagePrestigeGain(stage: Pick<Stage, "id"> & { prestige?: number }, first: boolean): number {
  return STAGE_WIN_PRESTIGE + (first ? firstClearPrestigeOf(stage) : 0)
}

/** 爵位階級（0 平民…8 始皇帝），供測試與 UI 顯示「升爵」。 */
export function peerageRankOf(prestige: number): number {
  return peerageOf(prestige).rank
}

export function peerageNameOf(prestige: number): string {
  return peerageOf(prestige).name
}
