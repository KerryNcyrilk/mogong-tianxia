import type { CSSProperties } from "react"
import { place, textFace } from "./box.ts"
import { MOCK_GENERAL, MOCK_LORD, MOCK_RESOURCES, MOCK_TROOPS } from "./mock.ts"
import { FaceButton, Panel } from "./parts.tsx"
import { Portrait } from "./Portrait.tsx"
import { STYLE, controlNode, uiNode, type UiProfile } from "./tokens.ts"
import { HUD } from "./hudAssets.ts"

/** WP-29B：左欄上半部完整還原 WP-29 之前的君主／聲望／資源列，僅下半部保留新版「武將＋兵力」。 */

/** WP-16：資源小圖標用 `public/art/ui/hud_res_*.png`，未登記就退回單字底托。 */
function ResIcon({ id, name }: { id: string; name: string }) {
  const src = HUD.res[id]
  if (src) {
    return <img src={src} alt={name} draggable={false} style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
  }
  return (
    <span style={{ display: "grid", placeItems: "center", width: "100%", height: "100%", background: STYLE.panel, boxShadow: `inset 0 0 0 1px ${STYLE.gold}`, fontSize: 10 }}>
      {name.slice(0, 1)}
    </span>
  )
}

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

const slotBtn: CSSProperties = {
  padding: 0,
  border: 0,
  background: STYLE.panel,
  cursor: "pointer",
  position: "relative",
  overflow: "hidden",
  borderRadius: 0,
}

const cellBtn: CSSProperties = {
  background: STYLE.panelRaise,
  color: STYLE.text,
  border: `1px solid ${STYLE.gold}`,
  fontFamily: STYLE.fontTitle,
  fontSize: 10,
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minHeight: 22,
  borderRadius: 0,
}

export function LeftPanel({
  profile,
  log,
  onAction,
  resources,
  prestige,
  morale,
  taxLabel,
  general,
  troops,
  generals,
  activeId,
}: {
  profile: UiProfile
  log: string
  onAction: (message: string) => void
  resources?: Record<string, { value: string; yieldText: string }>
  /** WP-18：聲望底座實值；未接線時退回 MOCK 1280。 */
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
  const generalView = general ?? MOCK_GENERAL
  const troopRows = troops?.length ? troops : MOCK_TROOPS
  const panel = uiNode(profile, "area_left")
  const avatar = uiNode(profile, "avatar")
  const name = uiNode(profile, "monarch_name")
  const prestigeNode = uiNode(profile, "prestige")
  const peerage = uiNode(profile, "peerage")
  const alliance = uiNode(profile, "alliance")
  const city = uiNode(profile, "city_name")
  const cityArrow = uiNode(profile, "city_name_arrow")
  const warPanel = uiNode(profile, "general_panel")

  const slots = (generals ?? []).slice(0, 4)
  const active = slots.find((row) => row.id === activeId) ?? slots[0] ?? null
  const rows = troopRows as readonly LeftTroopView[]
  const activeName = active?.name ?? generalView.name
  const activeLevel = active?.level ?? generalView.level
  const pct = Math.max(0, Math.min(100, Math.round(active?.pct ?? generalView.expPct ?? 0)))
  const status = active?.status ?? generalView.status ?? "閒置"

  return (
    <Panel node={panel} profile={profile} bg={HUD.leftPanelBg}>
      {/* ===== 上半部：WP-29 之前原樣（君主／聲望／爵位／聯盟／入口／城名／資源列） ===== */}
      <div
        style={{
          ...place(avatar, panel),
          boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
          background: STYLE.panel,
          backgroundImage: `url(${HUD.avatarFrame})`,
          backgroundSize: "100% 100%",
          backgroundRepeat: "no-repeat",
        }}
      >
        <span
          style={{
            ...textFace(name, "title"),
            display: "grid",
            placeItems: "center",
            width: "100%",
            height: "100%",
            fontSize: Math.min(name.fontSize ?? 22, avatar.h * 0.4),
          }}
        >
          {MOCK_LORD.name.slice(0, 1)}
        </span>
      </div>
      <p style={{ ...place(name, panel), ...textFace(name, "title"), display: "flex", alignItems: "center" }}>{MOCK_LORD.name}</p>
      <p style={{ ...place(prestigeNode, panel), ...textFace(prestigeNode, "value"), display: "flex", alignItems: "center" }}>
        {(prestige ?? Number(MOCK_LORD.prestige)).toLocaleString()}
      </p>
      <p style={{ ...place(peerage, panel), ...textFace(peerage, "title"), display: "flex", alignItems: "center" }}>{MOCK_LORD.peerage}</p>
      <p
        style={{
          ...place(alliance, panel),
          ...textFace(alliance, "title"),
          display: "flex",
          alignItems: "center",
          overflow: "hidden",
          whiteSpace: "nowrap",
        }}
      >
        {MOCK_LORD.alliance}
      </p>
      <FaceButton
        origin={panel}
        face={uiNode(profile, "treasury")}
        hit={controlNode(profile, "treasury")}
        title="寶庫"
        onClick={() => onAction("MOCK_寶庫")}
      >
        寶庫
      </FaceButton>
      <FaceButton
        origin={panel}
        face={uiNode(profile, "mail")}
        hit={controlNode(profile, "mail")}
        title="信件"
        onClick={() => onAction("MOCK_信件")}
      >
        信
      </FaceButton>
      <FaceButton origin={panel} face={uiNode(profile, "salary")} title="領俸祿" onClick={() => onAction("MOCK_領俸祿")}>
        領俸祿
      </FaceButton>
      <FaceButton origin={panel} face={uiNode(profile, "ranking")} title="排行" onClick={() => onAction("MOCK_排行")}>
        排行
      </FaceButton>
      <div
        title={log}
        aria-label={`${MOCK_LORD.city} ${log}`}
        style={{
          ...place(city, panel),
          ...textFace(city, "title"),
          display: "flex",
          alignItems: "center",
          paddingLeft: 12,
          background: STYLE.panel,
          overflow: "hidden",
          whiteSpace: "nowrap",
        }}
      >
        <span>{MOCK_LORD.city}</span>
        <span style={{ ...place(cityArrow, city), display: "flex", alignItems: "center", justifyContent: "center" }}>
          <svg viewBox="0 0 12 20" width="100%" height="100%" aria-hidden>
            <polygon points="2,8 10,8 6,14" fill={STYLE.gold} />
          </svg>
        </span>
      </div>
      {MOCK_RESOURCES.map((resource, index) => {
        const row = uiNode(profile, resource.id)
        const icon = uiNode(profile, `${resource.id}_icon`)
        const value = uiNode(profile, `${resource.id}_value`)
        const yieldNode = uiNode(profile, `${resource.id}_yield`)
        return (
          <div key={resource.id}>
            <div
              data-ui-id={resource.id}
              title={`${resource.name}${taxLabel && resource.id === "res_coin" ? ` 稅${taxLabel}` : ""}`}
              style={{ ...place(row, panel), background: index % 2 === 0 ? STYLE.panel : STYLE.panelRaise }}
            />
            <div style={place(icon, panel)}>
              <ResIcon id={resource.id} name={resource.name} />
            </div>
            <p style={{ ...place(value, panel), ...textFace(value, "value"), display: "flex", alignItems: "center" }}>
              {resources?.[resource.id]?.value ?? resource.value}
            </p>
            <p
              style={{
                ...place(yieldNode, panel),
                ...textFace(yieldNode, "title", STYLE.textMuted),
                display: "flex",
                alignItems: "center",
                overflow: "hidden",
                whiteSpace: "nowrap",
              }}
            >
              {resources?.[resource.id]?.yieldText ?? resource.yieldText}
            </p>
            <FaceButton
              origin={panel}
              face={uiNode(profile, `${resource.id}_plus`)}
              hit={controlNode(profile, `${resource.id}_plus`)}
              title={resource.id === "res_coin" ? `${resource.name} 加／切稅率` : `${resource.name} 加`}
              onClick={() => onAction(`MOCK_加${resource.name}`)}
            >
              +
            </FaceButton>
          </div>
        )
      })}

      {/* ===== 下半部：WP-29 新版「武將＋兵力」（精簡置於左下方，寫實古風） ===== */}
      <div
        data-ui-id="left_war_panel"
        style={{
          ...place(warPanel, panel),
          display: "flex",
          flexDirection: "column",
          gap: 4,
          padding: 6,
          background: STYLE.panel,
        }}
      >
        <div style={{ display: "flex", gap: 7, flex: "0 0 auto" }}>
          <div data-ui-id="left_general_slots" style={{ display: "flex", flexDirection: "column", gap: 4, flex: "0 0 44px" }}>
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
                      ...slotBtn,
                      width: 44,
                      height: 44,
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundImage: `url(${HUD.avatarFrame})`,
                      backgroundSize: "100% 100%",
                      backgroundRepeat: "no-repeat",
                      boxShadow: `inset 0 0 0 1px ${STYLE.border}, inset 0 0 0 2px ${STYLE.gold}`,
                      color: STYLE.textMuted,
                      fontFamily: STYLE.fontTitle,
                      fontSize: 16,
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
                    ...slotBtn,
                    width: 44,
                    height: 44,
                    boxShadow: picked
                      ? `inset 0 0 0 1px ${STYLE.gold}, inset 0 0 0 2px ${STYLE.complete}`
                      : `inset 0 0 0 1px ${STYLE.border}, inset 0 0 0 2px ${STYLE.gold}`,
                  }}
                >
                  <Portrait id={row.id} system={row.archetype ?? "brawler"} tier={row.tier ?? undefined} size={40} />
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
                      lineHeight: 1.2,
                      padding: "0 2px",
                    }}
                  >
                    LV.{row.level}
                  </span>
                </button>
              )
            })}
          </div>

          <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4, justifyContent: "center" }}>
            <div
              data-ui-id="left_general_name"
              style={{
                fontSize: 14,
                color: STYLE.gold,
                letterSpacing: 1,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                fontFamily: STYLE.fontTitle,
                lineHeight: 1.2,
              }}
            >
              {activeName}
              <span style={{ fontFamily: STYLE.fontValue, fontSize: 10, color: STYLE.textMuted, marginLeft: 5 }}>Lv.{activeLevel}</span>
            </div>
            <div data-ui-id="left_general_exp" style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <span style={{ flex: 1, height: 8, background: STYLE.border, boxShadow: `inset 0 0 0 1px ${STYLE.gold}`, display: "block" }}>
                <span style={{ display: "block", height: "100%", width: `${pct}%`, background: STYLE.gold }} />
              </span>
              <span style={{ fontFamily: STYLE.fontValue, fontSize: 10, color: STYLE.text, flex: "0 0 auto" }}>{pct}%</span>
            </div>
            <div data-ui-id="left_general_status" style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <span
                style={{
                  fontFamily: STYLE.fontTitle,
                  fontSize: 10,
                  color: STYLE.textMuted,
                  flex: 1,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                狀態 · {status}
                {morale !== undefined ? ` · 民心${morale}` : ""}
              </span>
              <button
                type="button"
                data-ui-id="left_status_plus"
                title="前往點兵校場／修煉"
                onClick={() => onAction("MOCK_點兵校場")}
                style={{ ...cellBtn, width: 22, height: 22, minHeight: 22, borderRadius: 11, padding: 0, fontSize: 12, color: STYLE.gold }}
              >
                ＋
              </button>
            </div>
            <div style={{ display: "flex", gap: 4 }}>
              <button type="button" data-ui-id="left_btn_skill" style={{ ...cellBtn, flex: 1, height: 22 }} onClick={() => onAction("MOCK_技能")}>
                技能
              </button>
              <button type="button" data-ui-id="left_btn_equip" style={{ ...cellBtn, flex: 1, height: 22 }} onClick={() => onAction("MOCK_裝備")}>
                裝備
              </button>
            </div>
          </div>
        </div>

        <div
          data-ui-id="left_troop_title"
          style={{
            background: STYLE.panelRaise,
            boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
            padding: "2px 6px",
            display: "flex",
            alignItems: "center",
            flex: "0 0 auto",
          }}
        >
          <span style={{ fontSize: 11, color: STYLE.gold, letterSpacing: 3, fontFamily: STYLE.fontTitle, lineHeight: 1.4 }}>兵 力</span>
        </div>

        <div
          data-ui-id="left_troop_matrix"
          style={{ flex: "1 1 auto", display: "grid", gridTemplateColumns: "1fr 1fr", gridTemplateRows: "repeat(4, 1fr)", gap: 4, minHeight: 0 }}
        >
          {[0, 1, 2, 3, 4, 5, 6].map((index) => {
            const row = rows[index]
            if (!row) {
              const label = ["刀兵", "戟兵", "弓兵", "盾兵", "騎兵", "學者", "神獸"][index]
              return (
                <div
                  key={`troop_${index}`}
                  data-ui-id={`left_troop_${index}`}
                  data-troop-id=""
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                    padding: "0 4px",
                    background: STYLE.panelRaise,
                    boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
                    minHeight: 0,
                  }}
                >
                  <span
                    style={{
                      width: 14,
                      height: 14,
                      background: STYLE.panel,
                      boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                      fontFamily: STYLE.fontValue,
                      fontSize: 10,
                      display: "grid",
                      placeItems: "center",
                      flex: "0 0 auto",
                    }}
                  >
                    {label.slice(0, 1)}
                  </span>
                  <span
                    style={{
                      flex: 1,
                      fontSize: 10,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      fontFamily: STYLE.fontTitle,
                      color: STYLE.textMuted,
                    }}
                  >
                    {label}
                  </span>
                  <span data-ui-id={`left_troop_count_${index}`} style={{ fontFamily: STYLE.fontValue, fontSize: 10, color: STYLE.textMuted, flex: "0 0 auto" }}>
                    —
                  </span>
                </div>
              )
            }
            return (
              <div
                key={`troop_${index}`}
                data-ui-id={`left_troop_${index}`}
                data-troop-id={row.id ?? ""}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                  padding: "0 4px",
                  background: STYLE.panelRaise,
                  boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
                  minHeight: 0,
                }}
              >
                {row.id && HUD.unit[row.id] ? (
                  <img src={HUD.unit[row.id]} alt={row.name} draggable={false} style={{ width: 14, height: 14, objectFit: "contain", flex: "0 0 auto" }} />
                ) : (
                  <span
                    style={{
                      width: 14,
                      height: 14,
                      background: STYLE.panel,
                      boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                      fontFamily: STYLE.fontValue,
                      fontSize: 10,
                      display: "grid",
                      placeItems: "center",
                      flex: "0 0 auto",
                    }}
                  >
                    {row.name.slice(0, 1)}
                  </span>
                )}
                <span style={{ flex: 1, fontSize: 10, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontFamily: STYLE.fontTitle }}>
                  {row.name}
                </span>
                <span data-ui-id={`left_troop_count_${index}`} style={{ fontFamily: STYLE.fontValue, fontSize: 10, color: STYLE.text, flex: "0 0 auto" }}>
                  {row.count}
                </span>
              </div>
            )
          })}
          <button
            type="button"
            data-ui-id="left_troop_refill"
            onClick={() => onAction("MOCK_徵兵營")}
            style={{ ...cellBtn, minHeight: 0, background: STYLE.panel, boxShadow: `inset 0 0 0 1px ${STYLE.gold}`, color: STYLE.gold, fontSize: 10 }}
          >
            ⊕ 補充
          </button>
        </div>
      </div>
    </Panel>
  )
}
