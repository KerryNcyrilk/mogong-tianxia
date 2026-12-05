/**
 * 五步墨翟輕量新手引導（純邏輯，無 UI／無存檔副作用）。
 *
 * 由 `src/general/startProfile.ts` 初始化 `tutorial`，`CityScreen` 每步自動偵測條件、
 * 發放賞賜並推進；`src/ui/city/MoDiTutorialBar.tsx` 只負責顯示與「前往目標／跳過引導」。
 *
 * 設計原則：
 * - 起手資源極精簡（刀幣 300／木 250／糧 250），每一步都先「剛好夠造」再「賞回更多」，
 *   保證 3 分鐘內順暢跑完、絕不卡資源。
 * - 新手特惠造價與快速工期只在 `tutorial.completed === false` 且目標建築升 Lv.2 時生效；
 *   引導結束／跳過或升 Lv.3+ 一律回復標準曲線，不影響 `internal.test` 與 `wp13-balance`。
 */
import type { RosterState } from "../general/types.ts"

export interface TutorialReward {
  coin?: number
  food?: number
  wood?: number
  iron?: number
  stone?: number
  prestige?: number
}

export interface TutorialStepDef {
  step: 1 | 2 | 3 | 4 | 5
  /** 步驟標題（例：安民收稅）。 */
  title: string
  /** 目標說明（正式書面繁體中文）。 */
  goal: string
  /** 本步地圖高亮目標建築 id。 */
  targets: readonly string[]
  /** 操作提示。 */
  hint: string
  reward: TutorialReward
}

export const TUTORIAL_STEPS: readonly TutorialStepDef[] = [
  {
    step: 1,
    title: "安民收稅",
    goal: "將民居升至 Lv.2，人口上限由 80 提升至 160",
    targets: ["house"],
    hint: "點民居熱區 → 開啟升級彈窗 → 確認營造（新手特惠：刀幣 150、木材 100）",
    reward: { coin: 350, food: 150, wood: 250 },
  },
  {
    step: 2,
    title: "開墾糧木",
    goal: "將農田與森林各升至 Lv.2，糧食與木材開始自給",
    targets: ["farm", "forest"],
    hint: "兩棟各需刀幣 150、木材 100；營造隊列完成後自動入級",
    reward: { coin: 600, food: 200, wood: 300 },
  },
  {
    step: 3,
    title: "晉升官府",
    goal: "將官府升至 Lv.2，解鎖礦山與石窟",
    targets: ["gov"],
    hint: "官府升至 Lv.2 免石頭（新手特惠：刀幣 500、木材 300）",
    reward: { coin: 500, food: 150, wood: 300 },
  },
  {
    step: 4,
    title: "開採鐵石",
    goal: "將礦山與石窟各升至 Lv.2，打通生鐵與石頭",
    targets: ["mine", "quarry"],
    hint: "兩棟各需刀幣 200、木材 150（免石頭）；礦山與石窟於官府 Lv.2 開放",
    reward: { coin: 600, food: 300, wood: 200, iron: 150, stone: 150 },
  },
  {
    step: 5,
    title: "建營點兵",
    goal: "於徵兵營徵召首批刀兵，再到點兵校場編入墨翟麾下",
    targets: ["barrack", "drill"],
    hint: "徵兵營徵召 50–100 刀兵（工期壓縮至 3 秒），點兵校場按「一鍵補滿」編入麾下",
    reward: { coin: 800, food: 400, wood: 300, iron: 150, stone: 150, prestige: 30 },
  },
] as const

/** 新手起步特惠造價與快速工期（只在引導進行中、目標升 Lv.2 時生效）。 */
export interface TutorialBuildSpec {
  cost: Record<string, number>
  seconds: number
}

const TUTORIAL_BUILD: Readonly<Record<string, TutorialBuildSpec>> = {
  house: { cost: { coin: 150, wood: 100 }, seconds: 4 },
  farm: { cost: { coin: 150, wood: 100 }, seconds: 4 },
  forest: { cost: { coin: 150, wood: 100 }, seconds: 4 },
  gov: { cost: { coin: 500, wood: 300 }, seconds: 6 },
  mine: { cost: { coin: 200, wood: 150 }, seconds: 5 },
  quarry: { cost: { coin: 200, wood: 150 }, seconds: 5 },
}

export interface TutorialSnapshot {
  step?: number
  completed?: boolean
  skipped?: boolean
}

function active(snapshot: TutorialSnapshot | null | undefined): boolean {
  if (!snapshot) return false
  return snapshot.completed !== true && snapshot.skipped !== true
}

export function tutorialStepDef(step: number): TutorialStepDef | null {
  return TUTORIAL_STEPS.find((def) => def.step === Math.min(5, Math.max(1, Math.round(step)))) ?? null
}

/** 目標建築升 Lv.2 且引導進行中 → 回傳特惠造價與工期；否則 null（走標準曲線）。 */
export function tutorialBuildSpec(
  id: string,
  nextLevel: number,
  snapshot: TutorialSnapshot | null | undefined,
): TutorialBuildSpec | null {
  if (!active(snapshot)) return null
  if (Math.round(nextLevel) !== 2) return null
  const spec = TUTORIAL_BUILD[id]
  return spec ? { cost: { ...spec.cost }, seconds: spec.seconds } : null
}

/** 引導第 5 步徵召刀兵工期上限（3 秒）；其餘情況回 null。 */
export function tutorialRecruitCapSeconds(snapshot: TutorialSnapshot | null | undefined): number | null {
  if (!active(snapshot)) return null
  const step = Math.min(5, Math.max(1, Math.round(snapshot?.step ?? 1)))
  return step >= 5 ? 3 : null
}

/** 每步完成條件（純看建築等級與名冊編隊）。 */
export function tutorialGoalMet(
  step: number,
  levels: Record<string, number>,
  roster: RosterState,
): boolean {
  const lv = (id: string) => Math.max(1, Math.round(levels[id] ?? 1))
  switch (Math.min(5, Math.max(1, Math.round(step))) as 1 | 2 | 3 | 4 | 5) {
    case 1:
      return lv("house") >= 2
    case 2:
      return lv("farm") >= 2 && lv("forest") >= 2
    case 3:
      return lv("gov") >= 2
    case 4:
      return lv("mine") >= 2 && lv("quarry") >= 2
    case 5:
      return roster.formation.some((slot) => slot.generalId && slot.unit === "blade" && slot.count > 0)
  }
}

/** 賞賜文字（通知用）。 */
export function tutorialRewardText(reward: TutorialReward): string {
  const parts: string[] = []
  if (reward.coin) parts.push(`刀幣 ${reward.coin}`)
  if (reward.food) parts.push(`糧食 ${reward.food}`)
  if (reward.wood) parts.push(`木材 ${reward.wood}`)
  if (reward.iron) parts.push(`生鐵 ${reward.iron}`)
  if (reward.stone) parts.push(`石頭 ${reward.stone}`)
  if (reward.prestige) parts.push(`聲望 ${reward.prestige}`)
  return parts.join("、")
}

/** 引導完成後的中期目標提示。 */
export const TUTORIAL_NEXT_GOAL =
  "中期目標：出征第 1 關積累戰功；將官府升至 Lv.3，解鎖市集與墨家書院。"
