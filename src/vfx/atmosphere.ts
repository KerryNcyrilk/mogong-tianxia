/**
 * WP-41B ②：沙場氛圍（火星餘燼／烽煙／軍旗／地形聯動／殘血邊框）的純粒子層。
 *
 * 全部用「seed＋時間」確定性計算，唔用 Math.random，故每次重繪一致、可單測。
 */

import type { TerrainKind } from "../config/stageModifiers.ts"

/** 每類粒子的數量（畫布以 CSS 像素為單位，40–90 粒足夠又不食 CPU）。 */
export const AMBIENT_COUNT = { embers: 18, smoke: 6, petals: 8 } as const

/** 確定性偽隨機：同 seed 同結果，0–1。 */
export function noise(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

export interface Ember {
  x: number
  y: number
  r: number
  alpha: number
}

/**
 * 火星餘燼：由下往上飄，左右微擺，生命週期內淡入淡出。
 * @param seed 粒子序號
 * @param nowMs 畫面時鐘
 * @param width/height 畫布尺寸（px）
 */
export function emberAt(seed: number, nowMs: number, width: number, height: number): Ember {
  const phase = noise(seed) * 9000
  const cycle = 2600 + noise(seed + 3) * 1800
  const t = ((nowMs + phase) % cycle) / cycle
  const baseX = noise(seed + 7) * width
  const sway = Math.sin((nowMs / 900) * Math.PI * 2 + seed) * 12
  const rise = height * 0.55
  return {
    x: baseX + sway * (0.4 + t),
    y: height - 8 - t * rise,
    r: 0.9 + noise(seed + 11) * 1.8,
    alpha: Math.sin(Math.min(1, t) * Math.PI) * 0.55,
  }
}

export interface Smoke {
  x: number
  y: number
  r: number
  alpha: number
}

/** 烽煙：慢速橫飄的淡墨團，比火星更慢更大。 */
export function smokeAt(seed: number, nowMs: number, width: number, height: number): Smoke {
  const phase = noise(seed + 21) * 12000
  const cycle = 7000 + noise(seed + 23) * 5000
  const t = ((nowMs + phase) % cycle) / cycle
  return {
    x: (width * 0.06 + noise(seed + 27) * width * 0.88 + t * 60) % width,
    y: height * (0.18 + noise(seed + 31) * 0.5) - t * 18,
    r: 26 + noise(seed + 37) * 34,
    alpha: Math.sin(t * Math.PI) * 0.11,
  }
}

/** 軍旗擺動：回傳旗面末端偏移（px）與角度（度），兩側相位相反。 */
export function bannerWave(nowMs: number, side: "attacker" | "defender"): { tipX: number; tipY: number; angleDeg: number } {
  const dir = side === "attacker" ? 1 : -1
  const wave = Math.sin(nowMs / 520 + (side === "attacker" ? 0 : Math.PI * 0.7))
  return { tipX: dir * 22 + wave * 7, tipY: -wave * 3, angleDeg: wave * 7 }
}

/** 地形聯動：火油火舌高度、水澤波紋半徑、密林落葉數量。 */
export function terrainFx(kind: TerrainKind, nowMs: number, seed = 0): { a: number; b: number } {
  const wave = Math.sin(nowMs / 210 + seed)
  if (kind === "oil") return { a: 0.55 + 0.45 * Math.abs(wave), b: 6 + 8 * Math.abs(wave) }
  if (kind === "river") return { a: 0.35 + 0.2 * Math.abs(wave), b: 0.5 + 0.35 * Math.abs(wave) }
  if (kind === "forest") return { a: 0.5, b: (nowMs / 2400 + seed * 0.13) % 1 }
  return { a: 0, b: 0 }
}

/** 殘血／Boss 戰意邊框濃度：全軍平均血量越低越深，0–0.5。 */
export function warFrameAlpha(hpRatio: number, boss = false): number {
  const ratio = Math.max(0, Math.min(1, hpRatio))
  const base = boss ? 0.16 : 0
  return Math.min(0.5, base + (1 - ratio) * 0.42)
}
