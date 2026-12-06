/**
 * WP-49B 即時守城戰場視覺演出（嚴格受 `src/config/vfxFlags.ts` 熱開關控制）。
 *
 * 關閉對應旗標時零建立粒子／零震動／零殘留，確保 100% 可安全回退。
 */

import { vfxOn } from "../config/vfxFlags.ts"

export type RealtimeVfxKind =
  | "oil_fire"
  | "log_rock"
  | "rally_drum"
  | "arrow_volley"
  | "gate_hit"
  | "slash"

export interface RealtimeVfxEvent {
  id: number
  kind: RealtimeVfxKind
  xNorm: number
  lane: 0 | 1 | 2
  ttl: number
  maxTtl: number
}

export interface RealtimeSiegeVfxState {
  seq: number
  events: RealtimeVfxEvent[]
  shakeSec: number
  rallyBannerSec: number
}

export function createRealtimeSiegeVfxState(): RealtimeSiegeVfxState {
  return {
    seq: 0,
    events: [],
    shakeSec: 0,
    rallyBannerSec: 0,
  }
}

function flagAllowsVfx(kind: RealtimeVfxKind): boolean {
  if (kind === "rally_drum" || kind === "gate_hit") {
    return vfxOn("battleCinemaVfx") || vfxOn("battleMotionVfx")
  }
  return vfxOn("battleProjectileVfx")
}

/** 觸發戰場視覺粒子；若對應演出開關關閉，直接原樣回傳零副作用。 */
export function emitRealtimeSiegeVfx(
  state: RealtimeSiegeVfxState,
  kind: RealtimeVfxKind,
  xNorm: number,
  lane: 0 | 1 | 2,
): RealtimeSiegeVfxState {
  if (!flagAllowsVfx(kind)) return state
  const seq = state.seq + 1
  const ttl = kind === "oil_fire" ? 2.4 : kind === "log_rock" ? 1.1 : kind === "rally_drum" ? 1.8 : 0.6
  const safeX = Number.isFinite(xNorm) ? Math.max(0, Math.min(1, xNorm)) : 0.3
  const nextEvent: RealtimeVfxEvent = {
    id: seq,
    kind,
    xNorm: safeX,
    lane,
    ttl,
    maxTtl: ttl,
  }
  const shakeSec =
    vfxOn("battleCinemaVfx") && (kind === "log_rock" || kind === "gate_hit")
      ? Math.max(state.shakeSec, 0.32)
      : state.shakeSec
  const rallyBannerSec =
    vfxOn("battleCinemaVfx") && kind === "rally_drum" ? 2.2 : state.rallyBannerSec

  return {
    seq,
    events: [...state.events.slice(-24), nextEvent],
    shakeSec,
    rallyBannerSec,
  }
}

/** 步進並清理過期特效；旗標關閉時自動清空殘留。 */
export function stepRealtimeSiegeVfx(
  state: RealtimeSiegeVfxState,
  dtSec: number,
): RealtimeSiegeVfxState {
  const dt = Number.isFinite(dtSec) ? Math.max(0, dtSec) : 0
  if (dt === 0 && state.events.length === 0) return state
  const keepProjectiles = vfxOn("battleProjectileVfx")
  const keepCinema = vfxOn("battleCinemaVfx")
  const keepMotion = vfxOn("battleMotionVfx")
  if (!keepProjectiles && !keepCinema && !keepMotion) {
    return state.events.length === 0 && state.shakeSec === 0 && state.rallyBannerSec === 0
      ? state
      : createRealtimeSiegeVfxState()
  }

  const events: RealtimeVfxEvent[] = []
  for (const ev of state.events) {
    if (!flagAllowsVfx(ev.kind)) continue
    const nextTtl = ev.ttl - dt
    if (nextTtl > 0) events.push({ ...ev, ttl: nextTtl })
  }
  return {
    seq: state.seq,
    events,
    shakeSec: keepCinema ? Math.max(0, state.shakeSec - dt) : 0,
    rallyBannerSec: keepCinema ? Math.max(0, state.rallyBannerSec - dt) : 0,
  }
}
