/**
 * WP-41A ②：七兵種專屬彈道與水墨刀光的純幾何層。
 *
 * 只輸出曲線控制點、取樣點、顏色與粒子，不依賴 Pixi；
 * 繪製在 `src/vfx/paint.ts`，全部受 `vfxFlags.battleProjectileVfx` 管控。
 */

import type { UnitType } from "../combat/types.ts"

export type ProjectileKind = "arrowRain" | "shockwave" | "slash" | "array" | "quake" | "blunt"

export interface ProjectileStyle {
  kind: ProjectileKind
  /** 主色（金／赤／墨三色刀光按兵種分）。 */
  color: number
  /** 副色（尾焰／墨滴）。 */
  accent: number
  /** 飛行時長（ms）；近戰刀光較短。 */
  ms: number
  /** 拋物線頂點高度（格為單位），近戰為 0。 */
  arc: number
}

export const PROJECTILE_BY_TYPE: Readonly<Record<UnitType, ProjectileStyle>> = {
  bow: { kind: "arrowRain", color: 0xf2b544, accent: 0xc0342a, ms: 260, arc: 0.55 },
  cavalry: { kind: "shockwave", color: 0xc8a96b, accent: 0x8a6a32, ms: 240, arc: 0 },
  blade: { kind: "slash", color: 0xc9a227, accent: 0x1b1712, ms: 220, arc: 0 },
  halberd: { kind: "slash", color: 0xc0342a, accent: 0x1b1712, ms: 240, arc: 0 },
  scholar: { kind: "array", color: 0xc9a227, accent: 0x4f7f6a, ms: 300, arc: 0 },
  beast: { kind: "quake", color: 0xa5342a, accent: 0x6b625a, ms: 320, arc: 0 },
  shield: { kind: "blunt", color: 0x9c8f78, accent: 0x1b1712, ms: 200, arc: 0 },
}

/** 二次貝茲取樣：from→to，頂點抬高 `arc` 格。t 0–1。 */
export function arcPoint(
  from: { x: number; y: number },
  to: { x: number; y: number },
  t: number,
  arc = 0.5,
): { x: number; y: number } {
  const k = Math.max(0, Math.min(1, t))
  const midX = (from.x + to.x) / 2
  const midY = Math.min(from.y, to.y) - arc
  const one = 1 - k
  return {
    x: one * one * from.x + 2 * one * k * midX + k * k * to.x,
    y: one * one * from.y + 2 * one * k * midY + k * k * to.y,
  }
}

/** 貝茲刀光絲帶：起點在攻方、終點在目標，控制點向兩側外撇成弧形。 */
export function slashCurve(
  from: { x: number; y: number },
  to: { x: number; y: number },
): { p0: { x: number; y: number }; p1: { x: number; y: number }; p2: { x: number; y: number }; p3: { x: number; y: number } } {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const len = Math.max(0.001, Math.hypot(dx, dy))
  const nx = -dy / len
  const ny = dx / len
  // 以像素為輸入，弧高隨距離增長但設上限，免近距離刀光變成大迴旋。
  const bow = Math.min(46, len * 0.33) * (nx === 0 && ny === 0 ? 0 : 1)
  return {
    p0: from,
    p1: { x: from.x + dx * 0.35 + nx * bow, y: from.y + dy * 0.35 + ny * bow },
    p2: { x: from.x + dx * 0.7 + nx * bow * 0.6, y: from.y + dy * 0.7 + ny * bow * 0.6 },
    p3: to,
  }
}

/** 三次貝茲取樣（刀光逐幀畫）。 */
export function cubicPoint(
  curve: ReturnType<typeof slashCurve>,
  t: number,
): { x: number; y: number } {
  const k = Math.max(0, Math.min(1, t))
  const one = 1 - k
  return {
    x: one ** 3 * curve.p0.x + 3 * one ** 2 * k * curve.p1.x + 3 * one * k ** 2 * curve.p2.x + k ** 3 * curve.p3.x,
    y: one ** 3 * curve.p0.y + 3 * one ** 2 * k * curve.p1.y + 3 * one * k ** 2 * curve.p2.y + k ** 3 * curve.p3.y,
  }
}

/** 墨滴飛濺：確定性（同 seed 同結果），回相對格偏移與半徑。 */
export function inkDrops(seed: number, count = 5): { dx: number; dy: number; r: number }[] {
  const out: { dx: number; dy: number; r: number }[] = []
  let value = seed % 2147483647
  const next = () => {
    value = (value * 48271) % 2147483647
    return value / 2147483647
  }
  for (let index = 0; index < count; index += 1) {
    const angle = next() * Math.PI * 2
    const dist = 0.12 + next() * 0.32
    out.push({ dx: Math.cos(angle) * dist, dy: Math.sin(angle) * dist * 0.6, r: 1.6 + next() * 2.6 })
  }
  return out
}

/** 衝擊波：0→maxCells 的環半徑，前快後慢。 */
export function shockRadius(t: number, maxCells = 1.3): number {
  const k = Math.max(0, Math.min(1, t))
  return maxCells * (1 - Math.pow(1 - k, 3))
}

/** 八卦金陣：外環半徑與內環旋轉角。 */
export function arrayPose(t: number): { radius: number; rotation: number } {
  const k = Math.max(0, Math.min(1, t))
  return { radius: 0.55 + 0.45 * k, rotation: k * Math.PI }
}

/** 神獸 3×3 震波：由中心向外擴的三圈，各自時間偏移。 */
export function quakeRings(t: number): { radius: number; alpha: number }[] {
  return [0, 0.18, 0.36].map((offset) => {
    const k = Math.max(0, Math.min(1, (t - offset) / (1 - offset)))
    return { radius: 0.2 + 1.25 * k, alpha: k <= 0 ? 0 : 1 - k }
  })
}
