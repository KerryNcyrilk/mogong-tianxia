/**
 * WP-41B ②：暴擊／大招命中的「推近再拉回」微運鏡（純數學）。
 *
 * scale 1.00→1.05、微傾 0.8°，再緩緩回 1.0；2× 加速時全段時長減半以免拖節奏。
 */

export const CAMERA_PUNCH = {
  /** 推近時長。 */
  inMs: 160,
  /** 停在高位。 */
  holdMs: 180,
  /** 拉回時長。 */
  backMs: 320,
  /** 最大放大倍率。 */
  scale: 1.05,
  /** 最大微傾角（度）。 */
  tiltDeg: 0.8,
} as const

export const CAMERA_TOTAL_MS = CAMERA_PUNCH.inMs + CAMERA_PUNCH.holdMs + CAMERA_PUNCH.backMs

export interface CameraPose {
  scale: number
  rotateDeg: number
  active: boolean
}

/** speed：1 或 2（自動戰鬥 2× 時傳 2）。 */
export function cameraPose(elapsedMs: number, speed = 1): CameraPose {
  const rate = speed >= 2 ? 2 : 1
  const inMs = CAMERA_PUNCH.inMs / rate
  const holdMs = CAMERA_PUNCH.holdMs / rate
  const backMs = CAMERA_PUNCH.backMs / rate
  const total = inMs + holdMs + backMs
  const t = Math.max(0, elapsedMs)
  if (t >= total) return { scale: 1, rotateDeg: 0, active: false }
  const peak = 1 - Math.pow(1 - Math.min(1, t / inMs), 3)
  if (t < inMs) {
    return {
      scale: 1 + (CAMERA_PUNCH.scale - 1) * peak,
      rotateDeg: CAMERA_PUNCH.tiltDeg * peak,
      active: true,
    }
  }
  if (t < inMs + holdMs) {
    return { scale: CAMERA_PUNCH.scale, rotateDeg: CAMERA_PUNCH.tiltDeg, active: true }
  }
  const k = (t - inMs - holdMs) / backMs
  const eased = 1 - Math.pow(1 - k, 2)
  return {
    scale: CAMERA_PUNCH.scale - (CAMERA_PUNCH.scale - 1) * eased,
    rotateDeg: CAMERA_PUNCH.tiltDeg * (1 - eased),
    active: true,
  }
}
