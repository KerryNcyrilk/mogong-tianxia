/**
 * WP-55A：重開新局（控制台／存檔面板）必須徹底清掉上一局進度。
 * 只清「進度」類 localStorage；音量、皮膚／特效、手繪熱區校準等純設定一律保留。
 */

import { resetEconomyForTest } from "../../config/economy.ts"
import { resetPrestigeForTest } from "../../config/facilities.ts"
import { resetRecruitQueue } from "../../config/recruitQueue.ts"
import { resetScenicForTest } from "../../city/scenic.ts"
import { resetAltarSeasonCache } from "../../config/altar.ts"

/** 進度類鍵：新局一律 removeItem。 */
export const NEW_GAME_RESET_KEYS: readonly string[] = [
  "mogong.internal.lastAt",
  "mogong.recruit.v1",
  "mogong.prestige.v1",
  "mogong.pond.v1",
  "mogong.pavilion.v1",
  "mogong.tower.v1",
  "mogong.market.v1",
  "mogong.coinTax.v1",
  "mogong.salary.v1",
  "mogong.stable.v1",
  "mogong.siege.seen.v1",
  "mogong.stages.cleared.v1",
  "mogong.battle.coach.v1",
  "mogong.epilogue.v1",
  "mogong.tutorial.outbound.v1",
  "mogong.defeatGuide.v1",
  "mogong.cinematic.v1",
  "mogong.prologue.v1",
  "mogong.monarchBladeBonus.v1",
  "mogong.battle.heroineTutorial.v1",
  "mogong.starterGeneralIntro.v1",
  "mogong.worldMap.v1",
  "mogong.worldReports.v1",
  "mg_dev_overrides_v1",
]

/** 純設定鍵（保留）：音量／皮膚／特效／手繪熱區／卷宗收合位置等。 */
export const NEW_GAME_KEEP_KEYS: readonly string[] = [
  "mogong.audio.v1",
  "mogong.sfx.volume",
  "mogong.sfx.muted",
  "mogong.uiSkin.v1",
  "mogong.vfx.v1",
  "mogong.vfx.compactUlt.v1",
  "mogong.combat.spriteRig.v1",
  "mogong.calibrator.v1",
  "mogong.calibrator.draft.v1",
  "mogong.sect.v1",
  "mogong.sect.pos.v1",
  "mogong.battle.speed",
  "mogong.testUnlockAll.v1",
]

/** 清掉上一局所有進度狀態（記憶體模組快取＋localStorage）。 */
export function resetNewGameProgress(
  storage: Pick<Storage, "removeItem"> | null = typeof window === "undefined" ? null : window.localStorage,
): void {
  for (const key of NEW_GAME_RESET_KEYS) {
    try {
      storage?.removeItem(key)
    } catch {
      // 私隱模式忽略
    }
  }
  resetPrestigeForTest()
  resetEconomyForTest()
  resetScenicForTest()
  resetRecruitQueue()
  // WP-57B：清掉神壇對天時的模組快取（轉季偏移／加成幅度），新局由未建神壇起步。
  resetAltarSeasonCache()
}
