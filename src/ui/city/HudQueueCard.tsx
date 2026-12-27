import type { CSSProperties } from "react"
import { STYLE } from "./tokens.ts"
import type { QueueCardRow } from "./queueCard.ts"

/**
 * WP-63A 主城「營造令」佇列牌：建造／徵募進行中與剛完工各一行，點行即跳對應建築。
 * 只用 STYLE 令牌（深漆木底＋青銅雙框＋暗金完工高亮），零圓角、零半透明色。
 */
export function HudQueueCard({
  rows,
  scale,
  onOpen,
  compact = false,
}: {
  rows: readonly QueueCardRow[]
  scale: number
  onOpen?: (row: QueueCardRow) => void
  compact?: boolean
}) {
  if (rows.length === 0) return null
  const doneCount = rows.filter((row) => row.done).length
  const width = Math.round((compact ? 196 : 244) * scale)

  const panel: CSSProperties = {
    width,
    background: STYLE.panel,
    border: `1px solid ${STYLE.gold}`,
    boxShadow: `inset 0 0 0 2px ${STYLE.border}`,
    fontFamily: STYLE.fontTitle,
    color: STYLE.text,
  }

  return (
    <section data-ui-id="hud_queue_card" data-queue-done-count={doneCount} style={panel}>
      <header
        data-ui-id="hud_queue_head"
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: Math.round(6 * scale),
          padding: `${Math.round(3 * scale)}px ${Math.round(8 * scale)}px`,
          borderBottom: `1px solid ${STYLE.border}`,
          background: STYLE.panelRaise,
          fontSize: Math.max(10, Math.round(11 * scale)),
          letterSpacing: 2,
          color: STYLE.gold,
        }}
      >
        <span>營造令</span>
        <span
          style={{
            fontFamily: STYLE.fontValue,
            fontSize: Math.max(9, Math.round(9 * scale)),
            letterSpacing: 0,
            color: STYLE.textMuted,
          }}
        >
          建造 · 徵募
        </span>
      </header>

      {rows.map((row) => (
        <button
          key={row.key}
          type="button"
          data-ui-id={row.done ? `hud_queue_done_${row.kind}` : `hud_queue_row_${row.target}`}
          data-queue-kind={row.kind}
          data-queue-done={row.done ? "1" : "0"}
          title={`${row.title} ${row.detail}`}
          onClick={() => onOpen?.(row)}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: Math.round(8 * scale),
            width: "100%",
            padding: `${Math.round(3 * scale)}px ${Math.round(8 * scale)}px`,
            background: row.done ? STYLE.panelRaise : STYLE.panel,
            color: row.done ? STYLE.complete : STYLE.text,
            border: "none",
            borderTop: `1px solid ${STYLE.border}`,
            boxShadow: row.done ? `inset 2px 0 0 0 ${STYLE.complete}` : "none",
            fontFamily: STYLE.fontTitle,
            fontSize: Math.max(10, Math.round(12 * scale)),
            textAlign: "left",
            cursor: "pointer",
            whiteSpace: "nowrap",
          }}
        >
          <span
            aria-hidden="true"
            style={{
              color: row.done ? STYLE.complete : STYLE.gold,
              fontSize: Math.max(9, Math.round(10 * scale)),
            }}
          >
            {row.kind === "build" ? "營" : "兵"}
          </span>
          <span data-ui-id={`hud_queue_title_${row.target}`} style={{ flex: "1 1 auto" }}>
            {row.title}
          </span>
          <span
            data-ui-id={`hud_queue_time_${row.target}`}
            style={{
              fontFamily: STYLE.fontValue,
              fontSize: Math.max(10, Math.round(11 * scale)),
              letterSpacing: 0,
              color: row.done ? STYLE.complete : STYLE.textMuted,
            }}
          >
            {row.detail}
          </span>
        </button>
      ))}
    </section>
  )
}
