/**
 * WP-41B ③：開戰「戰鼓三響＋金墨大印」與勝敗「玉璽蓋章＋掉落光柱」的純時間軸。
 */

export const DRUM_TIMING = {
  /** 每響（含震動）。 */
  beatMs: 230,
  /** 響與響之間留白。 */
  gapMs: 110,
  /** 三響後大印落下。 */
  sealMs: 420,
  /** 印成停留。 */
  holdMs: 520,
  /** 淡出。 */
  outMs: 300,
} as const

export const DRUM_BEATS = 3

export const DRUM_TOTAL_MS =
  DRUM_BEATS * DRUM_TIMING.beatMs + (DRUM_BEATS - 1) * DRUM_TIMING.gapMs + DRUM_TIMING.sealMs + DRUM_TIMING.holdMs + DRUM_TIMING.outMs

export interface DrumPose {
  /** 已響幾下 0–3。 */
  beats: number
  /** 當前響的脈衝 0–1（擴散圈用）。 */
  pulse: number
  /** 棋盤震動幅度（px）。 */
  shake: number
  /** 大印落下進度 0–1（-1 未開始）。 */
  seal: number
  fade: number
  active: boolean
}

/** 「戰鼓三響」：每響一圈脈衝＋棋盤輕震，三響後大印砸落。 */
export function drumPose(elapsedMs: number): DrumPose {
  const t = Math.max(0, elapsedMs)
  if (t >= DRUM_TOTAL_MS) return { beats: 0, pulse: 0, shake: 0, seal: -1, fade: 0, active: false }
  const beatSpan = DRUM_TIMING.beatMs + DRUM_TIMING.gapMs
  const beats = Math.min(DRUM_BEATS, Math.floor(t / beatSpan) + 1)
  const inBeat = t % beatSpan
  const pulse = inBeat < DRUM_TIMING.beatMs ? 1 - inBeat / DRUM_TIMING.beatMs : 0
  const shake = pulse * 5
  const sealStart = DRUM_BEATS * beatSpan
  const seal = t < sealStart ? -1 : Math.min(1, (t - sealStart) / DRUM_TIMING.sealMs)
  const holdEnd = sealStart + DRUM_TIMING.sealMs + DRUM_TIMING.holdMs
  const fade = t < holdEnd ? 1 : Math.max(0, 1 - (t - holdEnd) / DRUM_TIMING.outMs)
  return { beats, pulse, shake, seal, fade, active: true }
}

export const VICTORY_TIMING = {
  /** 玉璽砸落。 */
  dropMs: 300,
  /** 印成停留。 */
  holdMs: 900,
  /** 淡出。 */
  fadeMs: 420,
} as const

export const VICTORY_TOTAL_MS = VICTORY_TIMING.dropMs + VICTORY_TIMING.holdMs + VICTORY_TIMING.fadeMs

export interface VictoryPose {
  /** 玉璽由大縮小的落下進度 0–1。 */
  drop: number
  alpha: number
  active: boolean
}

export function victoryPose(elapsedMs: number): VictoryPose {
  const t = Math.max(0, elapsedMs)
  if (t >= VICTORY_TOTAL_MS) return { drop: 1, alpha: 0, active: false }
  const holdEnd = VICTORY_TIMING.dropMs + VICTORY_TIMING.holdMs
  if (t < VICTORY_TIMING.dropMs) {
    const k = t / VICTORY_TIMING.dropMs
    return { drop: 1 - Math.pow(1 - k, 3), alpha: Math.min(1, k * 2), active: true }
  }
  if (t < holdEnd) return { drop: 1, alpha: 1, active: true }
  return { drop: 1, alpha: 1 - (t - holdEnd) / VICTORY_TIMING.fadeMs, active: true }
}

/** 掉落光柱：本場最高品階決定光柱色；只有金／暗金才開箱。 */
export function lootBeamOf(tiers: readonly string[]): "gold" | "darkgold" | null {
  if (tiers.includes("darkgold")) return "darkgold"
  if (tiers.includes("gold")) return "gold"
  return null
}

/** 勝敗稱號：全勝／斬首／堅守都用「大獲全勝」，敗退用「鎩羽而歸」。 */
export function victoryTitle(outcome: "win" | "lose" | "retreat"): string {
  if (outcome === "win") return "大獲全勝"
  if (outcome === "retreat") return "全軍撤退"
  return "鎩羽而歸"
}
