/**
 * WP-38B/D 山河卷水墨青銅點擊特效控制器（5 款特效）。
 *
 * 嚴守戰國水墨古風：
 * - A：空白山河卷落墨波紋（`.wm-ink-ripple`，實例池上限 6）
 * - B：據點青銅鎮印＋雙環水墨震波（`.wm-node-burst`）
 * - C：拔營出征朱紅印章蓋下＋起行塵煙（`.wm-march-dust`／`.wm-dispatch-seal`）
 * - D：突發軍情烽火急報（`.wm-emergency-flash`）
 * - E：攻佔翻旗＆迷霧墨散（`.wm-fog-dissolve`／`.wm-flag-capture`）
 *
 * 全部受 `vfxFlags.worldMapClickVfx` 與 `prefers-reduced-motion` 控制。
 */

import { vfxOn } from "../config/vfxFlags.ts"
import type { WorldFaction } from "../config/worldMapNodes.ts"
import { getAudioSettings } from "../audio/audioManager.ts"

export const INK_RIPPLE_POOL_MAX = 6
export const INK_RIPPLE_MS = 420
export const NODE_BURST_MS = 450
export const MARCH_DUST_MS = 520
export const DISPATCH_SEAL_MS = 220
export const EMERGENCY_FLASH_MS = 420
export const CAPTURE_FLAG_MS = 500
export const FOG_DISSOLVE_MS = 700

export interface WorldInkRipple {
  id: number
  /** 相對內層畫布寬度百分比 (0..100)。 */
  xPct: number
  /** 相對內層畫布高度百分比 (0..100)。 */
  yPct: number
  createdAt: number
}

export interface WorldNodeBurst {
  id: number
  nodeId: string
  xPct: number
  yPct: number
  faction: WorldFaction
  isEmergency: boolean
  createdAt: number
}

export interface WorldDustPlume {
  id: number
  xPct: number
  yPct: number
  createdAt: number
}

export function prefersReducedMotion(): boolean {
  try {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches
  } catch {
    return false
  }
}

export function canPlayWorldMapVfx(): boolean {
  return vfxOn("worldMapClickVfx") && !prefersReducedMotion()
}

export function createInkRipple(xPct: number, yPct: number, id: number, now = Date.now()): WorldInkRipple {
  return {
    id,
    xPct: Math.max(0, Math.min(100, xPct)),
    yPct: Math.max(0, Math.min(100, yPct)),
    createdAt: now,
  }
}

export function createNodeBurst(
  nodeId: string,
  xPct: number,
  yPct: number,
  faction: WorldFaction,
  isEmergency: boolean,
  id: number,
  now = Date.now(),
): WorldNodeBurst {
  return {
    id,
    nodeId,
    xPct: Math.max(0, Math.min(100, xPct)),
    yPct: Math.max(0, Math.min(100, yPct)),
    faction,
    isEmergency,
    createdAt: now,
  }
}

export function createDustPlume(xPct: number, yPct: number, id: number, now = Date.now()): WorldDustPlume {
  return {
    id,
    xPct: Math.max(0, Math.min(100, xPct)),
    yPct: Math.max(0, Math.min(100, yPct)),
    createdAt: now,
  }
}

export function pushCappedPool<T>(pool: readonly T[], item: T, max = INK_RIPPLE_POOL_MAX): T[] {
  const next = [...pool, item]
  if (next.length <= max) return next
  return next.slice(next.length - max)
}

export function pruneExpired<T extends { createdAt: number }>(
  pool: readonly T[],
  durationMs: number,
  now = Date.now(),
): T[] {
  return pool.filter((item) => now - item.createdAt < durationMs)
}

export function factionBurstColor(faction: WorldFaction, isEmergency: boolean): string {
  if (isEmergency) return "#A8281E"
  if (faction === "ally") return "#2E4A36"
  if (faction === "enemy") return "#1E3A5F"
  return "#8C6D3F"
}

export type WorldMapVfxSound = "ink" | "bronze" | "wood" | "seal" | "beacon"

let sharedCtx: AudioContext | null = null

function getAudioCtx(): AudioContext | null {
  try {
    if (typeof window === "undefined") return null
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    if (!sharedCtx) sharedCtx = new Ctor()
    if (sharedCtx.state === "suspended") void sharedCtx.resume().catch(() => undefined)
    return sharedCtx
  } catch {
    return null
  }
}

/** 輕量古風水墨音效（受全域靜音／音量設定控制，靜默容錯）。 */
export function playWorldMapSound(kind: WorldMapVfxSound): void {
  try {
    const audio = getAudioSettings()
    if (audio.muted || audio.sfx <= 0.01) return
    const ctx = getAudioCtx()
    if (!ctx) return
    const now = ctx.currentTime
    const gain = ctx.createGain()
    const osc = ctx.createOscillator()
    const vol = Math.min(0.14, audio.sfx * 0.12)
    gain.connect(ctx.destination)
    osc.connect(gain)

    if (kind === "ink") {
      osc.type = "triangle"
      osc.frequency.setValueAtTime(190, now)
      osc.frequency.exponentialRampToValueAtTime(92, now + 0.09)
      gain.gain.setValueAtTime(vol * 0.45, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1)
      osc.start(now)
      osc.stop(now + 0.11)
    } else if (kind === "bronze") {
      osc.type = "sine"
      osc.frequency.setValueAtTime(392, now)
      osc.frequency.exponentialRampToValueAtTime(246, now + 0.24)
      gain.gain.setValueAtTime(vol * 0.85, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26)
      osc.start(now)
      osc.stop(now + 0.27)
    } else if (kind === "wood") {
      osc.type = "triangle"
      osc.frequency.setValueAtTime(320, now)
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.08)
      gain.gain.setValueAtTime(vol * 0.6, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09)
      osc.start(now)
      osc.stop(now + 0.1)
    } else if (kind === "seal") {
      osc.type = "sine"
      osc.frequency.setValueAtTime(150, now)
      osc.frequency.exponentialRampToValueAtTime(68, now + 0.16)
      gain.gain.setValueAtTime(vol, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18)
      osc.start(now)
      osc.stop(now + 0.19)
    } else {
      osc.type = "sawtooth"
      osc.frequency.setValueAtTime(480, now)
      osc.frequency.exponentialRampToValueAtTime(300, now + 0.16)
      gain.gain.setValueAtTime(vol * 0.55, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18)
      osc.start(now)
      osc.stop(now + 0.19)
    }
  } catch {
    // 瀏覽器未解鎖或環境不支援 AudioContext：靜默忽略。
  }
}
