import type { CSSProperties, ReactNode } from "react"
import { STYLE } from "./tokens.ts"
import { HUD } from "./hudAssets.ts"

/** 共用古風按鈕（高 32px 以上，合 ui-check hit 規格）。 */
export const panelBtn: CSSProperties = {
  background: STYLE.panelRaise,
  color: STYLE.text,
  border: `1px solid ${STYLE.gold}`,
  fontFamily: STYLE.fontTitle,
  fontSize: 12,
  lineHeight: 1.2,
  padding: "9px 10px",
  cursor: "pointer",
}

/** 全寬金色主按鈕（確認／主要動作）。 */
export const panelPrimary: CSSProperties = {
  ...panelBtn,
  width: "100%",
  background: STYLE.gold,
  color: STYLE.border,
  border: `1px solid ${STYLE.complete}`,
  fontSize: 14,
  fontWeight: 700,
}

/**
 * WP-34 共用木框山水彈窗頂欄（對齊 WP-30 官府／WP-33 市集）：
 * 山水橫幅底圖＋黑底金框牌匾＋等級＋說明＋右側動作組。
 */
export function PanelHeader({
  title,
  level,
  note,
  art,
  actions,
  dataId = "panel_header",
}: {
  title: string
  level?: number | string
  note?: ReactNode
  art?: string
  actions?: ReactNode
  dataId?: string
}) {
  return (
    <header
      data-ui-id={dataId}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        flexWrap: "wrap",
        padding: "6px 10px",
        marginBottom: 10,
        backgroundImage: `url(${HUD.modalHeader})`,
        backgroundSize: "100% 100%",
        backgroundRepeat: "no-repeat",
        boxShadow: `inset 0 0 0 1px ${STYLE.gold}, inset 0 -2px 0 0 ${STYLE.border}`,
      }}
    >
      {art ? <img src={art} alt="" style={{ width: 40, height: 40, objectFit: "contain", flex: "0 0 auto" }} /> : null}
      <span
        data-ui-id={`${dataId}_plate`}
        style={{
          background: STYLE.border,
          color: STYLE.gold,
          border: `1px solid ${STYLE.gold}`,
          padding: "3px 10px",
          fontSize: 16,
          letterSpacing: 2,
          whiteSpace: "nowrap",
        }}
      >
        {title}
      </span>
      {level === undefined ? null : (
        <span style={{ fontFamily: STYLE.fontValue, fontSize: 13, color: STYLE.text }}>Lv.{level}</span>
      )}
      {note ? (
        <span
          style={{
            background: STYLE.panel,
            border: `1px solid ${STYLE.queued}`,
            color: STYLE.text,
            fontFamily: STYLE.fontValue,
            fontSize: 11,
            lineHeight: 1.4,
            padding: "2px 7px",
          }}
        >
          {note}
        </span>
      ) : null}
      {actions ? <div style={{ marginLeft: "auto", display: "flex", gap: 8, flexWrap: "wrap" }}>{actions}</div> : null}
    </header>
  )
}
