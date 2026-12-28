/**
 * WP-63B：新手引導「徵兵」步的焦點鎖掣（純邏輯，供 CityScreen／RecruitPanel／測試共用）。
 *
 * 背景：征戰版引導第 8 步「開營徵兵」要玩家在徵兵營面板徵一刀兵；
 * 期間玩家仍可亂點 HUD、彈窗關閉掣、其他兵種按鈕與頁籤，一按就打斷引導。
 * 做法：該步進行時，除聚光燈 Focus 框內唯一指定操作目標（刀兵徵兵掣）外，
 * 全部控制項一律禁用；攔截於捕獲階段執行，任何冒泡前均已擋住。
 */

/** 引導「開營徵兵」步序（1 起計）。 */
export const TUTORIAL_RECRUIT_STEP = 8

/** 該步唯一可操作目標（刀兵列徵兵確認掣）。 */
export const TUTORIAL_FOCUS_TARGET = "recruit-confirm-blade"

/** 該步所屬兵種（僅此兵種列可操作）。 */
export const TUTORIAL_FOCUS_TARGET_UNIT = "blade"

/** 白名單：引導條自身（跳過／前往目標）與唯一焦點目標。 */
export const TUTORIAL_FOCUS_ALLOWED_UI_IDS: readonly string[] = [
  TUTORIAL_FOCUS_TARGET,
  "recruit-row-blade",
  "tutorial_go",
  "tutorial_skip",
]

/** 攔截時給玩家的一行提示。 */
export const TUTORIAL_FOCUS_BLOCK_NOTICE = "引導進行中：請先完成當前徵兵步驟"

/** 焦點列右上朱砂小印。 */
export const TUTORIAL_FOCUS_BADGE = "★ 當前指引"

export interface TutorialFocusInput {
  step?: number | null
  completed?: boolean | null
  skipped?: boolean | null
}

/**
 * 焦點鎖是否生效：引導未完成、未跳過、且正停在「開營徵兵」步。
 * 已徵得刀兵（bladeRecruited）亦視為已完成本步，即時解鎖。
 */
export function tutorialFocusLockActive(
  tutorial: TutorialFocusInput | null | undefined,
  options?: { bladeRecruited?: boolean; testUnlockAll?: boolean },
): boolean {
  if (options?.testUnlockAll) return false
  if (!tutorial) return false
  if (tutorial.completed || tutorial.skipped) return false
  if (Math.floor(tutorial.step ?? 0) !== TUTORIAL_RECRUIT_STEP) return false
  if (options?.bladeRecruited) return false
  return true
}

/** 該 ui-id 是否在白名單內（Focus 框內唯一目標或引導條豁免項）。 */
export function isTutorialFocusAllowed(uiId: string | null | undefined): boolean {
  if (!uiId) return false
  return TUTORIAL_FOCUS_ALLOWED_UI_IDS.includes(uiId)
}
