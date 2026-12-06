import type { Season } from "../config/seasons.ts"

/**
 * WP-42 ①：主城活城氛圍（雲影／工坊煙／池水波紋／四季粒子／早晚色溫）純數學層。
 *
 * 座標一律用 v3 藝術板（2496×1440）歸一化到 0–1，由 Canvas 疊層換算成屏幕 px；
 * 只用 `seed＋時間` 確定性計算，關閉 `cityAtmosphereVfx` 即整個 Canvas 卸載。
 */

/** 藝術板尺寸（與 data/cityLayoutV3.json 一致）。 */
export const CITY_ART = { w: 2496, h: 1440 } as const

export const CITY_AMBIENT = { clouds: 3, smoke: 4, ripples: 3, petals: 14 } as const

/** 17 區裡的關鍵座標（藝術板 px），換成 0–1。 */
export const AMBIENT_ANCHORS = {
  workshop: { x: 100 / CITY_ART.w, y: 600 / CITY_ART.h },
  pond: { x: 2300 / CITY_ART.w, y: 660 / CITY_ART.h },
  grove: { x: 348 / CITY_ART.w, y: 314 / CITY_ART.h },
  pavilion: { x: 245 / CITY_ART.w, y: 840 / CITY_ART.h },
} as const

function hash(seed: number): number {
  const x = Math.sin(seed * 91.7 + 47.3) * 24634.6345
  return x - Math.floor(x)
}

export interface CloudShadow {
  x: number
  y: number
  rx: number
  ry: number
  alpha: number
}

/** 大片雲影由右往左緩慢掠過，寬扁橢圓、極低透明度。 */
export function cloudShadowAt(seed: number, nowMs: number, width: number, height: number): CloudShadow {
  const phase = hash(seed) * 30000
  const speed = 9000 + hash(seed + 1) * 6000
  const t = ((nowMs + phase) % speed) / speed
  return {
    x: width * (1.15 - t * 1.3),
    y: height * (0.12 + hash(seed + 2) * 0.55),
    rx: width * (0.16 + hash(seed + 3) * 0.12),
    ry: height * (0.05 + hash(seed + 4) * 0.04),
    alpha: 0.05 + hash(seed + 5) * 0.03,
  }
}

/** 工坊煙囪輕煙：由煙囪口向上飄散、越升越淡越大。 */
export function chimneySmokeAt(seed: number, nowMs: number, width: number, height: number): { x: number; y: number; r: number; alpha: number } {
  const anchor = AMBIENT_ANCHORS.workshop
  const cycle = 3200 + hash(seed + 9) * 2200
  const t = ((nowMs + hash(seed + 7) * cycle) % cycle) / cycle
  return {
    x: width * anchor.x + 10 + Math.sin(nowMs / 700 + seed) * 9 + t * 26,
    y: height * (anchor.y - 0.06) - t * height * 0.16,
    r: 5 + t * 20,
    alpha: (1 - t) * 0.14,
  }
}

/** 池塘水面細碎反光波紋：同心橢圓由小擴散。 */
export function pondRippleAt(seed: number, nowMs: number, width: number, height: number): { x: number; y: number; rx: number; ry: number; alpha: number } {
  const anchor = AMBIENT_ANCHORS.pond
  const cycle = 2600 + hash(seed + 11) * 1800
  const t = ((nowMs + hash(seed + 13) * cycle) % cycle) / cycle
  return {
    x: width * anchor.x + (hash(seed + 15) - 0.5) * width * 0.05,
    y: height * anchor.y + (hash(seed + 17) - 0.5) * height * 0.04,
    rx: width * (0.006 + t * 0.03),
    ry: width * (0.002 + t * 0.012),
    alpha: (1 - t) * 0.2,
  }
}

/** 桃花瓣：由樹梢飄落、左右擺動、翻轉。 */
export function petalAt(seed: number, nowMs: number, width: number, height: number): { x: number; y: number; size: number; rot: number; alpha: number } {
  const anchor = seed % 3 === 0 ? AMBIENT_ANCHORS.pavilion : AMBIENT_ANCHORS.grove
  const cycle = 7000 + hash(seed + 19) * 5000
  const t = ((nowMs + hash(seed + 21) * cycle) % cycle) / cycle
  return {
    x: width * anchor.x + (hash(seed + 23) - 0.5) * width * 0.1 + Math.sin(nowMs / 1100 + seed) * 18 * t,
    y: height * anchor.y + t * height * 0.22,
    size: 2.6 + hash(seed + 25) * 2.2,
    rot: (nowMs / 900 + seed) % (Math.PI * 2),
    alpha: Math.sin(t * Math.PI) * 0.5,
  }
}

export type DayPhase = "morning" | "noon" | "evening" | "night"

/** 早晚色溫微調：按本機小時給一層極淡的整體濾色。 */
export function colorTempAt(hour: number): { phase: DayPhase; rgb: string; alpha: number } {
  const h = ((Math.floor(hour) % 24) + 24) % 24
  if (h >= 5 && h < 10) return { phase: "morning", rgb: "255, 214, 170", alpha: 0.1 }
  if (h >= 10 && h < 16) return { phase: "noon", rgb: "255, 252, 240", alpha: 0.03 }
  if (h >= 16 && h < 19) return { phase: "evening", rgb: "255, 158, 110", alpha: 0.12 }
  return { phase: "night", rgb: "108, 140, 196", alpha: 0.16 }
}

/** v3 藝術板在安全區內 contain 後的屏幕框（與 `v3CoverFrame` 同式，供疊層用）。 */
export function containFrame(safe: { x: number; y: number; w: number; h: number }): { x: number; y: number; w: number; h: number } {
  const k = Math.min(safe.w / CITY_ART.w, safe.h / CITY_ART.h)
  const w = CITY_ART.w * k
  const h = CITY_ART.h * k
  return { x: safe.x + (safe.w - w) / 2, y: safe.y + (safe.h - h) / 2, w, h }
}

export const CITY_SEASON_PARTICLE_COUNT: Readonly<Record<Season, number>> = {
  spring: 16,
  summer: 18,
  autumn: 16,
  winter: 24,
}

export interface SeasonParticle {
  kind: "petal" | "mote" | "maple" | "snow"
  x: number
  y: number
  size: number
  rot: number
  alpha: number
  rgb: string
}

/** WP-50：四季粒子（春桃花瓣／夏日微塵／秋金楓葉／冬細雪）確定性運算。 */
export function seasonParticleAt(
  season: Season,
  seed: number,
  nowMs: number,
  width: number,
  height: number,
): SeasonParticle {
  if (season === "spring") {
    const petal = petalAt(seed, nowMs, width, height)
    const tint = seed % 2 === 0 ? "238, 178, 194" : "250, 224, 232"
    return { kind: "petal", ...petal, alpha: Math.max(0.18, petal.alpha + 0.12), rgb: tint }
  }
  if (season === "summer") {
    const cycle = 5600 + hash(seed + 31) * 4400
    const t = ((nowMs + hash(seed + 33) * cycle) % cycle) / cycle
    const baseX = width * (0.1 + hash(seed + 35) * 0.8)
    const baseY = height * (0.16 + hash(seed + 37) * 0.68)
    return {
      kind: "mote",
      x: baseX + Math.sin(nowMs / 1300 + seed) * 14,
      y: baseY - t * height * 0.08 + Math.cos(nowMs / 1600 + seed) * 6,
      size: 1.8 + hash(seed + 39) * 2.2,
      rot: 0,
      alpha: Math.sin(t * Math.PI) * 0.45 + 0.1,
      rgb: "255, 226, 148",
    }
  }
  if (season === "autumn") {
    const cycle = 7500 + hash(seed + 41) * 5200
    const t = ((nowMs + hash(seed + 43) * cycle) % cycle) / cycle
    const startX = width * (0.08 + hash(seed + 45) * 0.84)
    const startY = height * (0.04 + hash(seed + 47) * 0.32)
    return {
      kind: "maple",
      x: startX + Math.sin(nowMs / 1000 + seed * 1.3) * 26 - t * 34,
      y: startY + t * height * 0.48,
      size: 3.2 + hash(seed + 49) * 2.4,
      rot: (nowMs / 850 + seed * 1.7) % (Math.PI * 2),
      alpha: Math.sin(t * Math.PI) * 0.62 + 0.14,
      rgb: seed % 2 === 0 ? "228, 152, 54" : "212, 114, 40",
    }
  }
  const cycle = 6200 + hash(seed + 51) * 4800
  const t = ((nowMs + hash(seed + 53) * cycle) % cycle) / cycle
  return {
    kind: "snow",
    x: width * (0.04 + hash(seed + 55) * 0.92) + Math.sin(nowMs / 1200 + seed) * 16,
    y: height * (-0.04 + t * 1.04),
    size: 1.6 + hash(seed + 57) * 2.0,
    rot: 0,
    alpha: Math.sin(t * Math.PI) * 0.68 + 0.16,
    rgb: "242, 248, 255",
  }
}

/** WP-50：四季微色溫濾鏡（極淡不遮底圖細節）。 */
export function seasonTintOf(season: Season): { rgb: string; alpha: number } {
  if (season === "spring") return { rgb: "255, 228, 234", alpha: 0.04 }
  if (season === "summer") return { rgb: "255, 220, 148", alpha: 0.06 }
  if (season === "autumn") return { rgb: "238, 184, 114", alpha: 0.08 }
  return { rgb: "162, 198, 236", alpha: 0.14 }
}

/** WP-50：冬季冷調薄霧（僅冬季渲染）。 */
export function winterMistAt(seed: number, nowMs: number, width: number, height: number): CloudShadow {
  const phase = hash(seed + 61) * 24000
  const speed = 14000 + hash(seed + 63) * 8000
  const t = ((nowMs + phase) % speed) / speed
  return {
    x: width * (0.1 + t * 0.8),
    y: height * (0.24 + hash(seed + 65) * 0.48),
    rx: width * (0.18 + hash(seed + 67) * 0.1),
    ry: height * (0.045 + hash(seed + 69) * 0.03),
    alpha: 0.07 + hash(seed + 71) * 0.04,
  }
}
