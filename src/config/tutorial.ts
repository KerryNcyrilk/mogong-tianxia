/**
 * 十步墨翟輕量新手引導（純邏輯，無 UI／無存檔副作用）。
 *
 * 次序（WP-53C 定序；WP-85 把徵兵營／點兵校場各自拆成「先營造、後操作」兩步）：
 * ① 官府 → ② 農田 → ③ 森林 → ④ 石窟 → ⑤ 礦山 → ⑥ 民居 → ⑦ 營建徵兵營 → ⑧ 徵召刀兵
 * → ⑨ 營建點兵校場 → ⑩ 點兵入伍。
 * 拆步理由：第 7、8 步原本把「營造」與「徵兵／編隊」壓在同一步，玩家一開步就見到
 * 「點此開徵兵介面」，會以為不必先建；現在先講營造，落成才講操作。
 * 由 `src/general/startProfile.ts` 初始化 `tutorial`，`CityScreen` 每步自動偵測條件、
 * 發放賞賜並推進；`src/ui/city/MoDiTutorialBar.tsx` 只負責女俠對話顯示與「明白」（不設跳過，玩家須完成十步）。
 *
 * 設計原則：
 * - 起手資源極精簡（刀幣 800／木 600／糧 900），每一步都先「剛好夠造」再「賞回更多」，
 *   保證 3 分鐘內順暢跑完、絕不卡資源。
 * - 新手特惠造價與快速工期只在 `tutorial.completed === false` 且目標建築由空地建至 Lv.1 時生效；
 *   引導結束／跳過或升 Lv.2+ 一律回復標準曲線，不影響 `internal.test` 與 `wp13-balance`。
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
  step: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10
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
    title: "營建官府",
    goal: "由空地營建官府至 Lv.1，全城方有中樞",
    targets: ["gov"],
    hint: "點官府空地 → 開啟營造卷宗 → 確認營造（新手特惠：刀幣 140、木材 130，免石頭）",
    dialogue: "主公，我是青禾，墨氏一族留於城中的人。眼前這座城只剩空地與舊基：官府、農田、林場、石窟、礦山、民居、徵兵營、點兵校場，八處都要由你一手建起。\n官府是全城中樞，掌管營造與解鎖；先建起官府，其餘七處才動得工。點發光的官府空地，開啟營造卷宗，再按「確認營造」；新手特惠只需刀幣 140、木材 130。",
    reward: { coin: 600, wood: 300 },
  },
  {
    step: 2,
    title: "開墾農田",
    goal: "營建農田至 Lv.1，糧食開始自給",
    targets: ["farm"],
    hint: "營建農田只需刀幣 60、木材 55；營造隊列完成即落成 Lv.1",
    dialogue: "農田只產糧，不產刀幣：Lv.1 每小時六百糧，徵兵與養兵都吃這一項。糧跟不上，兵便徵不動。\n點農田空地開啟營造卷宗，按「確認營造」；只需刀幣 60、木材 55，隊列完成即落成 Lv.1。",
    reward: { coin: 300, food: 200, wood: 150 },
  },
  {
    step: 3,
    title: "闢建林場",
    goal: "營建林場至 Lv.1，木材產出起步",
    targets: ["forest"],
    hint: "營建林場只需刀幣 60、木材 55",
    dialogue: "林場出木材，起屋、造械、升級皆靠它；前期最常缺的就是木，木一斷，甚麼都停。\n點林場空地開啟營造卷宗，按「確認營造」；只需刀幣 60、木材 55。",
    reward: { coin: 300, wood: 300 },
  },
  {
    step: 4,
    title: "開鑿石窟",
    goal: "營建石窟至 Lv.1，打通石頭來源",
    targets: ["quarry"],
    hint: "營建石窟需刀幣 70、木材 60（免石頭）",
    dialogue: "石窟出石頭，是城牆與高階建築的根基；石頭不足，後面的工程一概起不動。\n點石窟空地開啟營造卷宗，按「確認營造」；需刀幣 70、木材 60，免石頭。",
    reward: { coin: 350, stone: 200 },
  },
  {
    step: 5,
    title: "開採礦山",
    goal: "營建礦山至 Lv.1，打通生鐵來源",
    targets: ["mine"],
    hint: "營建礦山需刀幣 70、木材 60（免石頭）",
    dialogue: "礦山出生鐵，兵器甲冑全賴它；鐵不足，兵種升級便卡住。\n點礦山空地開啟營造卷宗，按「確認營造」；需刀幣 70、木材 60，免石頭。",
    reward: { coin: 350, iron: 200 },
  },
  {
    step: 6,
    title: "安民收稅",
    goal: "營建民居至 Lv.1，收稅並提升人口上限",
    targets: ["house"],
    hint: "營建民居需刀幣 60、木材 55；落成即收稅並抬高人口上限",
    dialogue: "民居安民收稅，是刀幣主要來源：每四小時按等級收稅，每級三百五十刀幣；升級亦抬高人口上限。人口不被徵兵扣減，每滿一百人，刀、戟、弓、盾上限各加五十；每滿五百人，徵兵工期減半成。現時人口僅二十，未到門檻，先打好根基。\n點民居空地開啟營造卷宗，按「確認營造」；只需刀幣 60、木材 55。",
    reward: { coin: 350, food: 150, wood: 250 },
  },
  {
    step: 7,
    title: "營建徵兵營",
    goal: "由空地營建徵兵營至 Lv.1，兵營落成方可徵兵",
    targets: ["barrack"],
    hint: "點徵兵營空地 → 開啟營造卷宗 → 確認營造（新手特惠：刀幣 90、木材 65）",
    dialogue: "徵兵營把刀幣與糧換成兵。這一步只做營造：點徵兵營空地，開啟營造卷宗，按「確認營造」，隊列完成即落成 Lv.1。\n落成之後，下一步才教你徵兵。",
    reward: { coin: 300, wood: 200 },
  },
  {
    step: 8,
    title: "徵召刀兵",
    goal: "開徵兵介面，刀兵條自己拖到最右徵滿，按「徵兵 ×100」，看完結果按「關閉」回城",
    targets: ["barrack"],
    hint: "點徵兵營開介面 → 刀兵條自己拖到盡（100）→ 按「徵兵 ×100」→ 按「關閉」回城",
    dialogue: "徵兵營已經落成。點它開介面：刀兵那條由你自己拖到最右，拖到盡即補滿；數字轉紅代表刀幣或糧不足（刀兵不吃木材），補足再拖。拖滿按「徵兵 ×100」，引導期間不能中途取消。看完結果按右上「關閉」回城，這一步才算做完。",
    reward: { coin: 500, food: 250 },
  },
  {
    step: 9,
    title: "營建點兵校場",
    goal: "由空地營建點兵校場至 Lv.1，兵方編得入隊",
    targets: ["drill"],
    hint: "點點兵校場空地 → 開啟營造卷宗 → 確認營造（新手特惠：刀幣 90、木材 65）",
    dialogue: "點兵校場把徵回的兵編入將領麾下——不編隊，兵便出不了城。這一步同樣只做營造：點點兵校場空地，開啟營造卷宗，按「確認營造」；落成之後才編得動兵。",
    reward: { coin: 350, wood: 200 },
  },
  {
    step: 10,
    title: "點兵入伍",
    goal: "開點兵校場介面，把 100 刀兵全撥給將領，看完結果按「關閉」回城",
    targets: ["drill"],
    hint: "點點兵校場開介面 → 刀兵那行向右拖到最盡（100）→ 按「補兵」→ 按「關閉」回城",
    dialogue: "點兵校場已落成。點它開介面，把刀兵那行向右拖到盡，按「補兵」編入將領；編好按右上「關閉」回城，我還有一句話要說。",
    reward: { coin: 800, food: 400, wood: 300, iron: 150, stone: 150, prestige: 30 },
  },
] as const

/** 新手起步特惠造價與快速工期（只在引導進行中、目標由空地建至 Lv.1 時生效）。 */
export interface TutorialBuildSpec {
  cost: Record<string, number>
  seconds: number
}

const TUTORIAL_BUILD: Readonly<Record<string, TutorialBuildSpec>> = {
  // WP-76：八棟全部由空地建起，特惠總價必須壓在正式開局資源內
  // （刀幣 800／木材 600）：八棟合計刀幣 640、木材 545，蓋完仍有餘裕買第一隊兵。
  house: { cost: { coin: 60, wood: 55 }, seconds: 4 },
  farm: { cost: { coin: 60, wood: 55 }, seconds: 4 },
  forest: { cost: { coin: 60, wood: 55 }, seconds: 4 },
  gov: { cost: { coin: 140, wood: 130 }, seconds: 6 },
  mine: { cost: { coin: 70, wood: 60 }, seconds: 5 },
  quarry: { cost: { coin: 70, wood: 60 }, seconds: 5 },
  // 徵兵營與點兵校場標準造價三千刀幣，引導期必走特惠，否則第七／九步直接卡死。
  barrack: { cost: { coin: 90, wood: 65 }, seconds: 6 },
  drill: { cost: { coin: 90, wood: 65 }, seconds: 6 },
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

export const TUTORIAL_LAST_STEP = 10

export function tutorialStepDef(step: number): TutorialStepDef | null {
  return TUTORIAL_STEPS.find((def) => def.step === Math.min(TUTORIAL_LAST_STEP, Math.max(1, Math.round(step)))) ?? null
}

/** 目標建築由空地建至 Lv.1 且引導進行中 → 回傳特惠造價與工期；否則 null（走標準曲線）。 */
export function tutorialBuildSpec(
  id: string,
  nextLevel: number,
  snapshot: TutorialSnapshot | null | undefined,
): TutorialBuildSpec | null {
  if (!active(snapshot)) return null
  // WP-76：引導所有目標都是 0 → 1；Lv.1 之後再升一律走標準曲線。
  if (Math.round(nextLevel) !== 1) return null
  const spec = TUTORIAL_BUILD[id]
  return spec ? { cost: { ...spec.cost }, seconds: spec.seconds } : null
}

/** 引導徵兵步（第 8 步起）徵召刀兵工期上限 3 秒；其餘情況回 null。 */
export function tutorialRecruitCapSeconds(snapshot: TutorialSnapshot | null | undefined): number | null {
  if (!active(snapshot)) return null
  const step = Math.min(TUTORIAL_LAST_STEP, Math.max(1, Math.round(snapshot?.step ?? 1)))
  // WP-85：營建徵兵營（第 7 步）未涉及徵召，故由第 8 步「徵召刀兵」起才壓縮至 3 秒。
  return step >= 8 ? 3 : null
}

/** 每步完成條件（純看建築等級與名冊編隊）。 */
export function tutorialGoalMet(
  step: number,
  levels: Record<string, number>,
  roster: RosterState,
): boolean {
  if (!Number.isFinite(step)) return false
  const rounded = Math.round(step)
  if (rounded < 1 || rounded > TUTORIAL_LAST_STEP) return false
  const lv = (id: string) => Math.max(0, Math.round(levels[id] ?? 0))
  switch (rounded as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10) {
    case 1:
      return lv("gov") >= 1
    case 2:
      return lv("farm") >= 1
    case 3:
      return lv("forest") >= 1
    case 4:
      return lv("quarry") >= 1
    case 5:
      return lv("mine") >= 1
    case 6:
      return lv("house") >= 1
    case 7:
      // WP-85：第 7 步只要求徵兵營落成，徵兵獨立成第 8 步。
      return lv("barrack") >= 1
    case 8:
      return lv("barrack") >= 1 && Object.values(roster.troops ?? {}).some((count) => (count ?? 0) > 0)
    case 9:
      // WP-85：第 9 步只要求校場落成，編隊獨立成第 10 步。
      return lv("drill") >= 1
    case 10:
      return lv("drill") >= 1 && roster.formation.some((slot) => slot.generalId && slot.unit === "blade" && slot.count > 0)
    default:
      return false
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
