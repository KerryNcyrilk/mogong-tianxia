/**
 * 八步墨翟輕量新手引導（純邏輯，無 UI／無存檔副作用）。
 *
 * 次序（WP-53C 拍板）：① 官府 → ② 農田 → ③ 森林 → ④ 石窟 → ⑤ 礦山 → ⑥ 民居 → ⑦ 徵兵營 → ⑧ 點兵校場。
 * 由 `src/general/startProfile.ts` 初始化 `tutorial`，`CityScreen` 每步自動偵測條件、
 * 發放賞賜並推進；`src/ui/city/MoDiTutorialBar.tsx` 只負責女俠對話顯示與「前往目標」（不設跳過，玩家須完成八步）。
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
  step: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8
  /** 步驟標題（例：安民收稅）。 */
  title: string
  /** 目標說明（正式書面繁體中文）。 */
  goal: string
  /** 本步地圖高亮目標建築 id。 */
  targets: readonly string[]
  /** 操作提示。 */
  hint: string
  /** 墨氏·青禾對白：解說建築用途／解鎖與確切操作。 */
  dialogue: string
  reward: TutorialReward
}

export const TUTORIAL_STEPS: readonly TutorialStepDef[] = [
  {
    step: 1,
    title: "晉升官府",
    goal: "先將官府升至 Lv.2，解鎖後續營造與礦山、石窟",
    targets: ["gov"],
    hint: "點官府熱區 → 開啟升級彈窗 → 確認營造（新手特惠：刀幣 250、木材 200，免石頭）",
    dialogue: "主公，我是青禾，墨氏一族留於城中的人。先將官府升至 Lv.2——官府是全城中樞，升級後才會解鎖礦山、石窟與後續營造。點發光的官府，開啟升級彈窗再按「確認升級」即可，新手特惠只需刀幣 250、木材 200。",
    reward: { coin: 600, wood: 300 },
  },
  {
    step: 2,
    title: "開墾農田",
    goal: "將農田升至 Lv.2，糧食開始自給",
    targets: ["farm"],
    hint: "農田升至 Lv.2 只需刀幣 150、木材 100；營造隊列完成後自動入級",
    dialogue: "此處是農田，只產糧食，不產刀幣——Lv.1 每小時產糧 600，徵兵與養兵都要耗糧。將農田升至 Lv.2，產糧便會提升。點農田開啟升級彈窗，按「確認升級」，只需刀幣 150、木材 100，待營造隊列完成即自動入級。",
    reward: { coin: 300, food: 200, wood: 150 },
  },
  {
    step: 3,
    title: "闢建林場",
    goal: "將森林升至 Lv.2，木材產出提速",
    targets: ["forest"],
    hint: "森林升至 Lv.2 只需刀幣 150、木材 100",
    dialogue: "森林是木材來源，起屋、造械皆靠它。將森林升至 Lv.2，木材產出便會提速。點森林開啟升級彈窗，按「確認升級」，只需刀幣 150、木材 100。",
    reward: { coin: 300, wood: 300 },
  },
  {
    step: 4,
    title: "開鑿石窟",
    goal: "將石窟升至 Lv.2，打通石頭來源",
    targets: ["quarry"],
    hint: "石窟升至 Lv.2 需刀幣 200、木材 150（免石頭）",
    dialogue: "石窟出石頭，是起城牆與高級建築的根基。將石窟升至 Lv.2，打通石頭來源。點石窟開啟升級彈窗，按「確認升級」，需刀幣 200、木材 150，免石頭。",
    reward: { coin: 350, stone: 200 },
  },
  {
    step: 5,
    title: "開採礦山",
    goal: "將礦山升至 Lv.2，打通生鐵來源",
    targets: ["mine"],
    hint: "礦山升至 Lv.2 需刀幣 200、木材 150（免石頭）",
    dialogue: "礦山出產生鐵，打造兵器甲冑全賴它。將礦山升至 Lv.2，打通生鐵來源。點礦山開啟升級彈窗，按「確認升級」，需刀幣 200、木材 150，免石頭。",
    reward: { coin: 350, iron: 200 },
  },
  {
    step: 6,
    title: "安民收稅",
    goal: "將民居升至 Lv.2，收稅並提升人口上限",
    targets: ["house"],
    hint: "民居升至 Lv.2 需刀幣 150、木材 100；收稅產刀幣，人口上限提升",
    dialogue: "民居安民收稅，刀幣主要由此而來：每 4 小時按民居等級收稅，每級 350 刀幣。升級亦提升人口上限；人口不會被徵兵扣減，每滿 100 人口，刀、戟、弓、盾兵上限各加 50，每滿 500 人口徵兵工期減 5%。現時人口只有 20，未到加成門檻，先打好根基。點民居開啟升級彈窗，按「確認升級」，只需刀幣 150、木材 100。",
    reward: { coin: 350, food: 150, wood: 250 },
  },
  {
    step: 7,
    title: "開營徵兵",
    goal: "於徵兵營徵召刀兵，拖到盡徵滿 80，看完結果按「關閉」回城",
    targets: ["barrack"],
    hint: "點徵兵營 → 刀兵條拖到盡（80）→ 按「確認徵召」→ 按「關閉」回城",
    dialogue: "到徵兵的時候了。點徵兵營開徵召介面，按住士兵條上的金鈕向右拖——拖得越長徵召越多，拖到盡便補滿；再按「確認徵召」。若數字轉紅，即刀幣或糧食不足（刀兵不吃木材），把條拖回短些再確認。引導期工期只有三秒。徵完之後別急著走——按右上「關閉」回城，這一步才算完。",
    reward: { coin: 500, food: 250, wood: 200 },
  },
  {
    step: 8,
    title: "點兵入伍",
    goal: "到點兵校場把 80 刀兵全撥給將領，看完結果按「關閉」回城",
    targets: ["drill"],
    hint: "點校場 → 把刀兵那行條向右拖到盡（80）→ 按「補兵」編入 → 按「關閉」回城",
    dialogue: "最後到點兵校場。徵回來的刀兵，要編入將領麾下才可出戰。點校場，把刀兵那行的條向右拖到盡，再按「補兵」——兵便編入麾下。編好之後按右上「關閉」回城，我還有一句話要說。",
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
  // 起手只有刀幣 300，官府首步必須壓到 250 才「剛好夠造」。
  gov: { cost: { coin: 250, wood: 200 }, seconds: 6 },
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

export const TUTORIAL_LAST_STEP = 8

export function tutorialStepDef(step: number): TutorialStepDef | null {
  return TUTORIAL_STEPS.find((def) => def.step === Math.min(TUTORIAL_LAST_STEP, Math.max(1, Math.round(step)))) ?? null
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
  const step = Math.min(TUTORIAL_LAST_STEP, Math.max(1, Math.round(snapshot?.step ?? 1)))
  // 第 7 步起（徵兵營）壓縮至 3 秒，第 8 步點兵時仍保留。
  return step >= 7 ? 3 : null
}

/** 每步完成條件（純看建築等級與名冊編隊）。 */
export function tutorialGoalMet(
  step: number,
  levels: Record<string, number>,
  roster: RosterState,
): boolean {
  const lv = (id: string) => Math.max(1, Math.round(levels[id] ?? 1))
  switch (Math.min(TUTORIAL_LAST_STEP, Math.max(1, Math.round(step))) as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8) {
    case 1:
      return lv("gov") >= 2
    case 2:
      return lv("farm") >= 2
    case 3:
      return lv("forest") >= 2
    case 4:
      return lv("quarry") >= 2
    case 5:
      return lv("mine") >= 2
    case 6:
      return lv("house") >= 2
    case 7:
      return Object.values(roster.troops ?? {}).some((count) => (count ?? 0) > 0)
    case 8:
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
  "中期目標：出征第 1 關積累戰功；再將官府升至 Lv.3 建成酒館，起用第二位武將；墨家書院待官府 Lv.5 解鎖。"
