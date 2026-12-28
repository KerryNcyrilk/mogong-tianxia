import type { CSSProperties } from "react"
import { STYLE } from "./tokens.ts"
import type { QueueCardRow } from "./queueCard.ts"

/**
 * WP-63A 主城「營造令」佇列牌：建造／徵募進行中與剛完工各一行，點行即跳對應建築。
 * 只用 STYLE 令牌（深漆木底＋青銅雙框＋暗金完工高亮），零圓角、零半透明色。
 *
 * 尺寸刻意唔跟隨 map scale 放大：主城左上安全帶只有數十像素高，牌組一放大就壓住礦山／石窟熱區。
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
  // 上限 1.15：2560 視口的 scale 會到 1.9，跟隨放大即撐爆頂部安全帶。
  const s = Math.min(Math.max(scale, 0.8), 1.15)
  const width = Math.round((compact ? 168 : 232) * s)
  const rowH = Math.round(18 * s)
  const headH = Math.round(18 * s)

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
          alignItems: "center",
          justifyContent: "space-between",
          gap: 6,
          height: headH,
          padding: `0 ${Math.round(7 * s)}px`,
          borderBottom: `1px solid ${STYLE.border}`,
          background: STYLE.panelRaise,
          fontSize: Math.max(10, Math.round(11 * s)),
          letterSpacing: 2,
          color: STYLE.gold,
        }}
      >
        <span>營造令</span>
        <span style={{ fontFamily: STYLE.fontValue, fontSize: 9, letterSpacing: 0, color: STYLE.textMuted }}>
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
            gap: Math.round(5 * s),
            width: "100%",
            height: rowH,
            padding: `0 ${Math.round(7 * s)}px`,
            background: row.done ? STYLE.panelRaise : STYLE.panel,
            color: row.done ? STYLE.complete : STYLE.text,
            border: "none",
            borderTop: `1px solid ${STYLE.border}`,
            boxShadow: row.done ? `inset 2px 0 0 0 ${STYLE.complete}` : "none",
            fontFamily: STYLE.fontTitle,
            fontSize: Math.max(10, Math.round(11 * s)),
            textAlign: "left",
            cursor: "pointer",
            whiteSpace: "nowrap",
          }}
        >
          <span aria-hidden="true" style={{ color: row.done ? STYLE.complete : STYLE.gold, fontSize: 11 }}>
            {row.kind === "build" ? "建" : "募"}
          </span>
          <span data-ui-id={`hud_queue_title_${row.target}`} style={{ flex: "1 1 auto", overflow: "hidden" }}>
            {row.title}
          </span>
          <span
            data-ui-id={`hud_queue_time_${row.target}`}
            style={{
              fontFamily: STYLE.fontValue,
              fontSize: Math.max(10, Math.round(10 * s)),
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
