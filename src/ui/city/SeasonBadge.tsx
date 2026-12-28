import { useState, type CSSProperties } from "react"
import { SEASON_META, getNextSeasonCountdown, type Season } from "../../config/seasons.ts"
import { useSanguoHudActive } from "../../config/uiSkinFlags.ts"
import { STYLE } from "./tokens.ts"

const ACCENT: Readonly<Record<Season, string>> = {
  spring: STYLE.building,
  summer: STYLE.cinnabar,
  autumn: STYLE.complete,
  winter: STYLE.text,
}

/**
 * WP-50 主城「天時節氣牌」：掛於主城安全區左上角（避開左欄、墨門卷宗與右上圓鈕）。
 * 嚴守 ui-check 白名單色票，不使用半透明色語法。
 */
export function SeasonBadge({
  season,
  nowMs,
  scale,
  compact = false,
  overridden = false,
  altarBuilt = false,
  sanguoHud,
  anchored = true,
}: {
  season: Season
  nowMs: number
  scale: number
  compact?: boolean
  overridden?: boolean
  /** WP-55B：起神壇未建成時，任何季節加成數值一律不顯示。 */
  altarBuilt?: boolean
  sanguoHud?: boolean
  /** false：不再自行 absolute 定位，交由外層 HUD 頂欄排版（WP-63A 佇列牌同列）。 */
  anchored?: boolean
}) {
  const skinActive = useSanguoHudActive()
  const isSanguo = sanguoHud ?? skinActive
  const [hovered, setHovered] = useState(false)
  const [pinned, setPinned] = useState(false)
  const expanded = hovered || pinned
  const meta = SEASON_META[season]
  const countdown = getNextSeasonCountdown(nowMs, overridden ? season : null)

  const wrapStyle: CSSProperties = anchored
    ? {
        position: "absolute",
        left: compact ? Math.round(82 * scale) : Math.round(10 * scale),
        top: Math.round(8 * scale),
        zIndex: 42,
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        gap: Math.round(4 * scale),
      }
    : {
        position: "relative",
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        gap: Math.round(4 * scale),
      }

  // WP-56A：未建神壇時純靜態季節牌——無後綴、無箭咀、無 hover／點擊展開。
  if (!altarBuilt) {
    return (
      <div className="sg-season-wrap" style={wrapStyle}>
        <div
          data-ui-id="season_badge"
          data-season={season}
          data-static="true"
          className={isSanguo ? "sg-season-plaque" : undefined}
          style={{
            display: "flex",
            alignItems: "center",
            gap: Math.round(7 * scale),
            minHeight: Math.round(34 * scale),
            padding: `${Math.round(4 * scale)}px ${Math.round(10 * scale)}px`,
            background: STYLE.panel,
            color: STYLE.text,
            border: `1px solid ${STYLE.gold}`,
            boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
            fontFamily: STYLE.fontTitle,
            fontSize: Math.max(11, Math.round(12 * scale)),
            letterSpacing: 1,
            whiteSpace: "nowrap",
          }}
        >
          <span
            aria-hidden="true"
            className={isSanguo ? `sg-season-glyph is-${season}` : undefined}
            style={{
              display: "inline-grid",
              placeItems: "center",
              width: Math.round(20 * scale),
              height: Math.round(20 * scale),
              background: STYLE.panelRaise,
              color: ACCENT[season],
              border: `1px solid ${STYLE.gold}`,
              fontSize: Math.max(11, Math.round(12 * scale)),
              lineHeight: 1,
            }}
          >
            {meta.glyph}
          </span>
          <span style={{ color: STYLE.gold }}>{meta.shortName}</span>
        </div>
      </div>
    )
  }

  return (
    <div
      className="sg-season-wrap"
      style={wrapStyle}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        type="button"
        data-ui-id="season_badge"
        data-season={season}
        className={isSanguo ? "sg-season-plaque" : undefined}
        aria-expanded={expanded}
        aria-label={`${meta.title}，${countdown.label}`}
        onClick={() => setPinned((value) => !value)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: Math.round(7 * scale),
          minHeight: Math.round(34 * scale),
          padding: `${Math.round(4 * scale)}px ${Math.round(10 * scale)}px`,
          background: STYLE.panel,
          color: STYLE.text,
          border: `1px solid ${STYLE.gold}`,
          boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
          fontFamily: STYLE.fontTitle,
          fontSize: Math.max(11, Math.round(12 * scale)),
          letterSpacing: 1,
          cursor: "pointer",
          whiteSpace: "nowrap",
        }}
      >
        <span
          aria-hidden="true"
          className={isSanguo ? `sg-season-glyph is-${season}` : undefined}
          style={{
            display: "inline-grid",
            placeItems: "center",
            width: Math.round(20 * scale),
            height: Math.round(20 * scale),
            background: STYLE.panelRaise,
            color: ACCENT[season],
            border: `1px solid ${STYLE.gold}`,
            fontSize: Math.max(11, Math.round(12 * scale)),
            lineHeight: 1,
          }}
        >
          {meta.glyph}
        </span>
        <span style={{ color: STYLE.gold }}>{meta.title}</span>
        <span
          style={{
            fontFamily: STYLE.fontValue,
            fontSize: Math.max(10, Math.round(10 * scale)),
            color: STYLE.textMuted,
          }}
        >
          {expanded ? "▾" : "▸"}
        </span>
      </button>

      {expanded ? (
        <div
          data-ui-id="season_badge_detail"
          className={isSanguo ? "sg-season-detail" : undefined}
          style={{
            minWidth: Math.round(236 * scale),
            maxWidth: Math.round(290 * scale),
            padding: `${Math.round(8 * scale)}px ${Math.round(10 * scale)}px`,
            background: STYLE.panel,
            color: STYLE.text,
            border: `1px solid ${STYLE.gold}`,
            boxShadow: `inset 0 0 0 2px ${STYLE.border}`,
            fontFamily: STYLE.fontTitle,
            fontSize: Math.max(11, Math.round(11 * scale)),
            lineHeight: 1.55,
          }}
        >
          <div style={{ color: STYLE.gold, fontSize: Math.max(12, Math.round(13 * scale)), marginBottom: 4 }}>
            {meta.title}
            {overridden ? (
              <span style={{ marginLeft: 6, fontSize: 10, color: STYLE.complete, fontFamily: STYLE.fontValue }}>
                開發鎖定
              </span>
            ) : null}
          </div>
          {altarBuilt ? (
            <>
              {meta.effects.map((effect) => (
                <div key={effect} style={{ fontFamily: STYLE.fontValue, color: STYLE.text }}>
                  · {effect}
                </div>
              ))}
            </>
          ) : (
            <div
              data-ui-id="season_altar_locked"
              style={{ fontFamily: STYLE.fontValue, color: STYLE.textMuted, lineHeight: 1.6 }}
            >
              未建成【起神壇】，天時庇佑尚未開啟。
            </div>
          )}
          {altarBuilt ? (
          <div
            data-ui-id="season_countdown"
            style={{
              marginTop: 6,
              paddingTop: 5,
              borderTop: `1px solid ${STYLE.border}`,
              fontFamily: STYLE.fontValue,
              fontSize: Math.max(10, Math.round(11 * scale)),
              color: STYLE.textMuted,
            }}
          >
            {countdown.label}
          </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
