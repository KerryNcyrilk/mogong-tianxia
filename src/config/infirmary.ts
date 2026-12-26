/**
 * item:56：墨城醫館（零紅線特殊建築，架構比照 WP-55B/57B 起神壇）。
 *
 * - 唔入 `FACILITIES`／`data/cityLayoutV3.json`（嚴格維持 17 棟與 17 熱區一對一）。
 * - 熱區座標由 Phase 1 像素級對位驗證定案：`INFIRMARY_HOTSPOT = { x: 1820, y: 318, w: 184, h: 120 }`
 *   （2496×1440 核心座標；與 barrack +2px、ALTAR_HOTSPOT +40px、pond +134px 零像素重疊）。
 * - 解鎖門檻：徵兵營 `Lv.3`（測試全開模式同步放行）。
 * - 戰後搶救：與「守禦陣（40% 直返兵營）」串聯嚴格守恆（先直返 40%，餘下 60% 再救 30%＝18%，合計 58% 救回 / 42% 永久陣亡；受剩餘床位上限限制，溢出轉永久陣亡）。
 * - 治療規則：重徵糧幣 35%（免生鐵／石材／木材／玉石）、工期隨等級縮短（Lv.1 -20% → Lv.15 -65%）。
 */

import { RECRUIT_PRICE } from "../balance/wp13.ts"
import { RECRUIT_SECONDS } from "./economy.ts"
import { jadeRushCost } from "./jadeSink.ts"
import type { ProgressionInput } from "./progression.ts"
import type { BuildingDef, InternalState, ResourceKey } from "../internal/types.ts"

export interface InfirmaryHealJob {
  id: string
  unit: string
  men: number
  seconds: number
  remaining: number
  startedAt: number
  endsAt?: number
  status: "healing" | "queued"
  paid: { coin: number; food: number }
}

export const INFIRMARY = {
  id: "infirmary",
  label: "醫館",
  unlockBarrack: 3,
  maxLevel: 15,
  /** 戰後陣亡轉傷兵比例（對剩餘折損計算，嚴格守恆）。 */
  rescueRate: 0.3,
  /** 治療成本為重徵糧幣之 35%（免鐵／木／石／玉）。 */
  healCostRatio: 0.35,
  /** 取消治療退還比例（與建造／徵兵一致）。 */
  refundPct: 0.5,
} as const

/** Phase 1 像素級對位驗證定案熱區（2496×1440 核心底圖座標）。 */
export const INFIRMARY_HOTSPOT = { x: 1820, y: 318, w: 184, h: 120 } as const

/** Lv.1 → Lv.15 傷兵床位上限。 */
export const INFIRMARY_BED_CAPS: readonly number[] = [
  300, 450, 600, 800, 1050, 1300, 1600, 1900, 2200, 2550, 2900, 3300, 3700, 4100, 4500,
]

/** Lv.1 → Lv.15 治療工期縮短比例（0.20 = -20% → 0.65 = -65%）。 */
export const INFIRMARY_SPEED_REDUCTION: readonly number[] = [
  0.2, 0.28, 0.35, 0.38, 0.41, 0.44, 0.47, 0.5, 0.52, 0.55, 0.57, 0.59, 0.61, 0.63, 0.65,
]

/** 醫館治療與總覽兵種順序（與徵兵營一致）。 */
export const INFIRMARY_UNIT_ORDER = ["blade", "shield", "bow", "cavalry", "halberd", "scholar", "beast"] as const

export function infirmaryLevelOf(state: Pick<InternalState, "infirmaryLevel" | "levels"> | null | undefined): number {
  if (!state) return 0
  const raw = Number(state.infirmaryLevel)
  if (Number.isFinite(raw) && raw > 0) return Math.min(INFIRMARY.maxLevel, Math.floor(raw))
  const fallback = Number(state.levels?.infirmary)
  if (Number.isFinite(fallback) && fallback > 0) return Math.min(INFIRMARY.maxLevel, Math.floor(fallback))
  return 0
}

export function infirmaryBedCap(level: number): number {
  if (level <= 0) return 0
  const idx = Math.max(0, Math.min(INFIRMARY.maxLevel - 1, Math.floor(level) - 1))
  return INFIRMARY_BED_CAPS[idx] ?? 0
}

export function infirmarySpeedReduction(level: number): number {
  if (level <= 0) return 0
  const idx = Math.max(0, Math.min(INFIRMARY.maxLevel - 1, Math.floor(level) - 1))
  return INFIRMARY_SPEED_REDUCTION[idx] ?? 0
}

export function infirmarySpeedMult(level: number): number {
  return Math.max(0.1, 1 - infirmarySpeedReduction(level))
}

export function infirmaryUnlocked(progression: ProgressionInput | undefined, barrackLevel: number): boolean {
  if (progression?.testUnlockAll) return true
  return Math.max(0, Math.round(barrackLevel)) >= INFIRMARY.unlockBarrack
}

export function infirmaryLockNotice(barrackLevel: number): string {
  return `🔒 未解鎖：需徵兵營 Lv.${INFIRMARY.unlockBarrack}（現 Lv.${Math.max(0, Math.round(barrackLevel))}）`
}

/** 升至 nextLevel（1–15）之興建／升級成本與建造工時（Lv.1 對齊 Phase 1 預覽）。 */
export function infirmaryUpgradeSpec(nextLevel: number): { cost: Partial<Record<ResourceKey, number>>; seconds: number } {
  const lv = Math.max(1, Math.min(INFIRMARY.maxLevel, Math.floor(nextLevel)))
  if (lv === 1) {
    return { cost: { coin: 2400, wood: 480, stone: 360 }, seconds: 90 }
  }
  const mul = Math.pow(1.42, lv - 1)
  const cost: Partial<Record<ResourceKey, number>> = {
    coin: Math.round((2400 * mul) / 100) * 100,
    wood: Math.round((480 * mul) / 20) * 20,
    stone: Math.round((360 * mul) / 20) * 20,
  }
  if (lv >= 3) cost.iron = Math.round((120 * Math.pow(1.38, lv - 3)) / 10) * 10
  const seconds = Math.round(90 * (1 + 0.35 * (lv - 1)))
  return { cost, seconds }
}

/** 供 UpgradeDialog 與 enqueue 使用的動態 BuildingDef。 */
export function infirmaryBuildingDef(currentLevel: number): BuildingDef {
  const spec = infirmaryUpgradeSpec(Math.min(INFIRMARY.maxLevel, Math.max(0, currentLevel) + 1))
  return {
    kind: INFIRMARY.id,
    label: INFIRMARY.label,
    cost: spec.cost,
    seconds: spec.seconds,
  }
}

export function infirmaryWoundedOf(state: Pick<InternalState, "infirmaryWounded"> | null | undefined): Record<string, number> {
  const raw = state?.infirmaryWounded
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {}
  const out: Record<string, number> = {}
  for (const [unit, count] of Object.entries(raw)) {
    const safe = Math.floor(Number(count) || 0)
    if (safe > 0) out[unit] = safe
  }
  return out
}

export function infirmaryHealJobsOf(state: Pick<InternalState, "infirmaryHealJobs"> | null | undefined): InfirmaryHealJob[] {
  const raw = state?.infirmaryHealJobs
  if (!Array.isArray(raw)) return []
  return raw
    .filter((job): job is InfirmaryHealJob => Boolean(job && typeof job.id === "string" && typeof job.unit === "string"))
    .map((job) => ({
      ...job,
      men: Math.max(0, Math.floor(Number(job.men) || 0)),
      seconds: Math.max(1, Math.floor(Number(job.seconds) || 1)),
      remaining: Math.max(0, Math.floor(Number(job.remaining) || 0)),
      startedAt: Number.isFinite(job.startedAt) ? job.startedAt : Date.now(),
      endsAt: Number.isFinite(job.endsAt) ? job.endsAt : undefined,
      status: job.status === "healing" ? ("healing" as const) : ("queued" as const),
      paid: {
        coin: Math.max(0, Math.floor(Number(job.paid?.coin) || 0)),
        food: Math.max(0, Math.floor(Number(job.paid?.food) || 0)),
      },
    }))
    .filter((job) => job.men > 0)
}

export function infirmaryWoundedTotal(state: Pick<InternalState, "infirmaryWounded"> | null | undefined): number {
  return Object.values(infirmaryWoundedOf(state)).reduce((sum, n) => sum + n, 0)
}

export function infirmaryHealingTotal(state: Pick<InternalState, "infirmaryHealJobs"> | null | undefined): number {
  return infirmaryHealJobsOf(state).reduce((sum, job) => sum + job.men, 0)
}

export function infirmaryOccupiedBeds(state: Pick<InternalState, "infirmaryWounded" | "infirmaryHealJobs"> | null | undefined): number {
  return infirmaryWoundedTotal(state) + infirmaryHealingTotal(state)
}

export function infirmaryFreeBeds(state: Pick<InternalState, "infirmaryLevel" | "levels" | "infirmaryWounded" | "infirmaryHealJobs"> | null | undefined): number {
  const cap = infirmaryBedCap(infirmaryLevelOf(state))
  return Math.max(0, cap - infirmaryOccupiedBeds(state))
}

/** 計算戰後由醫館搶救入床的人數（嚴格受剩餘空床限制）。 */
export function computeInfirmaryRescue(rawLostAfterGuard: number, infirmaryLevel: number, occupiedBeds: number): number {
  const remain = Math.max(0, Math.floor(rawLostAfterGuard))
  if (remain <= 0 || infirmaryLevel <= 0) return 0
  const freeBeds = Math.max(0, infirmaryBedCap(infirmaryLevel) - Math.max(0, Math.floor(occupiedBeds)))
  if (freeBeds <= 0) return 0
  return Math.min(freeBeds, Math.floor(remain * INFIRMARY.rescueRate))
}

/** 重徵原價（用於介面顯示節省金額與免耗鐵／木／石／玉）。 */
export function infirmaryFreshCost(unit: string, men: number): { coin: number; food: number; iron: number; wood: number; stone: number; jade: number } {
  const safe = Math.max(0, Math.floor(men))
  const price = RECRUIT_PRICE[unit] ?? RECRUIT_PRICE.blade
  return {
    coin: Math.round((price.coin * safe) / 100),
    food: Math.round((price.food * safe) / 100),
    iron: Math.round(((price.iron ?? 0) * safe) / 100),
    wood: Math.round(((price.wood ?? 0) * safe) / 100),
    stone: Math.round(((price.stone ?? 0) * safe) / 100),
    jade: Math.round(((price.jade ?? 0) * safe) / 100),
  }
}

/** 醫館治療費用：僅收重徵糧幣 35%（免生鐵／石材／木材／玉石）。 */
export function infirmaryHealCost(unit: string, men: number): { coin: number; food: number } {
  const safe = Math.max(0, Math.floor(men))
  if (safe <= 0) return { coin: 0, food: 0 }
  const price = RECRUIT_PRICE[unit] ?? RECRUIT_PRICE.blade
  return {
    coin: Math.round(((price.coin * safe) / 100) * INFIRMARY.healCostRatio),
    food: Math.round(((price.food * safe) / 100) * INFIRMARY.healCostRatio),
  }
}

/** 醫館治療工期（秒）：基準單兵時間 × 人數 × (1 - 加速率)。 */
export function infirmaryHealSeconds(unit: string, men: number, infirmaryLevel: number): number {
  const safe = Math.max(0, Math.floor(men))
  if (safe <= 0) return 0
  const per = RECRUIT_SECONDS[unit] ?? 2
  return Math.max(1, Math.round(per * safe * infirmarySpeedMult(infirmaryLevel)))
}

/** 治療原始未加速工期（供介面劃線對照）。 */
export function infirmaryBaseHealSeconds(unit: string, men: number): number {
  const safe = Math.max(0, Math.floor(men))
  if (safe <= 0) return 0
  const per = RECRUIT_SECONDS[unit] ?? 2
  return Math.max(1, Math.round(per * safe))
}

/** 玉石速成價格（複用既有 jadeRushCost：每 10 分鐘 2 玉，不足 10 分鐘仍計 2 玉）。 */
export function infirmaryJadeRushCost(remainingSeconds: number): number {
  return jadeRushCost(remainingSeconds)
}

/** 反序列化時清洗醫館欄位並以牆鐘重算治療倒數。 */
export function normalizeInfirmaryFields(
  state: Pick<InternalState, "infirmaryLevel" | "infirmaryWounded" | "infirmaryHealJobs" | "levels">,
  nowMs = Date.now(),
): { infirmaryLevel: number; infirmaryWounded: Record<string, number>; infirmaryHealJobs: InfirmaryHealJob[] } {
  const level = infirmaryLevelOf(state)
  const wounded = infirmaryWoundedOf(state)
  const jobs = infirmaryHealJobsOf(state).map((job) => {
    if (job.status !== "healing") return { ...job, endsAt: undefined, remaining: job.seconds }
    const endsAt = Number.isFinite(job.endsAt) ? (job.endsAt as number) : nowMs + Math.max(0, job.remaining) * 1000
    const remaining = Math.max(0, Math.ceil((endsAt - nowMs) / 1000))
    return { ...job, endsAt, remaining }
  })
  // 確保至少有一條進行中治療（若佇列非空且全為 queued）。
  if (jobs.length > 0 && !jobs.some((j) => j.status === "healing")) {
    const first = jobs[0]
    jobs[0] = { ...first, status: "healing", startedAt: nowMs, endsAt: nowMs + first.seconds * 1000, remaining: first.seconds }
  }
  return { infirmaryLevel: level, infirmaryWounded: wounded, infirmaryHealJobs: jobs }
}

function makeHealJobId(existing: readonly InfirmaryHealJob[], nowMs: number): string {
  const suffix = existing.reduce((max, j) => {
    const n = Number(j.id.split("_").pop())
    return Number.isFinite(n) ? Math.max(max, n) : max
  }, 0) + 1
  return `ih_${nowMs}_${suffix}`
}

export type InfirmaryActionReason = "not-built" | "no-wounded" | "not-enough-resource" | "not-found"

/** 將指定兵種傷兵派入 FIFO 治療佇列（即扣糧幣，不扣鐵木石玉）。 */
export function startHeal(
  internal: InternalState,
  unit: string,
  amount: number,
  nowMs = Date.now(),
): { state: InternalState; ok: boolean; reason?: InfirmaryActionReason; job?: InfirmaryHealJob } {
  const level = infirmaryLevelOf(internal)
  if (level <= 0) return { state: internal, ok: false, reason: "not-built" }
  const wounded = infirmaryWoundedOf(internal)
  const avail = wounded[unit] ?? 0
  const men = Math.min(avail, Math.max(0, Math.floor(amount)))
  if (men <= 0) return { state: internal, ok: false, reason: "no-wounded" }
  const cost = infirmaryHealCost(unit, men)
  if (internal.resources.coin < cost.coin || internal.resources.food < cost.food) {
    return { state: internal, ok: false, reason: "not-enough-resource" }
  }
  const jobs = infirmaryHealJobsOf(internal)
  const hasActive = jobs.some((j) => j.status === "healing")
  const seconds = infirmaryHealSeconds(unit, men, level)
  const job: InfirmaryHealJob = {
    id: makeHealJobId(jobs, nowMs),
    unit,
    men,
    seconds,
    remaining: seconds,
    startedAt: nowMs,
    endsAt: hasActive ? undefined : nowMs + seconds * 1000,
    status: hasActive ? "queued" : "healing",
    paid: { coin: cost.coin, food: cost.food },
  }
  const nextWounded = { ...wounded }
  if (avail - men > 0) nextWounded[unit] = avail - men
  else delete nextWounded[unit]
  return {
    ok: true,
    job,
    state: {
      ...internal,
      resources: {
        ...internal.resources,
        coin: Math.max(0, internal.resources.coin - cost.coin),
        food: Math.max(0, internal.resources.food - cost.food),
      },
      infirmaryWounded: nextWounded,
      infirmaryHealJobs: [...jobs, job],
    },
  }
}

/** 一鍵全治：原子檢核全部待治傷兵糧幣是否充足，足夠則整批派入 FIFO 佇列。 */
export function startHealAll(
  internal: InternalState,
  nowMs = Date.now(),
): { state: InternalState; ok: boolean; reason?: InfirmaryActionReason; totalMen: number; cost: { coin: number; food: number } } {
  const level = infirmaryLevelOf(internal)
  if (level <= 0) return { state: internal, ok: false, reason: "not-built", totalMen: 0, cost: { coin: 0, food: 0 } }
  const wounded = infirmaryWoundedOf(internal)
  const orderedUnits = [
    ...INFIRMARY_UNIT_ORDER.filter((u) => (wounded[u] ?? 0) > 0),
    ...Object.keys(wounded).filter((u) => !(INFIRMARY_UNIT_ORDER as readonly string[]).includes(u) && (wounded[u] ?? 0) > 0),
  ]
  if (orderedUnits.length === 0) return { state: internal, ok: false, reason: "no-wounded", totalMen: 0, cost: { coin: 0, food: 0 } }
  let totalCoin = 0
  let totalFood = 0
  let totalMen = 0
  for (const unit of orderedUnits) {
    const men = wounded[unit] ?? 0
    const c = infirmaryHealCost(unit, men)
    totalCoin += c.coin
    totalFood += c.food
    totalMen += men
  }
  if (internal.resources.coin < totalCoin || internal.resources.food < totalFood) {
    return { state: internal, ok: false, reason: "not-enough-resource", totalMen, cost: { coin: totalCoin, food: totalFood } }
  }
  let next = internal
  for (const unit of orderedUnits) {
    const men = infirmaryWoundedOf(next)[unit] ?? 0
    if (men <= 0) continue
    const res = startHeal(next, unit, men, nowMs)
    if (res.ok) next = res.state
  }
  return { state: next, ok: true, totalMen, cost: { coin: totalCoin, food: totalFood } }
}

/** 取消治療佇列項目：傷兵全數退回病床（零蒸發）、糧幣退還 50%，並自動推進下一隊列。 */
export function cancelHealJob(
  internal: InternalState,
  jobId: string,
  nowMs = Date.now(),
): { state: InternalState; ok: boolean; reason?: InfirmaryActionReason; refunded: { coin: number; food: number } } {
  const jobs = infirmaryHealJobsOf(internal)
  const idx = jobs.findIndex((j) => j.id === jobId)
  if (idx < 0) return { state: internal, ok: false, reason: "not-found", refunded: { coin: 0, food: 0 } }
  const target = jobs[idx]
  const rest = jobs.filter((j) => j.id !== jobId)
  if (target.status === "healing" && rest.length > 0 && !rest.some((j) => j.status === "healing")) {
    const nextHead = rest[0]
    rest[0] = {
      ...nextHead,
      status: "healing",
      startedAt: nowMs,
      endsAt: nowMs + nextHead.seconds * 1000,
      remaining: nextHead.seconds,
    }
  }
  const wounded = infirmaryWoundedOf(internal)
  wounded[target.unit] = (wounded[target.unit] ?? 0) + target.men
  const refundCoin = Math.floor(target.paid.coin * INFIRMARY.refundPct)
  const refundFood = Math.floor(target.paid.food * INFIRMARY.refundPct)
  return {
    ok: true,
    refunded: { coin: refundCoin, food: refundFood },
    state: {
      ...internal,
      resources: {
        ...internal.resources,
        coin: internal.resources.coin + refundCoin,
        food: internal.resources.food + refundFood,
      },
      infirmaryWounded: wounded,
      infirmaryHealJobs: rest,
    },
  }
}

/** 結算已到期之進行中治療任務，歸還兵力至兵營池並順延下一排隊任務。 */
export function settleInfirmaryJobs(
  internal: InternalState,
  troops: Record<string, number>,
  nowMs = Date.now(),
): { internal: InternalState; troops: Record<string, number>; completed: { unit: string; men: number }[]; changed: boolean } {
  const jobs = infirmaryHealJobsOf(internal)
  if (jobs.length === 0) return { internal, troops, completed: [], changed: false }
  const nextJobs = jobs.map((j) => ({ ...j }))
  const nextTroops = { ...troops }
  const completed: { unit: string; men: number }[] = []
  let changed = false

  while (nextJobs.length > 0) {
    const head = nextJobs[0]
    if (head.status !== "healing") {
      head.status = "healing"
      head.startedAt = nowMs
      head.endsAt = nowMs + head.seconds * 1000
      head.remaining = head.seconds
      changed = true
      break
    }
    const endsAt = Number.isFinite(head.endsAt) ? (head.endsAt as number) : nowMs + head.remaining * 1000
    if (nowMs >= endsAt) {
      nextJobs.shift()
      nextTroops[head.unit] = (nextTroops[head.unit] ?? 0) + head.men
      completed.push({ unit: head.unit, men: head.men })
      changed = true
      if (nextJobs.length > 0) {
        const promote = nextJobs[0]
        promote.status = "healing"
        promote.startedAt = endsAt
        promote.endsAt = endsAt + promote.seconds * 1000
        promote.remaining = promote.seconds
      }
      continue
    }
    const rem = Math.max(0, Math.ceil((endsAt - nowMs) / 1000))
    if (rem !== head.remaining || head.endsAt !== endsAt) {
      head.remaining = rem
      head.endsAt = endsAt
      changed = true
    }
    break
  }

  if (!changed) return { internal, troops, completed: [], changed: false }
  return {
    internal: { ...internal, infirmaryHealJobs: nextJobs },
    troops: nextTroops,
    completed,
    changed: true,
  }
}

/** 玉石速成指定治療任務（限進行中任務，立即完成歸還兵營池並推進佇列）。 */
export function rushHealJob(
  internal: InternalState,
  troops: Record<string, number>,
  jobId: string,
  nowMs = Date.now(),
): { internal: InternalState; troops: Record<string, number>; ok: boolean; reason?: InfirmaryActionReason; jadeSpent: number; completed?: { unit: string; men: number } } {
  const jobs = infirmaryHealJobsOf(internal)
  const target = jobs.find((j) => j.id === jobId)
  if (!target) return { internal, troops, ok: false, reason: "not-found", jadeSpent: 0 }
  const endsAt = target.status === "healing" && Number.isFinite(target.endsAt) ? (target.endsAt as number) : nowMs + target.remaining * 1000
  const remSec = target.status === "healing" ? Math.max(0, Math.ceil((endsAt - nowMs) / 1000)) : target.seconds
  const jadeCost = infirmaryJadeRushCost(remSec)
  if (internal.resources.jade < jadeCost) {
    return { internal, troops, ok: false, reason: "not-enough-resource", jadeSpent: 0 }
  }
  const rest = jobs.filter((j) => j.id !== jobId).map((j) => ({ ...j }))
  if (target.status === "healing" && rest.length > 0 && !rest.some((j) => j.status === "healing")) {
    rest[0] = {
      ...rest[0],
      status: "healing",
      startedAt: nowMs,
      endsAt: nowMs + rest[0].seconds * 1000,
      remaining: rest[0].seconds,
    }
  }
  const nextTroops = { ...troops, [target.unit]: (troops[target.unit] ?? 0) + target.men }
  return {
    ok: true,
    jadeSpent: jadeCost,
    completed: { unit: target.unit, men: target.men },
    troops: nextTroops,
    internal: {
      ...internal,
      resources: { ...internal.resources, jade: Math.max(0, internal.resources.jade - jadeCost) },
      infirmaryHealJobs: rest,
    },
  }
}
