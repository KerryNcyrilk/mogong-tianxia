/**
 * WP-41A ②：部隊全滅時「軍旗折斷倒下＋化煙」的純姿態層。
 */

export const FLAG_TIMING = {
  /** 旗桿倒下時長。 */
  fallMs: 620,
  /** 化煙消散時長（接在倒下之後）。 */
  smokeMs: 760,
  /** 整段壽命。 */
  totalMs: 1380,
} as const

export interface FlagPose {
  /** 倒向角度（度）。 */
  angleDeg: number
  /** 旗面透明度（1→0）。 */
  alpha: number
  /** 煙團半徑（格）。 */
  smokeRadius: number
  /** 煙團透明度。 */
  smokeAlpha: number
}

/** 先倒下（easeOutBounce 的前段），再化煙向上散。 */
export function flagPose(elapsedMs: number, fallSide = 1): FlagPose {
  const t = Math.max(0, elapsedMs)
  if (t < FLAG_TIMING.fallMs) {
    const k = t / FLAG_TIMING.fallMs
    const eased = 1 - Math.pow(1 - k, 3)
    return { angleDeg: 78 * eased * fallSide, alpha: 1, smokeRadius: 0, smokeAlpha: 0 }
  }
  const k = Math.min(1, (t - FLAG_TIMING.fallMs) / FLAG_TIMING.smokeMs)
  return {
    angleDeg: 78 * fallSide,
    alpha: 1 - k,
    smokeRadius: 0.25 + 0.55 * k,
    smokeAlpha: 0.7 * (1 - k),
  }
}

/** 是否仍要畫（超過總時長即收）。 */
export function flagAlive(elapsedMs: number): boolean {
  return elapsedMs >= 0 && elapsedMs < FLAG_TIMING.totalMs
}
