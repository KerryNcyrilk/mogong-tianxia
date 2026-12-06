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
 * 黑幕：不透明黑底＋置中古風字樣。
 *
 * P0-BATTLE-PRELOAD（Kerry：「不走後備，要等全部組件準備好才進入戰鬥，
 * 用之前既倒數同 loading 畫面掩蓋佢」）：
 * - `totalMs` 只係最短駐留時間，唔再等於揭幕時刻；
 * - `ready` 未 true 就一直停在 hold，進度條行真實載圖比例，並顯示「兵馬整備」；
 * - ready 之後才淡出，所以玩家第一眼見到的一定是完整棋盤同部隊；
 * - 未 ready 時點擊無效（避免時鐘異常時卡死，ready 後點一下可即時揭幕）。
 */
export function InvasionCurtain({
  stageName,
  totalMs,
  ready = true,
  progress,
  note,
  onDone,
}: {
  stageName: string
  totalMs: number
  /** 全部組件（Pixi 畫布＋全部貼圖）是否已就緒；false 時黑幕不揭。 */
  ready?: boolean
  /** 真實載入進度 0–1。 */
  progress?: number
  /** 額外一行小字（例如失敗原因）。 */
  note?: string
  onDone: () => void
}) {
  const [elapsed, setElapsed] = useState(0)
  /**
   * P0（2026-12-02 實機）：主城 250ms 心跳會令父層重繪，`onDone` 每次都是新函數，
   * 若寫進 effect 依賴就會不停 clearTimeout／重開，1000ms 永遠到不了 → 出征卡在黑幕。
   * 改為 ref 承載回呼，effect 只依賴穩定值。
   */
  const doneRef = useRef(onDone)
  doneRef.current = onDone
  /** 揭幕起點（以 elapsed 記，唔用 wall clock，重繪時可直接算進度）。 */
  const [revealAt, setRevealAt] = useState<number | null>(null)
  const firedRef = useRef(false)

  useEffect(() => {
    const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now()
    const timer = window.setInterval(() => {
      const now = typeof performance !== "undefined" ? performance.now() : Date.now()
      setElapsed(now - startedAt)
    }, 40)
    return () => window.clearInterval(timer)
  }, [])

  const total = Math.max(1, totalMs)
  const minHold = total * 0.75
  const fadeOutMs = Math.max(200, total * 0.25)

  // 就緒且過咗最短駐留 → 記低揭幕起點。
  useEffect(() => {
    if (revealAt !== null || !ready || elapsed < minHold) return
    setRevealAt(elapsed)
  }, [ready, elapsed, minHold, revealAt])

  // 淡出走完 → 通知父層卸幕。
  const revealRatio = revealAt === null ? 0 : Math.min(1, (elapsed - revealAt) / fadeOutMs)
  useEffect(() => {
    if (revealAt === null || revealRatio < 1 || firedRef.current) return
    firedRef.current = true
    doneRef.current()
  }, [revealAt, revealRatio])

  const phase: CurtainPhase =
    revealAt === null ? (elapsed < total * 0.3 ? "fade-in" : "hold") : revealRatio >= 1 ? "done" : "fade-out"
  if (phase === "done") return null
  const fade =
    phase === "fade-in" ? 0.35 + (elapsed / (total * 0.3)) * 0.65 : phase === "hold" ? 1 : 1 - revealRatio
  const loading = !ready
  const shownPct = Math.round(
    Math.max(0, Math.min(1, loading ? Math.min(0.96, progress ?? Math.min(0.9, elapsed / total)) : 1)) * 100,
  )

  return (
    <div
      data-ui-id="battle_curtain"
      data-phase={phase}
      style={{
        position: "absolute",
        inset: 0,
        // 要壓過兵法指南（fixed z150）同戰場 HUD，否則整備期會穿崩見到半成品。
        zIndex: 260,
        display: "grid",
        placeItems: "center",
        background: "#1A120C",
        color: "#E8DCC0",
        fontFamily: "serif",
        // 用 opacity 過渡會撞 ui-check 白名單 → 改用分層底色深淺模擬淡入淡出
        backgroundColor: fade > 0.85 ? "#1A120C" : fade > 0.5 ? "#241A12" : "#3A2A1C",
        transition: "background-color 120ms linear",
        // 點一下可跳過淡出動畫（未就緒時照樣要等，避免半成品入場）。
        pointerEvents: "auto",
        cursor: ready ? "pointer" : "progress",
      }}
      onClick={() => {
        if (!ready || firedRef.current) return
        firedRef.current = true
        doneRef.current()
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
        <span data-ui-id="battle_curtain_title" style={{ fontSize: 26, letterSpacing: "0.32em", color: "#C8A96B" }}>
          整軍出征
        </span>
        <span style={{ fontSize: 13, letterSpacing: "0.18em", color: "#E8DCC0" }}>{stageName}</span>
        <span
          data-ui-id="battle_curtain_status"
          data-loading={loading ? "1" : "0"}
          style={{ fontSize: 12, letterSpacing: "0.2em", color: note ? "#E0A79A" : loading ? "#C9A227" : "#9DB07A" }}
        >
          {note ? "整備受阻" : loading ? `兵馬整備 ${shownPct}%` : "布陣完成"}
        </span>
        {note ? (
          <span style={{ maxWidth: 360, textAlign: "center", fontSize: 12, lineHeight: 1.5, color: "#E0A79A" }}>{note}</span>
        ) : null}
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
              width: `${shownPct}%`,
              background: "#C9A227",
            }}
          />
        </span>
      </div>
    </div>
  )
}
