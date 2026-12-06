/**
 * WP-42 ①：主城活城氛圍 Canvas 疊層（`pointer-events: none`）。
 *
 * 掛在城市世界層之上、HUD 之下；關閉 `cityAtmosphereVfx` 即整個組件卸載、
 * 停 rAF、釋放 canvas（零 CPU 殘留）。
 */

import { useEffect, useRef, useState } from "react"
import { subscribeVfxFlags, vfxOn } from "../config/vfxFlags.ts"
import type { Season } from "../config/seasons.ts"
import { currentSeason, subscribeOverrides } from "../dev/devOverrides.ts"
import {
  AMBIENT_ANCHORS,
  CITY_AMBIENT,
  CITY_SEASON_PARTICLE_COUNT,
  chimneySmokeAt,
  cloudShadowAt,
  colorTempAt,
  pondRippleAt,
  seasonParticleAt,
  seasonTintOf,
  winterMistAt,
} from "./cityAtmosphere.ts"

/** 把整框濾色層的四邊淡出，避免在核心框邊界留下硬色邊。 */
function featherTintEdges(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const fade = 180
  ctx.save()
  ctx.globalCompositeOperation = "destination-out"
  const edges: Array<[number, number, number, number, [number, number, number, number]]> = [
    [0, 0, width, fade, [0, 0, 0, fade]],
    [0, height - fade, width, fade, [0, height - fade, 0, height]],
    [0, 0, fade, height, [0, 0, fade, 0]],
    [width - fade, 0, fade, height, [width - fade, 0, width, 0]],
  ]
  for (const [x, y, w, h, [x0, y0, x1, y1]] of edges) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1)
    g.addColorStop(0, "rgba(0,0,0,0.9)")
    g.addColorStop(1, "rgba(0,0,0,0)")
    ctx.fillStyle = g
    ctx.fillRect(x, y, w, h)
  }
  ctx.restore()
}

export function CityAtmosphereCanvas({
  frame,
  season,
}: {
  frame: { x: number; y: number; w: number; h: number }
  season?: Season
}) {
  const [enabled, setEnabled] = useState(() => vfxOn("cityAtmosphereVfx"))
  const [overrideTick, setOverrideTick] = useState(0)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => subscribeVfxFlags(() => setEnabled(vfxOn("cityAtmosphereVfx"))), [])
  useEffect(() => subscribeOverrides(() => setOverrideTick((v) => v + 1)), [])
  const activeSeason = season ?? currentSeason()
  void overrideTick

  useEffect(() => {
    if (!enabled) return
    const canvas = canvasRef.current
    if (!canvas || frame.w <= 0 || frame.h <= 0) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    const dpr = Math.min(2, typeof window === "undefined" ? 1 : window.devicePixelRatio || 1)
    canvas.width = Math.round(frame.w * dpr)
    canvas.height = Math.round(frame.h * dpr)
    let raf = 0
    const draw = (nowMs: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, frame.w, frame.h)
      const width = frame.w
      const height = frame.h
      // 色溫：早晚濾色＋天時四季微色溫（冬季冷調、夏秋暖金、春柔粉）。
      const temp = colorTempAt(new Date().getHours())
      ctx.fillStyle = `rgba(${temp.rgb}, ${temp.alpha * 0.55})`
      ctx.fillRect(0, 0, width, height)
      const sTint = seasonTintOf(activeSeason)
      ctx.fillStyle = `rgba(${sTint.rgb}, ${sTint.alpha})`
      ctx.fillRect(0, 0, width, height)
      // 濾色只覆蓋核心框，硬邊會在左右接縫變成一條色帶；四邊 180px 淡出，
      // 讓色溫自然溶入外側超寬 pano 延伸段。
      featherTintEdges(ctx, width, height)
      // 雲影
      for (let index = 0; index < CITY_AMBIENT.clouds; index += 1) {
        const cloud = cloudShadowAt(index, nowMs, width, height)
        ctx.beginPath()
        ctx.ellipse(cloud.x, cloud.y, cloud.rx, cloud.ry, 0, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(26, 18, 12, ${cloud.alpha})`
        ctx.fill()
      }
      // 冬季冷調薄霧
      if (activeSeason === "winter") {
        for (let index = 0; index < 3; index += 1) {
          const mist = winterMistAt(index, nowMs, width, height)
          ctx.beginPath()
          ctx.ellipse(mist.x, mist.y, mist.rx, mist.ry, 0, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(218, 234, 250, ${mist.alpha})`
          ctx.fill()
        }
      }
      // 工坊煙囪
      for (let index = 0; index < CITY_AMBIENT.smoke; index += 1) {
        const smoke = chimneySmokeAt(index, nowMs, width, height)
        ctx.beginPath()
        ctx.arc(smoke.x, smoke.y, smoke.r, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(156, 143, 120, ${smoke.alpha})`
        ctx.fill()
      }
      // 池塘反光波紋
      for (let index = 0; index < CITY_AMBIENT.ripples; index += 1) {
        const ripple = pondRippleAt(index, nowMs, width, height)
        ctx.beginPath()
        ctx.ellipse(ripple.x, ripple.y, ripple.rx, ripple.ry, 0, 0, Math.PI * 2)
        ctx.strokeStyle = `rgba(232, 220, 192, ${ripple.alpha})`
        ctx.lineWidth = 1
        ctx.stroke()
      }
      // 四季氛圍粒子（春桃花瓣／夏日微塵／秋金楓葉／冬細雪）
      const count = CITY_SEASON_PARTICLE_COUNT[activeSeason]
      for (let index = 0; index < count; index += 1) {
        const particle = seasonParticleAt(activeSeason, index, nowMs, width, height)
        ctx.save()
        ctx.translate(particle.x, particle.y)
        if (particle.rot !== 0) ctx.rotate(particle.rot)
        ctx.beginPath()
        if (particle.kind === "petal" || particle.kind === "maple") {
          ctx.ellipse(0, 0, particle.size, particle.size * 0.58, 0, 0, Math.PI * 2)
        } else {
          ctx.arc(0, 0, particle.size, 0, Math.PI * 2)
        }
        ctx.fillStyle = `rgba(${particle.rgb}, ${particle.alpha})`
        ctx.fill()
        ctx.restore()
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [enabled, frame.w, frame.h, activeSeason])

  if (!enabled) return null
  return (
    <canvas
      ref={canvasRef}
      data-ui-id="city_atmosphere"
      data-season={activeSeason}
      aria-hidden
      style={{
        position: "absolute",
        left: frame.x,
        top: frame.y,
        width: frame.w,
        height: frame.h,
        pointerEvents: "none",
        zIndex: 30,
      }}
    />
  )
}

/** 除錯用：目前氛圍層會畫的工坊／池／林錨點（給測試與 dev 面板）。 */
export const ATMOSPHERE_ANCHORS = AMBIENT_ANCHORS
