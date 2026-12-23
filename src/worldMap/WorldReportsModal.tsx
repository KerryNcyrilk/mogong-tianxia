/**
 * WP-38D 左上角「信件／戰報」雙欄卷軸彈窗：
 * - 左欄：全部／捷報／失利／採集 分類頁籤 ＋ 底部「一鍵領獎」
 * - 右欄固定四塊：① 大印章 ② 七兵種戰損條（刀→弓→盾→戟→騎→學→獸） ③ 戰利品晶片＋「納入府庫」 ④ 3–5 句戰況提要＋可展開逐回合詳報
 */

import { useMemo, useState } from "react"
import { WORLD_RESOURCE_LABELS, WORLD_TROOP_ORDER, WORLD_UNIT_LABELS } from "../config/worldMapNodes.ts"
import { type WorldReport, type WorldReportCategory } from "./engine.ts"

type ReportTab = "all" | WorldReportCategory

const TAB_DEFS: ReadonlyArray<{ id: ReportTab; label: string }> = [
  { id: "all", label: "全部" },
  { id: "victory", label: "捷報" },
  { id: "defeat", label: "失利" },
  { id: "gather", label: "採集" },
]

export interface WorldReportsModalProps {
  reports: readonly WorldReport[]
  onClaimOne: (reportId: string) => void
  onClaimAll: () => void
  onClose: () => void
}

function formatTimeLabel(ts: number): string {
  try {
    const d = new Date(ts)
    const mm = String(d.getMonth() + 1).padStart(2, "0")
    const dd = String(d.getDate()).padStart(2, "0")
    const hh = String(d.getHours()).padStart(2, "0")
    const mi = String(d.getMinutes()).padStart(2, "0")
    return `${mm}-${dd} ${hh}:${mi}`
  } catch {
    return ""
  }
}

export function WorldReportsModal({ reports, onClaimOne, onClaimAll, onClose }: WorldReportsModalProps) {
  const [tab, setTab] = useState<ReportTab>("all")
  const filtered = useMemo(
    () => (tab === "all" ? reports : reports.filter((row) => row.category === tab)),
    [reports, tab],
  )
  const [selectedId, setSelectedId] = useState<string>(() => filtered[0]?.id ?? "")
  const active = useMemo(
    () => filtered.find((row) => row.id === selectedId) ?? filtered[0] ?? null,
    [filtered, selectedId],
  )

  const unclaimedCount = useMemo(
    () =>
      reports.filter(
        (row) => !row.claimed && Object.values(row.loot).some((v) => typeof v === "number" && v > 0),
      ).length,
    [reports],
  )

  const sortedTroopRows = useMemo(() => {
    if (!active) return []
    const byUnit = new Map(active.troopRows.map((row) => [row.unit, row]))
    return WORLD_TROOP_ORDER.map((unit) => byUnit.get(unit)).filter((row): row is NonNullable<typeof row> => Boolean(row))
  }, [active])

  return (
    <div className="wm-modal-backdrop" onClick={onClose} data-ui-id="wm_reports_backdrop">
      <div
        className="wm-modal-card is-reports"
        role="dialog"
        aria-modal="true"
        aria-label="信件與戰報"
        data-ui-id="wm_reports_modal"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="wm-reports-header">
          <div style={{ fontSize: 16, fontWeight: 700, letterSpacing: "0.14em" }}>
            信件／戰報
          </div>
          <button type="button" className="wm-btn" onClick={onClose} data-ui-id="wm_reports_close">
            關閉
          </button>
        </div>

        <div className="wm-reports-body">
          <div className="wm-reports-left">
            <div className="wm-tabs" role="tablist" aria-label="戰報分類">
              {TAB_DEFS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  className={tab === item.id ? "wm-tab is-active" : "wm-tab"}
                  data-ui-id={`wm_report_tab_${item.id}`}
                  onClick={() => setTab(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="wm-report-list">
              {filtered.length === 0 ? (
                <div style={{ fontSize: 12, color: "#6b5235", padding: "12px 4px", textAlign: "center" }}>
                  此類尚無軍情捷報
                </div>
              ) : (
                filtered.map((row) => {
                  const hasLoot = !row.claimed && Object.values(row.loot).some((v) => v > 0)
                  const selected = active?.id === row.id
                  return (
                    <button
                      key={row.id}
                      type="button"
                      className={selected ? "wm-report-item is-selected" : "wm-report-item"}
                      data-ui-id={`wm_report_item_${row.id}`}
                      onClick={() => setSelectedId(row.id)}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 4 }}>
                        <strong style={{ fontSize: 12 }}>
                          {row.nodeName}·{row.seal}
                        </strong>
                        {hasLoot ? (
                          <span style={{ fontSize: 10, color: "#a8281e", fontWeight: 700 }}>待領</span>
                        ) : null}
                      </div>
                      <div style={{ fontSize: 11, color: "#6b5235", marginTop: 2 }}>
                        {row.generalName} · {formatTimeLabel(row.settledAt)}
                      </div>
                    </button>
                  )
                })
              )}
            </div>
            <div className="wm-report-left-footer">
              <button
                type="button"
                className="wm-btn wm-btn-crimson"
                style={{ width: "100%" }}
                data-ui-id="wm_claim_all_btn"
                disabled={unclaimedCount <= 0}
                onClick={onClaimAll}
              >
                一鍵領獎{unclaimedCount > 0 ? `（${unclaimedCount}）` : ""}
              </button>
            </div>
          </div>

          <div className="wm-reports-right">
            {!active ? (
              <div style={{ fontSize: 13, color: "#6b5235", padding: 24, textAlign: "center" }}>
                遠征隊伍返抵墨城後，軍情捷報將呈送於此。
              </div>
            ) : (
              <>
                <div className="wm-report-seal-block">
                  <div>
                    <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: "0.1em" }}>
                      {active.nodeName}
                      {active.captured ? "（已收服）" : ""}
                      {active.isEmergency ? "（平亂急報）" : ""}
                    </div>
                    <div style={{ fontSize: 12, color: "#6b5235", marginTop: 2 }}>
                      統兵：{active.generalName} · {formatTimeLabel(active.settledAt)}
                    </div>
                  </div>
                  <div
                    className={
                      active.category === "defeat"
                        ? "wm-seal-stamp is-defeat"
                        : active.category === "gather"
                          ? "wm-seal-stamp is-gather"
                          : "wm-seal-stamp"
                    }
                    data-ui-id="wm_report_seal"
                  >
                    {active.seal}
                  </div>
                </div>

                <div className="wm-section" style={{ marginBottom: 0 }}>
                  <div className="wm-section-title">兵種戰損（出征／殘存）</div>
                  {sortedTroopRows.map((row) => {
                    const pct = row.sent > 0 ? Math.max(0, Math.min(100, (row.remaining / row.sent) * 100)) : 0
                    return (
                      <div key={row.unit} className="wm-loss-bar-row">
                        <span>{WORLD_UNIT_LABELS[row.unit] ?? row.unit}</span>
                        <div className="wm-loss-track">
                          <div className="wm-loss-fill" style={{ width: `${pct}%` }} />
                        </div>
                        <span style={{ textAlign: "right" }}>
                          {row.sent} → {row.remaining}（損 {row.lost}）
                        </span>
                      </div>
                    )
                  })}
                </div>

                <div className="wm-section" style={{ marginBottom: 0 }}>
                  <div className="wm-section-title">戰利品與封賞</div>
                  <div className="wm-chip-row" style={{ marginBottom: 8 }}>
                    {Object.entries(active.loot).filter(([, v]) => v > 0).length === 0 ? (
                      <span className="wm-chip">此役未獲戰利品</span>
                    ) : (
                      Object.entries(active.loot)
                        .filter(([, v]) => v > 0)
                        .map(([k, v]) => (
                          <span key={k} className="wm-chip">
                            {WORLD_RESOURCE_LABELS[k] ?? k} +{v}
                          </span>
                        ))
                    )}
                  </div>
                  <button
                    type="button"
                    className={active.claimed ? "wm-btn" : "wm-btn wm-btn-jade"}
                    data-ui-id="wm_claim_btn"
                    disabled={active.claimed || Object.values(active.loot).every((v) => v <= 0)}
                    onClick={() => onClaimOne(active.id)}
                  >
                    {active.claimed ? "已納入府庫" : "納入府庫"}
                  </button>
                  {active.canExceedCap ? (
                    <span style={{ marginLeft: 8, fontSize: 11, color: "#6b5235" }}>
                      首通與急報封賞可突破倉容
                    </span>
                  ) : null}
                </div>

                <div className="wm-section" style={{ marginBottom: 0 }}>
                  <div className="wm-section-title">戰況提要</div>
                  <div className="wm-summary-box">
                    {active.summaryLines.map((line, idx) => (
                      <p key={idx}>{line}</p>
                    ))}
                  </div>
                  <details style={{ marginTop: 8 }}>
                    <summary style={{ cursor: "pointer", fontSize: 12, color: "#5c4328", fontWeight: 700 }}>
                      展開逐回合詳報
                    </summary>
                    <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 12, lineHeight: 1.6, color: "#4f3720" }}>
                      {active.rounds.map((line, idx) => (
                        <li key={idx}>{line}</li>
                      ))}
                    </ul>
                  </details>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
