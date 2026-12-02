/**
 * WP-42 ①：主城活城氛圍 Canvas 疊層（`pointer-events: none`）。
 *
 * 掛在城市世界層之上、HUD 之下；關閉 `cityAtmosphereVfx` 即整個組件卸載、
 * 停 rAF、釋放 canvas（零 CPU 殘留）。
 */

import { useEffect, useRef, useState } from "react"
import { subscribeVfxFlags, vfxOn } from "../config/vfxFlags.ts"
import {
  AMBIENT_ANCHORS,
  CITY_AMBIENT,
  chimneySmokeAt,
  cloudShadowAt,
  colorTempAt,
  petalAt,
  pondRippleAt,
} from "./cityAtmosphere.ts"

export function CityAtmosphereCanvas({ frame }: { frame: { x: number; y: number; w: number; h: number } }) {
  const [enabled, setEnabled] = useState(() => vfxOn("cityAtmosphereVfx"))
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => subscribeVfxFlags(() => setEnabled(vfxOn("cityAtmosphereVfx"))), [])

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
      // 色溫：早晚各一層極淡濾色，夜裡偏青藍。
      const temp = colorTempAt(new Date().getHours())
      ctx.fillStyle = `rgba(${temp.rgb}, ${temp.alpha})`
      ctx.fillRect(0, 0, width, height)
      // 雲影
      for (let index = 0; index < CITY_AMBIENT.clouds; index += 1) {
        const cloud = cloudShadowAt(index, nowMs, width, height)
        ctx.beginPath()
        ctx.ellipse(cloud.x, cloud.y, cloud.rx, cloud.ry, 0, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(26, 18, 12, ${cloud.alpha})`
        ctx.fill()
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
      // 桃花瓣
      for (let index = 0; index < CITY_AMBIENT.petals; index += 1) {
        const petal = petalAt(index, nowMs, width, height)
        ctx.save()
        ctx.translate(petal.x, petal.y)
        ctx.rotate(petal.rot)
        ctx.beginPath()
        ctx.ellipse(0, 0, petal.size, petal.size * 0.6, 0, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(214, 150, 160, ${petal.alpha})`
        ctx.fill()
        ctx.restore()
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [enabled, frame.w, frame.h])

  if (!enabled) return null
  return (
    <canvas
      ref={canvasRef}
      data-ui-id="city_atmosphere"
      aria-hidden
      style={{
        position: "absolute",
        left: frame.x,
        top: frame.y,
        width: frame.w,
        height: frame.h,
        pointerEvents: "none",
        zIndex: 30,
        mixBlendMode: "multiply",
      }}
    />
  )
}

/** 除錯用：目前氛圍層會畫的工坊／池／林錨點（給測試與 dev 面板）。 */
export const ATMOSPHERE_ANCHORS = AMBIENT_ANCHORS
