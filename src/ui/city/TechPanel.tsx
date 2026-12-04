import type { CSSProperties, ReactNode } from "react"
import { STYLE } from "./tokens.ts"
import { PanelHeader, panelBtn } from "./PanelHeader.tsx"
import {
  TECH_GROUP_LABEL,
  TECH_MAX_LEVEL,
  techByGroup,
  techCost,
  techLevelOf,
  techProgress,
  techUnlockLevel,
  techUnlockedAt,
  type TechGroup,
} from "../../config/techTree.ts"
import { LockBar } from "./LockBar.tsx"

const box: CSSProperties = {
  background: STYLE.panel,
  boxShadow: `inset 0 0 0 2px ${STYLE.border}, inset 0 0 0 3px ${STYLE.gold}`,
  padding: 12,
}

const btn: CSSProperties = {
  background: STYLE.panelRaise,
  color: STYLE.text,
  border: `1px solid ${STYLE.gold}`,
  fontFamily: STYLE.fontTitle,
  fontSize: 12,
  padding: "4px 8px",
  cursor: "pointer",
}

export interface TechPanelProps {
  tech: Readonly<Record<string, number>>
  /** 現有資源。 */
  coin: number
  wood: number
  stone: number
  iron: number
  onStudy: (id: string) => void
  onClose: () => void
  /** WP-36B：書院等級（＝buildings.stable 等級），決定 12 項科技解鎖門檻。 */
  academyLevel?: number
  /** WP-36B：書院等級上限（＝stable maxLevel），供「升級書院」按鈕封頂顯示。 */
  academyCap?: number
  /** WP-36B：頂欄「升級書院」——關閉本面板並開 stable 的升級彈窗。 */
  onUpgradeAcademy?: () => void
  /** 四階段：書院未解鎖時只可預覽，不可研習。 */
  locked?: boolean
  /** 鎖定原因（四階段條件文案）。 */
  lockReason?: string
}

const GROUPS: TechGroup[] = ["domestic", "military", "defence"]

/** WP-28A／WP-36B 墨家書院：12 項科技（內政 4／軍事 5／城防 3），每項 Lv.1–5。 */
export function TechPanel({
  tech,
  coin,
  wood,
  stone,
  iron,
  onStudy,
  onClose,
  academyLevel = 1,
  academyCap = 15,
  onUpgradeAcademy,
  locked = false,
  lockReason,
}: TechPanelProps) {
  const progress = techProgress(tech)
  const level = Math.max(1, Math.floor(academyLevel || 1))

  const actions: ReactNode = (
    <>
      <button
        type="button"
        data-ui-id="tech_upgrade_academy"
        style={{ ...panelBtn, color: STYLE.gold, borderColor: STYLE.gold }}
        disabled={locked || level >= academyCap}
        title={locked ? `🔒 ${lockReason ?? "書院未解鎖"}` : undefined}
        onClick={() => {
          if (onUpgradeAcademy) onUpgradeAcademy()
        }}
      >
        {level >= academyCap ? `書院已達上限 Lv.${academyCap}` : "升級書院"}
      </button>
      <button type="button" data-ui-id="tech_close" style={panelBtn} onClick={onClose}>
        關閉
      </button>
    </>
  )

  return (
    <div data-ui-id="tech_panel" style={{ ...box, width: "min(640px, 94vw)", maxHeight: "86vh", overflow: "auto" }}>
      <PanelHeader
        dataId="tech_header"
        title="墨家書院"
        level={level}
        note={`已研 ${progress.learned} / ${progress.total} · 書院等級決定高階墨經解鎖`}
        actions={actions}
      />
      {locked ? <LockBar reason={lockReason} hint="書院尚在封存，墨經仍可預覽，未解鎖前不可研習。" /> : null}
      <div data-ui-id="tech_cost_line" style={{ fontFamily: STYLE.fontValue, color: STYLE.textMuted, fontSize: 11, marginBottom: 8 }}>
        刀幣 {coin} · 木 {wood} · 石 {stone} · 鐵 {iron}
      </div>
      {GROUPS.map((group) => (
        <section key={group} style={{ marginBottom: 10 }}>
          <div style={{ fontFamily: STYLE.fontTitle, color: STYLE.gold, fontSize: 12, marginBottom: 4 }}>
            {TECH_GROUP_LABEL[group]}
          </div>
          {techByGroup(group).map((def) => {
            const techLv = techLevelOf(tech, def.id)
            const capped = techLv >= TECH_MAX_LEVEL
            const need = techUnlockLevel(def)
            const unlocked = techUnlockedAt(def, level)
            const cost = techCost(def, techLv)
            const affordable = coin >= cost.coin && wood >= cost.wood && stone >= cost.stone && iron >= cost.iron
            const ok = !locked && unlocked && !capped && affordable
            const parts = [`刀 ${cost.coin}`]
            if (cost.wood) parts.push(`木 ${cost.wood}`)
            if (cost.stone) parts.push(`石 ${cost.stone}`)
            if (cost.iron) parts.push(`鐵 ${cost.iron}`)
            return (
              <div
                key={def.id}
                data-ui-id={`tech_row_${def.id}`}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  padding: "4px 6px",
                  background: unlocked ? STYLE.panelRaise : STYLE.border,
                  boxShadow: `inset 0 -1px 0 ${STYLE.border}`,
                  marginBottom: 3,
                }}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <span style={{ fontFamily: STYLE.fontTitle, color: STYLE.text, fontSize: 12 }}>
                    {def.name}
                    <span data-ui-id={`tech_lv_${def.id}`} style={{ color: STYLE.gold, marginLeft: 6, fontFamily: STYLE.fontValue }}>
                      Lv.{techLv}/5
                    </span>
                  </span>
                  <span style={{ fontFamily: STYLE.fontValue, color: STYLE.textMuted, fontSize: 10 }}>
                    {def.effect} · {unlocked ? (capped ? "已滿級" : parts.join(" · ")) : `需書院 Lv.${need}`}
                  </span>
                </div>
                <button
                  type="button"
                  data-ui-id={`tech_study_${def.id}`}
                  data-locked={!locked && unlocked ? undefined : "1"}
                  style={{ ...btn, borderColor: ok ? STYLE.gold : STYLE.textMuted, color: ok ? STYLE.gold : STYLE.textMuted, cursor: ok ? "pointer" : "default" }}
                  onClick={() => { if (ok && !locked) onStudy(def.id) }}
                >
                  {locked ? "🔒 未解鎖" : unlocked ? (capped ? "滿級" : "研習") : `需 Lv.${need}`}
                </button>
              </div>
            )
          })}
        </section>
      ))}
    </div>
  )
}
