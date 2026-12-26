/**
 * 21 招武將技能戰場即時 60fps Canvas 特效繪製器（7 大水墨系 + 13 暗金專屬招牌視覺）。
 * 由 `SkillVfxOverlay.tsx` 驅動，邏輯與 React 生命週期解耦。
 */

import type { ActiveSkillVfx } from "./skillVfx.ts"
import { BATTLE_BOARD_VIEWBOX, boardCellToPx } from "./skillVfx.ts"

const W = BATTLE_BOARD_VIEWBOX.width
const H = BATTLE_BOARD_VIEWBOX.height

function drawSlashArc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  a1: number,
  a2: number,
  color: string,
  lw: number,
  glow?: string,
): void {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = Math.max(0.5, lw)
  ctx.lineCap = "round"
  ctx.shadowColor = glow ?? color
  ctx.shadowBlur = 14
  ctx.beginPath()
  ctx.arc(cx, cy, Math.max(4, r), a1, a2)
  ctx.stroke()
  ctx.restore()
}

function drawLightning(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  lw: number,
  seed: number,
): void {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = lw
  ctx.shadowColor = color
  ctx.shadowBlur = 12
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  for (let i = 1; i < 8; i += 1) {
    const k = i / 8
    const jitter = Math.sin(seed * 23 + i * 7.1) * 16
    ctx.lineTo(x1 + (x2 - x1) * k + jitter, y1 + (y2 - y1) * k - jitter * 0.6)
  }
  ctx.lineTo(x2, y2)
  ctx.stroke()
  ctx.restore()
}

function drawTaperedBlade(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  ang: number,
  len: number,
  w: number,
  fade: number,
  outer: string,
  mid: string,
  core: string,
): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(ang)
  ctx.globalAlpha = fade
  ctx.fillStyle = outer
  ctx.shadowColor = mid
  ctx.shadowBlur = 16
  ctx.beginPath()
  ctx.moveTo(-len, 0)
  ctx.quadraticCurveTo(0, -w * 1.4, len, 0)
  ctx.quadraticCurveTo(0, w * 1.4, -len, 0)
  ctx.fill()
  ctx.fillStyle = mid
  ctx.beginPath()
  ctx.moveTo(-len * 0.85, 0)
  ctx.quadraticCurveTo(0, -w * 0.65, len * 0.85, 0)
  ctx.quadraticCurveTo(0, w * 0.65, -len * 0.85, 0)
  ctx.fill()
  ctx.fillStyle = core
  ctx.beginPath()
  ctx.moveTo(-len * 0.56, 0)
  ctx.quadraticCurveTo(0, -w * 0.24, len * 0.56, 0)
  ctx.quadraticCurveTo(0, w * 0.24, -len * 0.56, 0)
  ctx.fill()
  ctx.restore()
}

function drawShockRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  lw: number,
  alpha: number,
): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(1, 0.52)
  ctx.globalAlpha = Math.max(0, alpha)
  ctx.strokeStyle = color
  ctx.lineWidth = Math.max(0.8, lw)
  ctx.beginPath()
  ctx.arc(0, 0, Math.max(4, r), 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}

export function drawSkillVfxFrame(
  ctx: CanvasRenderingContext2D,
  cast: ActiveSkillVfx,
  localMs: number,
): void {
  ctx.clearRect(0, 0, W, H)
  if (localMs < 0 || localMs >= cast.effectMs) return
  const p = Math.max(0, Math.min(1, localMs / Math.max(1, cast.effectMs)))
  const fade = Math.max(0, 1 - Math.pow(p, 1.65))
  const { spec } = cast
  const src = boardCellToPx(cast.caster)
  const tgts = cast.targets.map(boardCellToPx)
  const t0 = tgts[0] ?? src

  ctx.save()
  // Impact sparks & ink splatter orbiting target(s)
  for (const pt of tgts) {
    drawShockRing(ctx, pt.x, pt.y + 8, 14 + p * (spec.isUltimate ? 112 : 70), spec.palette[0], (spec.isUltimate ? 6 : 3.5) * fade, fade)
    if (spec.isUltimate) {
      drawShockRing(ctx, pt.x, pt.y + 8, 8 + p * 74, "#160a07", 5 * fade, fade * 0.85)
    }
    const sparkCount = spec.isUltimate ? 14 : 7
    for (let i = 0; i < sparkCount; i += 1) {
      const ang = (i / sparkCount) * Math.PI * 2 + p * 0.65
      const dist = (18 + p * (spec.isUltimate ? 96 : 62)) * (0.7 + (i % 3) * 0.25)
      const sx = pt.x + Math.cos(ang) * dist
      const sy = pt.y + Math.sin(ang) * dist * 0.72 - p * 18
      ctx.globalAlpha = fade * (0.65 + (i % 2) * 0.35)
      ctx.fillStyle = i % 3 === 0 ? "#180f0a" : spec.palette[i % 2 === 0 ? 0 : 2]
      if (spec.style === "ult_aqing") {
        ctx.save()
        ctx.translate(sx, sy)
        ctx.rotate(ang + p * 3)
        ctx.beginPath()
        ctx.ellipse(0, 0, 8, 3, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      } else {
        ctx.fillRect(sx - 2.5, sy - 2.5, 5, 5)
      }
    }
  }
  ctx.globalAlpha = 1

  if (spec.style === "ult_baiqi") {
    const glow = ctx.createRadialGradient(t0.x, t0.y - 36, 8, t0.x, t0.y - 24, 150)
    glow.addColorStop(0, `rgba(220,32,24,${0.36 * fade})`)
    glow.addColorStop(1, "rgba(0,0,0,0)")
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(t0.x, t0.y - 24, 150, 0, Math.PI * 2)
    ctx.fill()
    const k = Math.min(1, p * 2.2)
    drawSlashArc(ctx, t0.x, t0.y - 6, 98 * (0.5 + k * 0.6), -2.2, 0.7, "#ff2d20", 14 * fade, "#8a0a08")
    drawSlashArc(ctx, t0.x, t0.y - 6, 86, 0.85, 3.7, "#1b0404", 11 * fade, "#ff2a1f")
    drawTaperedBlade(ctx, t0.x, t0.y - 8, -0.62, 138 * (0.5 + k * 0.55), 14 * fade, fade, "#180404", "#ff4030", "#fff1cc")
    drawTaperedBlade(ctx, t0.x, t0.y - 8, 0.58, 138 * (0.5 + k * 0.55), 14 * fade, fade, "#180404", "#ff4030", "#fff1cc")
  } else if (spec.style === "ult_aqing") {
    for (let i = 0; i < 5; i += 1) {
      drawTaperedBlade(ctx, t0.x, t0.y - 8, -0.9 + i * 0.46, 118 * (0.45 + p * 0.6), 6 * fade, fade, "#1d6e5c", "#74f2cf", "#ffffff")
    }
  } else if (spec.style === "ult_fuhao") {
    const swing = -1.6 + Math.min(1, p * 2.5) * 2.5
    ctx.save()
    ctx.translate(t0.x - 56, t0.y - 28)
    ctx.rotate(swing)
    ctx.strokeStyle = "#8c5b1e"
    ctx.lineWidth = 7
    ctx.beginPath()
    ctx.moveTo(0, 74)
    ctx.lineTo(0, -86)
    ctx.stroke()
    ctx.fillStyle = "#b97e29"
    ctx.strokeStyle = "#fff0b3"
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.moveTo(-4, -84)
    ctx.quadraticCurveTo(80, -64, 62, -10)
    ctx.quadraticCurveTo(32, -26, -4, -30)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = "#3ca898"
    ctx.beginPath()
    ctx.arc(32, -46, 9, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    drawSlashArc(ctx, t0.x - 10, t0.y - 8, 120, -1.8, 0.7, "#ffcf66", 16 * fade, "#c7421c")
  } else if (spec.style === "ult_tiandan") {
    for (let i = 0; i < 4; i += 1) {
      const ox = t0.x - 170 + p * 260 - i * 44
      const oy = t0.y + (i - 1.5) * 32
      const leg = Math.sin(localMs * 0.03 + i * 1.9) * 8
      const fg = ctx.createLinearGradient(ox - 82, oy, ox + 12, oy)
      fg.addColorStop(0, "rgba(255,60,15,0)")
      fg.addColorStop(0.6, `rgba(255,105,28,${0.55 * fade})`)
      fg.addColorStop(1, `rgba(255,220,90,${0.75 * fade})`)
      ctx.fillStyle = fg
      ctx.beginPath()
      ctx.moveTo(ox - 82, oy - 4)
      ctx.quadraticCurveTo(ox - 30, oy - 28, ox + 10, oy - 12)
      ctx.lineTo(ox + 6, oy + 4)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = "#190806"
      ctx.strokeStyle = "#ff852e"
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.ellipse(ox, oy - 6, 22, 11, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.strokeStyle = "#ffdd66"
      ctx.lineWidth = 2.6
      ctx.beginPath()
      ctx.moveTo(ox + 18, oy - 14)
      ctx.quadraticCurveTo(ox + 34, oy - 28, ox + 26, oy - 32)
      ctx.stroke()
      ctx.strokeStyle = "#2b0c08"
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(ox - 12, oy)
      ctx.lineTo(ox - 18 - leg, oy + 12)
      ctx.moveTo(ox + 10, oy)
      ctx.lineTo(ox + 18 + leg, oy + 12)
      ctx.stroke()
    }
  } else if (spec.style === "ult_wangjian") {
    const sy = t0.y - 145 + Math.min(1, p * 3.1) * 138
    ctx.save()
    ctx.translate(t0.x, sy)
    ctx.globalAlpha = fade
    ctx.fillStyle = "#5c1a14"
    ctx.strokeStyle = "#f2c864"
    ctx.lineWidth = 4
    ctx.fillRect(-40, -40, 80, 80)
    ctx.strokeRect(-40, -40, 80, 80)
    ctx.fillStyle = "#ffe599"
    ctx.font = "bold 48px serif"
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.fillText("秦", 0, 3)
    ctx.restore()
  } else if (spec.style === "ult_modi") {
    const bw = (1 - p * 0.35) * 116
    const g = ctx.createLinearGradient(src.x - bw, 0, src.x + bw, 0)
    g.addColorStop(0, "rgba(120,235,130,0)")
    g.addColorStop(0.5, `rgba(220,255,190,${0.46 * fade})`)
    g.addColorStop(1, "rgba(120,235,130,0)")
    ctx.fillStyle = g
    ctx.fillRect(src.x - bw, 0, bw * 2, H)
    ctx.save()
    ctx.translate(src.x, src.y)
    ctx.rotate(p * 1.9)
    ctx.strokeStyle = `rgba(246,216,120,${fade})`
    ctx.lineWidth = 2.4
    ctx.beginPath()
    ctx.arc(0, 0, 74, 0, Math.PI * 2)
    ctx.stroke()
    ctx.strokeRect(-52, -52, 104, 104)
    ctx.rotate(Math.PI / 4)
    ctx.strokeRect(-52, -52, 104, 104)
    ctx.restore()
  } else if (spec.archetype === "thunder") {
    let prev = src
    for (let i = 0; i < tgts.length; i += 1) {
      drawLightning(ctx, prev.x, prev.y - 16, tgts[i].x, tgts[i].y - 10, spec.palette[i % 2], spec.isUltimate ? 4.5 : 3.2, p + i)
      prev = tgts[i]
    }
    if (spec.style === "ult_yueyi") {
      const states = ["齊", "楚", "燕", "韓", "趙"]
      states.forEach((ch, idx) => {
        const ang = p * 2.8 + (idx / 5) * Math.PI * 2
        const sx = t0.x + Math.cos(ang) * 72
        const sy = t0.y + Math.sin(ang) * 34
        ctx.save()
        ctx.globalAlpha = fade
        ctx.fillStyle = "#192d38"
        ctx.strokeStyle = "#f2cb68"
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(sx, sy, 14, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = "#ffe596"
        ctx.font = "bold 12px serif"
        ctx.textAlign = "center"
        ctx.fillText(ch, sx, sy + 4)
        ctx.restore()
      })
    }
  } else if (spec.archetype === "flame") {
    for (const pt of tgts) {
      const h = Math.max(10, (74 + Math.sin(localMs * 0.02 + pt.x) * 14) * Math.max(0.05, fade))
      const fg = ctx.createRadialGradient(pt.x, pt.y - 6, 4, pt.x, pt.y - 20, h)
      fg.addColorStop(0, "rgba(255,240,145,0.86)")
      fg.addColorStop(0.48, "rgba(255,105,28,0.68)")
      fg.addColorStop(1, "rgba(155,20,10,0)")
      ctx.fillStyle = fg
      ctx.beginPath()
      ctx.ellipse(pt.x, pt.y - h * 0.3, 38, h * 0.68, 0, 0, Math.PI * 2)
      ctx.fill()
      const sx = pt.x - 130 * (1 - Math.min(1, p * 2.4))
      const sy = pt.y - 165 * (1 - Math.min(1, p * 2.4))
      ctx.strokeStyle = "#ffdb6b"
      ctx.lineWidth = 4 * fade
      ctx.beginPath()
      ctx.moveTo(sx - 34, sy - 42)
      ctx.lineTo(sx, sy)
      ctx.stroke()
    }
  } else if (spec.archetype === "bulwark") {
    ctx.save()
    ctx.translate(src.x, src.y + 8)
    ctx.globalAlpha = fade * 0.92
    const dr = spec.isUltimate ? 104 : 74
    const dg = ctx.createRadialGradient(0, -14, 12, 0, 0, dr)
    dg.addColorStop(0, "rgba(255,232,150,0.08)")
    dg.addColorStop(0.75, "rgba(220,178,78,0.28)")
    dg.addColorStop(1, "rgba(255,220,115,0.68)")
    ctx.fillStyle = dg
    ctx.beginPath()
    ctx.arc(0, 6, dr, Math.PI, 0)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = spec.style === "ult_lianpo" ? "#e05834" : "#f7db86"
    ctx.lineWidth = 3.2
    ctx.stroke()
    ctx.restore()
  } else if (spec.archetype === "quake") {
    const cx = src.x + (t0.x - src.x) * Math.min(1, p * 2.8)
    const g = ctx.createLinearGradient(src.x, src.y, cx, t0.y)
    g.addColorStop(0, "rgba(220,165,65,0)")
    g.addColorStop(1, `rgba(255,198,92,${0.62 * fade})`)
    ctx.strokeStyle = g
    ctx.lineWidth = spec.isUltimate ? 48 * fade : 28 * fade
    ctx.lineCap = "round"
    ctx.beginPath()
    ctx.moveTo(src.x, src.y)
    ctx.lineTo(cx, t0.y)
    ctx.stroke()
    drawSlashArc(ctx, t0.x, t0.y, 44 + p * 64, -1.2, 1.2, spec.palette[0], (spec.isUltimate ? 7 : 4) * fade)
  } else if (spec.archetype === "mist") {
    for (let i = 0; i < 4; i += 1) {
      const fx = t0.x + Math.cos(p * 4 + i * 1.57) * 52
      const fy = t0.y + Math.sin(p * 3.5 + i * 1.57) * 24
      ctx.globalAlpha = fade * 0.48
      ctx.fillStyle = i % 2 === 0 ? "#7a63cf" : "#3a9aa3"
      ctx.beginPath()
      ctx.ellipse(fx, fy, 46, 20, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = fade
    ctx.fillStyle = "#e8dbff"
    ctx.font = "bold 28px serif"
    ctx.textAlign = "center"
    ctx.fillText("？", t0.x, t0.y - 46 - p * 18)
  } else if (spec.kind === "passive") {
    ctx.save()
    ctx.translate(src.x, src.y)
    ctx.rotate(p * 1.8)
    ctx.strokeStyle = `rgba(240,208,108,${fade})`
    ctx.lineWidth = 2.4
    ctx.beginPath()
    ctx.arc(0, 0, 82, 0, Math.PI * 2)
    ctx.stroke()
    ctx.strokeRect(-54, -54, 108, 108)
    ctx.restore()
  } else {
    drawSlashArc(ctx, t0.x, t0.y - 6, 86, -1.35, 0.95, spec.palette[0], 10 * fade, spec.palette[1])
  }
  ctx.restore()
}
