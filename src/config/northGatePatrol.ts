/**
 * WP-49A 北門巡城事件式攔截（正式書面語繁體中文）。
 *
 * 包含 8 件巡城攔截事件與純函式結算 `resolvePatrolEvent(garrisonPower, event, rng?)`，
 * 依駐防戰力計算勝率、墨守勳章、物資繳獲與嚴格守恆的輕微損耗。
 */

import type { InternalConfig, InternalState, ResourceKey } from "../internal/types.ts"
import { coinCapFor, resourceStorageCap } from "./economy.ts"
import { facilityLevel } from "./facilities.ts"
import type { RosterState } from "../general/types.ts"
import {
  NORTH_GATE_TROOP_UNITS,
  NORTH_GATE_UNIT_LABELS,
  garrisonTroopsTotal,
  northGateDefenseOf,
} from "./northGateDefense.ts"

export interface PatrolEventDef {
  id: string
  title: string
  category: "斥候清剿" | "輜重劫截" | "夜襲反制" | "城防巡檢"
  flavor: string
  recommendPower: number
  baseMedals: number
  bonusMedals: number
  rewardResources: Partial<Record<"coin" | "food" | "wood" | "iron" | "stone", number>>
  casualtyRateOnWin: number
  casualtyRateOnDraw: number
  reportWin: string
  reportDraw: string
}

/** 至少 6 件正式書面語繁體中文巡城攔截事件（本表共 8 件）。 */
export const PATROL_EVENTS: readonly PatrolEventDef[] = [
  {
    id: "P01",
    title: "林道截擊秦軍斥候",
    category: "斥候清剿",
    flavor: "北門守望發現數名秦軍斥候於林道窺伺城防虛實，正欲繪圖回報。",
    recommendPower: 180,
    baseMedals: 3,
    bonusMedals: 2,
    rewardResources: { coin: 480, food: 260 },
    casualtyRateOnWin: 0.01,
    casualtyRateOnDraw: 0.04,
    reportWin: "守軍合圍截獲敵軍輿圖，斥候悉數就擒，北門情勢穩固。",
    reportDraw: "斥候見勢遁入深林，我軍繳獲部分軍械並無大礙。",
  },
  {
    id: "P02",
    title: "截斷敵營夜運糧車",
    category: "輜重劫截",
    flavor: "夜巡騎卒探得北郊官道有秦軍押糧車隊緩行，護衛約數十人。",
    recommendPower: 320,
    baseMedals: 4,
    bonusMedals: 3,
    rewardResources: { food: 650, wood: 280, coin: 420 },
    casualtyRateOnWin: 0.02,
    casualtyRateOnDraw: 0.05,
    reportWin: "趁夜突襲得手，敵軍棄車而逃，糧草輜重盡數押入北倉。",
    reportDraw: "截焚敵方半數糧車後依令撤回，未能全奪輜重。",
  },
  {
    id: "P03",
    title: "破除秦卒埋伏地道",
    category: "城防巡檢",
    flavor: "巡城工匠察覺北垣外三百步土質鬆動，疑有敵卒暗掘地道逼近城根。",
    recommendPower: 420,
    baseMedals: 5,
    bonusMedals: 3,
    rewardResources: { stone: 380, iron: 220, coin: 560 },
    casualtyRateOnWin: 0.015,
    casualtyRateOnDraw: 0.045,
    reportWin: "依墨家聽甕法尋得地穴，以煙火逼出敵工並填平暗道。",
    reportDraw: "及時封堵外圍塌陷處，迫使敵軍放棄掘進。",
  },
  {
    id: "P04",
    title: "反制城外焚營火箭",
    category: "夜襲反制",
    flavor: "半夜北風驟起，十餘名敵軍弓手潛至壕溝邊欲射火箭焚毀門樓棧木。",
    recommendPower: 520,
    baseMedals: 5,
    bonusMedals: 4,
    rewardResources: { wood: 440, iron: 260, coin: 620 },
    casualtyRateOnWin: 0.02,
    casualtyRateOnDraw: 0.06,
    reportWin: "城頭連弩先發制人，敵弓隊未及舉火便潰散退走。",
    reportDraw: "迅速撲滅外柵零星火星，驅離敵軍射手並檢修木柵。",
  },
  {
    id: "P05",
    title: "奪還流民搶運鐵料",
    category: "輜重劫截",
    flavor: "游騎巡查邊村時撞見敵軍零散兵隊強徵鐵器，企圖運往北營鑄造攻具。",
    recommendPower: 640,
    baseMedals: 6,
    bonusMedals: 4,
    rewardResources: { iron: 420, coin: 760, food: 320 },
    casualtyRateOnWin: 0.02,
    casualtyRateOnDraw: 0.05,
    reportWin: "守軍果斷出擊擊潰劫匪，護送鄉民與生鐵安全入城。",
    reportDraw: "迫使敵隊棄置部分鐵錠撤離，尚須加緊巡護外郭。",
  },
  {
    id: "P06",
    title: "擒獲偽裝商隊細作",
    category: "斥候清剿",
    flavor: "北門關卡盤查行商時察覺車底暗藏軍械印信，疑似敵軍潛入內應。",
    recommendPower: 380,
    baseMedals: 4,
    bonusMedals: 3,
    rewardResources: { coin: 820, iron: 180 },
    casualtyRateOnWin: 0.01,
    casualtyRateOnDraw: 0.03,
    reportWin: "駐將當機立斷扣押細作並起獲密信，肅清城門隱患。",
    reportDraw: "細作趁亂逃脫一名，其餘偽貨與文書悉數沒收充公。",
  },
  {
    id: "P07",
    title: "驅逐試探衝車先遣",
    category: "夜襲反制",
    flavor: "敵軍先遣隊拖曳小型木衝車靠近北門外橋，似欲丈量護城河寬度。",
    recommendPower: 760,
    baseMedals: 7,
    bonusMedals: 5,
    rewardResources: { wood: 560, stone: 320, coin: 900 },
    casualtyRateOnWin: 0.025,
    casualtyRateOnDraw: 0.065,
    reportWin: "駐軍出閘突擊焚毀試探衝車，大獲木石與軍功而歸。",
    reportDraw: "以箭矢壓制敵工迫其退卻，保全護城河吊橋完好。",
  },
  {
    id: "P08",
    title: "固守北崗烽火哨台",
    category: "城防巡檢",
    flavor: "北崗外哨突遭敵軍小股精銳圍攻，急盼北門駐軍馳援接應哨卒。",
    recommendPower: 860,
    baseMedals: 8,
    bonusMedals: 5,
    rewardResources: { coin: 1100, food: 480, iron: 320 },
    casualtyRateOnWin: 0.025,
    casualtyRateOnDraw: 0.07,
    reportWin: "駐將率隊疾馳解圍，哨台屹立未失，守軍士氣大振。",
    reportDraw: "成功接應哨卒安全撤返北門，外哨須待明日再行修繕。",
  },
] as const

export interface PatrolResolution {
  event: PatrolEventDef
  garrisonPower: number
  success: boolean
  medalsEarned: number
  resourcesEarned: Partial<Record<"coin" | "food" | "wood" | "iron" | "stone", number>>
  casualties: Record<string, number>
  totalLost: number
  summaryText: string
}

/** 依 ID 取得巡城事件。 */
export function patrolEventOf(id: string | undefined): PatrolEventDef | null {
  if (!id) return null
  return PATROL_EVENTS.find((item) => item.id === id) ?? null
}

/** 隨機挑選一件巡城攔截事件（確保確定性 RNG 可重現）。 */
export function pickPatrolEvent(rng: () => number = Math.random): PatrolEventDef {
  const raw = rng()
  const safe = Number.isFinite(raw) ? Math.max(0, Math.min(0.999999, raw)) : 0
  const idx = Math.floor(safe * PATROL_EVENTS.length) % PATROL_EVENTS.length
  return PATROL_EVENTS[idx] ?? PATROL_EVENTS[0]!
}

/**
 * 純函式結算巡城攔截事件：
 * - 依 `garrisonPower` 與 `event.recommendPower` 比值決定勝率（保底 25%、最高 96%）。
 * - 回傳墨守勳章、資源獎勵與駐軍輕損比例（不含副作用）。
 */
export function resolvePatrolEvent(
  garrisonPower: number,
  event: PatrolEventDef,
  rng: () => number = Math.random,
): PatrolResolution {
  const safePower = Number.isFinite(garrisonPower) ? Math.max(0, Math.floor(garrisonPower)) : 0
  const req = Math.max(1, event.recommendPower)
  const ratio = safePower / req
  const winChance = Math.max(0.25, Math.min(0.96, 0.35 + ratio * 0.48))
  const rollRaw = rng()
  const roll = Number.isFinite(rollRaw) ? Math.max(0, Math.min(0.999999, rollRaw)) : 0
  const success = roll < winChance

  const medalsEarned = success
    ? event.baseMedals + (ratio >= 1.15 ? event.bonusMedals : Math.max(1, Math.floor(event.bonusMedals / 2)))
    : Math.max(1, Math.floor(event.baseMedals * 0.6))

  const scale = success ? 1 : 0.45
  const resourcesEarned: PatrolResolution["resourcesEarned"] = {}
  for (const [key, amount] of Object.entries(event.rewardResources)) {
    const val = Math.max(0, Math.round((amount ?? 0) * scale))
    if (val > 0) resourcesEarned[key as keyof PatrolResolution["resourcesEarned"]] = val
  }

  return {
    event,
    garrisonPower: safePower,
    success,
    medalsEarned,
    resourcesEarned,
    casualties: {},
    totalLost: 0,
    summaryText: success ? event.reportWin : event.reportDraw,
  }
}

/**
 * 套用巡城攔截結算至存檔（嚴格遵守兵力守恆：僅扣除駐軍的輕微整數損耗，其餘兵額不變）。
 */
export function applyPatrolSettlement(
  roster: RosterState,
  internal: InternalState,
  _internalConfig: InternalConfig,
  resolution: PatrolResolution,
  nowMs = Date.now(),
): { roster: RosterState; internal: InternalState; resolution: PatrolResolution } {
  const defense = northGateDefenseOf(roster)
  const totalGarrison = garrisonTroopsTotal(defense.garrisonTroops)
  const rate = resolution.success ? resolution.event.casualtyRateOnWin : resolution.event.casualtyRateOnDraw
  const targetLoss = totalGarrison > 0 ? Math.min(totalGarrison, Math.floor(totalGarrison * rate)) : 0

  const nextGarrisonTroops: Record<string, number> = {}
  const casualties: Record<string, number> = {}
  let remainingLoss = targetLoss
  let totalLost = 0

  for (const unit of NORTH_GATE_TROOP_UNITS) {
    const cur = Math.max(0, Math.floor(defense.garrisonTroops[unit] ?? 0))
    if (cur <= 0) continue
    let loss = 0
    if (remainingLoss > 0 && totalGarrison > 0) {
      loss = Math.min(cur, remainingLoss, Math.max(0, Math.round((cur / totalGarrison) * targetLoss)))
      if (loss === 0 && remainingLoss > 0) loss = 1
      loss = Math.min(cur, loss)
      remainingLoss -= loss
    }
    const kept = cur - loss
    if (kept > 0) nextGarrisonTroops[unit] = kept
    if (loss > 0) {
      casualties[unit] = loss
      totalLost += loss
    }
  }

  const nextMedals = defense.defenseMedals + Math.max(0, Math.floor(resolution.medalsEarned))
  const nextRoster: RosterState = {
    ...roster,
    defenseMedal: nextMedals,
    northGateDefense: {
      ...defense,
      garrisonTroops: nextGarrisonTroops,
      defenseMedals: nextMedals,
      lastAlertAt: Math.max(defense.lastAlertAt, Math.floor(nowMs)),
      pendingAlert: null,
    },
  }

  const nextResources = { ...internal.resources }
  for (const [key, amount] of Object.entries(resolution.resourcesEarned)) {
    const k = key as ResourceKey
    const add = typeof amount === "number" && Number.isFinite(amount) ? Math.max(0, Math.floor(amount)) : 0
    if (add <= 0) continue
    const curVal = Number.isFinite(nextResources[k]) ? Math.max(0, nextResources[k]) : 0
    // WP-57A：倉容改用與內政同一套公式（不再讀資源等級鏡像，避免 63,002 異常）。
    const cap = k === "coin" ? coinCapFor(facilityLevel(internal.levels ?? {}, "gov")) : resourceStorageCap(k, internal.levels ?? {})
    nextResources[k] = Number.isFinite(cap) ? Math.max(curVal, Math.min(cap, curVal + add)) : curVal + add
  }

  const nextInternal: InternalState = {
    ...internal,
    resources: nextResources,
  }

  const lossText =
    totalLost > 0
      ? `（駐軍輕損：${Object.entries(casualties)
          .map(([u, n]) => `${NORTH_GATE_UNIT_LABELS[u] ?? u} ${n}`)
          .join("、")}）`
      : "（我軍零傷亡）"

  return {
    roster: nextRoster,
    internal: nextInternal,
    resolution: {
      ...resolution,
      casualties,
      totalLost,
      summaryText: `${resolution.summaryText}${lossText}`,
    },
  }
}
