import { useState } from "react"
import { STYLE } from "../city/tokens.ts"
import {
  FACILITIES,
  capFor,
  exportFacilitiesConfig,
  facilityLevel,
  govUnlockTable,
  productionPerHour,
  upgradePrestige,
} from "../../config/facilities.ts"
import { INTERNAL_CONFIG } from "../../internal/config.ts"
import { createState } from "../../internal/engine.ts"

/** WP-18 設施管理分頁：16 棟設施一表、官府 Lv.1–15 解鎖總覽、匯出 facilities-config.json。 */
export function FacilitiesView() {
  const state = createState(INTERNAL_CONFIG)
  const levels = state.levels
  const gov = facilityLevel(levels, "gov")
  const [copied, setCopied] = useState(false)
  const table = govUnlockTable()

  function download() {
    const json = JSON.stringify(exportFacilitiesConfig(), null, 2)
    const blob = new Blob([json], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = "facilities-config.json"
    link.click()
    URL.revokeObjectURL(url)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  const th = { padding: "4px 6px", borderBottom: `1px solid ${STYLE.border}`, textAlign: "right" as const, fontWeight: 600 }
  const td = { padding: "3px 6px", borderBottom: `1px solid ${STYLE.border}`, textAlign: "right" as const }

  return (
    <div data-ui-id="dev_facilities" style={{ color: STYLE.text, fontFamily: STYLE.fontValue, fontSize: 11 }}>
      <p style={{ margin: "0 0 6px", color: STYLE.textMuted }}>
        官府 Lv.{gov}｜設施 {FACILITIES.length} 棟｜產出 base×(1+0.35×(Lv−1)+0.02×(Lv−1)²)
      </p>
      <div style={{ maxHeight: 220, overflow: "auto", border: `1px solid ${STYLE.border}` }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ color: STYLE.gold, fontSize: 10 }}>
              <th style={{ ...th, textAlign: "left" }}>設施</th>
              <th style={th}>Lv</th>
              <th style={th}>上限</th>
              <th style={th}>解鎖</th>
              <th style={th}>產出/時</th>
              <th style={th}>升級聲望</th>
            </tr>
          </thead>
          <tbody>
            {FACILITIES.map((item) => {
              const lv = facilityLevel(levels, item.id)
              const cap = capFor(item.id, gov)
              return (
                <tr key={item.id} data-ui-id={`dev_fac_${item.id}`}>
                  <td style={{ ...td, textAlign: "left" }}>{item.label}</td>
                  <td style={td}>{lv}</td>
                  <td style={td}>{cap}</td>
                  <td style={td}>{item.unlockGov}</td>
                  <td style={td}>{item.product ? productionPerHour(item.id, lv) : "—"}</td>
                  <td style={td}>{upgradePrestige(Math.min(lv + 1, cap))}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p style={{ margin: "8px 0 4px", color: STYLE.gold, fontSize: 11 }}>官府 Lv.1–15 解鎖總覽</p>
      <div style={{ maxHeight: 150, overflow: "auto", border: `1px solid ${STYLE.border}` }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 10 }}>
          <thead>
            <tr style={{ color: STYLE.textMuted }}>
              <th style={{ ...th, textAlign: "left" }}>官府</th>
              <th style={{ ...th, textAlign: "left" }}>新解鎖</th>
              <th style={th}>資源</th>
              <th style={th}>民居</th>
              <th style={th}>軍備</th>
              <th style={th}>特殊</th>
            </tr>
          </thead>
          <tbody>
            {table.map((row) => (
              <tr key={row.govLevel} data-ui-id={`dev_gov_row_${row.govLevel}`}>
                <td style={{ ...td, textAlign: "left" }}>Lv.{row.govLevel}</td>
                <td style={{ ...td, textAlign: "left", color: STYLE.gold }}>
                  {row.newlyUnlocked.length ? row.newlyUnlocked.join("、") : "—"}
                </td>
                <td style={td}>{row.caps.resource}</td>
                <td style={td}>{row.caps.population}</td>
                <td style={td}>{row.caps.military}</td>
                <td style={td}>{row.caps.special}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        type="button"
        data-ui-id="dev_fac_export"
        onClick={download}
        style={{ marginTop: 8, padding: "4px 10px", background: STYLE.panelRaise, color: STYLE.text, border: 0, boxShadow: `inset 0 0 0 1px ${STYLE.gold}`, cursor: "pointer", fontSize: 11 }}
      >
        {copied ? "已匯出 facilities-config.json" : "匯出 facilities-config.json"}
      </button>
    </div>
  )
}
