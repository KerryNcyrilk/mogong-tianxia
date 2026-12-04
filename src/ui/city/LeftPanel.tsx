import type { CSSProperties, ReactNode } from "react"
import { place, textFace } from "./box.ts"
import { MOCK_GENERAL, MOCK_LORD, MOCK_RESOURCES, MOCK_TROOPS } from "./mock.ts"
import { FaceButton, Panel } from "./parts.tsx"
import { Portrait } from "./Portrait.tsx"
import { STYLE, controlNode, uiNode, type UiProfile } from "./tokens.ts"
import { HUD } from "./hudAssets.ts"
import { generalSlotUnlockInfo, unitUnlockInfo, type ProgressionInput } from "../../config/progression.ts"

/**
 * WP-32：左欄 HUD 按 Kerry 參考圖重排（寫實古風，非 Q 版）。
 * 上半：君主區（頭像＋名＋聲望/爵位/聯盟）→ 四粒橫排入口（領俸祿／排行／寶庫／信件）
 *      → 城池名列 → 七行資源（圖標＋名＋數值＋存量條＋圓形加號）。
 * 下半：武將牌匾＋4 槽（2×2）＋姓名/經驗/狀態/技能裝備；兵力牌匾＋2×4 兵種＋補充。
 */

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
  /** 未解鎖出戰位（封鎖狀態，不顯示普通武將頭像與 LV.0）。 */
  locked?: boolean
  /** 已解鎖但尚未派將之空位。 */
  empty?: boolean
  /** 該欄位解鎖所需聲望。 */
  needPrestige?: number
}

/** 判定左下角武將欄位呈現狀態：未開啟／LV.0 一律歸為封鎖，避免渲染未解鎖武將頭像。 */
export function classifyGeneralSlot(row: LeftGeneralView | undefined): "locked" | "empty" | "active" {
  if (!row) return "empty"
  if (row.locked) return "locked"
  if (row.empty) return "empty"
  if (row.level <= 0) return "locked"
  return "active"
}

export interface LeftTroopView {
  id?: string
  name: string
  count: number | string
}

/** 把「51,298/63,002」拆成存量比例；無分母時回 null。 */
function stockRatio(text: string | undefined): number | null {
  if (!text) return null
  const parts = text.split("/")
  if (parts.length !== 2) return null
  const toNum = (raw: string) => Number(raw.replace(/[^0-9.]/g, ""))
  const cur = toNum(parts[0])
  const cap = toNum(parts[1])
  if (!Number.isFinite(cur) || !Number.isFinite(cap) || cap <= 0) return null
  return Math.max(0, Math.min(1, cur / cap))
}

const flatBtn: CSSProperties = {
  border: 0,
  padding: 0,
  borderRadius: 0,
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  fontFamily: STYLE.fontTitle,
  color: STYLE.text,
  background: STYLE.panelRaise,
  boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
}

/** 段落牌匾：黑底金字，兩側細金線（對應參考圖「武將」「兵力」）。 */
function SectionPlate({ id, text, right }: { id: string; text: string; right?: ReactNode }) {
  return (
    <div
      data-ui-id={id}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        height: 22,
        padding: "0 6px",
        background: STYLE.border,
        boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
        flex: "0 0 auto",
      }}
    >
      <span style={{ flex: 1, height: 1, background: STYLE.gold }} />
      <span style={{ fontSize: 12, color: STYLE.gold, letterSpacing: 4, lineHeight: 1 }}>{text}</span>
      <span style={{ flex: 1, height: 1, background: STYLE.gold }} />
      {right ? <span style={{ display: "flex", alignItems: "center", gap: 4 }}>{right}</span> : null}
    </div>
  )
}

/** WP-39A：聯盟入口暫時隱藏（保留資料結構，方便日後重開）。 */
const SHOW_ALLIANCE = false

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
  monarch = null,
  troopBandTop = 560,
  progression,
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
  /** 4 格頭像槽（最多取前 4 位）。 */
  generals?: readonly LeftGeneralView[]
  /** 當前檢視武將 id（對應其中一格）。 */
  activeId?: string | null
  /** WP-39C：自訂君主名號與頭像。 */
  monarch?: { name: string; avatarId: string; system: string } | null
  /** 兵力帶頂線（720 座標）：由主城底欄高度換算，令左 HUD 與聊天欄同一水平帶。 */
  troopBandTop?: number
  /** 四階段解鎖：武將位 1–4 與七兵種是否可見可用；未傳即全部解鎖（舊呼叫端相容）。 */
  progression?: ProgressionInput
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
  const active =
    slots.find((row) => classifyGeneralSlot(row) === "active" && row.id === activeId) ??
    slots.find((row) => classifyGeneralSlot(row) === "active") ??
    null
  const rows = troopRows as readonly LeftTroopView[]
  const activeName = active?.name ?? generalView.name
  const pct = Math.max(0, Math.min(100, Math.round(active?.pct ?? generalView.expPct ?? 0)))
  const status = active?.status ?? generalView.status ?? "閒置"
  const totalTroops = rows.reduce((sum, row) => sum + (Number(String(row.count).replace(/[^0-9.]/g, "")) || 0), 0)

  return (
    <Panel node={panel} profile={profile} bg={HUD.leftPanelBg}>
      {/* ===== 君主區 ===== */}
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
        {monarch ? (
          <span data-ui-id="monarch_avatar" style={{ display: "grid", placeItems: "center", width: "100%", height: "100%" }}>
            <Portrait id={monarch.avatarId} system={monarch.system} size={Math.round(avatar.w) - 4} />
          </span>
        ) : (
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
        )}
      </div>
      <p data-ui-id="monarch_name_view" style={{ ...place(name, panel), ...textFace(name, "title"), display: "flex", alignItems: "center", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {monarch?.name ?? MOCK_LORD.name}
      </p>
      <div style={{ ...place(prestigeNode, panel), display: "flex", alignItems: "center", gap: 6, fontFamily: STYLE.fontValue, fontSize: 12 }}>
        <span style={{ color: STYLE.textMuted }}>聲望</span>
        <span style={{ flex: 1, height: 1, background: STYLE.border }} />
        <span style={{ color: STYLE.text }}>{(prestige ?? Number(MOCK_LORD.prestige)).toLocaleString()}</span>
      </div>
      <div style={{ ...place(peerage, panel), display: "flex", alignItems: "center", gap: 6, fontFamily: STYLE.fontTitle, fontSize: 12 }}>
        <span style={{ color: STYLE.textMuted }}>爵位</span>
        <span style={{ flex: 1, height: 1, background: STYLE.border }} />
        <span style={{ color: STYLE.text }}>{MOCK_LORD.peerage}</span>
      </div>
      {/* WP-39A：暫時隱藏聯盟入口（資料欄位保留，僅 UI 不渲染）。 */}
      {SHOW_ALLIANCE ? (
        <div style={{ ...place(alliance, panel), display: "flex", alignItems: "center", gap: 6, fontFamily: STYLE.fontTitle, fontSize: 10 }}>
          <span style={{ color: STYLE.textMuted }}>聯盟</span>
          <span style={{ flex: 1, height: 1, background: STYLE.border }} />
          <span style={{ color: STYLE.textMuted, whiteSpace: "nowrap", overflow: "hidden" }}>{MOCK_LORD.alliance}</span>
        </div>
      ) : null}

      {/* ===== 四粒橫排入口 ===== */}
      <FaceButton origin={panel} face={uiNode(profile, "salary")} hit={controlNode(profile, "salary")} title="領俸祿" onClick={() => onAction("MOCK_領俸祿")}>
        領俸祿
      </FaceButton>
      <FaceButton origin={panel} face={uiNode(profile, "ranking")} hit={controlNode(profile, "ranking")} title="排行" onClick={() => onAction("MOCK_排行")}>
        排行
      </FaceButton>
      <FaceButton origin={panel} face={uiNode(profile, "treasury")} hit={controlNode(profile, "treasury")} title="寶庫" onClick={() => onAction("MOCK_寶庫")}>
        寶庫
      </FaceButton>
      <FaceButton origin={panel} face={uiNode(profile, "mail")} hit={controlNode(profile, "mail")} title="信件" onClick={() => onAction("MOCK_信件")}>
        信件
      </FaceButton>

      {/* ===== 城池名列（域城） ===== */}
      <div
        title={log}
        aria-label={`${MOCK_LORD.city} ${log}`}
        style={{
          ...place(city, panel),
          ...textFace(city, "title"),
          display: "flex",
          alignItems: "center",
          paddingLeft: 12,
          background: STYLE.panelRaise,
          boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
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

      {/* ===== 七行資源 ===== */}
      {MOCK_RESOURCES.map((resource, index) => {
        const row = uiNode(profile, resource.id)
        const icon = uiNode(profile, `${resource.id}_icon`)
        const value = uiNode(profile, `${resource.id}_value`)
        const bar = uiNode(profile, `${resource.id}_yield`)
        const text = resources?.[resource.id]?.value ?? resource.value
        const ratio = stockRatio(text)
        const isCoin = resource.id === "res_coin"
        // WP-39A：滿倉時保留「現值 / 上限」，後綴金色「滿」，進度條鎖 100% 實金。
        const full = ratio !== null && ratio >= 1
        const shownText = full ? text.replace(/\s*滿$/, "") : text
        return (
          <div key={resource.id}>
            <div
              data-ui-id={resource.id}
              title={`${resource.name}${taxLabel && isCoin ? ` 稅${taxLabel}` : ""}`}
              style={{ ...place(row, panel), background: index % 2 === 0 ? STYLE.panel : STYLE.panelRaise, boxShadow: `inset 0 -1px 0 ${STYLE.border}` }}
            />
            <div style={{ ...place(icon, panel) }}>
              <ResIcon id={resource.id} name={resource.name} />
            </div>
            <div
              data-ui-id={`${resource.id}_name`}
              style={{ position: "absolute", left: icon.x + icon.w + 6, top: row.y + 4, fontFamily: STYLE.fontTitle, fontSize: 12, lineHeight: "14px", color: STYLE.text }}
            >
              {resource.name}
            </div>
            <div
              data-ui-id={`${resource.id}_full`}
              data-full={full ? "1" : "0"}
              style={{
                position: "absolute",
                left: value.x,
                top: value.y,
                width: value.w,
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
                gap: 3,
                fontFamily: STYLE.fontValue,
                fontSize: 12,
                lineHeight: "18px",
                color: STYLE.text,
                whiteSpace: "nowrap",
                overflow: "hidden",
              }}
            >
              <span>{shownText}</span>
              {full ? (
                <span
                  data-ui-id={`${resource.id}_full_tag`}
                  style={{ color: STYLE.gold, fontFamily: STYLE.fontTitle, fontSize: 10, flex: "0 0 auto" }}
                >
                  滿
                </span>
              ) : null}
            </div>
            <div data-ui-id={`${resource.id}_bar`} style={{ ...place(bar, panel), background: STYLE.border }}>
              {ratio !== null || isCoin ? (
                <span
                  style={{
                    display: "block",
                    height: "100%",
                    width: `${Math.round((ratio ?? 1) * 100)}%`,
                    background: ratio !== null ? (ratio >= 1 ? STYLE.gold : STYLE.building) : STYLE.complete,
                  }}
                />
              ) : null}
            </div>
            <button
              type="button"
              data-ui-id={`${resource.id}_add`}
              title={isCoin ? `${resource.name} 加／切稅率` : `${resource.name} 加`}
              onClick={() => onAction(`MOCK_加${resource.name}`)}
              style={{
                ...place(uiNode(profile, `${resource.id}_plus`), panel),
                borderRadius: 12,
                border: 0,
                padding: 0,
                cursor: "pointer",
                background: STYLE.gold,
                color: STYLE.border,
                fontFamily: STYLE.fontValue,
                fontSize: 13,
                lineHeight: "20px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              +
            </button>
          </div>
        )
      })}

      {/* ===== 下半：武將＋兵力 ===== */}
      <div
        data-ui-id="left_war_panel"
        style={{
          ...place(warPanel, panel),
          display: "flex",
          flexDirection: "column",
          gap: 4,
          padding: "4px 6px 6px",
          background: STYLE.panel,
        }}
      >
        <SectionPlate id="left_general_plate" text="武 將" />
        {/* WP-37B：雙欄 Grid——左 4 個 1:1 頭像，右 4 區（名／技能裝備／兵力題／兵力網格）嚴格等高。 */}
        <div
          data-ui-id="left_war_grid"
          style={{
            display: "grid",
            gridTemplateColumns: "40px 1fr",
            gap: 6,
            whiteSpace: "nowrap",
            overflow: "hidden",
          }}
        >
          <div
            data-ui-id="left_general_slots"
            style={{ display: "grid", gridTemplateRows: "repeat(4, 1fr)", gap: 3, width: 40 }}
          >
            {[0, 1, 2, 3].map((index) => {
              const row = slots[index]
              const slotState = classifyGeneralSlot(row)
              const slotInfo = progression ? generalSlotUnlockInfo(index + 1, progression) : null
              const isLockedSlot = slotState === "locked" || (slotState === "empty" && Boolean(slotInfo && !slotInfo.unlocked))
              if (isLockedSlot) {
                const need = row?.needPrestige ?? 0
                const lockTitle = slotInfo && !slotInfo.unlocked
                  ? `🔒 未開啟 · ${slotInfo.reason}`
                  : need > 0 ? `🔒 未開啟 · 需聲望 ${need} 解鎖` : "🔒 未開啟 · 聲望解鎖"
                return (
                  <button
                    key={`slot_${index}`}
                    type="button"
                    data-ui-id={`left_slot_${index}`}
                    data-slot-state="locked"
                    data-locked="true"
                    aria-label="未開啟"
                    title={lockTitle}
                    onClick={() => onAction(`MOCK_槽位鎖:${index + 1}:${need}`)}
                    style={{
                      ...flatBtn,
                      position: "relative",
                      width: 40,
                      height: 40,
                      padding: 0,
                      overflow: "hidden",
                      flexDirection: "column",
                      justifyContent: "center",
                      gap: 1,
                      background: STYLE.border,
                      boxShadow: `inset 0 0 0 1px ${STYLE.queued}, inset 0 0 0 2px ${STYLE.border}`,
                      color: STYLE.textMuted,
                      cursor: "not-allowed",
                    }}
                  >
                    <svg
                      data-ui-id={`left_slot_lock_${index}`}
                      viewBox="0 0 20 20"
                      width={16}
                      height={16}
                      aria-hidden="true"
                      style={{ display: "block", marginBottom: 6 }}
                    >
                      <path
                        d="M6.5 9V6.5a3.5 3.5 0 0 1 7 0V9"
                        fill="none"
                        stroke={STYLE.textMuted}
                        strokeWidth={1.8}
                      />
                      <rect x={4.5} y={9} width={11} height={8.5} fill={STYLE.panelRaise} stroke={STYLE.queued} strokeWidth={1.4} />
                      <circle cx={10} cy={12.8} r={1.3} fill={STYLE.border} />
                      <rect x={9.3} y={13.4} width={1.4} height={2.3} fill={STYLE.border} />
                    </svg>
                    <span
                      data-ui-id={`left_slot_locked_label_${index}`}
                      style={{
                        position: "absolute",
                        left: 0,
                        right: 0,
                        bottom: 0,
                        background: STYLE.border,
                        color: STYLE.textMuted,
                        fontFamily: STYLE.fontTitle,
                        fontSize: 9,
                        lineHeight: "12px",
                        textAlign: "center",
                        letterSpacing: 0,
                      }}
                    >
                      未開啟
                    </span>
                  </button>
                )
              }
              if (slotState === "empty" || !row) {
                return (
                  <button
                    key={`slot_${index}`}
                    type="button"
                    data-ui-id={`left_slot_${index}`}
                    data-slot-state="empty"
                    title="空位 · 前往酒館招賢"
                    onClick={() => onAction("MOCK_招賢")}
                    style={{
                      ...flatBtn,
                      width: 40,
                      height: 40,
                      padding: 0,
                      background: STYLE.panel,
                      backgroundImage: `url(${HUD.avatarFrame})`,
                      backgroundSize: "100% 100%",
                      backgroundRepeat: "no-repeat",
                      boxShadow: `inset 0 0 0 1px ${STYLE.border}, inset 0 0 0 2px ${STYLE.gold}`,
                      color: STYLE.textMuted,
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
                  data-slot-state="active"
                  title={`${row.name} · 切換檢視`}
                  onClick={() => onAction(`MOCK_選將:${row.id}`)}
                  style={{
                    ...flatBtn,
                    position: "relative",
                    width: 40,
                    height: 40,
                    overflow: "hidden",
                    padding: 0,
                    border: 0,
                    background: STYLE.panel,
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

          <div style={{ display: "grid", gridTemplateRows: "auto auto auto 1fr", gap: 4, minWidth: 0 }}>
            {/* ① 姓名／經驗／狀態 */}
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 4 }}>
                <span style={{ fontSize: 10, color: STYLE.textMuted, fontFamily: STYLE.fontTitle, flex: "0 0 40px" }}>姓名</span>
                <span
                  data-ui-id="left_general_name"
                  style={{ flex: 1, fontSize: 12, color: STYLE.gold, letterSpacing: 0.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontFamily: STYLE.fontTitle }}
                >
                  {activeName}
                </span>
              </div>
              <div data-ui-id="left_general_exp" style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <span style={{ fontSize: 10, color: STYLE.textMuted, fontFamily: STYLE.fontTitle, flex: "0 0 40px" }}>經驗</span>
                <span style={{ position: "relative", flex: 1, height: 7, background: STYLE.border, display: "block", boxShadow: `inset 0 0 0 1px ${STYLE.panelRaise}` }}>
                  <span style={{ display: "block", height: "100%", width: `${pct}%`, background: STYLE.gold }} />
                  <span
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: 0,
                      bottom: 0,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontFamily: STYLE.fontValue,
                      fontSize: 8,
                      color: STYLE.text,
                      letterSpacing: "0.02em",
                    }}
                  >
                    {pct}%
                  </span>
                </span>
              </div>
              <div data-ui-id="left_general_status" style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <span style={{ fontSize: 10, color: STYLE.textMuted, fontFamily: STYLE.fontTitle, flex: "0 0 40px" }}>狀態</span>
                <span style={{ flex: 1, fontFamily: STYLE.fontTitle, fontSize: 10, color: STYLE.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {status}
                  {morale !== undefined ? ` · 民心${morale}` : ""}
                </span>
                <button
                  type="button"
                  data-ui-id="left_status_plus"
                  title="前往點兵校場／修煉"
                  onClick={() => onAction("MOCK_點兵校場")}
                  style={{
                    width: 20,
                    height: 20,
                    flex: "0 0 auto",
                    borderRadius: 10,
                    border: 0,
                    padding: 0,
                    cursor: "pointer",
                    background: STYLE.panelRaise,
                    boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                    color: STYLE.gold,
                    fontSize: 12,
                    lineHeight: 1,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  ＋
                </button>
              </div>
            </div>

            {/* ② 技能｜裝備（等寬雙鈕） */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 5 }}>
              <button type="button" data-ui-id="left_btn_skill" style={{ ...flatBtn, height: 20, fontSize: 10 }} onClick={() => onAction("MOCK_技能")}>
                技能
              </button>
              <button type="button" data-ui-id="left_btn_equip" style={{ ...flatBtn, height: 20, fontSize: 10 }} onClick={() => onAction("MOCK_裝備")}>
                裝備
              </button>
              <button type="button" data-ui-id="left_btn_roster" style={{ ...flatBtn, height: 20, fontSize: 10 }} onClick={() => onAction("MOCK_麾下")}>
                麾下
              </button>
            </div>

          </div>
        </div>
      </div>

      {/* ===== 兵力帶：與底欄同一水平帶（top = 720 - 底欄高），左 HUD 與聊天欄頂線齊平 ===== */}
      <div
        data-ui-id="left_troop_panel"
        style={{
          position: "absolute",
          left: 0,
          top: troopBandTop,
          width: 276,
          height: 720 - troopBandTop,
          display: "flex",
          flexDirection: "column",
          gap: 3,
          padding: "3px 6px 6px",
          boxSizing: "border-box",
          background: STYLE.panel,
          boxShadow: `inset 0 1px 0 ${STYLE.gold}`,
        }}
      >
            {/* ③ 兵力題列 */}
            <div
              id="left_troop_title"
              data-ui-id="left_troop_title"
              style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 5, height: 16, background: STYLE.border, boxShadow: `inset 0 0 0 1px ${STYLE.gold}` }}
            >
              <span style={{ color: STYLE.gold, fontFamily: STYLE.fontTitle, fontSize: 10, letterSpacing: "0.32em" }}>兵力</span>
              <span data-ui-id="left_troop_total" style={{ fontFamily: STYLE.fontValue, fontSize: 10, color: STYLE.text, whiteSpace: "nowrap" }}>
                共 {totalTroops.toLocaleString()}
              </span>
            </div>

            {/* ④ 4 行×2 列兵力網格 */}
            <div
              data-ui-id="left_troop_matrix"
              style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gridTemplateRows: "repeat(4, 1fr)", gap: 3, minHeight: 0, flex: 1 }}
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
                      style={{ display: "flex", alignItems: "center", gap: 4, padding: "0 4px", background: STYLE.panelRaise, boxShadow: `inset 0 0 0 1px ${STYLE.border}`, minHeight: 0 }}
                    >
                      <span
                        style={{
                          width: 14,
                          height: 14,
                          background: STYLE.panel,
                          boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                          fontFamily: STYLE.fontValue,
                          fontSize: 9,
                          display: "grid",
                          placeItems: "center",
                          flex: "0 0 auto",
                        }}
                      >
                        {label.slice(0, 1)}
                      </span>
                      <span style={{ flex: 1, fontSize: 10, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontFamily: STYLE.fontTitle, color: STYLE.textMuted }}>
                        {label}
                      </span>
                      <span data-ui-id={`left_troop_count_${index}`} style={{ fontFamily: STYLE.fontValue, fontSize: 10, color: STYLE.textMuted, flex: "0 0 auto", fontVariantNumeric: "tabular-nums" }}>
                        —
                      </span>
                    </div>
                  )
                }
                const unitLock = progression && row.id ? unitUnlockInfo(row.id, progression) : null
                const locked = unitLock !== null && !unitLock.unlocked
                return (
                  <div
                    key={`troop_${index}`}
                    data-ui-id={`left_troop_${index}`}
                    data-troop-id={row.id ?? ""}
                    data-locked={locked ? "true" : undefined}
                    title={locked ? `🔒 ${row.name}：${unitLock?.reason ?? ""}` : undefined}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 4,
                      padding: "0 4px",
                      background: locked ? STYLE.border : STYLE.panelRaise,
                      boxShadow: `inset 0 0 0 1px ${locked ? STYLE.queued : STYLE.border}`,
                      minHeight: 0,
                    }}
                  >
                    {row.id && HUD.unit[row.id] ? (
                      <img
                        src={HUD.unit[row.id]}
                        alt={row.name}
                        draggable={false}
                        style={{ width: 14, height: 14, objectFit: "contain", flex: "0 0 auto", filter: locked ? "grayscale(1) brightness(0.6)" : undefined }}
                      />
                    ) : (
                      <span
                        style={{
                          width: 14,
                          height: 14,
                          background: STYLE.panel,
                          boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                          fontFamily: STYLE.fontValue,
                          fontSize: 9,
                          display: "grid",
                          placeItems: "center",
                          flex: "0 0 auto",
                        }}
                      >
                        {row.name.slice(0, 1)}
                      </span>
                    )}
                    <span style={{ flex: 1, fontSize: 10, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontFamily: STYLE.fontTitle, color: locked ? STYLE.textMuted : STYLE.text }}>
                      {locked ? "🔒 " : ""}
                      {row.name}
                    </span>
                    <span
                      data-ui-id={`left_troop_count_${index}`}
                      style={{ fontFamily: STYLE.fontValue, fontSize: 10, color: locked ? STYLE.textMuted : STYLE.text, flex: "0 0 auto", fontVariantNumeric: "tabular-nums" }}
                    >
                      {row.count}
                    </span>
                  </div>
                )
              })}
              <button
                type="button"
                data-ui-id="left_troop_refill"
                onClick={() => onAction("MOCK_徵兵營")}
                style={{ ...flatBtn, minHeight: 0, background: STYLE.panel, boxShadow: `inset 0 0 0 1px ${STYLE.gold}`, color: STYLE.gold, fontSize: 10 }}
              >
                ⊕ 補充
              </button>
            </div>
      </div>
    </Panel>
  )
}
