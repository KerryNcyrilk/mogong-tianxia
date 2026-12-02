/**
 * WP-42 ①：主城活城氛圍（雲影／工坊煙／池水波紋／桃花瓣／早晚色溫）純數學層。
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
