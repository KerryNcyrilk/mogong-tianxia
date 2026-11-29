import type { CSSProperties } from "react"
import { STYLE } from "./tokens.ts"
import {
  TECH_GROUP_LABEL,
  TECH_MAX_LEVEL,
  techByGroup,
  techCost,
  techLevelOf,
  techProgress,
  type TechGroup,
} from "../../config/techTree.ts"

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
}

const GROUPS: TechGroup[] = ["domestic", "military", "defence"]

/** WP-28A 墨家書院：14 項科技（內政 4／軍事 5／城防 3），每項 Lv.1–5。 */
export function TechPanel({ tech, coin, wood, stone, iron, onStudy, onClose }: TechPanelProps) {
  const progress = techProgress(tech)
  return (
    <div data-ui-id="tech_panel" style={{ ...box, width: "min(560px, 94vw)", maxHeight: "86vh", overflow: "auto" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
        <strong data-ui-id="tech_title" style={{ fontFamily: STYLE.fontTitle, color: STYLE.gold, fontSize: 15, letterSpacing: 2 }}>
          墨家書院 · 科技
        </strong>
        <span data-ui-id="tech_progress" style={{ fontFamily: STYLE.fontValue, color: STYLE.textMuted, fontSize: 11 }}>
          已研 {progress.learned} / {progress.total}
        </span>
      </div>
      <div data-ui-id="tech_cost_line" style={{ fontFamily: STYLE.fontValue, color: STYLE.textMuted, fontSize: 11, marginBottom: 8 }}>
        刀幣 {coin} · 木 {wood} · 石 {stone} · 鐵 {iron}
      </div>
      {GROUPS.map((group) => (
        <section key={group} style={{ marginBottom: 10 }}>
          <div style={{ fontFamily: STYLE.fontTitle, color: STYLE.gold, fontSize: 12, marginBottom: 4 }}>
            {TECH_GROUP_LABEL[group]}
          </div>
          {techByGroup(group).map((def) => {
            const level = techLevelOf(tech, def.id)
            const capped = level >= TECH_MAX_LEVEL
            const cost = techCost(def, level)
            const affordable =
              () => coin >= cost.coin && wood >= cost.wood && stone >= cost.stone && iron >= cost.iron
            const ok = !capped && affordable()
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
                  background: STYLE.panelRaise,
                  boxShadow: `inset 0 -1px 0 ${STYLE.border}`,
                  marginBottom: 3,
                }}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <span style={{ fontFamily: STYLE.fontTitle, color: STYLE.text, fontSize: 12 }}>
                    {def.name}
                    <span data-ui-id={`tech_lv_${def.id}`} style={{ color: STYLE.gold, marginLeft: 6, fontFamily: STYLE.fontValue }}>
                      Lv.{level}/5
                    </span>
                  </span>
                  <span style={{ fontFamily: STYLE.fontValue, color: STYLE.textMuted, fontSize: 10 }}>
                    {def.effect} · {capped ? "已滿級" : parts.join(" · ")}
                  </span>
                </div>
                <button
                  type="button"
                  data-ui-id={`tech_study_${def.id}`}
                  style={{ ...btn, borderColor: ok ? STYLE.gold : STYLE.textMuted, color: ok ? STYLE.gold : STYLE.textMuted, cursor: ok ? "pointer" : "default" }}
                  onClick={() => { if (ok) onStudy(def.id) }}
                >
                  {capped ? "滿級" : "研習"}
                </button>
              </div>
            )
          })}
        </section>
      ))}
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 6 }}>
        <button type="button" data-ui-id="tech_close" style={btn} onClick={onClose}>
          收 起
        </button>
      </div>
    </div>
  )
}
