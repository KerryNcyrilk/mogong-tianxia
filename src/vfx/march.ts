/**
 * WP-44 ①：逐格補間行軍的純數學層。
 *
 * 舊版（WP-41A）只把棋子「原地踏兩步」——`paint()` 一收到新座標就把精靈搬到終點，
 * 再用正弦彈跳假裝行軍，觀感仍是瞬移。本檔把一次移動拆成曼哈頓折線，
 * 在 `BattleCanvas` 的 ticker 內按「每格 ms」推進，令棋子真的逐格行過去。
 *
 * 全部純函數、唔碰 Pixi／DOM；由 `vfxFlags.battleMotionVfx` 管控，關閉即呼叫端回歸瞬移。
 */

import type { UnitType } from "../combat/types.ts"
import { GAIT_BY_TYPE } from "./motion.ts"

export interface CellXY {
  x: number
  y: number
}

/** 每跨一格所需毫秒（七兵種共用，靠步態參數分快慢）。 */
export const MARCH_MS_PER_CELL = 118

/** 到站後多留的收步時間（踏實、塵落）。 */
export const MARCH_TAIL_MS = 70

export interface MarchPlan {
  /** 起點 → 終點的逐格折線（含起終點）。 */
  waypoints: readonly CellXY[]
  /** 跨越格數。 */
  steps: number
  msPerCell: number
  /** 全程毫秒（含收步）。 */
  totalMs: number
}

/**
 * 曼哈頓折線：先橫後縱（同棋盤「橫行再縱行」的舊路線一致）。
 * 起終點相同時只得一個點、`steps = 0`。
 */
export function marchPath(from: CellXY, to: CellXY, msPerCell = MARCH_MS_PER_CELL): MarchPlan {
  const waypoints: CellXY[] = [{ x: from.x, y: from.y }]
  let cx = from.x
  let cy = from.y
  const dx = Math.sign(to.x - from.x)
  while (cx !== to.x) {
    cx += dx
    waypoints.push({ x: cx, y: cy })
  }
  const dy = Math.sign(to.y - from.y)
  while (cy !== to.y) {
    cy += dy
    waypoints.push({ x: cx, y: cy })
  }
  const steps = Math.max(0, waypoints.length - 1)
  return { waypoints, steps, msPerCell, totalMs: steps === 0 ? 0 : steps * msPerCell + MARCH_TAIL_MS }
}

export interface MarchPose {
  /** 當前格座標（小數，供插值）。 */
  x: number
  y: number
  /** 正跨越第幾格（0 起）。 */
  stepIndex: number
  /** 該格已走比例 0–1。 */
  stepProgress: number
  /** 仲喺路上（false＝已到站）。 */
  moving: boolean
  /** 全程（含收步）已播完。 */
  done: boolean
  /** 踏步彈跳（負值向上）。 */
  bounceY: number
  /** 前傾角度（度）。 */
  tiltDeg: number
  /** 腳底黃土煙塵強度 0–1（落腳瞬間最濃）。 */
  dust: number
}

const STATIC = (cell: CellXY): MarchPose => ({
  x: cell.x,
  y: cell.y,
  stepIndex: 0,
  stepProgress: 1,
  moving: false,
  done: true,
  bounceY: 0,
  tiltDeg: 0,
  dust: 0,
})

/** 依經過毫秒取當前姿態：逐格線性推進＋每格一次踏步彈跳／落腳煙塵。 */
export function marchPose(plan: MarchPlan, elapsedMs: number, type: UnitType = "blade"): MarchPose {
  if (plan.steps <= 0) return STATIC(plan.waypoints[0] ?? { x: 0, y: 0 })
  const cfg = GAIT_BY_TYPE[type] ?? GAIT_BY_TYPE.blade
  const moveMs = plan.steps * plan.msPerCell
  const elapsed = Math.max(0, elapsedMs)
  if (elapsed >= plan.totalMs) return STATIC(plan.waypoints[plan.waypoints.length - 1])

  if (elapsed >= moveMs) {
    // 收步：停在終點，彈跳／煙塵快速衰減。
    const k = (elapsed - moveMs) / Math.max(1, MARCH_TAIL_MS)
    const fade = 1 - Math.min(1, k)
    return {
      x: plan.waypoints[plan.waypoints.length - 1].x,
      y: plan.waypoints[plan.waypoints.length - 1].y,
      stepIndex: plan.steps - 1,
      stepProgress: 1,
      moving: false,
      done: false,
      bounceY: -cfg.bounce * 0.35 * fade,
      tiltDeg: cfg.tilt * 0.3 * fade,
      dust: cfg.dust * 0.5 * fade,
    }
  }

  const travelled = elapsed / plan.msPerCell
  const stepIndex = Math.min(plan.steps - 1, Math.floor(travelled))
  const stepProgress = Math.min(1, travelled - stepIndex)
  const from = plan.waypoints[stepIndex]
  const to = plan.waypoints[stepIndex + 1]
  // 每格一下踏步：離地 → 落地，落地一刻煙塵最濃。
  const hop = Math.sin(stepProgress * Math.PI)
  return {
    x: from.x + (to.x - from.x) * stepProgress,
    y: from.y + (to.y - from.y) * stepProgress,
    stepIndex,
    stepProgress,
    moving: true,
    done: false,
    bounceY: -cfg.bounce * hop,
    tiltDeg: cfg.tilt * (0.35 + 0.65 * hop),
    dust: cfg.dust * (1 - hop),
  }
}
