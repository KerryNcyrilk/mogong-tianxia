/**
 * WP-55B：起神壇建造面板。
 * 官府中期（階段三）解鎖；建成後才啟用四季天氣粒子與季節數值加成。
 */
import type { CSSProperties } from "react"
import { STYLE } from "./tokens.ts"
import { ALTAR } from "../../config/altar.ts"
import { SEASON_META, type Season } from "../../config/seasons.ts"
import type { InternalState } from "../../internal/types.ts"

const box: CSSProperties = {
  background: STYLE.panel,
  boxShadow: `inset 0 0 0 2px ${STYLE.border}, inset 0 0 0 3px ${STYLE.gold}`,
  padding: 12,
}

const rowStyle: CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  gap: 12,
  fontFamily: STYLE.fontValue,
  fontSize: 12,
  color: STYLE.text,
  padding: "3px 0",
}

export function AltarPanel({
  internal,
  season,
  onConfirm,
  onClose,
  reason,
  scale = 1,
}: {
  internal: InternalState
  season: Season
  onConfirm: () => void
  onClose: () => void
  reason: string | null
  scale?: number
}) {
  const built = internal.altarBuilt === true
  const cost = ALTAR.cost as Record<string, number>
  const meta = SEASON_META[season]
  return (
    <section data-ui-id="altar_panel" style={{ ...box, width: Math.round(560 * scale), maxWidth: "100%" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
        <h3 style={{ margin: 0, color: STYLE.gold, fontFamily: STYLE.fontTitle, fontSize: Math.round(18 * scale), letterSpacing: 2 }}>
          起神壇
        </h3>
        <button
          type="button"
          data-ui-id="altar_panel_close"
          onClick={onClose}
          style={{
            background: STYLE.panelRaise,
            color: STYLE.text,
            border: `1px solid ${STYLE.gold}`,
            fontFamily: STYLE.fontTitle,
            fontSize: 12,
            padding: "3px 10px",
            cursor: "pointer",
          }}
        >
          關閉
        </button>
      </header>

      <p style={{ margin: "0 0 8px", fontFamily: STYLE.fontTitle, fontSize: 12, color: STYLE.textMuted, lineHeight: 1.6 }}>
        {built
          ? "神壇已立，天時庇佑開啟：四季天氣粒子與季節數值加成正式生效。"
          : "神壇未立，天時不應：建成前只顯示季節名稱，所有季節加成數值與天氣粒子暫不生效。"}
      </p>

      {built ? (
        <div data-ui-id="altar_built_note" style={{ ...box, background: STYLE.panelRaise }}>
          <div style={rowStyle}>
            <span>現時節氣</span>
            <span>{meta.title}</span>
          </div>
          {meta.effects.map((effect) => (
            <div key={effect} style={{ fontFamily: STYLE.fontValue, fontSize: 12, color: STYLE.text, padding: "2px 0" }}>
              · {effect}
            </div>
          ))}
        </div>
      ) : (
        <>
          <div style={rowStyle}>
            <span>建造耗時</span>
            <span>{Math.round(ALTAR.seconds / 60)} 分鐘</span>
          </div>
          <div style={rowStyle}>
            <span>刀幣</span>
            <span>{cost.coin ?? 0}（現 {Math.floor(internal.resources.coin)}）</span>
          </div>
          <div style={rowStyle}>
            <span>木材</span>
            <span>{cost.wood ?? 0}（現 {Math.floor(internal.resources.wood)}）</span>
          </div>
          <div style={rowStyle}>
            <span>石頭</span>
            <span>{cost.stone ?? 0}（現 {Math.floor(internal.resources.stone)}）</span>
          </div>
          <div style={rowStyle}>
            <span>生鐵</span>
            <span>{cost.iron ?? 0}（現 {Math.floor(internal.resources.iron)}）</span>
          </div>
          <button
            type="button"
            data-ui-id="altar_build_confirm"
            disabled={Boolean(reason)}
            onClick={reason ? undefined : onConfirm}
            style={{
              width: "100%",
              marginTop: 10,
              minHeight: 38,
              background: reason ? STYLE.panelRaise : STYLE.complete,
              color: reason ? STYLE.textMuted : STYLE.text,
              border: `1px solid ${STYLE.gold}`,
              fontFamily: STYLE.fontTitle,
              fontSize: 14,
              letterSpacing: 1,
              cursor: reason ? "not-allowed" : "pointer",
            }}
          >
            {reason ?? "開始建造（起神壇）"}
          </button>
        </>
      )}
    </section>
  )
}
