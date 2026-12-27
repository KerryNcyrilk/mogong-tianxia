/**
 * 北門告急 2.5D 等距輕量 RTS Canvas 繪製層。
 *
 * - 若 `src/ui/city/skins/siege25d/assets/` 已置入豆包繪製的 5 張寫實 WebP，自動以底圖與 RGBA 精靈繪製。
 * - 若尚未到位，無縫退回程序化戰國水墨青銅繪製（北角樓／西角樓、拱形朱漆北門、雙銅火盆、護城河、石拱橋、夯土古道）。
 * - 內建 `siege25dDeconflictLabels()` 動態名牌避讓，解決 QA 提出的橋頭近戰短名牌重疊問題。
 */

import {
  SIEGE_25D_COLS,
  SIEGE_25D_ROWS,
  SIEGE_25D_UNIT_META,
  type LabelAnchor,
  type Siege25dState,
  type Siege25dUnit,
} from "../../config/siege25dTypes.ts"
import { siege25dAliveCount, siege25dDeconflictLabels } from "../../combat/siege25dEngine.ts"
import { getSiege25dAssetSpec, type LoadedSiege25dImages } from "../city/skins/siege25d/siege25dAssets.ts"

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
 * 豆包 `north-gate-25d-bg.webp`（2048×1152）實測四角透視錨點（正規化 UV）：
 * - gx=0 貼合護城河「南岸（外堤）」三橋出口，確保全體單位皆站立於實景夯土／石坪（絕不踩入河水）
 *   左木橋南口 (u≈0.26, v≈0.69)｜石拱橋南口 (u≈0.50, v≈0.62)｜右木橋南口 (u≈0.71, v≈0.56)
 * - gx=1.0..10.0 覆蓋下方整片夯土古道與車轍交戰坪
 */
const BG_QUAD = {
  tl: { u: 0.14, v: 0.72 },
  tr: { u: 0.85, v: 0.52 },
  bl: { u: 0.28, v: 0.96 },
  br: { u: 0.97, v: 0.76 },
} as const

export function computeSiege25dViewport(
  w: number,
  h: number,
  dpr = 1,
  bgImg?: HTMLImageElement | null,
): Siege25dViewport {
  const safeW = Math.max(320, Math.round(w))
  const safeH = Math.max(260, Math.round(h))
  const scaleX = safeW / 17.8
  const scaleY = (safeH - 170) / 14.2
  const hh = Math.max(12, Math.min(scaleX * 0.5, scaleY))
  const hw = hh * 2
  const ox = safeW * 0.43
  const oy = Math.max(Math.min(162, safeH * 0.34), safeH - 14 * hh - 28)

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
      dx = (safeW - dw) * 0.48
    } else {
      dh = safeW / ir
      // 保留城樓烽火與前景三橋／夯土古道最佳比例
      dy = (safeH - dh) * 0.6
    }
    bgRect = { dx, dy, dw, dh }
  }
  return { w: safeW, h: safeH, dpr: Math.min(2, dpr), hw, hh, ox, oy, bgRect }
}

function bilerpBgUv(gx: number, gy: number): { u: number; v: number } {
  const tx = gx / SIEGE_25D_COLS
  const ty = gy / SIEGE_25D_ROWS
  const uTop = BG_QUAD.tl.u + (BG_QUAD.tr.u - BG_QUAD.tl.u) * ty
  const vTop = BG_QUAD.tl.v + (BG_QUAD.tr.v - BG_QUAD.tl.v) * ty
  const uBot = BG_QUAD.bl.u + (BG_QUAD.br.u - BG_QUAD.bl.u) * ty
  const vBot = BG_QUAD.bl.v + (BG_QUAD.br.v - BG_QUAD.bl.v) * ty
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
      const duTx = (BG_QUAD.bl.u - BG_QUAD.tl.u) + ((BG_QUAD.br.u - BG_QUAD.tr.u) - (BG_QUAD.bl.u - BG_QUAD.tl.u)) * ty
      const dvTx = (BG_QUAD.bl.v - BG_QUAD.tl.v) + ((BG_QUAD.br.v - BG_QUAD.tr.v) - (BG_QUAD.bl.v - BG_QUAD.tl.v)) * ty
      const duTy = (BG_QUAD.tr.u - BG_QUAD.tl.u) + ((BG_QUAD.br.u - BG_QUAD.bl.u) - (BG_QUAD.tr.u - BG_QUAD.tl.u)) * tx
      const dvTy = (BG_QUAD.tr.v - BG_QUAD.tl.v) + ((BG_QUAD.br.v - BG_QUAD.bl.v) - (BG_QUAD.tr.v - BG_QUAD.tl.v)) * tx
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
  let bestD = 34
  for (const u of state.units) {
    if (u.hp <= 0 || (side && u.side !== side)) continue
    const onBridge = u.gx >= 0.9 && u.gx <= 2.05 && u.gy >= 1.9 && u.gy <= 4.05
    const p = isoToScreen(vp, u.gx, u.gy, onBridge ? 7 : 0)
    const d = Math.hypot(sx - p.x, sy - (p.y - 8))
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

  // 遠山墨影層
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

      if (road && gx >= 2 && gx <= 8) {
        ctx.strokeStyle = "rgba(58, 39, 24, 0.24)"
        ctx.lineWidth = 1.5
        const rA = isoToScreen(vp, gx, gy === 2 ? 2.45 : 3.55)
        const rB = isoToScreen(vp, gx + 1, gy === 2 ? 2.45 : 3.55)
        ctx.beginPath()
        ctx.moveTo(rA.x, rA.y)
        ctx.lineTo(rB.x, rB.y)
        ctx.stroke()
      }
      if (moat && !bridge) {
        const wave = Math.sin(now * 0.003 + gy * 1.4) * 5
        ctx.strokeStyle = "rgba(155, 206, 204, 0.28)"
        ctx.lineWidth = 1.2
        const m1 = isoToScreen(vp, 1.22, gy + 0.35)
        const m2 = isoToScreen(vp, 1.78, gy + 0.55)
        ctx.beginPath()
        ctx.moveTo(m1.x + wave * 0.6, m1.y)
        ctx.lineTo(m2.x + wave * 0.6, m2.y)
        ctx.stroke()
        if (plank) {
          poly(
            ctx,
            [isoToScreen(vp, 1.02, gy + 0.22, 4), isoToScreen(vp, 1.98, gy + 0.22, 4), isoToScreen(vp, 1.98, gy + 0.78, 4), isoToScreen(vp, 1.02, gy + 0.78, 4)],
            "#7B5634",
            "#2E1C0E",
            1.1,
          )
        }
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

  // 城牆、雙角樓、朱漆北門與雙火盆
  const wh = Math.round(vp.hh * 2.05)
  drawWatchtower(ctx, vp, -0.35, 0.22, "北角樓", now)
  drawWallBlock(ctx, vp, -0.75, 0, 0.12, SIEGE_25D_ROWS, wh, "#807058", "#615342", "#473D30")
  for (let i = 0; i < 11; i += 1) {
    drawWallBlock(ctx, vp, -0.08, i * 0.54 + 0.05, 0.14, i * 0.54 + 0.36, wh + 8, "#94846B", "#736450", "#514536")
  }
  drawWallBlock(ctx, vp, -0.42, 2.05, 0.24, 3.95, wh + 12, "#7A6A52", "#594A39", "#423628")
  const pk = isoToScreen(vp, -0.06, 3.0, wh + Math.round(vp.hh * 1.65))
  const ge0 = isoToScreen(vp, -0.56, 1.88, wh + 14)
  const ge1 = isoToScreen(vp, 0.42, 1.88, wh + 14)
  const ge2 = isoToScreen(vp, 0.42, 4.12, wh + 14)
  const ge3 = isoToScreen(vp, -0.56, 4.12, wh + 14)
  poly(ctx, [ge0, ge1, pk], "#393A3B", "#181512", 1.1)
  poly(ctx, [ge1, ge2, pk], "#282A2C", "#181512", 1.1)
  poly(ctx, [ge2, ge3, pk], "#1F2022", "#181512", 1.1)
  poly(ctx, [ge3, ge0, pk], "#2D2F30", "#181512", 1.1)
  const gL = isoToScreen(vp, 0.24, 2.38, 0)
  const gR = isoToScreen(vp, 0.24, 3.62, 0)
  const gLT = isoToScreen(vp, 0.24, 2.38, 24)
  const gRT = isoToScreen(vp, 0.24, 3.62, 24)
  const gApex = isoToScreen(vp, 0.24, 3.0, 36)
  ctx.beginPath()
  ctx.moveTo(gL.x, gL.y)
  ctx.lineTo(gLT.x, gLT.y)
  ctx.quadraticCurveTo(gApex.x, gApex.y, gRT.x, gRT.y)
  ctx.lineTo(gR.x, gR.y)
  ctx.closePath()
  ctx.fillStyle = "#4A1C16"
  ctx.fill()
  ctx.strokeStyle = "#C8A96B"
  ctx.lineWidth = 2.2
  ctx.stroke()
  for (const by of [2.02, 3.98]) {
    const bp = isoToScreen(vp, 0.45, by, 6)
    const flk = 0.8 + Math.sin(now * 0.014 + by) * 0.2
    const gg = ctx.createRadialGradient(bp.x, bp.y - 4, 1, bp.x, bp.y - 4, 15)
    gg.addColorStop(0, `rgba(255,190,74,${0.7 * flk})`)
    gg.addColorStop(1, "rgba(218,72,26,0)")
    ctx.fillStyle = gg
    ctx.beginPath()
    ctx.arc(bp.x, bp.y - 4, 15, 0, Math.PI * 2)
    ctx.fill()
  }
  const plq = isoToScreen(vp, 0.28, 3.0, wh + 6)
  ctx.fillStyle = "#2A1810"
  ctx.fillRect(plq.x - 19, plq.y - 11, 38, 14)
  ctx.strokeStyle = "#F2D98A"
  ctx.lineWidth = 1.1
  ctx.strokeRect(plq.x - 19, plq.y - 11, 38, 14)
  ctx.font = "bold 10px 'Noto Serif SC', sans-serif"
  ctx.textAlign = "center"
  ctx.fillStyle = "#F2D98A"
  ctx.fillText("北門", plq.x, plq.y)
  drawWatchtower(ctx, vp, -0.35, 5.45, "西角樓", now)
}

function drawUnitSpriteOrProcedural(
  ctx: CanvasRenderingContext2D,
  vp: Siege25dViewport,
  u: Siege25dUnit,
  pt: { x: number; y: number },
  now: number,
  images: LoadedSiege25dImages,
  rallyOn: boolean,
) {
  const m = SIEGE_25D_UNIT_META[u.kind]
  const spriteImg = m.spriteKey ? images.sprites[m.spriteKey] : undefined
  if (spriteImg && spriteImg.complete && spriteImg.naturalWidth > 0) {
    const spec = getSiege25dAssetSpec(m.spriteKey!)
    // 依實景底圖遠近景做微幅透視縮放（近景較大、橋頭略收）
    const depthScale = vp.bgRect ? 0.84 + Math.max(0, Math.min(1, u.gx / SIEGE_25D_COLS)) * 0.34 : 1
    const drawW = Math.max(46, vp.w * spec.drawWidthRatio * depthScale)
    const drawH = drawW * (spriteImg.naturalHeight / spriteImg.naturalWidth)
    ctx.fillStyle = "rgba(0,0,0,0.44)"
    ctx.beginPath()
    ctx.ellipse(pt.x, pt.y + 3, drawW * 0.36, drawW * 0.14, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.drawImage(spriteImg, pt.x - drawW * spec.anchorX, pt.y - drawH * spec.anchorY, drawW, drawH)
    return
  }

  if (m.isRam) {
    const bob = u.atkTimer > 1.2 ? Math.sin(now * 0.04) * 2.5 : 0
    const x = pt.x + bob
    const y = pt.y
    ctx.fillStyle = "rgba(0,0,0,0.45)"
    ctx.beginPath()
    ctx.ellipse(x, y + 4, 26, 11, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = "#2B190E"
    for (const wx of [-14, 11]) {
      ctx.beginPath()
      ctx.arc(x + wx, y + 3, 5, 0, Math.PI * 2)
      ctx.fill()
    }
    poly(ctx, [{ x: x - 19, y: y + 1 }, { x: x + 19, y: y - 5 }, { x: x + 15, y: y - 19 }, { x: x - 17, y: y - 13 }], "#4B2B18", "#1E1008", 1.1)
    poly(ctx, [{ x: x - 21, y: y - 13 }, { x: x + 2, y: y - 27 }, { x: x + 21, y: y - 19 }, { x: x - 15, y: y - 12 }], "#693D22", "#C8A96B", 1.2)
    const ramShift = Math.sin(now * 0.015) * (u.gx <= 1.25 ? 5 : 1.5)
    ctx.strokeStyle = "#2A160B"
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.moveTo(x + 8, y - 9)
    ctx.lineTo(x - 27 + ramShift, y - 11)
    ctx.stroke()
    ctx.fillStyle = "#E0AE56"
    ctx.fillRect(x - 31 + ramShift, y - 15, 7, 8)
    return
  }

  const cnt = siege25dAliveCount(u)
  const figN = Math.min(m.isBoss || u.kind === "hero" ? 5 : 6, Math.max(1, Math.ceil(cnt / 4)))
  const sway = Math.sin(now * 0.007 + u.phase) * 1.4
  const bodyFill = u.hitFlash > 0 ? "#FFF1D0" : ALLY_BODY[u.kind] ?? "#5A4832"
  const trim = ALLY_TRIM[u.kind] ?? "#C8A96B"
  const figScale = vp.bgRect ? 1.15 : 1
  for (let i = 0; i < figN; i += 1) {
    const col = (i % 3) - 1
    const row = Math.floor(i / 3) - 0.35
    const fx = pt.x + col * 10 * figScale + row * 3.5
    const fy = pt.y + row * 6.5 * figScale + sway * (i % 2 ? 0.5 : -0.5)
    // 接地柔影
    ctx.fillStyle = "rgba(0,0,0,0.42)"
    ctx.beginPath()
    ctx.ellipse(fx, fy + 2, 6 * figScale, 2.7 * figScale, 0, 0, Math.PI * 2)
    ctx.fill()
    // 披風／甲袍梯形剪影（去方塊積木感）
    ctx.fillStyle = u.side === "ally" ? "#212A22" : "#3A1614"
    ctx.beginPath()
    ctx.moveTo(fx - 3.6 * figScale, fy - 11 * figScale)
    ctx.lineTo(fx + 3.6 * figScale, fy - 11 * figScale)
    ctx.lineTo(fx + 5.2 * figScale, fy + 1)
    ctx.lineTo(fx - 5.2 * figScale, fy + 1)
    ctx.closePath()
    ctx.fill()
    // 札甲胸鎧
    ctx.fillStyle = bodyFill
    ctx.beginPath()
    ctx.moveTo(fx - 3.5 * figScale, fy - 11.5 * figScale)
    ctx.lineTo(fx + 3.5 * figScale, fy - 11.5 * figScale)
    ctx.lineTo(fx + 3.1 * figScale, fy - 3 * figScale)
    ctx.lineTo(fx - 3.1 * figScale, fy - 3 * figScale)
    ctx.closePath()
    ctx.fill()
    // 頭盔與纓飾
    ctx.fillStyle = "#241912"
    ctx.beginPath()
    ctx.arc(fx, fy - 14 * figScale, 3.3 * figScale, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = trim
    ctx.beginPath()
    ctx.arc(fx, fy - 15 * figScale, 2.7 * figScale, Math.PI, 0)
    ctx.fill()
    if (i % 2 === 0) {
      ctx.fillStyle = u.side === "ally" ? "#C99A3B" : "#B8342A"
      ctx.beginPath()
      ctx.moveTo(fx, fy - 17.5 * figScale)
      ctx.lineTo(fx + (u.faceLeft ? 4 : -4) * figScale, fy - 19 * figScale)
      ctx.lineTo(fx + (u.faceLeft ? 2 : -2) * figScale, fy - 16 * figScale)
      ctx.closePath()
      ctx.fill()
    }
    // 寫實武器輪廓（盾／長戟／強弓／環首刀）
    if (m.shape === "shield") {
      ctx.fillStyle = u.side === "ally" ? "#3A5440" : "#441B1A"
      ctx.strokeStyle = trim
      ctx.lineWidth = 1
      const sx = fx + (u.faceLeft ? -6.2 : 1.5) * figScale
      ctx.fillRect(sx, fy - 10.5 * figScale, 4.6 * figScale, 9 * figScale)
      ctx.strokeRect(sx, fy - 10.5 * figScale, 4.6 * figScale, 9 * figScale)
    } else if (m.shape === "halberd" || m.shape === "ladder") {
      ctx.strokeStyle = "#8C7046"
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(fx + 2, fy)
      ctx.lineTo(fx + (u.faceLeft ? -6 : 8) * figScale, fy - 22 * figScale)
      ctx.stroke()
      ctx.fillStyle = "#D8D0C0"
      ctx.beginPath()
      const tx = fx + (u.faceLeft ? -6 : 8) * figScale
      const ty = fy - 22 * figScale
      ctx.moveTo(tx, ty - 4)
      ctx.lineTo(tx + (u.faceLeft ? -2.5 : 2.5), ty + 2)
      ctx.lineTo(tx, ty + 3)
      ctx.closePath()
      ctx.fill()
    } else if (m.shape === "bow") {
      ctx.strokeStyle = "#D9BD78"
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(fx + (u.faceLeft ? -2.5 : 2.5) * figScale, fy - 8 * figScale, 5.5 * figScale, u.faceLeft ? 2.1 : -1.1, u.faceLeft ? 4.2 : 1.1)
      ctx.stroke()
    } else {
      ctx.strokeStyle = "#CFC8BA"
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(fx + (u.faceLeft ? -2 : 2) * figScale, fy - 7 * figScale)
      ctx.lineTo(fx + (u.faceLeft ? -9 : 9) * figScale, fy - 15 * figScale)
      ctx.stroke()
    }
  }
  // 燕尾軍旗
  const flagWave = Math.sin(now * 0.008 + u.phase) * 3.2
  ctx.strokeStyle = "#2A1B12"
  ctx.lineWidth = 1.8
  ctx.beginPath()
  ctx.moveTo(pt.x - 10, pt.y - 16)
  ctx.lineTo(pt.x - 10, pt.y - 40)
  ctx.stroke()
  ctx.fillStyle = u.side === "ally" ? (u.kind === "hero" || rallyOn ? "#C9982E" : "#3E6B47") : "#9E2A22"
  ctx.beginPath()
  ctx.moveTo(pt.x - 10, pt.y - 40)
  ctx.lineTo(pt.x + 8, pt.y - 36 + flagWave * 0.45)
  ctx.lineTo(pt.x + 2, pt.y - 32 + flagWave * 0.3)
  ctx.lineTo(pt.x + 7, pt.y - 27 + flagWave * 0.4)
  ctx.lineTo(pt.x - 10, pt.y - 28)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = "#F2D98A"
  ctx.lineWidth = 0.8
  ctx.stroke()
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
) {
  ctx.save()
  ctx.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0)
  if (state.shakeSec > 0) {
    const amp = state.shakeSec * 12
    ctx.translate((Math.sin(now * 0.09) * amp) / 2, (Math.cos(now * 0.13) * amp) / 2)
  }

  const hasBg = Boolean(vp.bgRect && images.bg)
  if (hasBg && images.bg && vp.bgRect) {
    // 使用豆包 2K 寫實等距底圖（透視四角對齊實景三橋與夯土古道）
    ctx.drawImage(images.bg, vp.bgRect.dx, vp.bgRect.dy, vp.bgRect.dw, vp.bgRect.dh)
    // 輕微漂浮烽火餘燼增添實景動態
    ctx.fillStyle = "rgba(255, 198, 108, 0.42)"
    for (let i = 0; i < 16; i += 1) {
      const ex = (i * 119 + now * 0.018) % vp.w
      const ey = ((i * 83 - now * 0.014) % vp.h + vp.h) % vp.h
      ctx.fillRect(ex, ey, 2, 2)
    }
    // 懸停戰術微格提示（不遮擋底圖寫實石磚與古道）
    if (state.selectedId && hoverGx >= 0.3 && hoverGx < SIEGE_25D_COLS && hoverGy >= 0 && hoverGy < SIEGE_25D_ROWS) {
      const gx = Math.floor(hoverGx)
      const gy = Math.floor(hoverGy)
      poly(
        ctx,
        [isoToScreen(vp, gx, gy), isoToScreen(vp, gx + 1, gy), isoToScreen(vp, gx + 1, gy + 1), isoToScreen(vp, gx, gy + 1)],
        "rgba(242,217,138,0.16)",
        "rgba(242,217,138,0.72)",
        1.6,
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
      } else if (p.kind === "camp") {
        poly(ctx, [{ x: pt.x, y: pt.y - 22 }, { x: pt.x - 16, y: pt.y + 2 }, { x: pt.x + 16, y: pt.y + 4 }], "#6F2C22", "#261410", 1)
      } else if (p.kind === "rock") {
        poly(ctx, [{ x: pt.x - 9, y: pt.y }, { x: pt.x - 3, y: pt.y - 8 }, { x: pt.x + 5, y: pt.y - 6 }, { x: pt.x + 9, y: pt.y + 1 }], "#5D5346", "#2A221A", 1)
      } else if (p.kind === "stake") {
        ctx.strokeStyle = "#4A321F"
        ctx.lineWidth = 2.4
        ctx.beginPath()
        ctx.moveTo(pt.x - 5, pt.y + 2)
        ctx.lineTo(pt.x + 1, pt.y - 10)
        ctx.moveTo(pt.x + 2, pt.y + 2)
        ctx.lineTo(pt.x + 8, pt.y - 10)
        ctx.stroke()
      }
    }
  }

  // 指示環、命令弧線與火區
  for (const pg of state.pings) {
    const p = isoToScreen(vp, pg.gx, pg.gy, 1)
    ctx.save()
    ctx.globalAlpha = Math.max(0, pg.ttl / pg.maxTtl)
    ctx.strokeStyle = pg.tint === "danger" ? "#EF5B42" : pg.tint === "safe" ? "#9EC26E" : "#F2D98A"
    ctx.lineWidth = 2.2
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
      const sPt = isoToScreen(vp, sel.gx, sel.gy, 2)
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
    const a = Math.min(1, f.ttl / 1.2)
    const grad = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, f.r * vp.hw * 0.55)
    grad.addColorStop(0, `rgba(255,196,74,${0.7 * a})`)
    grad.addColorStop(0.55, `rgba(218,72,26,${0.52 * a})`)
    grad.addColorStop(1, "rgba(0,0,0,0)")
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.ellipse(p.x, p.y, f.r * vp.hw * 0.55, f.r * vp.hh * 0.58, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  // 深度排序單位（實景底圖以螢幕 y 軸排序確保遠近景遮擋嚴格正確）
  const sorted = state.units.slice().sort((a, b) => {
    if (vp.bgRect) return isoToScreen(vp, a.gx, a.gy).y - isoToScreen(vp, b.gx, b.gy).y
    return a.gx + a.gy - (b.gx + b.gy)
  })
  const labelAnchors: LabelAnchor[] = []
  const unitMetaMap = new Map<number, { u: Siege25dUnit; pt: { x: number; y: number }; tag: string; pct: number; bw: number }>()

  for (const u of sorted) {
    const onBridge = !vp.bgRect && u.gx >= 0.9 && u.gx <= 2.05 && u.gy >= 1.9 && u.gy <= 4.05
    const pt = isoToScreen(vp, u.gx, u.gy, onBridge ? 7 : 0)
    const m = SIEGE_25D_UNIT_META[u.kind]
    const hasSprite = Boolean(m.spriteKey && images.sprites[m.spriteKey]?.complete && images.sprites[m.spriteKey]?.naturalWidth)
    const ringScale = hasSprite && vp.bgRect ? (0.9 + Math.max(0, u.gx / SIEGE_25D_COLS) * 0.25) : 1
    if (u.id === state.selectedId) {
      const pulse = (1 + Math.sin(now * 0.008) * 0.08) * ringScale
      ctx.strokeStyle = "#F5D97E"
      ctx.lineWidth = 2.6
      ctx.beginPath()
      ctx.ellipse(pt.x, pt.y + 1, 28 * pulse, 12 * pulse, 0, 0, Math.PI * 2)
      ctx.stroke()
    } else if (state.units.some((a) => a.id === state.selectedId && a.targetId === u.id) || hoverEnemyId === u.id) {
      ctx.save()
      ctx.strokeStyle = "#F0563E"
      ctx.lineWidth = 2.4
      ctx.setLineDash([5, 3])
      ctx.beginPath()
      ctx.ellipse(pt.x, pt.y + 1, 27 * ringScale, 12 * ringScale, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }
    drawUnitSpriteOrProcedural(ctx, vp, u, pt, now, images, state.rallySec > 0)
    const pct = Math.max(0, Math.min(1, u.hp / Math.max(1, u.maxHp)))
    const bw = m.isRam ? 50 : 38
    const tag = m.isRam ? `衝車 ${Math.round(pct * 100)}%` : `${m.short} ${siege25dAliveCount(u)}`
    ctx.font = "bold 10px 'Noto Sans SC', sans-serif"
    const tw = Math.max(bw + 2, ctx.measureText(tag).width + 8)
    const labelLift = hasSprite ? (m.isRam ? 86 : 74) : (m.isRam ? 50 : 44)
    labelAnchors.push({ id: u.id, x: pt.x, y: pt.y - labelLift, w: tw, h: 14 })
    unitMetaMap.set(u.id, { u, pt, tag, pct, bw })
  }

  // 動態避讓短名牌（消除近戰重疊）
  const placedLabels = siege25dDeconflictLabels(labelAnchors)
  for (const l of placedLabels) {
    const info = unitMetaMap.get(l.id)
    if (!info) continue
    ctx.fillStyle = "rgba(18,12,8,0.86)"
    ctx.fillRect(l.x - l.w * 0.5, l.y - 10, l.w, 13)
    ctx.strokeStyle = info.u.side === "ally" ? "rgba(200,169,107,0.55)" : "rgba(218,86,62,0.55)"
    ctx.lineWidth = 0.8
    ctx.strokeRect(l.x - l.w * 0.5, l.y - 10, l.w, 13)
    ctx.font = "bold 10px 'Noto Sans SC', sans-serif"
    ctx.textAlign = "center"
    ctx.fillStyle = info.u.side === "ally" ? "#F8E8B8" : "#F5B8A8"
    ctx.fillText(info.tag, l.x, l.y)
    ctx.fillStyle = "rgba(18,12,8,0.86)"
    ctx.fillRect(l.x - info.bw * 0.5, l.y + 4, info.bw, 4)
    ctx.fillStyle = info.u.side === "ally" ? "#84A854" : "#D1493A"
    ctx.fillRect(l.x - info.bw * 0.5, l.y + 4, info.bw * info.pct, 4)
  }

  // 滾木礌石、箭矢、油罐、粒子與飄字
  for (const r of state.rollers) {
    const p = isoToScreen(vp, r.gx, r.gy, 8)
    ctx.fillStyle = "#5B3B21"
    ctx.strokeStyle = "#C8A96B"
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.ellipse(p.x, p.y, 13, 8, -0.45, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  for (const pr of state.projectiles) {
    const k = pr.t / Math.max(0.01, pr.dur)
    const p = isoToScreen(vp, pr.fx + (pr.tx - pr.fx) * k, pr.fy + (pr.ty - pr.fy) * k, Math.sin(k * Math.PI) * pr.arc + 16)
    if (pr.kind === "oilJar") {
      ctx.fillStyle = "#C94A22"
      ctx.beginPath()
      ctx.arc(p.x, p.y, 6, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = "#FFD072"
      ctx.beginPath()
      ctx.arc(p.x - 1, p.y - 4, 3.5, 0, Math.PI * 2)
      ctx.fill()
    } else {
      const pk = Math.max(0, k - 0.09)
      const prev = isoToScreen(vp, pr.fx + (pr.tx - pr.fx) * pk, pr.fy + (pr.ty - pr.fy) * pk, Math.sin(pk * Math.PI) * pr.arc + 16)
      ctx.strokeStyle = pr.side === "ally" ? "#FFE4A0" : "#F08C75"
      ctx.lineWidth = 1.7
      ctx.beginPath()
      ctx.moveTo(prev.x, prev.y)
      ctx.lineTo(p.x, p.y)
      ctx.stroke()
    }
  }
  for (const pt of state.particles) {
    const p = isoToScreen(vp, pt.gx, pt.gy, pt.elev)
    ctx.save()
    ctx.globalAlpha = Math.max(0, pt.ttl / pt.maxTtl)
    ctx.fillStyle = pt.tint === "fire" ? "#F2732E" : pt.tint === "crimson" ? "#D4523A" : pt.tint === "dust" ? "#C2AE88" : "#F2D98A"
    ctx.fillRect(p.x - pt.size * 0.5, p.y - pt.size * 0.5, pt.size, pt.size)
    ctx.restore()
  }
  for (const fl of state.floats) {
    const p = isoToScreen(vp, fl.gx, fl.gy, fl.elev)
    ctx.save()
    ctx.globalAlpha = Math.max(0, fl.ttl / fl.maxTtl)
    ctx.font = "bold 12px 'Noto Sans SC', sans-serif"
    ctx.textAlign = "center"
    ctx.fillStyle = "#140D08"
    ctx.fillText(fl.text, p.x + 1, p.y + 1)
    ctx.fillStyle = fl.tint === "danger" ? "#F58A75" : fl.tint === "safe" ? "#CBE2A7" : fl.tint === "fire" ? "#FFAA66" : "#FFE694"
    ctx.fillText(fl.text, p.x, p.y)
    ctx.restore()
  }
  ctx.restore()
}
