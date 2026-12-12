/**
 * WP-19 徵兵隊列：每個兵種批次有真工期（economy.recruitSeconds），完成先入兵額。
 * 資源喺下單時即扣；取消只退 50%（同 buildCostForLevel 退費口徑一致）。
 */

import { recruitSeconds } from "./economy.ts"
import { loadMonarchBonus } from "./monarch.ts"
import type { Season } from "./seasons.ts"

export interface RecruitCost {
  coin: number
  food: number
  iron?: number
  /** WP-53E：多元資源下單實付，取消時同樣按剩餘比例退還。 */
  wood?: number
  stone?: number
  jade?: number
}

export interface RecruitJob {
  id: string
  unit: string
  men: number
  drillLevel: number
  seconds: number
  startedAt: number
  status: "building" | "done"
  /** WP-39B：下單實付（按比例退費用）。 */
  cost?: RecruitCost
}

/** WP-55A：徵兵隊列落地鍵；重載後以 startedAt＋seconds（牆鐘）接續倒數。 */
export const RECRUIT_STORAGE_KEY = "mogong.recruit.v1"
const SAVE_VERSION = 1

function store(): Pick<Storage, "getItem" | "setItem" | "removeItem"> | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage
  } catch {
    return null
  }
}

function restoreJobs(): RecruitJob[] {
  const s = store()
  if (!s) return []
  try {
    const raw = s.getItem(RECRUIT_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as { version?: number; seq?: number; jobs?: RecruitJob[] }
    if (parsed.version !== SAVE_VERSION || !Array.isArray(parsed.jobs)) return []
    const restored = parsed.jobs
      .filter((job): job is RecruitJob => Boolean(job && typeof job.unit === "string" && Number.isFinite(job.seconds) && Number.isFinite(job.startedAt)))
      .filter((job) => job.status === "building")
      .map((job) => ({
        ...job,
        men: Math.max(0, Math.floor(job.men ?? 0)),
        seconds: Math.max(1, Math.floor(job.seconds)),
        drillLevel: Math.max(1, Math.floor(job.drillLevel ?? 1)),
      }))
    const maxSeq = restored.reduce((sum, job) => Math.max(sum, Number(String(job.id).replace(/^rq_/, "")) || 0), 0)
    seq = Math.max(Number(parsed.seq) || 0, maxSeq)
    return restored
  } catch {
    return []
  }
}

function persistJobs(): void {
  const s = store()
  if (!s) return
  try {
    s.setItem(RECRUIT_STORAGE_KEY, JSON.stringify({ version: SAVE_VERSION, seq, jobs }))
  } catch {
    // 私隱模式／quota 失敗：只保留記憶體值，唔阻撓徵兵。
  }
}

let seq = 0
let jobs: RecruitJob[] = restoreJobs()
let activeQueueSeason: Season | null = null
let activeQueueEventRecruitTimeMult = 1
const listeners = new Set<() => void>()

export function withRecruitSeason<T>(
  season: Season | null | undefined,
  fn: () => T,
  eventRecruitTimeMult = 1,
): T {
  const prevSeason = activeQueueSeason
  const prevMult = activeQueueEventRecruitTimeMult
  activeQueueSeason = season ?? null
  activeQueueEventRecruitTimeMult =
    Number.isFinite(eventRecruitTimeMult) && eventRecruitTimeMult > 0 ? eventRecruitTimeMult : 1
  try {
    return fn()
  } finally {
    activeQueueSeason = prevSeason
    activeQueueEventRecruitTimeMult = prevMult
  }
}

/** 計算徵兵批次實際秒數（點兵校場＋徵兵營＋人口加速＋天時四季＋奇遇增益）。 */
export function recruitJobSeconds(
  unit: string,
  men: number,
  drillLevel = 1,
  barrackLevel = 1,
  popReduction = 0,
  season?: Season | null,
  eventRecruitTimeMult = 1,
): number {
  if (men <= 0) return 0
  const base = recruitSeconds(unit, men, drillLevel, barrackLevel, season, eventRecruitTimeMult)
  const cut = Math.min(0.4, Math.max(0, popReduction))
  return Math.max(Math.ceil(base * 0.35), Math.round(base * (1 - cut)))
}

function bump(): void {
  for (const listener of listeners) listener()
}

export function subscribeRecruitQueue(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function listRecruitQueue(): readonly RecruitJob[] {
  return jobs
}

export function pushRecruitQueue(
  unit: string,
  men: number,
  drillLevel = 1,
  barrackLevel = 1,
  now = Date.now(),
  popReduction = 0,
  cost?: RecruitCost,
  /** 新手引導第 5 步：工期上限（秒），例如 3 秒；未傳維持原工期。 */
  maxSeconds?: number,
  season: Season | null = activeQueueSeason,
  eventRecruitTimeMult = activeQueueEventRecruitTimeMult,
): RecruitJob {
  seq += 1
  // P0：人口純增量 → 每 500 人口縮短 5%，封頂 -40%，但總工期保底不低於原本 35%。
  const base = recruitSeconds(unit, men, drillLevel, barrackLevel, season, eventRecruitTimeMult)
  const cut = Math.min(0.4, Math.max(0, popReduction))
  // 主公加成（墨翟）：徵兵速度 +5%。
  const scaled = Math.max(Math.ceil(base * 0.35), Math.round(base * (1 - cut) / loadMonarchBonus().recruitSpeedMul))
  const cap = maxSeconds !== undefined && Number.isFinite(maxSeconds) && maxSeconds > 0
    ? Math.floor(maxSeconds)
    : Number.POSITIVE_INFINITY
  const seconds = Math.max(1, Math.min(scaled, cap))
  const job: RecruitJob = { id: `rq_${seq}`, unit, men, drillLevel, seconds, startedAt: now, status: "building", cost }
  jobs = [...jobs, job]
  persistJobs()
  bump()
  return job
}

export function remainingOf(job: RecruitJob, now = Date.now()): number {
  return Math.max(0, job.seconds - Math.floor((now - job.startedAt) / 1000))
}

/** 取出已完成（或已到期）的批次，並由隊列移除。 */
export function takeReadyRecruits(now = Date.now()): RecruitJob[] {
  const ready = jobs.filter((job) => job.status === "building" && remainingOf(job, now) === 0)
  if (ready.length === 0) return []
  jobs = jobs.filter((job) => !ready.includes(job))
  persistJobs()
  bump()
  return ready.map((job) => ({ ...job, status: "done" }))
}

export function cancelRecruitJob(id: string): RecruitJob | null {
  const job = jobs.find((item) => item.id === id)
  if (!job) return null
  jobs = jobs.filter((item) => item.id !== id)
  persistJobs()
  bump()
  return job
}

/**
 * WP-39B：按時間比例取消——已完成兵力即時入列，未完成部分按剩餘比例退費。
 * 純計算，不觸碰 roster／internal；由呼叫方落實入兵與退資源。
 */
export function planRecruitCancel(
  job: RecruitJob,
  now = Date.now(),
): { progress: number; completed: number; remaining: number; refundRatio: number } {
  const totalMs = Math.max(1, job.seconds * 1000)
  const progress = Math.min(1, Math.max(0, (now - job.startedAt) / totalMs))
  const men = Math.max(0, Math.floor(job.men))
  const completed = Math.min(men, Math.floor(men * progress))
  const remaining = Math.max(0, men - completed)
  return { progress, completed, remaining, refundRatio: men > 0 ? remaining / men : 0 }
}

/** 測試用；新局亦呼叫（連 localStorage 一併清）。 */
export function resetRecruitQueueForTest(): void {
  seq = 0
  jobs = []
  const s = store()
  try {
    s?.removeItem(RECRUIT_STORAGE_KEY)
  } catch {
    // 忽略
  }
  bump()
}

/** WP-55A：重開新局時清空徵兵隊列（不影響其他存檔）。 */
export function resetRecruitQueue(): void {
  resetRecruitQueueForTest()
}
