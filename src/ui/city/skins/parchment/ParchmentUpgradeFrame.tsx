import type { ReactNode } from "react"
import { SKIN } from "../../tokens.ts"

/**
 * WP-54A：羊皮紙＋深木＋青銅包角共用升級框。
 * 純展示組件：只收已算好的文案與數值，不碰任何升級／資源／解鎖邏輯。
 * 色票與層次對齊《官府升級 UI 復現規格書》；本目錄只可在 `parchmentUpgradeUi` 開啟時掛載。
 */
export const PARCHMENT = {
  paper: SKIN.paper,
  paperShade: SKIN.paperShade,
  wood: SKIN.wood,
  woodHighlight: SKIN.woodHighlight,
  bronze: SKIN.bronze,
  bronzeEdge: SKIN.bronzeEdge,
  plaque: SKIN.plaque,
  gold: SKIN.skinGold,
  ink: SKIN.ink,
  value: SKIN.valueInk,
  warn: SKIN.warn,
  statCell: SKIN.statCell,
  buttonOff: SKIN.buttonOff,
  buttonOn: SKIN.buttonOn,
  timer: SKIN.timer,
  insetDark: SKIN.insetDark,
  insetLight: SKIN.insetLight,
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
  // WP-57A：內部尺寸一併跟同一個上限（s），避免外框收窄而內容仍放大造成擠壓／爆框。

  const s = Math.min(scale, 1)
  const width = Math.round(780 * s)
  const pad = Math.round(26 * s)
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
        padding: Math.round(10 * s),
        background: PARCHMENT.wood,
        boxShadow: `inset 0 0 0 ${Math.round(2 * s)}px ${PARCHMENT.woodHighlight}, inset 0 0 0 ${Math.round(6 * s)}px ${PARCHMENT.wood}, 0 ${Math.round(6 * s)}px ${Math.round(18 * s)}px ${PARCHMENT.insetDark}`,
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
            width: Math.round(26 * s),
            height: Math.round(26 * s),
            background: PARCHMENT.bronze,
            boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${PARCHMENT.bronzeEdge}`,
            pointerEvents: "none",
            ...corner,
          }}
        />
      ))}

      <div
        style={{
          position: "relative",
          background: `linear-gradient(160deg, ${PARCHMENT.paper} 0%, ${PARCHMENT.paper} 58%, ${PARCHMENT.paperShade} 100%)`,
          boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${PARCHMENT.woodHighlight}, inset 0 0 ${Math.round(24 * s)}px ${PARCHMENT.paperShade}`,
          padding: `${Math.round(20 * s)}px ${pad}px ${Math.round(16 * s)}px`,
        }}
      >
        {/* 頂部牌匾 */}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            marginBottom: Math.round(10 * s),
          }}
        >
          <div
            data-ui-id={`${uiId}_plaque`}
            style={{
              minWidth: Math.round(220 * s),
              padding: `${Math.round(5 * s)}px ${Math.round(30 * s)}px`,
              background: PARCHMENT.plaque,
              color: PARCHMENT.gold,
              fontFamily: SERIF,
              fontSize: Math.round(18 * s),
              letterSpacing: Math.round(3 * s),
              textAlign: "center",
              clipPath: "polygon(7% 0, 93% 0, 100% 50%, 93% 100%, 7% 100%, 0 50%)",
              boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${PARCHMENT.bronzeEdge}`,
            }}
          >
            {title}
          </div>
        </div>

        {/* 頂部資訊列 */}
        <div style={{ display: "flex", alignItems: "center", gap: Math.round(10 * s) }}>
          {artSrc ? (
            <img
              src={artSrc}
              alt=""
              style={{
                width: Math.round(56 * s),
                height: Math.round(56 * s),
                objectFit: "cover",
                boxShadow: `0 0 0 ${Math.round(2 * s)}px ${PARCHMENT.wood}, 0 0 0 ${Math.round(3 * s)}px ${PARCHMENT.bronzeEdge}`,
                background: PARCHMENT.paperShade,
                flex: "0 0 auto",
              }}
            />
          ) : (
            artFallback ?? null
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: Math.round(4 * s), minWidth: 0 }}>
            <span style={{ fontSize: Math.round(11 * s), letterSpacing: Math.round(1 * s), color: PARCHMENT.value }}>
              {category}
            </span>
            <span
              data-ui-id={`${uiId}_level`}
              style={{
                fontSize: Math.round(13 * s),
                color: PARCHMENT.ink,
                padding: `${Math.round(1 * s)}px ${Math.round(8 * s)}px`,
                background: PARCHMENT.statCell,
                boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${PARCHMENT.woodHighlight}`,
                alignSelf: "flex-start",
              }}
            >
              Lv.{level} → Lv.{nextLevel}
            </span>
          </div>
          <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: Math.round(8 * s) }}>
            <span
              data-ui-id={`${uiId}_timer`}
              style={{
                minWidth: Math.round(92 * s),
                textAlign: "center",
                padding: `${Math.round(4 * s)}px ${Math.round(10 * s)}px`,
                background: PARCHMENT.timer,
                color: PARCHMENT.paper,
                fontSize: Math.round(12 * s),
                letterSpacing: Math.round(1 * s),
                boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${PARCHMENT.bronzeEdge}`,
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
                width: Math.round(28 * s),
                height: Math.round(28 * s),
                background: PARCHMENT.paper,
                color: PARCHMENT.wood,
                border: 0,
                boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${PARCHMENT.gold}, inset 0 0 0 ${Math.round(3 * s)}px ${PARCHMENT.wood}`,
                fontFamily: SERIF,
                fontSize: Math.round(13 * s),
                cursor: "pointer",
              }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* 中央：主屬性 ＋ 統計格 ／ 升級後列表 */}
        <div style={{ display: "flex", gap: Math.round(14 * s), marginTop: Math.round(14 * s), alignItems: "stretch" }}>
          <div
            style={{
              flex: `0 1 ${Math.round(300 * s)}px`,
              minWidth: 0,
              padding: Math.round(12 * s),
              background: PARCHMENT.paperShade,
              boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${PARCHMENT.woodHighlight}`,
            }}
          >
            <div style={{ fontSize: Math.round(11 * s), letterSpacing: Math.round(1 * s), color: PARCHMENT.ink }}>{gainLabel}</div>
            <div
              data-ui-id={`${uiId}_gain`}
              style={{ fontSize: Math.round(30 * s), lineHeight: 1.15, color: PARCHMENT.value, fontWeight: 700 }}
            >
              {gainValue}
            </div>
            {gainNote ? (
              <div style={{ fontSize: Math.round(11 * s), color: PARCHMENT.ink, marginTop: Math.round(2 * s) }}>{gainNote}</div>
            ) : null}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: Math.round(6 * s),
                marginTop: Math.round(10 * s),
              }}
            >
              {stats.slice(0, 4).map((cell) => (
                <div
                  key={cell.label}
                  style={{
                    background: PARCHMENT.statCell,
                    padding: `${Math.round(6 * s)}px ${Math.round(8 * s)}px`,
                    boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${PARCHMENT.woodHighlight}`,
                  }}
                >
                  <div style={{ fontSize: Math.round(10 * s), color: PARCHMENT.ink }}>{cell.label}</div>
                  <div style={{ fontSize: Math.round(14 * s), color: PARCHMENT.value, fontWeight: 700 }}>{cell.value}</div>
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
              boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${PARCHMENT.wood}`,
              background: PARCHMENT.wood,
            }}
          >
            <div
              data-ui-id={`${uiId}_tab`}
              style={{
                alignSelf: "flex-start",
                padding: `${Math.round(3 * s)}px ${Math.round(14 * s)}px`,
                background: PARCHMENT.wood,
                color: PARCHMENT.gold,
                fontSize: Math.round(11 * s),
                letterSpacing: Math.round(1 * s),
              }}
            >
              升級後
            </div>
            <div
              style={{
                flex: "1 1 auto",
                background: PARCHMENT.paperShade,
                padding: `${Math.round(8 * s)}px ${Math.round(12 * s)}px`,
                display: "flex",
                flexDirection: "column",
                gap: Math.round(6 * s),
                fontSize: Math.round(12 * s),
                color: PARCHMENT.ink,
              }}
            >
              {rows.map((row, index) => (
                <div key={index} style={{ display: "flex", gap: Math.round(8 * s), lineHeight: 1.5 }}>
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
            gridTemplateColumns: `repeat(auto-fit, minmax(${Math.round(110 * s)}px, 1fr))`,
            gap: Math.round(8 * s),
            marginTop: Math.round(12 * s),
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
                  boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${isShort ? PARCHMENT.warn : PARCHMENT.woodHighlight}`,
                  padding: `${Math.round(6 * s)}px ${Math.round(8 * s)}px`,
                }}
              >
                <div style={{ fontSize: Math.round(10 * s), color: PARCHMENT.ink }}>{row.label}</div>
                <div style={{ fontSize: Math.round(13 * s), color: isShort ? PARCHMENT.warn : PARCHMENT.value, fontWeight: 700 }}>
                  {row.need.toLocaleString()}
                  {isShort ? " · 不足" : ""}
                </div>
              </div>
            )
          })}
        </div>

        {/* 底部主按鈕 */}
        <div style={{ marginTop: Math.round(12 * s) }}>
          <button
            type="button"
            data-ui-id={`${uiId}_confirm`}
            disabled={Boolean(reason)}
            onClick={onConfirm}
            style={{
              width: "100%",
              minHeight: Math.round(40 * s),
              background: reason ? PARCHMENT.buttonOff : PARCHMENT.buttonOn,
              color: reason ? PARCHMENT.paperShade : PARCHMENT.paper,
              border: 0,
              fontFamily: SERIF,
              fontSize: Math.round(15 * s),
              letterSpacing: Math.round(4 * s),
              cursor: reason ? "not-allowed" : "pointer",
              boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${PARCHMENT.gold}, inset 0 ${Math.round(2 * s)}px 0 ${PARCHMENT.woodHighlight}, inset 0 ${Math.round(-2 * s)}px 0 ${PARCHMENT.insetDark}`,
            }}
          >
            {reason ?? "開始營造"}
          </button>
          {footerNote ? (
            <p style={{ margin: `${Math.round(6 * s)}px 0 0`, fontSize: Math.round(10 * s), color: PARCHMENT.ink }}>{footerNote}</p>
          ) : null}
        </div>
      </div>
    </section>
  )
}
