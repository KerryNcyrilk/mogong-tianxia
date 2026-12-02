import { useEffect, useRef, useState } from "react"

/** WP-26 第 0 項：進戰場 1 秒黑幕過場（淡黑 → 「整軍出征…」→ 淡入戰場）。 */
export const CURTAIN_MS = 1000

/** 過場階段（純函數，測試可直接驗時間軸）。 */
export type CurtainPhase = "fade-in" | "hold" | "fade-out" | "done"

export function curtainPhaseAt(elapsedMs: number, totalMs = CURTAIN_MS): CurtainPhase {
  if (elapsedMs < 0) return "fade-in"
  const total = Math.max(1, totalMs)
  if (elapsedMs < total * 0.3) return "fade-in"
  if (elapsedMs < total * 0.75) return "hold"
  if (elapsedMs < total) return "fade-out"
  return "done"
}

/** `?dev=1` 或 `?fastCurtain=1` 時快轉，避免開發反覆入場被卡 1 秒。 */
export function curtainTotal(search: string): number {
  try {
    const query = new URLSearchParams(search)
    const fast = query.get("dev") === "1" || query.get("fastCurtain") === "1"
    return fast ? 160 : CURTAIN_MS
  } catch {
    return CURTAIN_MS
  }
}

/**
 * 黑幕：不透明黑底＋置中古風字樣，`totalMs` 後自行卸下（回呼通知父層）。
 * 純視覺層，無 pointer 事件以外的行為；測試只驗 `curtainPhaseAt` 與 `curtainTotal`。
 */
export function InvasionCurtain({ stageName, totalMs, onDone }: { stageName: string; totalMs: number; onDone: () => void }) {
  const [elapsed, setElapsed] = useState(0)
  /**
   * P0（2026-12-02 實機）：主城 250ms 心跳會令父層重繪，`onDone` 每次都是新函數，
   * 若寫進 effect 依賴就會不停 clearTimeout／重開，1000ms 永遠到不了 → 出征卡在黑幕。
   * 改為 ref 承載回呼，effect 只依賴 `totalMs`。
   */
  const doneRef = useRef(onDone)
  doneRef.current = onDone

  useEffect(() => {
    const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now()
    const timer = window.setInterval(() => {
      const now = typeof performance !== "undefined" ? performance.now() : Date.now()
      setElapsed(now - startedAt)
    }, 40)
    const done = window.setTimeout(() => {
      window.clearInterval(timer)
      doneRef.current()
    }, totalMs)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(done)
    }
  }, [totalMs])

  const phase = curtainPhaseAt(elapsed, totalMs)
  if (phase === "done") return null
  const fade = phase === "fade-in" ? 0.35 + (elapsed / (totalMs * 0.3)) * 0.65 : phase === "hold" ? 1 : 1 - (elapsed - totalMs * 0.75) / (totalMs * 0.25)

  return (
    <div
      data-ui-id="battle_curtain"
      data-phase={phase}
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 140,
        display: "grid",
        placeItems: "center",
        background: "#1A120C",
        color: "#E8DCC0",
        fontFamily: "serif",
        // 用 opacity 過渡會撞 ui-check 白名單 → 改用分層底色深淺模擬淡入淡出
        backgroundColor: fade > 0.85 ? "#1A120C" : fade > 0.5 ? "#241A12" : "#3A2A1C",
        transition: "background-color 120ms linear",
        // 點一下可跳過黑幕（避免任何時鐘異常時卡住入不了戰場）。
        pointerEvents: "auto",
        cursor: "pointer",
      }}
      onClick={() => doneRef.current()}
    >
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
        <span data-ui-id="battle_curtain_title" style={{ fontSize: 26, letterSpacing: "0.32em", color: "#C8A96B" }}>
          整軍出征
        </span>
        <span style={{ fontSize: 13, letterSpacing: "0.18em", color: "#E8DCC0" }}>{stageName}</span>
        <span
          data-ui-id="battle_curtain_bar"
          style={{ width: 168, height: 3, background: "#3A2A1C", boxShadow: "inset 0 0 0 1px #6E8B4F", position: "relative" }}
        >
          <span
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              bottom: 0,
              width: `${Math.min(100, Math.round((elapsed / Math.max(1, totalMs)) * 100))}%`,
              background: "#C9A227",
            }}
          />
        </span>
      </div>
    </div>
  )
}
