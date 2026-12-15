/**
 * 移動路徑的波浪化：把棋盤上的曼哈頓折線轉成一條沿格中心蛇行的曲線。
 *
 * 全部純函數；只吐 SVG `d` 字串與兵種樣式，不碰 DOM／Pixi。
 * 座標沿用畫布 viewBox（1 單位 = 1 格），輸入是「格座標」，內部自動加 0.5 對到格中心。
 */

import type { UnitType } from "../../combat/types.ts"

export interface PathWaveStyle {
  /** 主色（沿用墨攻金／青／朱幾系）。 */
  color: string
  /** 波幅，單位＝格。 */
  amp: number
  /** 主線虛線節奏（[實線, 空白]，單位 px，配 non-scaling-stroke）。 */
  dash: readonly [number, number]
  /** 流光一圈所需秒數（越小越快）。 */
  speed: number
  /** 副線（反方向的白金細線）速度倍率。 */
  innerSpeed: number
}

/**
 * 七兵種各一種波紋性格：
 * - 重裝（刀／戟／盾）波幅窄、流速慢，像沉壓的腳步；
 * - 遠程（弓）波幅大、流速快，像箭風；
 * - 騎兵波幅最大、最快；學者細密；神獸粗重。
 */
export const PATH_WAVE_STYLE: Record<UnitType, PathWaveStyle> = {
  blade: { color: "#E8C766", amp: 0.16, dash: [8, 6], speed: 1.5, innerSpeed: 0.6 },
  halberd: { color: "#79BED2", amp: 0.17, dash: [9, 5], speed: 1.6, innerSpeed: 0.55 },
  shield: { color: "#A6B6BE", amp: 0.15, dash: [7, 7], speed: 1.7, innerSpeed: 0.6 },
  bow: { color: "#98C974", amp: 0.22, dash: [6, 6], speed: 1.1, innerSpeed: 0.5 },
  cavalry: { color: "#DC6152", amp: 0.24, dash: [11, 5], speed: 1.0, innerSpeed: 0.45 },
  scholar: { color: "#AE8FD6", amp: 0.18, dash: [4, 8], speed: 1.25, innerSpeed: 0.5 },
  beast: { color: "#E09A48", amp: 0.25, dash: [12, 6], speed: 1.05, innerSpeed: 0.4 },
}

/** 取樣密度：每格切 8 段，足夠平滑又不會令 d 字串過長。 */
const SAMPLES_PER_CELL = 8

/**
 * 生成蛇行折線的 `d`：
 * 每段以正弦包絡偏移（兩端歸零、中段鼓起），所以穿過所有格中心，
 * 轉角不會出現硬摺，視覺上像一條在格與格之間擺動的氣流。
 */
export function wavePathD(points: readonly { x: number; y: number }[], amp: number): string {
  if (points.length < 2 || amp <= 0) return ""
  const cx = points.map((point) => point.x + 0.5)
  const cy = points.map((point) => point.y + 0.5)
  const parts: string[] = [`M ${cx[0].toFixed(3)} ${cy[0].toFixed(3)}`]
  for (let i = 1; i < points.length; i += 1) {
    const ax = cx[i - 1]
    const ay = cy[i - 1]
    const dx = cx[i] - ax
    const dy = cy[i] - ay
    const len = Math.hypot(dx, dy) || 1
    // 段方向法向量：把偏移推往線的側面。
    const nx = -dy / len
    const ny = dx / len
    for (let k = 1; k <= SAMPLES_PER_CELL; k += 1) {
      const t = k / SAMPLES_PER_CELL
      const bend = amp * Math.sin(Math.PI * t) * Math.sin(2 * Math.PI * t)
      parts.push(`L ${(ax + dx * t + nx * bend).toFixed(3)} ${(ay + dy * t + ny * bend).toFixed(3)}`)
    }
  }
  return parts.join(" ")
}

/**
 * WP-74d：直線版路徑 `d`（格中心連線），取代蛇行波浪。
 * 玩家要的是「單格浮起」，路徑只做提示，不需要擺動。
 */
export function straightPathD(points: readonly { x: number; y: number }[]): string {
  if (points.length < 2) return ""
  return points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${(point.x + 0.5).toFixed(3)} ${(point.y + 0.5).toFixed(3)}`)
    .join(" ")
}

/** 起點與終點（格座標 → 格中心）。 */
export function pathEnds(points: readonly { x: number; y: number }[]): { head: { x: number; y: number }; tail: { x: number; y: number } } | null {
  if (points.length < 2) return null
  const first = points[0]
  const last = points[points.length - 1]
  return {
    head: { x: last.x + 0.5, y: last.y + 0.5 },
    tail: { x: first.x + 0.5, y: first.y + 0.5 },
  }
}
