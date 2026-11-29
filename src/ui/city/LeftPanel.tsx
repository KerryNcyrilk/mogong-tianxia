import type { CSSProperties } from "react"
import { Panel } from "./parts.tsx"
import { Portrait } from "./Portrait.tsx"
import { STYLE, uiNode, type UiProfile } from "./tokens.ts"
import { HUD } from "./hudAssets.ts"

/** WP-29：左下角「武將與兵力」面板（按 Kerry 參考圖重設，寫實古風，無 Q 版）。 */

export interface LeftGeneralView {
  id: string
  name: string
  level: number
  /** 經驗百分比（0–100）。 */
  pct: number
  status: string
  archetype?: string
  tier?: string | null
}

export interface LeftTroopView {
  id?: string
  name: string
  count: number | string
}

const cellBtn: CSSProperties = {
  background: STYLE.panelRaise,
  color: STYLE.text,
  border: `1px solid ${STYLE.gold}`,
  fontFamily: STYLE.fontTitle,
  fontSize: 11,
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minHeight: 32,
}

export function LeftPanel({
  profile,
  onAction,
  generals,
  activeId,
  troops,
  general,
  resources,
}: {
  profile: UiProfile
  log?: string
  onAction: (message: string) => void
  resources?: Record<string, { value: string; yieldText: string }>
  prestige?: number
  morale?: number
  taxLabel?: string
  general?: { name: string; level: number; expPct: number; stat: string; status: string; troopLine?: string } | null
  troops?: readonly LeftTroopView[]
  /** WP-29：4 格頭像槽（最多取前 4 位）。 */
  generals?: readonly LeftGeneralView[]
  /** 當前檢視武將 id（對應其中一格）。 */
  activeId?: string | null
}) {
  const panel = uiNode(profile, "area_left")
  const slots = (generals ?? []).slice(0, 4)
  const active = slots.find((row) => row.id === activeId) ?? slots[0] ?? null
  const rows = troops ?? []
  const activeName = active?.name ?? general?.name ?? "未選武將"
  const activeLevel = active?.level ?? general?.level ?? 1
  const pct = Math.max(0, Math.min(100, Math.round(active?.pct ?? general?.expPct ?? 0)))
  const status = active?.status ?? general?.status ?? "閒置"

  return (
    <Panel node={panel} profile={profile} bg={HUD.leftPanelBg}>
      <div
        data-ui-id="left_war_panel"
        style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", gap: 6, padding: 8, boxSizing: "border-box", fontFamily: STYLE.fontTitle, color: STYLE.text }}
      >
        <div style={{ display: "flex", gap: 8, flex: "0 0 auto" }}>
          <div data-ui-id="left_general_slots" style={{ display: "flex", flexDirection: "column", gap: 6, flex: "0 0 60px" }}>
            {[0, 1, 2, 3].map((index) => {
              const row = slots[index]
              if (!row) {
                return (
                  <button
                    key={`slot_${index}`}
                    type="button"
                    data-ui-id={`left_slot_${index}`}
                    title="空位 · 前往酒館招賢"
                    onClick={() => onAction("MOCK_招賢")}
                    style={{
                      ...cellBtn,
                      width: 60,
                      height: 60,
                      flexDirection: "column",
                      background: STYLE.panel,
                      backgroundImage: `url(${HUD.avatarFrame})`,
                      backgroundSize: "100% 100%",
                      backgroundRepeat: "no-repeat",
                      boxShadow: `inset 0 0 0 2px ${STYLE.border}, inset 0 0 0 3px ${STYLE.gold}`,
                      color: STYLE.textMuted,
                      fontSize: 18,
                    }}
                  >
                    ？
                  </button>
                )
              }
              const picked = row.id === (active?.id ?? "")
              return (
                <button
                  key={`slot_${index}`}
                  type="button"
                  data-ui-id={`left_slot_${index}`}
                  title={`${row.name} · 切換檢視`}
                  onClick={() => onAction(`MOCK_選將:${row.id}`)}
                  style={{
                    width: 60,
                    height: 60,
                    padding: 0,
                    border: 0,
                    background: STYLE.panel,
                    boxShadow: picked
                      ? `inset 0 0 0 2px ${STYLE.gold}, inset 0 0 0 3px ${STYLE.complete}`
                      : `inset 0 0 0 2px ${STYLE.border}, inset 0 0 0 3px ${STYLE.gold}`,
                    cursor: "pointer",
                    position: "relative",
                    overflow: "hidden",
                  }}
                >
                  <Portrait id={row.id} system={row.archetype ?? "brawler"} tier={row.tier ?? undefined} size={56} />
                  <span
                    data-ui-id={`left_slot_lv_${index}`}
                    style={{
                      position: "absolute",
                      left: 0,
                      bottom: 0,
                      background: STYLE.border,
                      color: STYLE.gold,
                      fontFamily: STYLE.fontValue,
                      fontSize: 10,
                      lineHeight: 1.3,
                      padding: "0 3px",
                    }}
                  >
                    LV.{row.level}
                  </span>
                </button>
              )
            })}
          </div>

          <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
            <div
              data-ui-id="left_general_name"
              style={{ fontSize: 14, color: STYLE.gold, letterSpacing: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
            >
              {activeName}
              <span style={{ fontFamily: STYLE.fontValue, fontSize: 10, color: STYLE.textMuted, marginLeft: 6 }}>Lv.{activeLevel}</span>
            </div>
            <div data-ui-id="left_general_exp" style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <span style={{ flex: 1, height: 9, background: STYLE.border, boxShadow: `inset 0 0 0 1px ${STYLE.gold}`, display: "block" }}>
                <span style={{ display: "block", height: "100%", width: `${pct}%`, background: STYLE.gold }} />
              </span>
              <span style={{ fontFamily: STYLE.fontValue, fontSize: 10, color: STYLE.text, flex: "0 0 auto" }}>{pct}%</span>
            </div>
            <div data-ui-id="left_general_status" style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <span style={{ fontFamily: STYLE.fontValue, fontSize: 10, color: STYLE.textMuted, flex: 1 }}>狀態 · {status}</span>
              <button
                type="button"
                data-ui-id="left_status_plus"
                title="前往點兵校場／修煉"
                onClick={() => onAction("MOCK_點兵校場")}
                style={{ ...cellBtn, width: 28, height: 28, minHeight: 28, borderRadius: 14, padding: 0, fontSize: 13, color: STYLE.gold }}
              >
                ＋
              </button>
            </div>
            <div style={{ display: "flex", gap: 5 }}>
              <button type="button" data-ui-id="left_btn_skill" style={{ ...cellBtn, flex: 1 }} onClick={() => onAction("MOCK_技能")}>
                技能
              </button>
              <button type="button" data-ui-id="left_btn_equip" style={{ ...cellBtn, flex: 1 }} onClick={() => onAction("MOCK_裝備")}>
                裝備
              </button>
            </div>
          </div>
        </div>

        <div
          data-ui-id="left_troop_title"
          style={{ background: STYLE.panel, boxShadow: `inset 0 0 0 1px ${STYLE.gold}`, padding: "3px 6px", display: "flex", alignItems: "center", gap: 6, flex: "0 0 auto" }}
        >
          <span style={{ fontSize: 12, color: STYLE.gold, letterSpacing: 3 }}>兵 力</span>
          <span style={{ flex: 1 }} />
          {(["res_coin", "res_wood", "res_iron", "res_stone"] as const).map((id) => (
            <span key={id} data-ui-id={`left_mini_${id}`} style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
              {HUD.res[id] ? (
                <img src={HUD.res[id]} alt={id} draggable={false} style={{ width: 14, height: 14, objectFit: "contain" }} />
              ) : null}
              <span style={{ fontFamily: STYLE.fontValue, fontSize: 10, color: STYLE.text }}>
                {resources?.[id]?.value ?? "—"}
              </span>
            </span>
          ))}
        </div>

        <div
          data-ui-id="left_troop_matrix"
          style={{ flex: "1 1 auto", display: "grid", gridTemplateColumns: "1fr 1fr", gridTemplateRows: "repeat(4, 1fr)", gap: 5, minHeight: 0 }}
        >
          {[0, 1, 2, 3, 4, 5, 6].map((index) => {
            const row = rows[index]
            return (
              <div
                key={`troop_${index}`}
                data-ui-id={`left_troop_${index}`}
                data-troop-id={row?.id ?? ""}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                  padding: "2px 6px",
                  background: STYLE.panelRaise,
                  boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
                  minHeight: 0,
                }}
              >
                {row?.id && HUD.unit[row.id] ? (
                  <img src={HUD.unit[row.id]} alt={row.name} draggable={false} style={{ width: 16, height: 16, objectFit: "contain", flex: "0 0 auto" }} />
                ) : (
                  <span style={{ width: 16, height: 16, background: STYLE.panel, boxShadow: `inset 0 0 0 1px ${STYLE.gold}`, fontFamily: STYLE.fontValue, fontSize: 9, display: "grid", placeItems: "center", flex: "0 0 auto" }}>
                    {(row?.name ?? "兵").slice(0, 1)}
                  </span>
                )}
                <span style={{ flex: 1, fontSize: 11, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{row?.name ?? "待徵"}</span>
                <span
                  data-ui-id={`left_troop_count_${index}`}
                  style={{ fontFamily: STYLE.fontValue, fontSize: 11, color: row ? STYLE.text : STYLE.textMuted, flex: "0 0 auto" }}
                >
                  {row ? row.count : "—"}
                </span>
              </div>
            )
          })}
          <button
            type="button"
            data-ui-id="left_troop_refill"
            onClick={() => onAction("MOCK_徵兵營")}
            style={{ ...cellBtn, background: STYLE.panel, boxShadow: `inset 0 0 0 1px ${STYLE.gold}`, color: STYLE.gold, fontSize: 11 }}
          >
            ⊕ 補充
          </button>
        </div>
      </div>
    </Panel>
  )
}
