import { useEffect, useRef, useState } from "react"
import type { CityEventVfxCue } from "../config/cityEvents20.ts"
import { subscribeVfxFlags, vfxOn } from "../config/vfxFlags.ts"
import { CITY_EVENT_VFX_DURATION_MS, drawCityEventVfx } from "./cityEventVfx.ts"

/**
 * WP-48B：主城奇遇現場視覺演出疊層（約 1.2 秒）。
 * 獨立 Canvas 繪製於城景層上方；`cityAtmosphereVfx` 關閉時立刻跳過特效並通知開啟卷軸。
 */
export function CityEventVfxOverlay({
  frame,
  cue,
  onComplete,
}: {
  frame: { x: number; y: number; w: number; h: number }
  cue: CityEventVfxCue
  onComplete: () => void
}) {
  const [enabled, setEnabled] = useState(() => vfxOn("cityAtmosphereVfx"))
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const completedRef = useRef(false)
  const onCompleteRef = useRef(onComplete)
  onCompleteRef.current = onComplete

  useEffect(() => subscribeVfxFlags(() => setEnabled(vfxOn("cityAtmosphereVfx"))), [])

  useEffect(() => {
    completedRef.current = false
    if (!enabled) {
      completedRef.current = true
      onCompleteRef.current()
      return
    }
    const canvas = canvasRef.current
    if (!canvas || frame.w <= 0 || frame.h <= 0) {
      const timer = window.setTimeout(() => {
        if (!completedRef.current) {
          completedRef.current = true
          onCompleteRef.current()
        }
      }, CITY_EVENT_VFX_DURATION_MS)
      return () => window.clearTimeout(timer)
    }
    const ctx = canvas.getContext("2d")
    if (!ctx) {
      completedRef.current = true
      onCompleteRef.current()
      return
    }
    const dpr = Math.min(2, typeof window === "undefined" ? 1 : window.devicePixelRatio || 1)
    canvas.width = Math.round(frame.w * dpr)
    canvas.height = Math.round(frame.h * dpr)

    const startMs = performance.now()
    let raf = 0
    const step = (nowMs: number) => {
      const elapsed = nowMs - startMs
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, frame.w, frame.h)
      drawCityEventVfx(ctx, cue, elapsed, frame.w, frame.h, true)
      if (elapsed >= CITY_EVENT_VFX_DURATION_MS) {
        if (!completedRef.current) {
          completedRef.current = true
          onCompleteRef.current()
        }
        return
      }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [cue, enabled, frame.w, frame.h])

  if (!enabled) return null
  return (
    <canvas
      ref={canvasRef}
      data-ui-id="city_event_vfx"
      data-cue={cue}
      aria-hidden
      style={{
        position: "absolute",
        left: frame.x,
        top: frame.y,
        width: frame.w,
        height: frame.h,
        pointerEvents: "none",
        zIndex: 44,
      }}
    />
  )
}
