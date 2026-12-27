/** 戰鬥新手教學三步（移動 → 普攻 → 技能或待機）純狀態與分頁輔助。 */
export const COMBAT_TUTORIAL_KEY = "mogong.battle.heroineTutorial.v1"

export type CombatTutorialPage = 0 | 1 | 2
export type CombatTutorialActionStep = 0 | 1 | 2 | 3

export const COMBAT_TUTORIAL_LINES: readonly [string, string, string] = [
  "第一步・移動：先點我方那一隊，腳下會亮起金框虛線——那是這回合走得到的格。點金框格，部隊便行軍。",
  "第二步・普攻：流寇有兩隊，先打人數少那隊。敵軍進到一格之內，直接點它便開戰，我方先手。",
  "第三步・技能或待機：精神足夠便按技能掣、再點敵軍施放；未有技能可用就按底部右側「待機」，全軍休整後秦軍自會還擊，下一回合再來。",
]

/** 依我方戰報紀錄推算目前實操進度：0＝待移動，1＝待普攻，2＝待技能/待機，3＝已完成。 */
export function resolveCombatTutorialActionStep(
  log: readonly { side?: string; kind?: string }[],
): CombatTutorialActionStep {
  const mine = log.filter((entry) => entry.side === "attacker")
  const skilled = mine.some((entry) => entry.kind === "skill") || mine.some((entry) => entry.kind === "wait")
  if (!mine.some((entry) => entry.kind === "move")) return 0
  if (!mine.some((entry) => entry.kind === "attack")) return 1
  if (!skilled) return 2
  return 3
}

/** 計算目前展示頁碼（取實操進度與手動翻頁較大者，夾限於 0..2）。 */
export function resolveCombatTutorialPageStep(
  actionStep: CombatTutorialActionStep,
  manualStep: CombatTutorialPage,
): CombatTutorialPage {
  return Math.min(2, Math.max(actionStep, manualStep)) as CombatTutorialPage
}

/** 依目前頁碼回傳主按鈕文字與行為：前兩頁僅翻頁，不提前關閉或寫入已讀鍵。 */
export function combatTutorialButtonMeta(pageStep: CombatTutorialPage): {
  label: string
  nextManualStep: CombatTutorialPage | null
  dismiss: boolean
} {
  if (pageStep === 0) return { label: "下一頁（2／3）", nextManualStep: 1, dismiss: false }
  if (pageStep === 1) return { label: "下一頁（3／3）", nextManualStep: 2, dismiss: false }
  return { label: "知悉，開始作戰", nextManualStep: null, dismiss: true }
}
