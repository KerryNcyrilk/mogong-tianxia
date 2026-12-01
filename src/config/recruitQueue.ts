/**
 * WP-19 徵兵隊列：每個兵種批次有真工期（economy.recruitSeconds），完成先入兵額。
 * 資源喺下單時即扣；取消只退 50%（同 buildCostForLevel 退費口徑一致）。
 */

import { recruitSeconds } from "./economy.ts"

export interface RecruitJob {
  id: string
  unit: string
  men: number
  drillLevel: number
  seconds: number
  startedAt: number
  status: "building" | "done"
}

let seq = 0
let jobs: RecruitJob[] = []
const listeners = new Set<() => void>()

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
): RecruitJob {
  seq += 1
  // P0：人口純增量 → 每 500 人口縮短 5%，封頂 -40%，但總工期保底不低於原本 35%。
  const base = recruitSeconds(unit, men, drillLevel, barrackLevel)
  const cut = Math.min(0.4, Math.max(0, popReduction))
  const seconds = Math.max(Math.ceil(base * 0.35), Math.round(base * (1 - cut)))
  const job: RecruitJob = { id: `rq_${seq}`, unit, men, drillLevel, seconds, startedAt: now, status: "building" }
  jobs = [...jobs, job]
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
  bump()
  return ready.map((job) => ({ ...job, status: "done" }))
}

export function cancelRecruitJob(id: string): RecruitJob | null {
  const job = jobs.find((item) => item.id === id)
  if (!job) return null
  jobs = jobs.filter((item) => item.id !== id)
  bump()
  return job
}

/** 測試／新局用。 */
export function resetRecruitQueueForTest(): void {
  seq = 0
  jobs = []
  bump()
}
