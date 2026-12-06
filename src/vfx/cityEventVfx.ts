import { vfxOn } from "../config/vfxFlags.ts"
import type { CityEventVfxCue } from "../config/cityEvents20.ts"
import { CITY_ART } from "./cityAtmosphere.ts"

/** WP-48B：5 款奇遇現場視覺演出標準時長（約 1.2 秒）。 */
export const CITY_EVENT_VFX_DURATION_MS = 1200

export interface CityEventPresentation {
  playVfx: boolean
  durationMs: number
  cue: CityEventVfxCue
}

/** 依 `vfxFlags.cityAtmosphereVfx` 決定是否播放現場演出；關閉時安全回退直接開卷軸。 */
export function resolveCityEventPresentation(
  cue: CityEventVfxCue,
  atmosphereOn: boolean = vfxOn("cityAtmosphereVfx"),
): CityEventPresentation {
  if (!atmosphereOn) {
    return { playVfx: false, durationMs: 0, cue }
  }
  return { playVfx: true, durationMs: CITY_EVENT_VFX_DURATION_MS, cue }
}

export const EVENT_VFX_ANCHORS = {
  gate_n: { x: 1005 / CITY_ART.w, y: 400 / CITY_ART.h },
  market: { x: 1310 / CITY_ART.w, y: 520 / CITY_ART.h },
  gov: { x: 1478 / CITY_ART.w, y: 880 / CITY_ART.h },
  farm: { x: 1450 / CITY_ART.w, y: 196 / CITY_ART.h },
  academy: { x: 330 / CITY_ART.w, y: 1120 / CITY_ART.h },
} as const

export interface EventVfxParticle {
  x: number
  y: number
  size: number
  alpha: number
  rgb: string
  kind: "ember" | "coin" | "snow" | "heat" | "mote"
}

export interface EventVfxRing {
  x: number
  y: number
  rx: number
  ry: number
  alpha: number
  rgb: string
}

export interface EventVfxBeam {
  x: number
  topY: number
  bottomY: number
  width: number
  alpha: number
  rgb: string
}

export interface CityEventVfxFrame {
  active: boolean
  cue: CityEventVfxCue
  progress: number
  anchor: { x: number; y: number }
  tintRgb: string
  tintAlpha: number
  particles: EventVfxParticle[]
  rings: EventVfxRing[]
  beam: EventVfxBeam | null
}

function hash(seed: number): number {
  const v = Math.sin(seed * 78.233 + 19.19) * 43758.5453
  return v - Math.floor(v)
}

function anchorOfCue(cue: CityEventVfxCue): { x: number; y: number } {
  switch (cue) {
    case "siege_beacon":
      return EVENT_VFX_ANCHORS.gate_n
    case "merchant_gold":
      return EVENT_VFX_ANCHORS.market
    case "weather_drought":
      return EVENT_VFX_ANCHORS.farm
    case "mohist_beam":
      return EVENT_VFX_ANCHORS.academy
    case "weather_snow":
      return EVENT_VFX_ANCHORS.gov
  }
}

/** 確定性計算單幀現場視覺演出粒子、光環與光束（純函式，便於單元測試與 Canvas 重繪）。 */
export function sampleCityEventVfxFrame(
  cue: CityEventVfxCue,
  elapsedMs: number,
  width: number,
  height: number,
  atmosphereOn: boolean = vfxOn("cityAtmosphereVfx"),
): CityEventVfxFrame {
  const rawAnchor = anchorOfCue(cue)
  const anchor = { x: rawAnchor.x * width, y: rawAnchor.y * height }
  if (!atmosphereOn || width <= 0 || height <= 0 || elapsedMs < 0 || elapsedMs > CITY_EVENT_VFX_DURATION_MS) {
    return {
      active: false,
      cue,
      progress: elapsedMs >= CITY_EVENT_VFX_DURATION_MS ? 1 : 0,
      anchor,
      tintRgb: "0, 0, 0",
      tintAlpha: 0,
      particles: [],
      rings: [],
      beam: null,
    }
  }

  const progress = Math.max(0, Math.min(1, elapsedMs / CITY_EVENT_VFX_DURATION_MS))
  const envelope = Math.sin(progress * Math.PI)
  const particles: EventVfxParticle[] = []
  const rings: EventVfxRing[] = []
  let beam: EventVfxBeam | null = null
  let tintRgb = "200, 169, 107"
  let tintAlpha = 0.08 * envelope

  if (cue === "siege_beacon") {
    tintRgb = "165, 52, 42"
    tintAlpha = 0.16 * envelope
    for (let i = 0; i < 3; i += 1) {
      const t = (progress + i * 0.28) % 1
      rings.push({
        x: anchor.x,
        y: anchor.y,
        rx: (26 + t * 140) * Math.max(0.6, width / 1100),
        ry: (14 + t * 72) * Math.max(0.6, height / 700),
        alpha: (1 - t) * 0.72,
        rgb: "220, 74, 48",
      })
    }
    for (let i = 0; i < 24; i += 1) {
      const spread = (hash(i + 1) - 0.5) * width * 0.18
      const rise = (0.3 + hash(i + 31) * 0.7) * height * 0.28 * progress
      particles.push({
        x: anchor.x + spread + Math.sin(progress * 9 + i) * 10,
        y: anchor.y - rise,
        size: 2.2 + hash(i + 61) * 2.8,
        alpha: envelope * (0.45 + hash(i + 91) * 0.45),
        rgb: i % 2 === 0 ? "255, 168, 76" : "220, 78, 52",
        kind: "ember",
      })
    }
  } else if (cue === "merchant_gold") {
    tintRgb = "201, 162, 39"
    tintAlpha = 0.12 * envelope
    for (let i = 0; i < 2; i += 1) {
      const t = (progress + i * 0.4) % 1
      rings.push({
        x: anchor.x,
        y: anchor.y,
        rx: (18 + t * 105) * Math.max(0.6, width / 1100),
        ry: (10 + t * 54) * Math.max(0.6, height / 700),
        alpha: (1 - t) * 0.65,
        rgb: "235, 198, 92",
      })
    }
    for (let i = 0; i < 26; i += 1) {
      const startX = anchor.x + (hash(i + 5) - 0.5) * width * 0.34
      const startY = anchor.y + (hash(i + 17) - 0.3) * height * 0.25
      const t = Math.min(1, progress * (0.9 + hash(i + 29) * 0.4))
      particles.push({
        x: startX + (anchor.x - startX) * t * 0.72,
        y: startY + (anchor.y - startY) * t * 0.72 - Math.sin(t * Math.PI) * 28,
        size: 2.5 + hash(i + 41) * 2.5,
        alpha: envelope * 0.85,
        rgb: i % 3 === 0 ? "255, 232, 148" : "212, 168, 54",
        kind: "coin",
      })
    }
  } else if (cue === "weather_snow") {
    tintRgb = "198, 222, 246"
    tintAlpha = 0.18 * envelope
    for (let i = 0; i < 36; i += 1) {
      const baseX = hash(i + 11) * width
      const baseY = hash(i + 23) * height * 0.6
      particles.push({
        x: (baseX + progress * width * 0.1 + Math.sin(progress * 6 + i) * 18) % width,
        y: (baseY + progress * height * 0.55) % height,
        size: 2 + hash(i + 53) * 3,
        alpha: envelope * (0.55 + hash(i + 71) * 0.35),
        rgb: "242, 248, 255",
        kind: "snow",
      })
    }
  } else if (cue === "weather_drought") {
    tintRgb = "224, 158, 74"
    tintAlpha = 0.16 * envelope
    for (let i = 0; i < 24; i += 1) {
      const baseX = hash(i + 13) * width
      const baseY = height * (0.22 + hash(i + 29) * 0.65)
      particles.push({
        x: (baseX + progress * width * 0.24) % width,
        y: baseY - progress * height * 0.12 + Math.sin(progress * 8 + i) * 8,
        size: 2.4 + hash(i + 47) * 3.2,
        alpha: envelope * (0.45 + hash(i + 83) * 0.35),
        rgb: i % 2 === 0 ? "244, 198, 108" : "220, 142, 68",
        kind: "heat",
      })
    }
  } else {
    // mohist_beam
    tintRgb = "116, 186, 172"
    tintAlpha = 0.14 * envelope
    beam = {
      x: anchor.x,
      topY: 0,
      bottomY: anchor.y,
      width: (36 + envelope * 28) * Math.max(0.7, width / 1100),
      alpha: 0.42 * envelope,
      rgb: "148, 218, 200",
    }
    for (let i = 0; i < 2; i += 1) {
      const t = (progress + i * 0.36) % 1
      rings.push({
        x: anchor.x,
        y: anchor.y,
        rx: (20 + t * 120) * Math.max(0.6, width / 1100),
        ry: (10 + t * 56) * Math.max(0.6, height / 700),
        alpha: (1 - t) * 0.72,
        rgb: "152, 224, 204",
      })
    }
    for (let i = 0; i < 22; i += 1) {
      const xOff = (hash(i + 3) - 0.5) * 80
      particles.push({
        x: anchor.x + xOff + Math.sin(progress * 8 + i) * 8,
        y: anchor.y - progress * anchor.y * (0.25 + hash(i + 19) * 0.65),
        size: 2 + hash(i + 37) * 2.5,
        alpha: envelope * 0.85,
        rgb: i % 2 === 0 ? "232, 220, 160" : "152, 224, 204",
        kind: "mote",
      })
    }
  }

  return {
    active: true,
    cue,
    progress,
    anchor,
    tintRgb,
    tintAlpha,
    particles,
    rings,
    beam,
  }
}

/** 將單幀奇遇演出繪製至 Canvas 2D；關閉開關或逾時時安全無害返回 `false`。 */
export function drawCityEventVfx(
  ctx: CanvasRenderingContext2D,
  cue: CityEventVfxCue,
  elapsedMs: number,
  width: number,
  height: number,
  atmosphereOn: boolean = vfxOn("cityAtmosphereVfx"),
): boolean {
  const frame = sampleCityEventVfxFrame(cue, elapsedMs, width, height, atmosphereOn)
  if (!frame.active) return false

  ctx.fillStyle = `rgba(${frame.tintRgb}, ${frame.tintAlpha})`
  ctx.fillRect(0, 0, width, height)

  if (frame.beam) {
    const grad = ctx.createLinearGradient(
      frame.beam.x - frame.beam.width / 2,
      frame.beam.topY,
      frame.beam.x + frame.beam.width / 2,
      frame.beam.topY,
    )
    grad.addColorStop(0, `rgba(${frame.beam.rgb}, 0)`)
    grad.addColorStop(0.5, `rgba(${frame.beam.rgb}, ${frame.beam.alpha})`)
    grad.addColorStop(1, `rgba(${frame.beam.rgb}, 0)`)
    ctx.fillStyle = grad
    ctx.fillRect(
      frame.beam.x - frame.beam.width / 2,
      frame.beam.topY,
      frame.beam.width,
      Math.max(0, frame.beam.bottomY - frame.beam.topY),
    )
  }

  for (const ring of frame.rings) {
    ctx.beginPath()
    ctx.ellipse(ring.x, ring.y, ring.rx, ring.ry, 0, 0, Math.PI * 2)
    ctx.strokeStyle = `rgba(${ring.rgb}, ${ring.alpha})`
    ctx.lineWidth = 2.5
    ctx.stroke()
  }

  for (const p of frame.particles) {
    ctx.beginPath()
    if (p.kind === "heat") {
      ctx.ellipse(p.x, p.y, p.size * 2.2, p.size * 0.65, 0, 0, Math.PI * 2)
    } else {
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
    }
    ctx.fillStyle = `rgba(${p.rgb}, ${p.alpha})`
    ctx.fill()
  }

  return true
}
