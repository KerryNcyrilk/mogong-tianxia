/**
 * WP-28C 墨門卷宗（20 步主線）＋北門烽火（AI 秦軍攻城 5 波）。
 * 純邏輯：完成判定由呼叫方傳入 Context；攻城只出「波次強度／判定／懲罰」。
 */
import { FACILITIES } from "./facilities.ts"
import { loadMonarchBonus } from "./monarch.ts"

export type QuestGoalKind =
  | "govLevel"
  | "facilityLevel"
  | "stageClear"
  | "stageCount"
  | "troops"
  | "generals"
  | "techAny"
  | "forgeLevel"

export interface QuestGoal {
  kind: QuestGoalKind
  /** 目標建築 kind（facilityLevel 用）／關卡 id（stageClear 用）。 */
  target?: string
  /** 門檻值。 */
  value: number
}

export interface QuestReward {
  coin?: number
  food?: number
  wood?: number
  iron?: number
  stone?: number
  shards?: number
  troops?: number
  gear?: string
  prestige?: number
}

export interface QuestDef {
  id: string
  step: number
  title: string
  brief: string
  /** 「前往」要高亮的 zone id；空字串代表無需引導。 */
  zone: string
  goal: QuestGoal
  reward: QuestReward
}

export const QUEST_COUNT = 20

export const QUESTS: readonly QuestDef[] = [
  { id: "Q01", step: 1, title: "初立官府", brief: "官府升至 Lv.2，方能號令全城。", zone: "gov", goal: { kind: "govLevel", value: 2 }, reward: { coin: 1500, wood: 200 } },
  { id: "Q02", step: 2, title: "開墾農田", brief: "民以食為天，先墾一畝糧田。", zone: "farm", goal: { kind: "facilityLevel", target: "farm", value: 1 }, reward: { food: 1200, coin: 700 } },
  { id: "Q03", step: 3, title: "伐木立庫", brief: "林木入庫，營造才有底氣。", zone: "forest", goal: { kind: "facilityLevel", target: "forest", value: 1 }, reward: { wood: 800, coin: 700 } },
  { id: "Q04", step: 4, title: "鑿石壘牆", brief: "開石場，備守城之材。", zone: "quarry", goal: { kind: "facilityLevel", target: "quarry", value: 1 }, reward: { stone: 600, coin: 700 } },
  { id: "Q05", step: 5, title: "徵兵備戰", brief: "兵不過百，何以守土。", zone: "barrack", goal: { kind: "troops", value: 100 }, reward: { troops: 60, coin: 900 } },
  { id: "Q06", step: 6, title: "首戰野村", brief: "流寇盤踞野村，正好試刀。", zone: "gate_n", goal: { kind: "stageClear", target: "s_yecun", value: 1 }, reward: { gear: "E09", shards: 6, prestige: 20 } },
  { id: "Q07", step: 7, title: "擴建民居", brief: "民居 Lv.2，人口稅收齊升。", zone: "house", goal: { kind: "facilityLevel", target: "house", value: 2 }, reward: { coin: 1600, food: 900 } },
  { id: "Q08", step: 8, title: "酒館招賢", brief: "麾下至少兩位武將，方可分兵。", zone: "tavern", goal: { kind: "generals", value: 2 }, reward: { coin: 1400, prestige: 10 } },
  { id: "Q09", step: 9, title: "點兵校場", brief: "修校場，方能操演陣法。", zone: "drill", goal: { kind: "facilityLevel", target: "drill", value: 1 }, reward: { troops: 80, coin: 1000 } },
  { id: "Q10", step: 10, title: "再戰山口", brief: "弓騎混合扼守山道，取之練膽。", zone: "gate_n", goal: { kind: "stageClear", target: "s_shankou", value: 1 }, reward: { coin: 2400, shards: 8, prestige: 30 } },
  { id: "Q19", step: 11, title: "官府晉升", brief: "官府升至 Lv.3，解鎖市集與墨家書院。", zone: "gov", goal: { kind: "govLevel", value: 3 }, reward: { coin: 400, stone: 300 } },
  { id: "Q20", step: 12, title: "擴軍備戰", brief: "兵力達 160，方能再戰山口之後的硬仗。", zone: "barrack", goal: { kind: "troops", value: 160 }, reward: { coin: 500, food: 400 } },
  { id: "Q11", step: 13, title: "興修工坊", brief: "工坊立，兵器可鍛。", zone: "workshop", goal: { kind: "facilityLevel", target: "workshop", value: 1 }, reward: { iron: 700, coin: 1400 } },
  { id: "Q12", step: 14, title: "礦脈開採", brief: "鐵礦入庫，鍛造不斷。", zone: "mine", goal: { kind: "facilityLevel", target: "mine", value: 1 }, reward: { iron: 900, shards: 6 } },
  { id: "Q13", step: 15, title: "學宮初研", brief: "墨家書院研習任一科技。", zone: "academy", goal: { kind: "techAny", value: 1 }, reward: { coin: 1800, shards: 10 } },
  { id: "Q14", step: 16, title: "三戰秦營", brief: "秦營在前，破之則北門震動。", zone: "gate_n", goal: { kind: "stageClear", target: "s_qinying", value: 1 }, reward: { gear: "E12", shards: 12, prestige: 40 } },
  { id: "Q15", step: 17, title: "城牆加固", brief: "北門城牆 Lv.2，守土有據。", zone: "gate_n", goal: { kind: "facilityLevel", target: "gate_n", value: 2 }, reward: { stone: 1200, coin: 2400 } },
  { id: "Q16", step: 18, title: "精鐵試鍛", brief: "將任一件兵器強化至 +2。", zone: "workshop", goal: { kind: "forgeLevel", value: 2 }, reward: { shards: 14, iron: 800 } },
  { id: "Q17", step: 19, title: "連戰三勝", brief: "累計通關三場，聲望自來。", zone: "gate_n", goal: { kind: "stageCount", value: 3 }, reward: { coin: 3600, prestige: 60 } },
  { id: "Q18", step: 20, title: "工坊大成", brief: "將任一件兵器強化至 +3，方算入門。", zone: "workshop", goal: { kind: "forgeLevel", value: 3 }, reward: { gear: "E19", shards: 20, prestige: 80 } },
] as const

export interface QuestContext {
  govLevel: number
  /** facility kind → 等級。 */
  levels: Readonly<Record<string, number>>
  clearedStages: readonly string[]
  troops: number
  generals: number
  /** 已研科技總級數。 */
  techTotal: number
  /** 現有裝備最高強化等級。 */
  forgeMax: number
}

export function questDone(quest: QuestDef, ctx: QuestContext): boolean {
  const goal = quest.goal
  switch (goal.kind) {
    case "govLevel":
      return ctx.govLevel >= goal.value
    case "facilityLevel":
      return (ctx.levels[goal.target ?? ""] ?? 0) >= goal.value
    case "stageClear":
      return ctx.clearedStages.includes(goal.target ?? "")
    case "stageCount":
      return ctx.clearedStages.length >= goal.value
    case "troops":
      return ctx.troops >= goal.value
    case "generals":
      return ctx.generals >= goal.value
    case "techAny":
      return ctx.techTotal >= goal.value
    case "forgeLevel":
      return ctx.forgeMax >= goal.value
    default:
      return false
  }
}

/** WP-60A：熱區 id → 繁體中文建築名（卷宗「前往」按鈕不再露出英文 zone id）。 */
export function zoneLabel(zone: string): string {
  if (!zone) return ""
  if (zone === "gate_n") return "北門塔"
  return FACILITIES.find((fac) => fac.id === zone)?.label ?? zone
}

/**
 * WP-60A：數值任務顯示具體進度（例「兵 37/100」「官府 Lv.1/2」）。
 * 只讀呼叫方已傳入的 QuestContext，不改判定邏輯。
 */
export function questProgressText(quest: QuestDef, ctx: QuestContext): string {
  const goal = quest.goal
  switch (goal.kind) {
    case "govLevel":
      return `官府 Lv.${ctx.govLevel}/${goal.value}`
    case "facilityLevel":
      return `${zoneLabel(goal.target ?? "")} Lv.${ctx.levels[goal.target ?? ""] ?? 0}/${goal.value}`
    case "stageClear":
      return ctx.clearedStages.includes(goal.target ?? "") ? "已通關" : "未通關"
    case "stageCount":
      return `通關 ${Math.min(ctx.clearedStages.length, goal.value)}/${goal.value}`
    case "troops":
      return `兵力 ${Math.min(ctx.troops, goal.value)}/${goal.value}`
    case "generals":
      return `武將 ${Math.min(ctx.generals, goal.value)}/${goal.value}`
    case "techAny":
      return `已研科技 ${Math.min(ctx.techTotal, goal.value)}/${goal.value}`
    case "forgeLevel":
      return `最高強化 +${Math.min(ctx.forgeMax, goal.value)}/+${goal.value}`
    default:
      return ""
  }
}

/** 當前應顯示的一步（第一個未完成）；全完成回 null。 */
export function currentQuest(ctx: QuestContext): QuestDef | null {
  return QUESTS.find((quest) => !questDone(quest, ctx)) ?? null
}

/** 可領取：嚴格依卷序從頭掃描，遇第一個既未完成又未領取的卷宗即停。 */
export function claimableQuests(claimed: readonly string[], ctx: QuestContext): QuestDef[] {
  const ready: QuestDef[] = []
  for (const quest of QUESTS) {
    if (claimed.includes(quest.id)) continue
    if (!questDone(quest, ctx)) break
    ready.push(quest)
  }
  return ready
}

export function questProgress(claimed: readonly string[]): { done: number; total: number } {
  return { done: claimed.length, total: QUEST_COUNT }
}

// ————————————————— 北門烽火 —————————————————

export interface SiegeWave {
  wave: number
  name: string
  /** 敵軍總兵力（用於自動迎擊強度比較）。 */
  power: number
  /** 擊退獎勵。 */
  reward: QuestReward
}

export const SIEGE_WAVES: readonly SiegeWave[] = [
  { wave: 1, name: "秦軍斥候", power: 260, reward: { coin: 1500, shards: 4 } },
  { wave: 2, name: "前鋒營", power: 520, reward: { coin: 2600, shards: 8 } },
  { wave: 3, name: "弩兵隊", power: 900, reward: { coin: 4200, shards: 12 } },
  { wave: 4, name: "重甲營", power: 1500, reward: { coin: 6500, shards: 18 } },
  { wave: 5, name: "王師親征", power: 2400, reward: { coin: 10000, gear: "E24", shards: 30, prestige: 120 } },
]

/** 過 S2（通關 2 場）開啟北門烽火。 */
export function siegeUnlocked(clearedStages: readonly string[]): boolean {
  return clearedStages.length >= 2
}

export const SIEGE_INTERVAL_MIN = 90

/** 距下一波剩餘毫秒（線上計時）；不足回 0。 */
export function siegeCountdown(lastAt: number, now: number): number {
  return Math.max(0, lastAt + SIEGE_INTERVAL_MIN * 60_000 - now)
}

/** 緩兵費用：官府 Lv × 400 刀幣。 */
export function delayCost(governanceLevel: number): number {
  return Math.max(0, governanceLevel) * 400
}

/** 守城我方戰力（兵力×1、城牆減傷與科技加成）。 */
export function defendPower(troops: number, wallLevel: number, wallReduce: number): number {
  // 主公加成（禽滑釐）：部隊攻擊 +3%（只計我方兵力部分）。
  const base = troops * 1.6 * loadMonarchBonus().troopAttackMul + wallLevel * 60
  return Math.round(base * (1 + wallReduce))
}

/** 自動迎擊判定：戰力 ≥ 波次強度即勝，餘力保留。 */
export function resolveAutoDefend(power: number, wave: SiegeWave): boolean {
  return power >= wave.power
}

/** 守敗懲罰：在倉糧草刀幣各扣 8%，單項上限 2,000；永不拆建築或刪裝備。 */
export function siegePenalty(resources: { coin: number; food: number; wood: number; stone: number }): {
  coin: number
  food: number
  wood: number
  stone: number
} {
  const cut = (value: number, ratio = 0.08) => Math.min(2000, Math.floor(value * ratio))
  return { coin: cut(resources.coin), food: cut(resources.food), wood: cut(resources.wood), stone: cut(resources.stone) }
}

/** 下一波（已打過 n 波）。 */
export function nextWave(clearedWaves: number): SiegeWave | null {
  return SIEGE_WAVES[clearedWaves] ?? null
}
