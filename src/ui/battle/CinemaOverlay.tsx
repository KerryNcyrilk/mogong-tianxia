/**
 * WP-41B 演出疊層：武將大招水墨 Cut-in、開戰「戰鼓三響＋大印」。
 *
 * 純前端絕對定位層（pointer-events: none），全部讀 `battleCinemaVfx` 開關；
 * 關閉時 component 直接回 null，唔會起 rAF、亦唔會遮任何點擊。
 */

import { useEffect, useRef, useState } from "react"
import { portraitOf } from "../../art/portraits.ts"

import { CUTIN_TOTAL_MS, cinemaEnabled, cutinPose } from "../../vfx/cinema.ts"
import { DRUM_TOTAL_MS, VICTORY_TOTAL_MS, drumPose, victoryPose, victoryTitle } from "../../vfx/ritual.ts"

type CutinInfo = { generalId: string; name: string; line: string; system: "brawler" | "strategist" }

const GOLD = "#C9A227"
const PAPER = "#E8DCC0"
const INK = "#1A120C"

/** 逐幀時鐘：start 後每幀回傳 elapsed，結束即停。 */
function useClock(active: boolean, totalMs: number): number {
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    if (!active) return
    let raf = 0
    const start = performance.now()
    setElapsed(0)
    const tick = () => {
      const now = performance.now() - start
      setElapsed(Math.min(totalMs, now))
      if (now < totalMs) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [active, totalMs])
  return elapsed
}

export function CutinOverlay({ cutin, onDone }: { cutin: (CutinInfo & { key: number }) | null; onDone?: () => void }) {
  const active = cutin != null && cinemaEnabled()
  const elapsed = useClock(active, CUTIN_TOTAL_MS)
  const doneRef = useRef(false)
  useEffect(() => {
    if (!active) return
    doneRef.current = false
  }, [cutin?.key, active])
  useEffect(() => {
    if (!active || elapsed < CUTIN_TOTAL_MS || doneRef.current) return
    doneRef.current = true
    onDone?.()
  }, [active, elapsed, onDone])
  if (!active || !cutin) return null
  const pose = cutinPose(elapsed)
  if (!pose.active) return null
  const name = cutin.name
  const shown = name.slice(0, Math.max(0, Math.ceil(name.length * pose.name)))
  return (
    <div
      data-ui-id="battle_cutin"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 140,
        pointerEvents: "none",
        overflow: "hidden",
        background: `rgba(10, 8, 6, ${pose.dim * pose.fade})`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {/* 立繪：由右側切入，水墨壓色 */}
      <img
        src={portraitOf(cutin.generalId, cutin.system)}
        alt=""
        style={{
          position: "absolute",
          right: "6%",
          bottom: 0,
          height: "88%",
          opacity: 0.9 * pose.fade,
          transform: `translateX(${(1 - Math.min(1, Math.max(0, pose.sweep))) * 18}%)`,
          filter: "grayscale(0.35) contrast(1.1)",
        }}
      />
      {/* 水墨筆刷橫掃 */}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: "34%",
          height: "26%",
          width: `${Math.max(0, Math.min(1, pose.sweep < 0 ? 0 : pose.sweep)) * 100}%`,
          background: `linear-gradient(90deg, rgba(26,18,12,0) 0%, rgba(26,18,12,0.82) 18%, rgba(26,18,12,0.95) 100%)`,
          opacity: pose.fade,
        }}
      />
      {/* 招式名：燙金毛筆大字疾劃 */}
      <div style={{ position: "absolute", left: "8%", bottom: "26%", maxWidth: "62%" }}>
        <p
          style={{
            margin: 0,
            color: GOLD,
            fontFamily: "var(--font-title, serif)",
            fontSize: "min(9vw, 76px)",
            letterSpacing: "0.06em",
            textShadow: `0 0 2px ${INK}, 0 3px 0 rgba(0,0,0,0.45)`,
            opacity: pose.name > 0 ? pose.fade : 0,
            whiteSpace: "nowrap",
          }}
        >
          {shown}
        </p>
        <p
          style={{
            margin: "6px 0 0",
            color: PAPER,
            fontSize: 15,
            letterSpacing: "0.2em",
            opacity: pose.name >= 1 ? pose.fade : 0,
          }}
        >
          {cutin.line}
        </p>
      </div>
    </div>
  )
}

/** 開戰：戰鼓三響＋金墨「開戰」大印砸落。只播一次，逾時自動收。 */
export function DrumSealOverlay({ playKey }: { playKey: number }) {
  const [running, setRunning] = useState(false)
  const elapsed = useClock(running, DRUM_TOTAL_MS)
  useEffect(() => {
    if (!cinemaEnabled()) return
    setRunning(true)
  }, [playKey])
  useEffect(() => {
    if (elapsed >= DRUM_TOTAL_MS) setRunning(false)
  }, [elapsed])
  if (!cinemaEnabled() || !running) return null
  const pose = drumPose(elapsed)
  if (!pose.active) return null
  const pulseScale = 0.6 + (1 - pose.pulse) * 2.4
  return (
    <div data-ui-id="battle_drum" style={{ position: "absolute", inset: 0, zIndex: 139, pointerEvents: "none", overflow: "hidden" }}>
      {pose.seal < 0 ? (
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
          {[0, 1, 2].map((index) => (
            <span
              key={index}
              style={{
                position: "absolute",
                width: 120,
                height: 120,
                borderRadius: "50%",
                border: `2px solid rgba(201,162,39,${0.5 * (index === pose.beats - 1 ? pose.pulse : 0)})`,
                transform: `scale(${index === pose.beats - 1 ? pulseScale : 1})`,
                opacity: index === pose.beats - 1 ? pose.pulse : 0,
              }}
            />
          ))}
          <span style={{ color: PAPER, fontFamily: "var(--font-title, serif)", fontSize: 22, letterSpacing: "0.5em", opacity: 0.8 }}>
            {"戰鼓三響".slice(0, pose.beats)}
          </span>
        </div>
      ) : (
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div
            style={{
              padding: "18px 42px",
              border: `6px double ${GOLD}`,
              background: `rgba(26,18,12,${0.88 * pose.fade})`,
              transform: `scale(${1 + (1 - pose.seal) * 1.6}) rotate(-4deg)`,
              opacity: Math.min(1, pose.seal * 1.6) * pose.fade,
            }}
          >
            <span style={{ color: GOLD, fontFamily: "var(--font-title, serif)", fontSize: 54, letterSpacing: "0.12em" }}>開戰</span>
          </div>
        </div>
      )}
      <div style={{ position: "absolute", inset: 0, boxShadow: `inset 0 0 ${8 + pose.shake * 4}px rgba(0,0,0,0.55)` }} />
    </div>
  )
}


/** 結算：「大獲全勝」玉璽蓋章；金／暗金掉落另開光柱與開箱閃光。 */
export function VictorySealOverlay({ outcome, beam }: { outcome: "win" | "lose" | "retreat"; beam: "gold" | "darkgold" | null }) {
  const [running, setRunning] = useState(false)
  const elapsed = useClock(running, VICTORY_TOTAL_MS)
  useEffect(() => {
    if (!cinemaEnabled()) return
    setRunning(true)
  }, [outcome, beam])
  if (!cinemaEnabled() || !running) return null
  const pose = victoryPose(elapsed)
  if (!pose.active && pose.alpha <= 0) return null
  const beamColor = beam === "darkgold" ? "#C9A227" : "#E8DCC0"
  return (
    <div data-ui-id="settle_seal" style={{ position: "absolute", inset: 0, zIndex: 150, pointerEvents: "none", overflow: "hidden" }}>
      {beam ? (
        <>
          <div
            style={{
              position: "absolute",
              left: "50%",
              top: 0,
              width: 160,
              height: "100%",
              marginLeft: -80,
              background: `linear-gradient(180deg, rgba(201,162,39,0) 0%, ${beamColor} 55%, rgba(201,162,39,0) 100%)`,
              opacity: 0.16 * pose.alpha,
              filter: "blur(6px)",
            }}
          />
          <div
            style={{
              position: "absolute",
              left: "50%",
              top: "44%",
              width: 26,
              height: 26,
              marginLeft: -13,
              borderRadius: 4,
              background: beamColor,
              boxShadow: `0 0 26px 10px ${beamColor}`,
              opacity: Math.min(1, pose.drop * 1.4) * pose.alpha,
            }}
          />
        </>
      ) : null}
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "38%",
          transform: `translate(-50%, -50%) scale(${1.9 - 0.9 * pose.drop}) rotate(-6deg)`,
          opacity: pose.alpha,
          padding: "10px 22px",
          border: `5px double ${outcome === "win" ? GOLD : "#A5342A"}`,
          background: "rgba(26,18,12,0.7)",
        }}
      >
        <span
          style={{
            color: outcome === "win" ? GOLD : "#C0392B",
            fontFamily: "var(--font-title, serif)",
            fontSize: 62,
            letterSpacing: "0.1em",
            textShadow: `0 0 2px ${INK}, 0 4px 0 rgba(0,0,0,0.4)`,
            whiteSpace: "nowrap",
          }}
        >
          {victoryTitle(outcome)}
        </span>
      </div>
    </div>
  )
}
