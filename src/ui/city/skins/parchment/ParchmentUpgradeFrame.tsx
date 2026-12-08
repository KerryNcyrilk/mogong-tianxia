import type { ReactNode } from "react"

/**
 * WP-54A：羊皮紙＋深木＋青銅包角共用升級框。
 * 純展示組件：只收已算好的文案與數值，不碰任何升級／資源／解鎖邏輯。
 * 色票與層次對齊《官府升級 UI 復現規格書》；本目錄只可在 `parchmentUpgradeUi` 開啟時掛載。
 */
export const PARCHMENT = {
  paper: "#DDCEBA",
  paperShade: "#D2C1A9",
  wood: "#3E2A20",
  woodHighlight: "#6B4A35",
  bronze: "#3F3B2E",
  bronzeEdge: "#8A7F5C",
  plaque: "#505142",
  gold: "#D8C27A",
  ink: "#4A3B2C",
  value: "#3E5641",
  warn: "#A63A2E",
  statCell: "#C9B8A1",
  buttonOff: "#4A3226",
  buttonOn: "#80623A",
  timer: "#75634F",
  insetDark: "#2A1C14",
  insetLight: "#F0E4D0",
} as const

const SERIF = '"Noto Serif TC", "Source Han Serif TC", "Songti TC", serif'

export interface ParchmentCostRow {
  key: string
  label: string
  need: number
  have: number
}

export interface ParchmentStatCell {
  label: string
  value: string
}

export function ParchmentUpgradeFrame({
  uiId,
  category,
  title,
  level,
  nextLevel,
  artSrc,
  artFallback,
  secondsText,
  gainLabel,
  gainValue,
  gainNote,
  stats,
  rows,
  costs,
  reason,
  onConfirm,
  onClose,
  scale = 1,
  footerNote,
  aside,
}: {
  uiId: string
  category: string
  title: string
  level: number
  nextLevel: number
  artSrc?: string
  /** 無插畫時的自繪徽章（如書院水墨書卷）；與 artSrc 二選一。 */
  artFallback?: ReactNode
  secondsText: string
  gainLabel: string
  gainValue: string
  gainNote?: string
  stats: ParchmentStatCell[]
  rows: ReactNode[]
  costs: ParchmentCostRow[]
  reason: string | null
  onConfirm: () => void
  onClose: () => void
  scale?: number
  footerNote?: string
  /** 附加內容（如寶塔 1–15 層塔階）；放在右欄「升級後」列表之下。 */
  aside?: ReactNode
}) {
  // WP-56B：羊皮紙升級殼同步收窄至 780 上限，維持緊湊比例。
  const width = Math.round(780 * Math.min(scale, 1))
  const pad = Math.round(26 * scale)
  const short = (row: ParchmentCostRow) => row.have < row.need

  return (
    <section
      data-ui-id={uiId}
      style={{
        position: "relative",
        width,
        maxWidth: "100%",
        maxHeight: "100%",
        boxSizing: "border-box",
        padding: Math.round(10 * scale),
        background: PARCHMENT.wood,
        boxShadow: `inset 0 0 0 ${Math.round(2 * scale)}px ${PARCHMENT.woodHighlight}, inset 0 0 0 ${Math.round(6 * scale)}px ${PARCHMENT.wood}, 0 ${Math.round(6 * scale)}px ${Math.round(18 * scale)}px ${PARCHMENT.insetDark}`,
        fontFamily: SERIF,
        color: PARCHMENT.ink,
      }}
    >
      {/* 四角 L 形青銅包角 */}
      {[
        { left: 0, top: 0 },
        { right: 0, top: 0 },
        { left: 0, bottom: 0 },
        { right: 0, bottom: 0 },
      ].map((corner, index) => (
        <span
          key={index}
          aria-hidden="true"
          style={{
            position: "absolute",
            width: Math.round(26 * scale),
            height: Math.round(26 * scale),
            background: PARCHMENT.bronze,
            boxShadow: `inset 0 0 0 ${Math.round(1 * scale)}px ${PARCHMENT.bronzeEdge}`,
            pointerEvents: "none",
            ...corner,
          }}
        />
      ))}

      <div
        style={{
          position: "relative",
          background: `linear-gradient(160deg, ${PARCHMENT.paper} 0%, ${PARCHMENT.paper} 58%, ${PARCHMENT.paperShade} 100%)`,
          boxShadow: `inset 0 0 0 ${Math.round(1 * scale)}px ${PARCHMENT.woodHighlight}, inset 0 0 ${Math.round(24 * scale)}px ${PARCHMENT.paperShade}`,
          padding: `${Math.round(20 * scale)}px ${pad}px ${Math.round(16 * scale)}px`,
        }}
      >
        {/* 頂部牌匾 */}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            marginBottom: Math.round(10 * scale),
          }}
        >
          <div
            data-ui-id={`${uiId}_plaque`}
            style={{
              minWidth: Math.round(220 * scale),
              padding: `${Math.round(5 * scale)}px ${Math.round(30 * scale)}px`,
              background: PARCHMENT.plaque,
              color: PARCHMENT.gold,
              fontFamily: SERIF,
              fontSize: Math.round(18 * scale),
              letterSpacing: Math.round(3 * scale),
              textAlign: "center",
              clipPath: "polygon(7% 0, 93% 0, 100% 50%, 93% 100%, 7% 100%, 0 50%)",
              boxShadow: `inset 0 0 0 ${Math.round(1 * scale)}px ${PARCHMENT.bronzeEdge}`,
            }}
          >
            {title}
          </div>
        </div>

        {/* 頂部資訊列 */}
        <div style={{ display: "flex", alignItems: "center", gap: Math.round(10 * scale) }}>
          {artSrc ? (
            <img
              src={artSrc}
              alt=""
              style={{
                width: Math.round(56 * scale),
                height: Math.round(56 * scale),
                objectFit: "cover",
                boxShadow: `0 0 0 ${Math.round(2 * scale)}px ${PARCHMENT.wood}, 0 0 0 ${Math.round(3 * scale)}px ${PARCHMENT.bronzeEdge}`,
                background: PARCHMENT.paperShade,
                flex: "0 0 auto",
              }}
            />
          ) : (
            artFallback ?? null
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: Math.round(4 * scale), minWidth: 0 }}>
            <span style={{ fontSize: Math.round(11 * scale), letterSpacing: Math.round(1 * scale), color: PARCHMENT.value }}>
              {category}
            </span>
            <span
              data-ui-id={`${uiId}_level`}
              style={{
                fontSize: Math.round(13 * scale),
                color: PARCHMENT.ink,
                padding: `${Math.round(1 * scale)}px ${Math.round(8 * scale)}px`,
                background: PARCHMENT.statCell,
                boxShadow: `inset 0 0 0 ${Math.round(1 * scale)}px ${PARCHMENT.woodHighlight}`,
                alignSelf: "flex-start",
              }}
            >
              Lv.{level} → Lv.{nextLevel}
            </span>
          </div>
          <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: Math.round(8 * scale) }}>
            <span
              data-ui-id={`${uiId}_timer`}
              style={{
                minWidth: Math.round(92 * scale),
                textAlign: "center",
                padding: `${Math.round(4 * scale)}px ${Math.round(10 * scale)}px`,
                background: PARCHMENT.timer,
                color: PARCHMENT.paper,
                fontSize: Math.round(12 * scale),
                letterSpacing: Math.round(1 * scale),
                boxShadow: `inset 0 0 0 ${Math.round(1 * scale)}px ${PARCHMENT.bronzeEdge}`,
              }}
            >
              {secondsText}
            </span>
            <button
              type="button"
              data-ui-id={`${uiId}_close`}
              onClick={onClose}
              title="關閉"
              style={{
                width: Math.round(28 * scale),
                height: Math.round(28 * scale),
                background: PARCHMENT.paper,
                color: PARCHMENT.wood,
                border: 0,
                boxShadow: `inset 0 0 0 ${Math.round(1 * scale)}px ${PARCHMENT.gold}, inset 0 0 0 ${Math.round(3 * scale)}px ${PARCHMENT.wood}`,
                fontFamily: SERIF,
                fontSize: Math.round(13 * scale),
                cursor: "pointer",
              }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* 中央：主屬性 ＋ 統計格 ／ 升級後列表 */}
        <div style={{ display: "flex", gap: Math.round(14 * scale), marginTop: Math.round(14 * scale), alignItems: "stretch" }}>
          <div
            style={{
              flex: `0 0 ${Math.round(300 * scale)}px`,
              padding: Math.round(12 * scale),
              background: PARCHMENT.paperShade,
              boxShadow: `inset 0 0 0 ${Math.round(1 * scale)}px ${PARCHMENT.woodHighlight}`,
            }}
          >
            <div style={{ fontSize: Math.round(11 * scale), letterSpacing: Math.round(1 * scale), color: PARCHMENT.ink }}>{gainLabel}</div>
            <div
              data-ui-id={`${uiId}_gain`}
              style={{ fontSize: Math.round(30 * scale), lineHeight: 1.15, color: PARCHMENT.value, fontWeight: 700 }}
            >
              {gainValue}
            </div>
            {gainNote ? (
              <div style={{ fontSize: Math.round(11 * scale), color: PARCHMENT.ink, marginTop: Math.round(2 * scale) }}>{gainNote}</div>
            ) : null}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: Math.round(6 * scale),
                marginTop: Math.round(10 * scale),
              }}
            >
              {stats.slice(0, 4).map((cell) => (
                <div
                  key={cell.label}
                  style={{
                    background: PARCHMENT.statCell,
                    padding: `${Math.round(6 * scale)}px ${Math.round(8 * scale)}px`,
                    boxShadow: `inset 0 0 0 ${Math.round(1 * scale)}px ${PARCHMENT.woodHighlight}`,
                  }}
                >
                  <div style={{ fontSize: Math.round(10 * scale), color: PARCHMENT.ink }}>{cell.label}</div>
                  <div style={{ fontSize: Math.round(14 * scale), color: PARCHMENT.value, fontWeight: 700 }}>{cell.value}</div>
                </div>
              ))}
            </div>
          </div>

          <div
            style={{
              flex: "1 1 auto",
              minWidth: 0,
              display: "flex",
              flexDirection: "column",
              boxShadow: `inset 0 0 0 ${Math.round(1 * scale)}px ${PARCHMENT.wood}`,
              background: PARCHMENT.wood,
            }}
          >
            <div
              data-ui-id={`${uiId}_tab`}
              style={{
                alignSelf: "flex-start",
                padding: `${Math.round(3 * scale)}px ${Math.round(14 * scale)}px`,
                background: PARCHMENT.wood,
                color: PARCHMENT.gold,
                fontSize: Math.round(11 * scale),
                letterSpacing: Math.round(1 * scale),
              }}
            >
              升級後
            </div>
            <div
              style={{
                flex: "1 1 auto",
                background: PARCHMENT.paperShade,
                padding: `${Math.round(8 * scale)}px ${Math.round(12 * scale)}px`,
                display: "flex",
                flexDirection: "column",
                gap: Math.round(6 * scale),
                fontSize: Math.round(12 * scale),
                color: PARCHMENT.ink,
              }}
            >
              {rows.map((row, index) => (
                <div key={index} style={{ display: "flex", gap: Math.round(8 * scale), lineHeight: 1.5 }}>
                  <span style={{ color: PARCHMENT.gold, flex: "0 0 auto" }}>◆</span>
                  <span style={{ minWidth: 0 }}>{row}</span>
                </div>
              ))}
              {aside}
            </div>
          </div>
        </div>

        {/* 資源需求 */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(auto-fit, minmax(${Math.round(110 * scale)}px, 1fr))`,
            gap: Math.round(8 * scale),
            marginTop: Math.round(12 * scale),
          }}
        >
          {costs.map((row) => {
            const isShort = short(row)
            return (
              <div
                key={row.key}
                data-ui-id={`${uiId}_cost_${row.key}`}
                style={{
                  background: PARCHMENT.statCell,
                  boxShadow: `inset 0 0 0 ${Math.round(1 * scale)}px ${isShort ? PARCHMENT.warn : PARCHMENT.woodHighlight}`,
                  padding: `${Math.round(6 * scale)}px ${Math.round(8 * scale)}px`,
                }}
              >
                <div style={{ fontSize: Math.round(10 * scale), color: PARCHMENT.ink }}>{row.label}</div>
                <div style={{ fontSize: Math.round(13 * scale), color: isShort ? PARCHMENT.warn : PARCHMENT.value, fontWeight: 700 }}>
                  {row.need.toLocaleString()}
                  {isShort ? " · 不足" : ""}
                </div>
              </div>
            )
          })}
        </div>

        {/* 底部主按鈕 */}
        <div style={{ marginTop: Math.round(12 * scale) }}>
          <button
            type="button"
            data-ui-id={`${uiId}_confirm`}
            disabled={Boolean(reason)}
            onClick={onConfirm}
            style={{
              width: "100%",
              minHeight: Math.round(40 * scale),
              background: reason ? PARCHMENT.buttonOff : PARCHMENT.buttonOn,
              color: reason ? PARCHMENT.paperShade : PARCHMENT.paper,
              border: 0,
              fontFamily: SERIF,
              fontSize: Math.round(15 * scale),
              letterSpacing: Math.round(4 * scale),
              cursor: reason ? "not-allowed" : "pointer",
              boxShadow: `inset 0 0 0 ${Math.round(1 * scale)}px ${PARCHMENT.gold}, inset 0 ${Math.round(2 * scale)}px 0 ${PARCHMENT.woodHighlight}, inset 0 ${Math.round(-2 * scale)}px 0 ${PARCHMENT.insetDark}`,
            }}
          >
            {reason ?? "開始營造"}
          </button>
          {footerNote ? (
            <p style={{ margin: `${Math.round(6 * scale)}px 0 0`, fontSize: Math.round(10 * scale), color: PARCHMENT.ink }}>{footerNote}</p>
          ) : null}
        </div>
      </div>
    </section>
  )
}
