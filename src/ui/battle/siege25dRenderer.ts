/**
 * 北門告急 2.5D 等距輕量 RTS 60fps Canvas 繪製層。
 *
 * - 全屏底圖重校：完整呈現北門城牆、雙角樓箭塔、護城河、三座橋與南岸夯土大腹地，
 *   覆蓋北門石坪＋左／中／右三橋頭＋南岸腹地，且 `screenToIsoGrid` 與 `isoToScreen` 1:1 精確對應。
 * - 16/16 兵種全寫實動態方陣：12 款常規兵走 22 幀動態 Spritesheet（3–4 人微型方陣＋逐員倒下漸隱），
 *   4 款豆包攻城專圖（親衛／衝車／雲梯／秦將）補齊顛簸、前衝、撞門回彈、閃白、朝向翻轉與狀態特效。
 * - 60fps 效能優化：離屏縮放底圖快取（僅 resize 重繪）、預建火海／鼓舞光環離屏貼圖、
 *   名牌寬度快取、`isoToScreen` 抽出 `.sort()`、以及全套受 `vfxFlags.ts` 管控之實戰打擊 VFX。
 */

import {
  SIEGE_25D_COLS,
  SIEGE_25D_ROWS,
  SIEGE_25D_UNIT_META,
  type LabelAnchor,
  type Siege25dCorpse,
  type Siege25dState,
  type Siege25dUnit,
} from "../../config/siege25dTypes.ts"
import { vfxOn } from "../../config/vfxFlags.ts"
import { siege25dAliveCount, siege25dDeconflictLabels, siege25dSquadFigureCap } from "../../combat/siege25dEngine.ts"
import { getSiege25dAssetSpec, type LoadedSiege25dImages } from "../city/skins/siege25d/siege25dAssets.ts"
import {
  getSiege25dUnitSheet,
  getSiege25dUnitVisualSpec,
  sampleSiege25dAnimFrame,
  type CanvasSpriteFrame,
  type CanvasUnitSheet,
} from "./siege25dUnitSheets.ts"

export interface Siege25dBgRect {
  dx: number
  dy: number
  dw: number
  dh: number
}

export interface Siege25dViewport {
  w: number
  h: number
  dpr: number
  hw: number
  hh: number
  ox: number
  oy: number
  bgRect: Siege25dBgRect | null
}

/**
 * 2048×1152（16:9）北門實景底圖四角透視錨點（正規化 UV）：
 * - gx=0..1.25 覆蓋北門石坪（u≈0.36–0.56, v≈0.43–0.49）與三橋北口
 * - gx=1.25..3.85 覆蓋左木橋（u≈0.18–0.26, v≈0.54–0.735）、中石橋（u≈0.44–0.59, v≈0.46–0.635）、右木橋（u≈0.68–0.86, v≈0.43–0.54）
 * - gx=3.85..10.0 覆蓋南岸夯土大腹地（u≈0.04..0.96, v≤0.90，嚴格避開底欄與護城河水面）
 */
export const SIEGE_25D_BG_QUAD = {
  tl: { u: 0.13, v: 0.54 },
  tr: { u: 0.77, v: 0.41 },
  bl: { u: 0.12, v: 0.89 },
  br: { u: 0.97, v: 0.72 },
} as const

interface SortEntry {
  u: Siege25dUnit
  x: number
  y: number
  ix: number
  iy: number
}

export interface Siege25dRenderCache {
  bgCanvas: HTMLCanvasElement | null
  bgKey: string
  fireGlow: HTMLCanvasElement | null
  rallyGlow: HTMLCanvasElement | null
  tagWidths: Map<string, number>
  sortBuf: SortEntry[]
}

export function createSiege25dRenderCache(): Siege25dRenderCache {
  return {
    bgCanvas: null,
    bgKey: "",
    fireGlow: null,
    rallyGlow: null,
    tagWidths: new Map(),
    sortBuf: [],
  }
}

export function computeSiege25dViewport(
  w: number,
  h: number,
  dpr = 1,
  bgImg?: HTMLImageElement | null,
): Siege25dViewport {
  const safeW = Math.max(320, Math.round(w))
  const safeH = Math.max(260, Math.round(h))
  const scaleX = safeW / 17.8
  const scaleY = (safeH - 140) / 14.2
  const hh = Math.max(12, Math.min(scaleX * 0.5, scaleY))
  const hw = hh * 2
  const ox = safeW * 0.45
  const oy = Math.max(Math.min(156, safeH * 0.30), safeH - 14 * hh - 26)

  let bgRect: Siege25dBgRect | null = null
  if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
    const ir = bgImg.naturalWidth / bgImg.naturalHeight
    const vr = safeW / safeH
    let dw = safeW
    let dh = safeH
    let dx = 0
    let dy = 0
    if (ir > vr) {
      dw = safeH * ir
      dx = (safeW - dw) * 0.5
    } else {
      dh = safeW / ir
      dy = (safeH - dh) * 0.5
    }
    bgRect = { dx, dy, dw, dh }
  }
  return { w: safeW, h: safeH, dpr: Math.min(2, dpr), hw, hh, ox, oy, bgRect }
}

export function bilerpBgUv(gx: number, gy: number): { u: number; v: number } {
  const tx = gx / SIEGE_25D_COLS
  const ty = gy / SIEGE_25D_ROWS
  const uTop = SIEGE_25D_BG_QUAD.tl.u + (SIEGE_25D_BG_QUAD.tr.u - SIEGE_25D_BG_QUAD.tl.u) * ty
  const vTop = SIEGE_25D_BG_QUAD.tl.v + (SIEGE_25D_BG_QUAD.tr.v - SIEGE_25D_BG_QUAD.tl.v) * ty
  const uBot = SIEGE_25D_BG_QUAD.bl.u + (SIEGE_25D_BG_QUAD.br.u - SIEGE_25D_BG_QUAD.bl.u) * ty
  const vBot = SIEGE_25D_BG_QUAD.bl.v + (SIEGE_25D_BG_QUAD.br.v - SIEGE_25D_BG_QUAD.bl.v) * ty
  return {
    u: uTop + (uBot - uTop) * tx,
    v: vTop + (vBot - vTop) * tx,
  }
}

export function isoToScreen(vp: Siege25dViewport, gx: number, gy: number, elev = 0): { x: number; y: number } {
  if (vp.bgRect) {
    const { u, v } = bilerpBgUv(gx, gy)
    return {
      x: vp.bgRect.dx + u * vp.bgRect.dw,
      y: vp.bgRect.dy + v * vp.bgRect.dh - elev,
    }
  }
  return {
    x: vp.ox + (gx - gy) * vp.hw,
    y: vp.oy + (gx + gy) * vp.hh - elev,
  }
}

export function screenToIsoGrid(vp: Siege25dViewport, sx: number, sy: number): { gx: number; gy: number } {
  if (vp.bgRect) {
    const uTarget = (sx - vp.bgRect.dx) / vp.bgRect.dw
    const vTarget = (sy - vp.bgRect.dy) / vp.bgRect.dh
    let tx = 0.5
    let ty = 0.5
    for (let i = 0; i < 8; i += 1) {
      const { u, v } = bilerpBgUv(tx * SIEGE_25D_COLS, ty * SIEGE_25D_ROWS)
      const eu = uTarget - u
      const ev = vTarget - v
      const duTx =
        SIEGE_25D_BG_QUAD.bl.u -
        SIEGE_25D_BG_QUAD.tl.u +
        (SIEGE_25D_BG_QUAD.br.u - SIEGE_25D_BG_QUAD.tr.u - (SIEGE_25D_BG_QUAD.bl.u - SIEGE_25D_BG_QUAD.tl.u)) * ty
      const dvTx =
        SIEGE_25D_BG_QUAD.bl.v -
        SIEGE_25D_BG_QUAD.tl.v +
        (SIEGE_25D_BG_QUAD.br.v - SIEGE_25D_BG_QUAD.tr.v - (SIEGE_25D_BG_QUAD.bl.v - SIEGE_25D_BG_QUAD.tl.v)) * ty
      const duTy =
        SIEGE_25D_BG_QUAD.tr.u -
        SIEGE_25D_BG_QUAD.tl.u +
        (SIEGE_25D_BG_QUAD.br.u - SIEGE_25D_BG_QUAD.bl.u - (SIEGE_25D_BG_QUAD.tr.u - SIEGE_25D_BG_QUAD.tl.u)) * tx
      const dvTy =
        SIEGE_25D_BG_QUAD.tr.v -
        SIEGE_25D_BG_QUAD.tl.v +
        (SIEGE_25D_BG_QUAD.br.v - SIEGE_25D_BG_QUAD.bl.v - (SIEGE_25D_BG_QUAD.tr.v - SIEGE_25D_BG_QUAD.tl.v)) * tx
      const det = duTx * dvTy - duTy * dvTx
      if (Math.abs(det) < 1e-6) break
      tx += (eu * dvTy - ev * duTy) / det
      ty += (duTx * ev - dvTx * eu) / det
    }
    return { gx: tx * SIEGE_25D_COLS, gy: ty * SIEGE_25D_ROWS }
  }
  const dx = (sx - vp.ox) / vp.hw
  const dy = (sy - vp.oy) / vp.hh
  return { gx: (dx + dy) * 0.5, gy: (dy - dx) * 0.5 }
}

export function hitTestSiege25dUnit(
  vp: Siege25dViewport,
  state: Siege25dState,
  sx: number,
  sy: number,
  side?: "ally" | "enemy",
): Siege25dUnit | null {
  let best: Siege25dUnit | null = null
  let bestD = 38
  for (const u of state.units) {
    if (u.hp <= 0 || (side && u.side !== side)) continue
    const onBridge = !vp.bgRect && u.gx >= 0.9 && u.gx <= 2.05 && u.gy >= 1.9 && u.gy <= 4.05
    const p = isoToScreen(vp, u.gx, u.gy, onBridge ? 7 : 0)
    const d = Math.hypot(sx - p.x, sy - (p.y - 16))
    if (d < bestD) {
      bestD = d
      best = u
    }
  }
  return best
}

const PROPS = [
  { kind: "pine", gx: 2.3, gy: -0.55 },
  { kind: "pine", gx: 5.4, gy: -0.55 },
  { kind: "pine", gx: 8.3, gy: -0.5 },
  { kind: "rock", gx: 3.5, gy: 5.55 },
  { kind: "rock", gx: 6.4, gy: 5.55 },
  { kind: "stake", gx: 2.4, gy: 1.25 },
  { kind: "stake", gx: 2.4, gy: 4.15 },
  { kind: "camp", gx: 9.8, gy: 0.85 },
  { kind: "camp", gx: 9.8, gy: 4.35 },
] as const

const ALLY_BODY: Readonly<Record<string, string>> = {
  hero: "#D9A93B",
  shield: "#52704D",
  blade: "#4D6D7A",
  halberd: "#6F6243",
  bow: "#665239",
  cavalry: "#5B6E4A",
  scholar: "#4A6670",
  beast: "#8C6B2E",
  eBlade: "#8C2F26",
  eShield: "#5E2525",
  eBow: "#7B3A26",
  eHalberd: "#692820",
  eCav: "#7E241E",
  eLadder: "#754422",
  eRam: "#59211B",
  eBoss: "#4D1515",
}

const ALLY_TRIM: Readonly<Record<string, string>> = {
  hero: "#F8E3A0",
  shield: "#C8A96B",
  blade: "#DEC27F",
  halberd: "#F2D98A",
  bow: "#E4CA86",
  cavalry: "#F2D98A",
  scholar: "#CFE2D8",
  beast: "#FFE494",
  eBlade: "#D6A15C",
  eShield: "#B88C54",
  eBow: "#CFA06A",
  eHalberd: "#C99A5B",
  eCav: "#E2BE74",
  eLadder: "#D6B072",
  eRam: "#E0AE56",
  eBoss: "#F4C96B",
}

/** 3–4 人微型方陣錯落站位（相對於單位中心之像素係數與縮放）。 */
const FORMATION_4: readonly (readonly [number, number, number])[] = [
  [-0.36, -0.22, 0.88],
  [0.34, -0.17, 0.91],
  [-0.18, 0.08, 1.0],
  [0.36, 0.12, 0.96],
]
const FORMATION_3: readonly (readonly [number, number, number])[] = [
  [-0.32, -0.2, 0.9],
  [0.32, -0.12, 0.94],
  [0.0, 0.1, 1.0],
]
const FORMATION_1: readonly (readonly [number, number, number])[] = [[0, 0, 1.18]]

function formationOffsetsFor(cap: number): readonly (readonly [number, number, number])[] {
  if (cap >= 4) return FORMATION_4
  if (cap === 3) return FORMATION_3
  return FORMATION_1
}

function poly(ctx: CanvasRenderingContext2D, pts: readonly { x: number; y: number }[], fill?: string, stroke?: string, lw = 1) {
  if (pts.length < 3) return
  ctx.beginPath()
  ctx.moveTo(pts[0]!.x, pts[0]!.y)
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i]!.x, pts[i]!.y)
  ctx.closePath()
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill()
  }
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = lw
    ctx.stroke()
  }
}

function ensureGlowCaches(cache: Siege25dRenderCache): void {
  if (typeof document === "undefined") return
  if (!cache.fireGlow) {
    const c = document.createElement("canvas")
    c.width = 160
    c.height = 96
    const gctx = c.getContext("2d")
    if (gctx) {
      gctx.save()
      gctx.translate(80, 48)
      gctx.scale(1, 0.56)
      const grad = gctx.createRadialGradient(0, 0, 6, 0, 0, 76)
      grad.addColorStop(0, "rgba(255, 220, 102, 0.78)")
      grad.addColorStop(0.42, "rgba(255, 110, 32, 0.62)")
      grad.addColorStop(0.78, "rgba(184, 36, 12, 0.30)")
      grad.addColorStop(1, "rgba(64, 10, 0, 0)")
      gctx.fillStyle = grad
      gctx.beginPath()
      gctx.arc(0, 0, 76, 0, Math.PI * 2)
      gctx.fill()
      gctx.restore()
    }
    cache.fireGlow = c
  }
  if (!cache.rallyGlow) {
    const c = document.createElement("canvas")
    c.width = 128
    c.height = 64
    const gctx = c.getContext("2d")
    if (gctx) {
      gctx.save()
      gctx.translate(64, 32)
      gctx.scale(1, 0.48)
      const grad = gctx.createRadialGradient(0, 0, 18, 0, 0, 60)
      grad.addColorStop(0, "rgba(245, 210, 118, 0)")
      grad.addColorStop(0.72, "rgba(245, 210, 118, 0.28)")
      grad.addColorStop(0.92, "rgba(255, 240, 168, 0.55)")
      grad.addColorStop(1, "rgba(255, 240, 168, 0)")
      gctx.fillStyle = grad
      gctx.beginPath()
      gctx.arc(0, 0, 60, 0, Math.PI * 2)
      gctx.fill()
      gctx.restore()
    }
    cache.rallyGlow = c
  }
}

function ensureCachedBackground(
  cache: Siege25dRenderCache,
  vp: Siege25dViewport,
  bgImg: HTMLImageElement,
): HTMLCanvasElement | null {
  if (typeof document === "undefined" || !vp.bgRect) return null
  const key = `${vp.w}x${vp.h}@${vp.dpr}:${bgImg.naturalWidth}x${bgImg.naturalHeight}`
  if (cache.bgCanvas && cache.bgKey === key) return cache.bgCanvas
  const off = cache.bgCanvas ?? document.createElement("canvas")
  off.width = Math.max(1, Math.round(vp.w * vp.dpr))
  off.height = Math.max(1, Math.round(vp.h * vp.dpr))
  const octx = off.getContext("2d")
  if (!octx) return null
  octx.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0)
  octx.imageSmoothingEnabled = true
  octx.imageSmoothingQuality = "high"
  octx.drawImage(bgImg, vp.bgRect.dx, vp.bgRect.dy, vp.bgRect.dw, vp.bgRect.dh)
  // 頂／底極輕微壓暗，讓浮層 HUD 清晰可讀同時不影響主戰場亮度
  const vig = octx.createLinearGradient(0, 0, 0, vp.h)
  vig.addColorStop(0, "rgba(16, 10, 6, 0.30)")
  vig.addColorStop(0.14, "rgba(16, 10, 6, 0)")
  vig.addColorStop(0.84, "rgba(16, 10, 6, 0)")
  vig.addColorStop(1, "rgba(16, 10, 6, 0.42)")
  octx.fillStyle = vig
  octx.fillRect(0, 0, vp.w, vp.h)
  cache.bgCanvas = off
  cache.bgKey = key
  return off
}

function drawWallBlock(
  ctx: CanvasRenderingContext2D,
  vp: Siege25dViewport,
  gx0: number,
  gy0: number,
  gx1: number,
  gy1: number,
  h: number,
  topCol: string,
  faceCol: string,
  sideCol: string,
) {
  const t0 = isoToScreen(vp, gx0, gy0, h)
  const t1 = isoToScreen(vp, gx1, gy0, h)
  const t2 = isoToScreen(vp, gx1, gy1, h)
  const t3 = isoToScreen(vp, gx0, gy1, h)
  const b1 = isoToScreen(vp, gx1, gy0, 0)
  const b2 = isoToScreen(vp, gx1, gy1, 0)
  const b3 = isoToScreen(vp, gx0, gy1, 0)
  poly(ctx, [t1, t2, b2, b1], faceCol, "#1A120C", 1.2)
  poly(ctx, [t3, t2, b2, b3], sideCol, "#1A120C", 1.2)
  poly(ctx, [t0, t1, t2, t3], topCol, "#2A1F16", 1)
}

function drawWatchtower(ctx: CanvasRenderingContext2D, vp: Siege25dViewport, gx: number, gy: number, label: string, now: number) {
  const wh = Math.round(vp.hh * 2.8)
  drawWallBlock(ctx, vp, gx - 0.55, gy - 0.55, gx + 0.55, gy + 0.55, wh, "#7E6F58", "#5C4F3E", "#463B2D")
  drawWallBlock(ctx, vp, gx - 0.42, gy - 0.42, gx + 0.42, gy + 0.42, wh + Math.round(vp.hh * 1.05), "#4A3120", "#6B4328", "#4D2F1C")
  const roofH = wh + Math.round(vp.hh * 1.05)
  const peak = isoToScreen(vp, gx, gy, roofH + Math.round(vp.hh * 1.05))
  const e0 = isoToScreen(vp, gx - 0.72, gy - 0.72, roofH)
  const e1 = isoToScreen(vp, gx + 0.72, gy - 0.72, roofH)
  const e2 = isoToScreen(vp, gx + 0.72, gy + 0.72, roofH)
  const e3 = isoToScreen(vp, gx - 0.72, gy + 0.72, roofH)
  poly(ctx, [e0, e1, peak], "#363839", "#181512", 1.1)
  poly(ctx, [e1, e2, peak], "#292B2C", "#181512", 1.1)
  poly(ctx, [e2, e3, peak], "#1E2021", "#181512", 1.1)
  poly(ctx, [e3, e0, peak], "#2C2E2F", "#181512", 1.1)
  ctx.strokeStyle = "#C8A96B"
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(peak.x - 10, peak.y + 1)
  ctx.lineTo(peak.x + 10, peak.y - 1)
  ctx.stroke()
  const lp = isoToScreen(vp, gx + 0.55, gy + 0.25, wh + 14)
  const flicker = 0.8 + Math.sin(now * 0.01 + gx) * 0.2
  ctx.fillStyle = `rgba(245, 132, 48, ${0.35 * flicker})`
  ctx.beginPath()
  ctx.arc(lp.x, lp.y, 10, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = "#E04A2A"
  ctx.beginPath()
  ctx.arc(lp.x, lp.y, 3.8, 0, Math.PI * 2)
  ctx.fill()
  ctx.font = "bold 10px 'Noto Serif SC', sans-serif"
  ctx.textAlign = "center"
  ctx.fillStyle = "rgba(22, 14, 10, 0.8)"
  ctx.fillRect(peak.x - 22, peak.y - 17, 44, 14)
  ctx.strokeStyle = "rgba(200, 169, 107, 0.58)"
  ctx.lineWidth = 0.9
  ctx.strokeRect(peak.x - 22, peak.y - 17, 44, 14)
  ctx.fillStyle = "#F2D98A"
  ctx.fillText(label, peak.x, peak.y - 6)
}

function drawProceduralBackdropAndWall(
  ctx: CanvasRenderingContext2D,
  vp: Siege25dViewport,
  now: number,
  hoverGx: number,
  hoverGy: number,
  hasSel: boolean,
) {
  const g = ctx.createLinearGradient(0, 0, 0, vp.h)
  g.addColorStop(0, "#241914")
  g.addColorStop(0.28, "#3B281E")
  g.addColorStop(0.56, "#4E3724")
  g.addColorStop(1, "#211610")
  ctx.fillStyle = g
  ctx.fillRect(0, 0, vp.w, vp.h)

  ctx.fillStyle = "rgba(22, 16, 13, 0.72)"
  ctx.beginPath()
  ctx.moveTo(0, vp.h * 0.44)
  for (let x = 0; x <= vp.w; x += 48) {
    ctx.lineTo(x, vp.h * 0.25 - Math.sin(x * 0.008) * 24 - Math.cos(x * 0.021) * 12)
  }
  ctx.lineTo(vp.w, vp.h * 0.58)
  ctx.lineTo(0, vp.h * 0.58)
  ctx.closePath()
  ctx.fill()

  const cNE = isoToScreen(vp, SIEGE_25D_COLS, 0)
  const cSE = isoToScreen(vp, SIEGE_25D_COLS, SIEGE_25D_ROWS)
  const cSW = isoToScreen(vp, 0, SIEGE_25D_ROWS)
  poly(ctx, [cSW, cSE, { x: cSE.x, y: cSE.y + 22 }, { x: cSW.x, y: cSW.y + 22 }], "#2E2118", "#18100B", 1)
  poly(ctx, [cSE, cNE, { x: cNE.x, y: cNE.y + 22 }, { x: cSE.x, y: cSE.y + 22 }], "#241911", "#18100B", 1)

  for (let gx = 0; gx < SIEGE_25D_COLS; gx += 1) {
    for (let gy = 0; gy < SIEGE_25D_ROWS; gy += 1) {
      const p0 = isoToScreen(vp, gx, gy)
      const p1 = isoToScreen(vp, gx + 1, gy)
      const p2 = isoToScreen(vp, gx + 1, gy + 1)
      const p3 = isoToScreen(vp, gx, gy + 1)
      const road = gy >= 2 && gy <= 3 && gx >= 2
      const moat = gx === 1
      const bridge = moat && gy >= 2 && gy <= 3
      const plank = moat && (gy === 0 || gy === 5)
      let fill = (gx + gy) % 2 === 0 ? "#565C3B" : "#535839"
      if (gx === 0) fill = gy % 2 === 0 ? "#6F6453" : "#6A5F4E"
      else if (road) fill = (gx + gy) % 2 === 0 ? "#7A6245" : "#745D41"
      else if (gx >= 8) fill = (gx + gy) % 2 === 0 ? "#644F37" : "#604B34"
      else if (moat) fill = "#25484F"
      poly(ctx, [p0, p1, p2, p3], fill, road || moat ? "rgba(26,18,12,0.14)" : "rgba(26,18,12,0.08)", 0.8)

      if (moat && !bridge && plank) {
        poly(
          ctx,
          [isoToScreen(vp, 1.02, gy + 0.22, 4), isoToScreen(vp, 1.98, gy + 0.22, 4), isoToScreen(vp, 1.98, gy + 0.78, 4), isoToScreen(vp, 1.02, gy + 0.78, 4)],
          "#7B5634",
          "#2E1C0E",
          1.1,
        )
      }
      if (bridge) {
        const b0 = isoToScreen(vp, 0.96, gy, 7)
        const b1 = isoToScreen(vp, 2.04, gy, 7)
        const b2 = isoToScreen(vp, 2.04, gy + 1, 7)
        const b3 = isoToScreen(vp, 0.96, gy + 1, 7)
        poly(ctx, [b3, b2, { x: b2.x, y: b2.y + 8 }, { x: b3.x, y: b3.y + 8 }], "#5E5345", "#2E241C", 1)
        poly(ctx, [b0, b1, b2, b3], gy === 2 ? "#94856D" : "#8A7C65", "#403428", 1)
      }
      if (hasSel && gx === Math.floor(hoverGx) && gy === Math.floor(hoverGy)) {
        poly(ctx, [p0, p1, p2, p3], "rgba(242,217,138,0.16)", "rgba(242,217,138,0.68)", 1.6)
      }
    }
  }

  const wh = Math.round(vp.hh * 2.05)
  drawWatchtower(ctx, vp, -0.35, 0.22, "北角樓", now)
  drawWallBlock(ctx, vp, -0.75, 0, 0.12, SIEGE_25D_ROWS, wh, "#807058", "#615342", "#473D30")
  drawWatchtower(ctx, vp, -0.35, 5.45, "西角樓", now)
}

function drawSheetFrameAt(
  ctx: CanvasRenderingContext2D,
  sheet: CanvasUnitSheet,
  frame: CanvasSpriteFrame,
  cx: number,
  cy: number,
  targetH: number,
  flipX: boolean,
  alpha: number,
  hitFlash: number,
): void {
  const ratio = targetH / Math.max(1, frame.origH)
  const dw = (frame.sw / sheet.scale) * ratio
  const dh = (frame.sh / sheet.scale) * ratio
  const localX = (frame.trimX - frame.origW * frame.anchorX) * ratio
  const localY = (frame.trimY - frame.origH * frame.anchorY) * ratio

  ctx.save()
  ctx.translate(cx, cy)
  if (flipX) ctx.scale(-1, 1)
  if (alpha < 0.99) ctx.globalAlpha = Math.max(0, alpha)
  ctx.drawImage(sheet.source, frame.sx, frame.sy, frame.sw, frame.sh, localX, localY, dw, dh)
  if (hitFlash > 0) {
    ctx.globalCompositeOperation = "lighter"
    ctx.globalAlpha = Math.min(0.65, hitFlash * 3.5) * alpha
    ctx.drawImage(sheet.source, frame.sx, frame.sy, frame.sw, frame.sh, localX, localY, dw, dh)
  }
  ctx.restore()
}

function drawUnitStatusOverlays(
  ctx: CanvasRenderingContext2D,
  u: Siege25dUnit,
  pt: { x: number; y: number },
  headLift: number,
  now: number,
  rallyOn: boolean,
  motionVfx: boolean,
  projVfx: boolean,
  cache: Siege25dRenderCache,
): void {
  // 鼓舞金環
  if (rallyOn && u.side === "ally") {
    if (cache.rallyGlow) {
      const pulse = 1 + Math.sin(now * 0.008 + u.phase) * 0.08
      const rw = 64 * pulse
      const rh = 30 * pulse
      ctx.drawImage(cache.rallyGlow, pt.x - rw * 0.5, pt.y - rh * 0.45, rw, rh)
    } else {
      ctx.strokeStyle = "rgba(255, 232, 130, 0.72)"
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.ellipse(pt.x, pt.y + 1, 30, 12, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
  }

  // 灼燒跳火（burnSec > 0）
  if (u.burnSec > 0 && projVfx) {
    for (let i = 0; i < 4; i += 1) {
      const t = (now * 0.007 + i * 0.9 + u.phase) % 1
      const fx = pt.x + Math.sin(i * 2.4 + now * 0.012) * 14
      const fy = pt.y - 6 - t * 28
      const rad = (1 - t) * 5.2 + 1.4
      ctx.fillStyle = t < 0.4 ? "rgba(255, 224, 102, 0.9)" : "rgba(242, 102, 34, 0.76)"
      ctx.beginPath()
      ctx.arc(fx, fy, rad, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // 暈眩星環（stunSec > 0）
  if (u.stunSec > 0 && motionVfx) {
    const sy = pt.y - headLift - 4
    ctx.strokeStyle = "rgba(255, 224, 102, 0.72)"
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.ellipse(pt.x, sy, 16, 5.5, 0, 0, Math.PI * 2)
    ctx.stroke()
    for (let i = 0; i < 3; i += 1) {
      const ang = now * 0.008 + (i * Math.PI * 2) / 3
      const sx = pt.x + Math.cos(ang) * 16
      const ey = sy + Math.sin(ang) * 5.5
      ctx.fillStyle = "#FFF1A8"
      ctx.beginPath()
      ctx.arc(sx, ey, 2.8, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

function drawCorpse(
  ctx: CanvasRenderingContext2D,
  vp: Siege25dViewport,
  c: Siege25dCorpse,
  images: LoadedSiege25dImages,
): void {
  const onBridge = !vp.bgRect && c.gx >= 0.9 && c.gx <= 2.05 && c.gy >= 1.9 && c.gy <= 4.05
  const pt = isoToScreen(vp, c.gx, c.gy, onBridge ? 7 : 0)
  const alpha = Math.min(1, c.ttl / 0.65)
  const elapsed = c.maxTtl - c.ttl
  const depthScale = vp.bgRect ? 0.8 + Math.max(0, Math.min(1, c.gx / SIEGE_25D_COLS)) * 0.34 : 1
  const vis = getSiege25dUnitVisualSpec(c.kind)

  if (vis.mode === "sheet") {
    const sheet = getSiege25dUnitSheet(c.kind)
    if (sheet) {
      const frame = sampleSiege25dAnimFrame(sheet, "die", elapsed)
      if (frame) {
        const figH = Math.max(38, vp.h * 0.082 * depthScale)
        const flipX = vis.naturalFaceLeft ? !c.faceLeft : c.faceLeft
        drawSheetFrameAt(ctx, sheet, frame, pt.x, pt.y, figH, flipX, alpha * 0.85, 0)
        return
      }
    }
  }

  if (vis.mode === "doubao" && vis.spriteKey) {
    const img = images.sprites[vis.spriteKey]
    if (img && img.complete && img.naturalWidth > 0) {
      const spec = getSiege25dAssetSpec(vis.spriteKey)
      const drawW = Math.max(46, vp.w * spec.drawWidthRatio * depthScale)
      const drawH = drawW * (img.naturalHeight / img.naturalWidth)
      const tilt = Math.min(1, elapsed * 3) * (c.faceLeft ? 0.52 : -0.52)
      ctx.save()
      ctx.translate(pt.x, pt.y)
      ctx.globalAlpha = alpha * 0.78
      ctx.rotate(tilt)
      const flipX = vis.naturalFaceLeft ? !c.faceLeft : c.faceLeft
      if (flipX) ctx.scale(-1, 1)
      ctx.drawImage(img, -drawW * spec.anchorX, -drawH * spec.anchorY, drawW, drawH)
      ctx.restore()
      return
    }
  }

  // 降級陰影淡出
  ctx.save()
  ctx.globalAlpha = alpha * 0.45
  ctx.fillStyle = c.side === "enemy" ? "#6E231D" : "#6B5A32"
  ctx.beginPath()
  ctx.ellipse(pt.x, pt.y, 16, 6, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawUnitBody(
  ctx: CanvasRenderingContext2D,
  vp: Siege25dViewport,
  u: Siege25dUnit,
  pt: { x: number; y: number },
  now: number,
  images: LoadedSiege25dImages,
  rallyOn: boolean,
  motionVfx: boolean,
): number {
  const m = SIEGE_25D_UNIT_META[u.kind]
  const vis = getSiege25dUnitVisualSpec(u.kind)
  const depthScale = vp.bgRect ? 0.8 + Math.max(0, Math.min(1, u.gx / SIEGE_25D_COLS)) * 0.34 : 1
  const flipX = vis.naturalFaceLeft ? !u.faceLeft : u.faceLeft

  // 1) 4 款豆包 2.5D 攻城專圖（親衛／衝車／雲梯／秦將）＋動態演出補齊
  if (vis.mode === "doubao" && vis.spriteKey) {
    const spriteImg = images.sprites[vis.spriteKey]
    if (spriteImg && spriteImg.complete && spriteImg.naturalWidth > 0) {
      const spec = getSiege25dAssetSpec(vis.spriteKey)
      const drawW = Math.max(50, vp.w * spec.drawWidthRatio * depthScale)
      const drawH = drawW * (spriteImg.naturalHeight / spriteImg.naturalWidth)
      const dirSign = u.faceLeft ? -1 : 1
      let bobY = 0
      let lungeX = u.recoilX
      if (motionVfx) {
        if (u.anim === "move") {
          bobY = -Math.abs(Math.sin(now * 0.011 + u.phase)) * (m.isRam ? 2.2 : 4.2)
        } else if (u.anim === "idle") {
          bobY = Math.sin(now * 0.004 + u.phase) * 1.1
        }
        if (u.attackAnimSec > 0) {
          const atkPhase = Math.sin(Math.min(1, u.attackAnimSec / 0.45) * Math.PI)
          const ramShift = m.isRam ? atkPhase * 12 : atkPhase * 8.5
          lungeX += dirSign * ramShift
        }
      }

      ctx.fillStyle = "rgba(0,0,0,0.44)"
      ctx.beginPath()
      ctx.ellipse(pt.x + lungeX * 0.5, pt.y + 3, drawW * 0.36, drawW * 0.14, 0, 0, Math.PI * 2)
      ctx.fill()

      ctx.save()
      ctx.translate(pt.x + lungeX, pt.y + bobY)
      if (flipX) ctx.scale(-1, 1)
      ctx.drawImage(spriteImg, -drawW * spec.anchorX, -drawH * spec.anchorY, drawW, drawH)
      if (u.hitFlash > 0) {
        ctx.globalCompositeOperation = "lighter"
        ctx.globalAlpha = Math.min(0.7, u.hitFlash * 4)
        ctx.drawImage(spriteImg, -drawW * spec.anchorX, -drawH * spec.anchorY, drawW, drawH)
      }
      ctx.restore()
      return Math.round(drawH * spec.anchorY) + 6
    }
  }

  // 2) 12 款常規兵種：既有 22 幀動態 Spritesheet 微型方陣（3–4 名小兵錯落站位＋逐員倒下）
  if (vis.mode === "sheet") {
    const sheet = getSiege25dUnitSheet(u.kind)
    if (sheet) {
      const figCap = siege25dSquadFigureCap(u.kind)
      const offsets = formationOffsetsFor(figCap)
      const baseH = Math.max(40, vp.h * (u.kind === "beast" ? 0.105 : 0.084) * depthScale)
      const spreadX = baseH * 0.62
      const spreadY = baseH * 0.34
      const dirSign = u.faceLeft ? -1 : 1
      const atkNudge = motionVfx && u.attackAnimSec > 0 ? Math.sin(Math.min(1, u.attackAnimSec / 0.45) * Math.PI) * 5.5 * dirSign : 0

      for (let i = 0; i < offsets.length; i += 1) {
        const [ox, oy, sc] = offsets[i]!
        const isAliveSlot = i < u.visibleSoldiers
        const dieTtl = u.memberDieTtl[i] ?? 0
        if (!isAliveSlot && dieTtl <= 0) continue

        const fx = pt.x + ox * spreadX + u.recoilX + (isAliveSlot ? atkNudge : 0)
        const fy = pt.y + oy * spreadY
        const solH = baseH * sc

        if (!isAliveSlot && dieTtl > 0) {
          const dieElapsed = 1.15 - dieTtl
          const dieFrame = sampleSiege25dAnimFrame(sheet, "die", dieElapsed)
          if (dieFrame) {
            const fade = Math.min(1, dieTtl / 0.45)
            drawSheetFrameAt(ctx, sheet, dieFrame, fx, fy, solH, flipX, fade * 0.85, 0)
          }
          continue
        }

        // 小兵柔影
        ctx.fillStyle = "rgba(0,0,0,0.40)"
        ctx.beginPath()
        ctx.ellipse(fx, fy + 2, solH * 0.22, solH * 0.085, 0, 0, Math.PI * 2)
        ctx.fill()

        const stagger = u.anim === "idle" || u.anim === "move" ? i * 0.11 : i * 0.03
        const frame = sampleSiege25dAnimFrame(sheet, u.anim, u.animTime + stagger)
        if (frame) {
          drawSheetFrameAt(ctx, sheet, frame, fx, fy, solH, flipX, 1, u.hitFlash)
        }
      }
      return Math.round(baseH * 0.94) + 8
    }
  }

  // 3) 網路載入中或無頭降級之水墨士兵剪影（圖集就緒後自動無縫接管）
  if (m.isRam) {
    const bob = u.atkTimer > 1.2 ? Math.sin(now * 0.04) * 2.5 : 0
    const x = pt.x + bob
    const y = pt.y
    ctx.fillStyle = "rgba(0,0,0,0.45)"
    ctx.beginPath()
    ctx.ellipse(x, y + 4, 26, 11, 0, 0, Math.PI * 2)
    ctx.fill()
    poly(ctx, [{ x: x - 19, y: y + 1 }, { x: x + 19, y: y - 5 }, { x: x + 15, y: y - 19 }, { x: x - 17, y: y - 13 }], "#4B2B18", "#1E1008", 1.1)
    poly(ctx, [{ x: x - 21, y: y - 13 }, { x: x + 2, y: y - 27 }, { x: x + 21, y: y - 19 }, { x: x - 15, y: y - 12 }], "#693D22", "#C8A96B", 1.2)
    return 50
  }

  const cnt = siege25dAliveCount(u)
  const figN = Math.min(4, Math.max(1, Math.ceil(cnt / 5)))
  const sway = Math.sin(now * 0.007 + u.phase) * 1.4
  const bodyFill = u.hitFlash > 0 ? "#FFF1D0" : ALLY_BODY[u.kind] ?? "#5A4832"
  const trim = ALLY_TRIM[u.kind] ?? "#C8A96B"
  const figScale = vp.bgRect ? 1.15 : 1
  for (let i = 0; i < figN; i += 1) {
    const col = (i % 2) - 0.5
    const row = Math.floor(i / 2) - 0.35
    const fx = pt.x + col * 14 * figScale + row * 3.5
    const fy = pt.y + row * 7 * figScale + sway * (i % 2 ? 0.5 : -0.5)
    ctx.fillStyle = "rgba(0,0,0,0.42)"
    ctx.beginPath()
    ctx.ellipse(fx, fy + 2, 6 * figScale, 2.7 * figScale, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = bodyFill
    ctx.beginPath()
    ctx.moveTo(fx - 3.6 * figScale, fy - 12 * figScale)
    ctx.lineTo(fx + 3.6 * figScale, fy - 12 * figScale)
    ctx.lineTo(fx + 4.4 * figScale, fy)
    ctx.lineTo(fx - 4.4 * figScale, fy)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = trim
    ctx.beginPath()
    ctx.arc(fx, fy - 15 * figScale, 3.1 * figScale, 0, Math.PI * 2)
    ctx.fill()
  }
  const flagWave = Math.sin(now * 0.008 + u.phase) * 3.0
  ctx.strokeStyle = "#2A1B12"
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.moveTo(pt.x - 10, pt.y - 16)
  ctx.lineTo(pt.x - 10, pt.y - 38)
  ctx.stroke()
  ctx.fillStyle = u.side === "ally" ? (u.kind === "hero" || rallyOn ? "#C9982E" : "#3E6B47") : "#9E2A22"
  ctx.beginPath()
  ctx.moveTo(pt.x - 10, pt.y - 38)
  ctx.lineTo(pt.x + 7, pt.y - 34 + flagWave * 0.4)
  ctx.lineTo(pt.x - 10, pt.y - 26)
  ctx.closePath()
  ctx.fill()
  return 46
}

export function renderSiege25dFrame(
  ctx: CanvasRenderingContext2D,
  vp: Siege25dViewport,
  state: Siege25dState,
  now: number,
  hoverGx: number,
  hoverGy: number,
  hoverEnemyId: number | null,
  images: LoadedSiege25dImages,
  interpAlpha = 1,
  cache?: Siege25dRenderCache,
) {
  const renderCache = cache ?? createSiege25dRenderCache()
  ensureGlowCaches(renderCache)

  const motionVfx = vfxOn("battleMotionVfx")
  const projVfx = vfxOn("battleProjectileVfx")
  const cinemaVfx = vfxOn("battleCinemaVfx")
  const juiceVfx = vfxOn("uiJuiceVfx")
  const alpha = Math.max(0, Math.min(1, interpAlpha))

  ctx.save()
  ctx.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0)
  if (cinemaVfx && state.shakeSec > 0) {
    const amp = state.shakeSec * 12
    ctx.translate((Math.sin(now * 0.09) * amp) / 2, (Math.cos(now * 0.13) * amp) / 2)
  }

  const hasBg = Boolean(vp.bgRect && images.bg)
  if (hasBg && images.bg && vp.bgRect) {
    const cachedBg = ensureCachedBackground(renderCache, vp, images.bg)
    if (cachedBg) {
      ctx.drawImage(cachedBg, 0, 0, vp.w, vp.h)
    } else {
      ctx.drawImage(images.bg, vp.bgRect.dx, vp.bgRect.dy, vp.bgRect.dw, vp.bgRect.dh)
    }
    if (projVfx) {
      ctx.fillStyle = "rgba(255, 198, 108, 0.40)"
      for (let i = 0; i < 14; i += 1) {
        const ex = (i * 119 + now * 0.018) % vp.w
        const ey = ((i * 83 - now * 0.014) % vp.h + vp.h) % vp.h
        ctx.fillRect(ex, ey, 2, 2)
      }
    }
    if (state.selectedId && hoverGx >= 0.5 && hoverGx < SIEGE_25D_COLS - 0.3 && hoverGy >= 0.15 && hoverGy < SIEGE_25D_ROWS - 0.15) {
      const gx = Math.floor(hoverGx)
      const gy = Math.floor(hoverGy)
      poly(
        ctx,
        [isoToScreen(vp, gx, gy), isoToScreen(vp, gx + 1, gy), isoToScreen(vp, gx + 1, gy + 1), isoToScreen(vp, gx, gy + 1)],
        "rgba(242,217,138,0.14)",
        "rgba(242,217,138,0.68)",
        1.5,
      )
    }
  } else {
    drawProceduralBackdropAndWall(ctx, vp, now, hoverGx, hoverGy, Boolean(state.selectedId))
    for (const p of PROPS) {
      const pt = isoToScreen(vp, p.gx, p.gy)
      if (p.kind === "pine") {
        ctx.fillStyle = "#3D2B1D"
        ctx.fillRect(pt.x - 2, pt.y - 20, 4, 20)
        ctx.fillStyle = "#2E3F2C"
        ctx.beginPath()
        ctx.moveTo(pt.x, pt.y - 34)
        ctx.lineTo(pt.x - 12, pt.y - 16)
        ctx.lineTo(pt.x + 12, pt.y - 16)
        ctx.closePath()
        ctx.fill()
      }
    }
  }

  // 指示環、命令弧線與火油火海
  for (const pg of state.pings) {
    const p = isoToScreen(vp, pg.gx, pg.gy, 1)
    ctx.save()
    ctx.globalAlpha = Math.max(0, pg.ttl / pg.maxTtl)
    ctx.strokeStyle = pg.tint === "danger" ? "#EF5B42" : pg.tint === "safe" ? "#9EC26E" : "#F2D98A"
    ctx.lineWidth = pg.maxR > 3 ? 3.2 : 2.2
    ctx.beginPath()
    ctx.ellipse(p.x, p.y, pg.r * vp.hw * 0.65, pg.r * vp.hh * 0.65, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  const sel = state.units.find((u) => u.id === state.selectedId && u.hp > 0)
  if (sel) {
    let tgtPt: { x: number; y: number } | null = null
    let col = "#F2D98A"
    if (sel.targetId) {
      const tg = state.units.find((e) => e.id === sel.targetId && e.hp > 0)
      if (tg) {
        tgtPt = isoToScreen(vp, tg.gx, tg.gy, 2)
        col = "#EF5B42"
      }
    } else if (sel.order === "move" || sel.order === "recall") {
      tgtPt = isoToScreen(vp, sel.tx, sel.ty, 2)
    }
    if (tgtPt) {
      const sPt = isoToScreen(vp, sel.prevGx + (sel.gx - sel.prevGx) * alpha, sel.prevGy + (sel.gy - sel.prevGy) * alpha, 2)
      ctx.save()
      ctx.strokeStyle = col
      ctx.lineWidth = 2
      ctx.setLineDash([6, 4])
      ctx.beginPath()
      ctx.moveTo(sPt.x, sPt.y)
      ctx.lineTo(tgtPt.x, tgtPt.y)
      ctx.stroke()
      ctx.restore()
    }
  }

  for (const f of state.fireZones) {
    const p = isoToScreen(vp, f.gx, f.gy, 1)
    const fade = Math.min(1, f.ttl / 1.2)
    const rx = f.r * vp.hw * 0.62
    const ry = f.r * vp.hh * 0.62
    ctx.save()
    ctx.globalAlpha = fade
    if (renderCache.fireGlow) {
      ctx.drawImage(renderCache.fireGlow, p.x - rx, p.y - ry, rx * 2, ry * 2)
    } else {
      ctx.fillStyle = "rgba(235, 92, 28, 0.45)"
      ctx.beginPath()
      ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    if (projVfx) {
      ctx.strokeStyle = "rgba(255, 165, 58, 0.72)"
      ctx.lineWidth = 1.6
      ctx.setLineDash([8, 5])
      ctx.beginPath()
      ctx.ellipse(p.x, p.y, rx * 0.72, ry * 0.7, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([])
      // 跳動火苗粒子
      for (let i = 0; i < 6; i += 1) {
        const phase = (now * 0.005 + i * 0.37) % 1
        const fx = p.x + Math.cos(i * 1.9 + f.gx) * rx * 0.52
        const fy = p.y + Math.sin(i * 2.3) * ry * 0.42 - phase * 26
        ctx.fillStyle = phase < 0.45 ? "#FFE07A" : "#FF7C2B"
        ctx.beginPath()
        ctx.arc(fx, fy, (1 - phase) * 4.5 + 1.2, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.restore()
  }

  // 死亡漸隱屍體層（繪於活體之下）
  for (let i = 0; i < state.corpses.length; i += 1) {
    drawCorpse(ctx, vp, state.corpses[i]!, images)
  }

  // 預先計算螢幕座標並抽離 .sort()，確保零重複投影與嚴格景深排序
  const buf = renderCache.sortBuf
  buf.length = 0
  for (let i = 0; i < state.units.length; i += 1) {
    const u = state.units[i]!
    const ix = u.prevGx + (u.gx - u.prevGx) * alpha
    const iy = u.prevGy + (u.gy - u.prevGy) * alpha
    const onBridge = !vp.bgRect && ix >= 0.9 && ix <= 2.05 && iy >= 1.9 && iy <= 4.05
    const pt = isoToScreen(vp, ix, iy, onBridge ? 7 : 0)
    buf.push({ u, x: pt.x, y: pt.y, ix, iy })
  }
  buf.sort((a, b) => a.y - b.y)

  const labelAnchors: LabelAnchor[] = []
  const unitMetaMap = new Map<number, { u: Siege25dUnit; tag: string; pct: number; bw: number }>()
  ctx.font = "bold 10px 'Noto Sans SC', sans-serif"

  for (let i = 0; i < buf.length; i += 1) {
    const item = buf[i]!
    const u = item.u
    const pt = { x: item.x, y: item.y }
    const m = SIEGE_25D_UNIT_META[u.kind]
    const depthScale = vp.bgRect ? 0.8 + Math.max(0, Math.min(1, item.ix / SIEGE_25D_COLS)) * 0.34 : 1
    const ringRx = (m.isRam ? 36 : 26) * depthScale
    const ringRy = (m.isRam ? 14 : 10.5) * depthScale

    // 敵我一眼辨識底環：我軍暖鎏金底環（選中雙金環脈動）vs 秦軍秦紅底環
    if (u.side === "ally") {
      ctx.fillStyle = "rgba(242, 206, 108, 0.18)"
      ctx.strokeStyle = "rgba(242, 206, 108, 0.86)"
      ctx.lineWidth = 1.8
      ctx.beginPath()
      ctx.ellipse(pt.x, pt.y + 1, ringRx, ringRy, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()

      if (u.id === state.selectedId) {
        const pulse = 1.16 + Math.sin(now * 0.009) * 0.08
        ctx.strokeStyle = "#FFE88A"
        ctx.lineWidth = 2.4
        ctx.beginPath()
        ctx.ellipse(pt.x, pt.y + 1, ringRx * pulse, ringRy * pulse, 0, 0, Math.PI * 2)
        ctx.stroke()
      }
    } else {
      ctx.fillStyle = "rgba(235, 76, 56, 0.22)"
      ctx.strokeStyle = "rgba(235, 76, 56, 0.90)"
      ctx.lineWidth = 1.9
      ctx.beginPath()
      ctx.ellipse(pt.x, pt.y + 1, ringRx, ringRy, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()

      if (sel?.targetId === u.id || hoverEnemyId === u.id) {
        ctx.save()
        ctx.strokeStyle = "#FF7A62"
        ctx.lineWidth = 2.4
        ctx.setLineDash([5, 3])
        ctx.beginPath()
        ctx.ellipse(pt.x, pt.y + 1, ringRx * 1.18, ringRy * 1.18, 0, 0, Math.PI * 2)
        ctx.stroke()
        ctx.restore()
      }
    }

    const headLift = drawUnitBody(ctx, vp, u, pt, now, images, state.rallySec > 0, motionVfx)
    drawUnitStatusOverlays(ctx, u, pt, headLift, now, state.rallySec > 0, motionVfx, projVfx, renderCache)

    const pct = Math.max(0, Math.min(1, u.hp / Math.max(1, u.maxHp)))
    const bw = m.isRam ? 50 : 40
    const tag = m.isRam ? `衝車 ${Math.round(pct * 100)}%` : `${m.short} ${siege25dAliveCount(u)}`
    let tw = renderCache.tagWidths.get(tag)
    if (tw === undefined) {
      tw = Math.max(bw + 4, Math.ceil(ctx.measureText(tag).width) + 10)
      if (renderCache.tagWidths.size > 400) renderCache.tagWidths.clear()
      renderCache.tagWidths.set(tag, tw)
    }
    labelAnchors.push({ id: u.id, x: pt.x, y: pt.y - headLift - 4, w: tw, h: 15 })
    unitMetaMap.set(u.id, { u, tag, pct, bw })
  }

  // 揮砍刀光弧線（受 battleProjectileVfx 管控）
  if (projVfx && state.slashes.length > 0) {
    for (let i = 0; i < state.slashes.length; i += 1) {
      const sl = state.slashes[i]!
      const k = 1 - sl.ttl / sl.maxTtl
      const a = isoToScreen(vp, sl.gx, sl.gy, 22)
      const b = isoToScreen(vp, sl.targetGx, sl.targetGy, 22)
      const mx = (a.x + b.x) * 0.5
      const my = (a.y + b.y) * 0.5
      const ang = Math.atan2(b.y - a.y, b.x - a.x)
      const rad = sl.heavy ? 28 : 21
      ctx.save()
      ctx.globalAlpha = Math.max(0, 1 - k) * 0.92
      ctx.strokeStyle = sl.side === "ally" ? "#FFF2BE" : "#FFC2B4"
      ctx.lineWidth = sl.heavy ? 4.2 : 3.0
      ctx.lineCap = "round"
      ctx.beginPath()
      ctx.arc(mx, my, rad, ang - 1.15 + k * 0.3, ang + 0.85 + k * 0.3)
      ctx.stroke()
      ctx.strokeStyle = sl.side === "ally" ? "#F0A838" : "#EB4C38"
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.arc(mx, my, rad * 0.84, ang - 0.95 + k * 0.25, ang + 0.65 + k * 0.25)
      ctx.stroke()
      ctx.restore()
    }
  }

  // 動態避讓短名牌（消除近戰重疊）
  const placedLabels = siege25dDeconflictLabels(labelAnchors)
  ctx.font = "bold 10px 'Noto Sans SC', sans-serif"
  ctx.textAlign = "center"
  for (let i = 0; i < placedLabels.length; i += 1) {
    const l = placedLabels[i]!
    const info = unitMetaMap.get(l.id)
    if (!info) continue
    const clampedY = Math.max(58, l.y)
    ctx.fillStyle = "rgba(16, 11, 7, 0.88)"
    ctx.fillRect(l.x - l.w * 0.5, clampedY - 10, l.w, 13)
    ctx.strokeStyle = info.u.side === "ally" ? "rgba(218, 182, 108, 0.68)" : "rgba(224, 88, 66, 0.72)"
    ctx.lineWidth = 0.9
    ctx.strokeRect(l.x - l.w * 0.5, clampedY - 10, l.w, 13)
    ctx.fillStyle = info.u.side === "ally" ? "#F8E8B8" : "#FFCABD"
    ctx.fillText(info.tag, l.x, clampedY)
    ctx.fillStyle = "rgba(14, 10, 6, 0.88)"
    ctx.fillRect(l.x - info.bw * 0.5, clampedY + 4, info.bw, 4)
    ctx.fillStyle = info.u.side === "ally" ? "#8AC258" : "#E04F3D"
    ctx.fillRect(l.x - info.bw * 0.5, clampedY + 4, info.bw * info.pct, 4)
  }

  // 滾木礌石（旋轉木紋與鐵刺）
  for (const r of state.rollers) {
    const p = isoToScreen(vp, r.gx, r.gy, 10)
    const spin = r.gx * 5.2
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.rotate(-0.42)
    ctx.fillStyle = "rgba(0,0,0,0.38)"
    ctx.beginPath()
    ctx.ellipse(0, 7, 18, 6, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = "#5C3A1E"
    ctx.strokeStyle = "#C8A96B"
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.ellipse(0, 0, 17, 9, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    if (motionVfx) {
      ctx.strokeStyle = "#2E1A0C"
      ctx.lineWidth = 1.4
      const stripe = Math.sin(spin) * 5
      ctx.beginPath()
      ctx.moveTo(-12, stripe)
      ctx.lineTo(12, stripe)
      ctx.stroke()
    }
    ctx.restore()
  }

  // 箭雨拋物線與火油罐
  for (const pr of state.projectiles) {
    const k = pr.t / Math.max(0.01, pr.dur)
    const p = isoToScreen(vp, pr.fx + (pr.tx - pr.fx) * k, pr.fy + (pr.ty - pr.fy) * k, Math.sin(k * Math.PI) * pr.arc + 16)
    if (pr.kind === "oilJar") {
      if (projVfx) {
        const tk = Math.max(0, k - 0.14)
        const tp = isoToScreen(vp, pr.fx + (pr.tx - pr.fx) * tk, pr.fy + (pr.ty - pr.fy) * tk, Math.sin(tk * Math.PI) * pr.arc + 16)
        ctx.strokeStyle = "rgba(255, 146, 52, 0.72)"
        ctx.lineWidth = 4
        ctx.beginPath()
        ctx.moveTo(tp.x, tp.y)
        ctx.lineTo(p.x, p.y)
        ctx.stroke()
      }
      ctx.fillStyle = "#C94A22"
      ctx.beginPath()
      ctx.arc(p.x, p.y, 7, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = "#FFE07A"
      ctx.beginPath()
      ctx.arc(p.x - 1, p.y - 5, 4, 0, Math.PI * 2)
      ctx.fill()
    } else {
      const pk = Math.max(0, k - (projVfx ? 0.15 : 0.08))
      const prev = isoToScreen(vp, pr.fx + (pr.tx - pr.fx) * pk, pr.fy + (pr.ty - pr.fy) * pk, Math.sin(pk * Math.PI) * pr.arc + 16)
      ctx.strokeStyle = pr.side === "ally" ? "#FFE89E" : "#FF8A75"
      ctx.lineWidth = projVfx ? 2.1 : 1.5
      ctx.beginPath()
      ctx.moveTo(prev.x, prev.y)
      ctx.lineTo(p.x, p.y)
      ctx.stroke()
      if (projVfx) {
        const ang = Math.atan2(p.y - prev.y, p.x - prev.x)
        ctx.fillStyle = pr.side === "ally" ? "#FFF4C8" : "#FFB4A6"
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(p.x - Math.cos(ang - 0.45) * 6, p.y - Math.sin(ang - 0.45) * 6)
        ctx.lineTo(p.x - Math.cos(ang + 0.45) * 6, p.y - Math.sin(ang + 0.45) * 6)
        ctx.closePath()
        ctx.fill()
      }
    }
  }

  // 粒子層
  if (projVfx) {
    for (let i = 0; i < state.particles.length; i += 1) {
      const pt = state.particles[i]!
      const p = isoToScreen(vp, pt.gx, pt.gy, pt.elev)
      ctx.save()
      ctx.globalAlpha = Math.max(0, pt.ttl / pt.maxTtl)
      ctx.fillStyle = pt.tint === "fire" ? "#F2732E" : pt.tint === "crimson" ? "#D4523A" : pt.tint === "dust" ? "#C2AE88" : "#F2D98A"
      ctx.fillRect(p.x - pt.size * 0.5, p.y - pt.size * 0.5, pt.size, pt.size)
      ctx.restore()
    }
  }

  // 浮動戰鬥傷害與提示跳字
  ctx.font = "900 13px 'Noto Sans SC', 'Microsoft JhengHei', sans-serif"
  ctx.textAlign = "center"
  for (let i = 0; i < state.floats.length; i += 1) {
    const fl = state.floats[i]!
    if (!juiceVfx && fl.text.startsWith("-") && !fl.text.includes("城牆")) continue
    const p = isoToScreen(vp, fl.gx, fl.gy, fl.elev)
    ctx.save()
    ctx.globalAlpha = Math.max(0, fl.ttl / fl.maxTtl)
    ctx.strokeStyle = "#180D06"
    ctx.lineWidth = 3.2
    ctx.strokeText(fl.text, p.x, p.y)
    ctx.fillStyle = fl.tint === "danger" ? "#FF9482" : fl.tint === "safe" ? "#D4F0A2" : fl.tint === "fire" ? "#FF9D42" : "#FFE688"
    ctx.fillText(fl.text, p.x, p.y)
    ctx.restore()
  }

  ctx.restore()
}
