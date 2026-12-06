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

export function CityAtmosphereCanvas({
  frame,
  bounds,
  season,
  weather = false,
}: {
  /** 城池核心框（粒子、煙囪、漣漪的座標基準）。 */
  frame: { x: number; y: number; w: number; h: number }
  /** 畫布覆蓋範圍（整個地圖區）；預設等於核心框。 */
  bounds?: { w: number; h: number }
  season?: Season
  /** WP-53B：四季天氣粒子與冬霧只在「起神壇」建成後才播；預設關閉。 */
  weather?: boolean
}) {
  const bw = bounds?.w ?? frame.w
  const bh = bounds?.h ?? frame.h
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
    if (!canvas || frame.w <= 0 || frame.h <= 0 || bw <= 0 || bh <= 0) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    // 畫布拉到整個地圖區：像素量比核心框大 1.5～2.3 倍，dpr 封頂 1，
    // 換取濾色鋪滿延伸段、接縫完全冇邊界。
    const dpr = 1
    canvas.width = Math.round(bw * dpr)
    canvas.height = Math.round(bh * dpr)
    let raf = 0
    const draw = (nowMs: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, bw, bh)
      // 城池座標 → 畫布座標的位移（畫布由地圖區左上起算）
      const ox = frame.x
      const oy = frame.y
      const width = frame.w
      const height = frame.h
      // 色溫：早晚濾色＋天時四季微色溫（冬季冷調、夏秋暖金、春柔粉）。
      const temp = colorTempAt(new Date().getHours())
      ctx.fillStyle = `rgba(${temp.rgb}, ${temp.alpha * 0.55})`
      ctx.fillRect(0, 0, bw, bh)
      const sTint = seasonTintOf(activeSeason)
      ctx.fillStyle = `rgba(${sTint.rgb}, ${sTint.alpha})`
      ctx.fillRect(0, 0, bw, bh)
      // 雲影
      for (let index = 0; index < CITY_AMBIENT.clouds; index += 1) {
        const cloud = cloudShadowAt(index, nowMs, bw, bh)
        ctx.beginPath()
        ctx.ellipse(cloud.x, cloud.y, cloud.rx, cloud.ry, 0, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(26, 18, 12, ${cloud.alpha})`
        ctx.fill()
      }
      // 冬季冷調薄霧（起神壇未建時唔播）
      if (weather && activeSeason === "winter") {
        for (let index = 0; index < 3; index += 1) {
          const mist = winterMistAt(index, nowMs, bw, bh)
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
      const count = weather ? CITY_SEASON_PARTICLE_COUNT[activeSeason] : 0
      for (let index = 0; index < count; index += 1) {
        const particle = seasonParticleAt(activeSeason, index, nowMs, width, height)
        ctx.save()
        ctx.translate(particle.x + ox, particle.y + oy)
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
  }, [enabled, frame.x, frame.y, frame.w, frame.h, bw, bh, activeSeason, weather])

  if (!enabled) return null
  return (
    <canvas
      ref={canvasRef}
      data-ui-id="city_atmosphere"
      data-season={activeSeason}
      aria-hidden
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: bw,
        height: bh,
        pointerEvents: "none",
        zIndex: 30,
      }}
    />
  )
}

/** 除錯用：目前氛圍層會畫的工坊／池／林錨點（給測試與 dev 面板）。 */
export const ATMOSPHERE_ANCHORS = AMBIENT_ANCHORS
