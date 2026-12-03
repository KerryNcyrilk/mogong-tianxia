/**
 * WP-42 ②：資源飛入／數字滾動／欄目彈跳的全域疊層。
 *
 * 由收款動作 `emitJuice()` 觸發：金幣／糧粒沿貝茲弧線飛入左上資源欄，
 * 到欄後數字由 0 滾到本次入帳額、欄目輕微彈跳。全部繪製集中在本檔（Canvas），
 * 唔改 `src/ui/city/**` 任何色規；`uiJuiceVfx` 關閉即卸載兼清空飛行隊列。
 */

import { useEffect, useRef, useState } from "react"
import { subscribeVfxFlags, vfxOn } from "../config/vfxFlags.ts"
import { JUICE_TIMING, barBounce, countUpAt, flyPoint, resourceTargetId } from "./juice.ts"

export interface JuiceDetail {
  kind: "coin" | "food" | "wood" | "iron" | "stone" | "jade"
  amount: number
  /** 出發點（螢幕 px）。 */
  from?: { x: number; y: number }
}

const EVENT_NAME = "mogong:juice"

export function emitJuice(detail: JuiceDetail): void {
  if (typeof window === "undefined") return
  window.dispatchEvent(new CustomEvent<JuiceDetail>(EVENT_NAME, { detail }))
}

/** 取元素中心的螢幕座標（給收款動作當出發點）。 */
export function centerOf(selector: string): { x: number; y: number } | null {
  if (typeof document === "undefined") return null
  return centerOfNode(document.querySelector(selector))
}

/**
 * WP-44 ④：由「當刻被撳的節點」取中心。
 * 捲動面板內用固定 selector 會打中面板外／offscreen 的區塊，飛金由錯的位置起飛；
 * 直接量 click 當刻的 `currentTarget` 就永遠跟住畫面。
 */
export function centerOfNode(node: Element | null | undefined): { x: number; y: number } | null {
  if (!node || typeof node.getBoundingClientRect !== "function") return null
  const rect = node.getBoundingClientRect()
  if (!rect || (rect.width === 0 && rect.height === 0)) return null
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

interface Flight {
  kind: JuiceDetail["kind"]
  amount: number
  from: { x: number; y: number }
  to: { x: number; y: number }
  bornMs: number
  target: HTMLElement | null
}

const TINT: Record<JuiceDetail["kind"], string> = {
  coin: "201, 162, 39",
  food: "143, 191, 106",
  wood: "110, 139, 79",
  iron: "156, 143, 120",
  stone: "107, 98, 90",
  jade: "111, 168, 156",
}

export function JuiceLayer() {
  const [enabled, setEnabled] = useState(() => vfxOn("uiJuiceVfx"))
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const flightsRef = useRef<Flight[]>([])
  const bumpedRef = useRef<Set<HTMLElement>>(new Set())

  useEffect(() => subscribeVfxFlags(() => setEnabled(vfxOn("uiJuiceVfx"))), [])

  useEffect(() => {
    if (!enabled) {
      flightsRef.current = []
      return
    }
    const onJuice = (event: Event) => {
      const detail = (event as CustomEvent<JuiceDetail>).detail
      if (!detail || !Number.isFinite(detail.amount) || detail.amount <= 0) return
      const targetElement = document.querySelector<HTMLElement>(`[data-ui-id="${resourceTargetId(detail.kind)}"]`)
      if (!targetElement) return
      const rect = targetElement.getBoundingClientRect()
      flightsRef.current.push({
        kind: detail.kind,
        amount: Math.round(detail.amount),
        from: detail.from ?? { x: rect.left + rect.width / 2, y: rect.top + rect.height + 80 },
        to: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
        bornMs: performance.now(),
        target: targetElement,
      })
    }
    window.addEventListener(EVENT_NAME, onJuice)
    return () => window.removeEventListener(EVENT_NAME, onJuice)
  }, [enabled])

  useEffect(() => {
    if (!enabled) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const resize = () => {
      canvas.width = Math.round(window.innerWidth * dpr)
      canvas.height = Math.round(window.innerHeight * dpr)
    }
    resize()
    window.addEventListener("resize", resize)
    let raf = 0
    const draw = (nowMs: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)
      const keep: Flight[] = []
      for (const flight of flightsRef.current) {
        const age = nowMs - flight.bornMs
        if (age < JUICE_TIMING.flyMs) {
          const k = age / JUICE_TIMING.flyMs
          // 三粒錯開，唔會一條直線咁呆。
          for (let bead = 0; bead < 3; bead += 1) {
            const t = Math.max(0, Math.min(1, k - bead * 0.06))
            const point = flyPoint(flight.from, flight.to, t, 90 + bead * 14)
            ctx.beginPath()
            ctx.arc(point.x, point.y, 4.2 - bead * 0.7, 0, Math.PI * 2)
            ctx.fillStyle = `rgba(${TINT[flight.kind]}, ${0.9 - bead * 0.22})`
            ctx.fill()
          }
          keep.push(flight)
          continue
        }
        const after = age - JUICE_TIMING.flyMs
        if (after < JUICE_TIMING.countMs) {
          const value = countUpAt(0, flight.amount, after / JUICE_TIMING.countMs)
          ctx.font = "700 15px 'WenQuanYi Micro Hei', sans-serif"
          ctx.textAlign = "center"
          ctx.fillStyle = `rgb(${TINT[flight.kind]})`
          ctx.strokeStyle = "rgba(26, 18, 12, 0.85)"
          ctx.lineWidth = 3
          ctx.strokeText(`+${value}`, flight.to.x, flight.to.y - 12)
          ctx.fillText(`+${value}`, flight.to.x, flight.to.y - 12)
          const bumpTarget = flight.target
          if (bumpTarget && !bumpedRef.current.has(bumpTarget)) {
            bumpedRef.current.add(bumpTarget)
            bumpTarget.style.transformOrigin = "left center"
            bumpTarget.style.transform = `scale(${barBounce(Math.min(1, after / JUICE_TIMING.bounceMs))})`
            window.setTimeout(() => {
              bumpTarget.style.transform = ""
              bumpedRef.current.delete(bumpTarget)
            }, JUICE_TIMING.bounceMs)
          }
          keep.push(flight)
          continue
        }
        if (flight.target) flight.target.style.transform = ""
      }
      flightsRef.current = keep
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener("resize", resize)
      for (const element of bumpedRef.current) element.style.transform = ""
      bumpedRef.current.clear()
    }
  }, [enabled])

  if (!enabled) return null
  return (
    <canvas
      ref={canvasRef}
      data-ui-id="ui_juice"
      aria-hidden
      style={{ position: "fixed", inset: 0, width: "100vw", height: "100vh", pointerEvents: "none", zIndex: 220 }}
    />
  )
}
