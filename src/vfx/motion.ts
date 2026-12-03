/**
 * WP-41A ①：士兵程式化動態步態與三段式攻擊的純數學層。
 *
 * 只計「偏移／角度／縮放／殘影數」，唔碰 Pixi、唔碰 DOM，
 * 故可在 node 直接單測；實際繪製由 `src/vfx/paint.ts` 與 `BattleCanvas` 消費。
 * 全部演出受 `vfxFlags.battleMotionVfx` 管控，關閉即回傳零位移。
 */

import type { UnitType } from "../combat/types.ts"

export interface GaitPose {
  /** 上下彈跳像素（負值向上）。 */
  bounceY: number
  /** 前傾角度（度，正值向前）。 */
  tiltDeg: number
  /** 腳底橢圓影的橫向縮放（跳起變細）。 */
  shadowScale: number
  /** 腳底影濃度（跳起變淡）。 */
  shadowAlpha: number
  /** 黃土煙塵強度 0–1（騎兵長條、盾兵重步、弓刀輕跳各異）。 */
  dust: number
}

/** 兵種步態參數：騎兵彈得高、煙塵長；盾兵重、頻率慢；弓刀輕快。 */
export const GAIT_BY_TYPE: Readonly<Record<UnitType, { bounce: number; tilt: number; strideMs: number; dust: number }>> = {
  blade: { bounce: 4, tilt: 6, strideMs: 240, dust: 0.35 },
  halberd: { bounce: 4.5, tilt: 7, strideMs: 260, dust: 0.4 },
  bow: { bounce: 4, tilt: 6, strideMs: 220, dust: 0.3 },
  shield: { bounce: 6, tilt: 5, strideMs: 330, dust: 0.5 },
  cavalry: { bounce: 6, tilt: 10, strideMs: 300, dust: 0.9 },
  scholar: { bounce: 3, tilt: 4, strideMs: 280, dust: 0.15 },
  beast: { bounce: 5, tilt: 8, strideMs: 320, dust: 0.7 },
}

/** 每支部隊固定相位（由 id 派生），避免全軍同頻同相似機械人。 */
export function phaseOf(id: string): number {
  let hash = 0
  for (let index = 0; index < id.length; index += 1) hash = (hash * 31 + id.charCodeAt(index)) % 997
  return (hash / 997) * Math.PI * 2
}

/** 行進步態：正弦彈跳＋前傾，煞停時相位自然衰減（呼叫端傳入 power 0–1）。 */
export function gaitPose(id: string, nowMs: number, type: UnitType, power = 1): GaitPose {
  const cfg = GAIT_BY_TYPE[type] ?? GAIT_BY_TYPE.blade
  const phase = phaseOf(id) + (nowMs / cfg.strideMs) * Math.PI * 2
  const wave = Math.sin(phase)
  const clamp = Math.max(0, Math.min(1, power))
  return {
    bounceY: -Math.abs(wave) * cfg.bounce * clamp,
    tiltDeg: cfg.tilt * (0.4 + 0.6 * Math.max(0, wave)) * clamp,
    shadowScale: 1 - 0.28 * Math.abs(wave) * clamp,
    shadowAlpha: 0.45 - 0.2 * Math.abs(wave) * clamp,
    dust: Math.abs(wave) * cfg.dust * clamp,
  }
}

/** 待機微呼吸：scaleY 在 0.985–1.015 之間慢擺。 */
export function idleBreath(id: string, nowMs: number): number {
  return 1 + 0.015 * Math.sin(phaseOf(id) + nowMs / 900)
}

export const ATTACK_TIMING = {
  /** 前搖：後撤壓低＋武器閃光。 */
  windupMs: 120,
  /** 猛撲突進＋殘影。 */
  strikeMs: 90,
  /** 撞中頓幀（與 WP-26B hitStop 同源，這裡只作姿態保持）。 */
  hitStopMs: 60,
  /** 緩動回位。 */
  recoverMs: 160,
  /** 殘影層數。 */
  ghosts: 2,
} as const

export const ATTACK_TOTAL_MS =
  ATTACK_TIMING.windupMs + ATTACK_TIMING.strikeMs + ATTACK_TIMING.hitStopMs + ATTACK_TIMING.recoverMs

export type AttackPhase = "idle" | "windup" | "strike" | "hitstop" | "recover"

export interface AttackPose {
  phase: AttackPhase
  /** 水平位移（正值＝向敵方突進）。 */
  advanceX: number
  tiltDeg: number
  scaleX: number
  scaleY: number
  /** 殘影透明度（0＝唔畫）。 */
  ghostAlpha: number
  /** 此刻應畫幾層殘影。 */
  ghostCount: number
  /** 武器／刀光閃白 0–1。 */
  flash: number
}

const IDLE_POSE: AttackPose = {
  phase: "idle",
  advanceX: 0,
  tiltDeg: 0,
  scaleX: 1,
  scaleY: 1,
  ghostAlpha: 0,
  ghostCount: 0,
  flash: 0,
}

/** 三段式攻擊姿態：前搖 → 猛撲（殘影）→ 頓幀 → 緩動回位。 */
export function attackPose(elapsedMs: number, direction = 1): AttackPose {
  const t = Math.max(0, elapsedMs)
  const windup = ATTACK_TIMING.windupMs
  const strike = windup + ATTACK_TIMING.strikeMs
  const stop = strike + ATTACK_TIMING.hitStopMs
  const end = stop + ATTACK_TIMING.recoverMs
  if (t >= end) return IDLE_POSE
  if (t < windup) {
    const k = t / windup
    return {
      phase: "windup",
      advanceX: -5 * k * direction,
      tiltDeg: -5 * k,
      scaleX: 1 + 0.02 * k,
      scaleY: 1 - 0.05 * k,
      ghostAlpha: 0,
      ghostCount: 0,
      flash: k * 0.6,
    }
  }
  if (t < strike) {
    const k = (t - windup) / ATTACK_TIMING.strikeMs
    const eased = 1 - Math.pow(1 - k, 3)
    return {
      phase: "strike",
      advanceX: (10 * eased - 5 * (1 - eased)) * direction,
      tiltDeg: 9 * eased,
      scaleX: 1 - 0.04 * eased,
      scaleY: 1 + 0.06 * eased,
      ghostAlpha: 0.5 * (1 - k * 0.5),
      ghostCount: k > 0.15 ? ATTACK_TIMING.ghosts : 1,
      flash: 1,
    }
  }
  if (t < stop) {
    return {
      phase: "hitstop",
      advanceX: 10 * direction,
      tiltDeg: 9,
      scaleX: 0.98,
      scaleY: 1.05,
      ghostAlpha: 0.25,
      ghostCount: ATTACK_TIMING.ghosts,
      flash: 0.75,
    }
  }
  const k = (t - stop) / ATTACK_TIMING.recoverMs
  const eased = 1 - Math.pow(1 - k, 2)
  return {
    phase: "recover",
    advanceX: 10 * (1 - eased) * direction,
    tiltDeg: 9 * (1 - eased),
    scaleX: 1,
    scaleY: 1,
    ghostAlpha: 0.25 * (1 - eased),
    ghostCount: 0,
    flash: 0.75 * (1 - eased),
  }
}

/**
 * WP-46 ①：腳底支點換算。
 *
 * 部隊圖層的子節點用「世界座標」擺位（cx／cy 直接寫入 sprite），而縮放／旋轉要以腳底
 * 為支點，所以容器 pivot 設成腳底 (pivotX, pivotY)。此時容器 position 必須**補回 pivot**：
 * `rendered = position + (child − pivot) × scale`，scale 為 1 時要得到 `child`，
 * 就必須 `position = pivot`。漏了這一步會令整支部隊被拉去世界 (0,0)（畫布左上角、
 * 被左欄 HUD 蓋住），現象就是「士兵不見了」。
 */
export function footAnchoredPosition(
  pivotX: number,
  pivotY: number,
  dx: number,
  dy: number,
): { x: number; y: number } {
  return { x: pivotX + dx, y: pivotY + dy }
}
