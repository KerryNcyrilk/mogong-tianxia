import { useState, type CSSProperties } from "react"
import { STYLE } from "./tokens.ts"
import type { GeneralConfig, RosterState } from "../../general/types.ts"
import { GRID_COLS, GRID_ROWS, expPct } from "../../general/engine.ts"
import { commandCapByUnit, stats2009 } from "../../config/generals2009.ts"
import { DRILL_LEVEL_REQUIRED, TRAIN_EXP_PER_HOUR, spiritOf } from "../../general/camp.ts"

const box: CSSProperties = {
  background: STYLE.panel,
  boxShadow: `inset 0 0 0 2px ${STYLE.border}, inset 0 0 0 3px ${STYLE.gold}`,
  padding: 10,
}

const btn: CSSProperties = {
  background: STYLE.panelRaise,
  color: STYLE.text,
  border: `1px solid ${STYLE.gold}`,
  fontFamily: STYLE.fontTitle,
  fontSize: 12,
  lineHeight: 1.2,
  padding: "5px 8px",
  cursor: "pointer",
}

/** WP-20b 校場（Lv.20）：指派出戰主將／統帥調兵／12×8 開局站位／掛機修煉。 */
export function DrillPanel({
  roster,
  config,
  drillLevel,
  onClose,
  onActive,
  onAssign,
  onTrainStart,
  onTrainCollect,
  onPlace,
}: {
  roster: RosterState
  config: GeneralConfig
  drillLevel: number
  onClose: () => void
  onActive: (id: string) => void
  onAssign: (slotIndex: number, id: string, unit: string, count: number) => void
  onTrainStart: (id: string) => void
  onTrainCollect: (id: string) => void
  onPlace: (index: number, id: string | null) => void
}) {
  const [unit, setUnit] = useState<string>(config.troops[0]?.id ?? "blade")
  const [count, setCount] = useState<number>(config.formation.minCount)
  const [slot, setSlot] = useState<number>(0)
  const active = roster.generals.find((item) => item.id === roster.activeId) ?? roster.generals[0] ?? null
  const six = active ? stats2009(active, config) : null
  const caps = six ? commandCapByUnit(six.cmd) : null
  const unitCap = caps?.[unit] ?? 0
  const grid = roster.grid ?? []

  return (
    <div
      data-ui-id="drill_panel"
      style={{ width: 700, maxWidth: "100%", maxHeight: "100%", overflow: "auto", ...box, fontFamily: STYLE.fontTitle, color: STYLE.text, fontSize: 12 }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
        <p style={{ margin: 0, fontSize: 16, color: STYLE.gold }}>
          校場　Lv.{drillLevel}
          {drillLevel < DRILL_LEVEL_REQUIRED ? <span style={{ color: STYLE.textMuted, fontSize: 12 }}>（需 Lv.{DRILL_LEVEL_REQUIRED} 全功能）</span> : null}
        </p>
        <button type="button" onClick={onClose} style={btn}>關閉</button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 8 }}>
        <div style={box}>
          <p style={{ margin: "0 0 6px", color: STYLE.textMuted }}>指派出戰主將</p>
          {roster.generals.map((item) => {
            const row = stats2009(item, config)
            const chosen = item.id === roster.activeId
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onActive(item.id)}
                style={{ ...btn, display: "block", width: "100%", textAlign: "left", marginBottom: 4, background: chosen ? STYLE.gold : STYLE.panelRaise, color: chosen ? STYLE.border : STYLE.text }}
              >
                {chosen ? "★ " : ""}{item.name}　Lv.{item.level}　{row.tier.label}階　攻{row.atk} 防{row.def} 智{row.int} 精{row.spi} 速{row.spd} 統{row.cmd}
              </button>
            )
          })}
        </div>

        <div style={box}>
          <p style={{ margin: "0 0 6px", color: STYLE.textMuted }}>統帥調兵{active ? `（${active.name} 統 ${six?.cmd}）` : ""}</p>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 6 }}>
            {config.troops.map((row) => (
              <button key={row.id} type="button" onClick={() => setUnit(row.id)} style={{ ...btn, background: row.id === unit ? STYLE.gold : STYLE.panelRaise, color: row.id === unit ? STYLE.border : STYLE.text }}>
                {row.name} {Math.floor(roster.troops[row.id] ?? 0)}/{caps?.[row.id] ?? 0}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", gap: 4, alignItems: "center", marginBottom: 6 }}>
            <input
              type="number"
              value={count}
              min={0}
              max={unitCap}
              onChange={(event) => setCount(Number(event.target.value))}
              style={{ width: 90, background: STYLE.panelRaise, color: STYLE.text, border: `1px solid ${STYLE.gold}`, padding: "4px 6px" }}
            />
            <span style={{ color: STYLE.textMuted }}>上限 {unitCap}（每 4 統＝步 15／騎 5／學 5／獸 2.5）</span>
          </div>
          <div style={{ display: "flex", gap: 4, marginBottom: 6 }}>
            {roster.formation.map((_cell, index) => (
              <button key={index} type="button" onClick={() => setSlot(index)} style={{ ...btn, background: index === slot ? STYLE.gold : STYLE.panelRaise, color: index === slot ? STYLE.border : STYLE.text }}>
                格{index + 1}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              if (!active) return
              onAssign(slot, active.id, unit, count)
            }}
            style={btn}
          >
            派兵入格{roster.formation[slot]?.generalId ? `（換走 ${roster.formation[slot]?.count} 兵）` : ""}
          </button>
          <p style={{ margin: "6px 0 0", color: STYLE.textMuted }}>
            {roster.formation.map((cell, index) => {
              if (!cell.generalId) return `格${index + 1} 空`
              const general = roster.generals.find((item) => item.id === cell.generalId)
              const troop = config.troops.find((row) => row.id === cell.unit)
              return `格${index + 1} ${general?.name ?? "?"}·${troop?.name ?? "?"} ${cell.count}`
            }).join("　")}
          </p>
        </div>
      </div>

      <div style={{ ...box, marginBottom: 8 }}>
        <p style={{ margin: "0 0 6px", color: STYLE.textMuted }}>12×8 開局站位（點格放人，再點同一格清除）</p>
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${GRID_COLS}, 1fr)`, gap: 2 }}>
          {Array.from({ length: GRID_COLS * GRID_ROWS }, (_, index) => {
            const occupant = grid[index]
            const general = occupant ? roster.generals.find((item) => item.id === occupant) : null
            return (
              <button
                key={index}
                type="button"
                onClick={() => onPlace(index, occupant ? null : active?.id ?? null)}
                style={{ ...btn, padding: "6px 0", minHeight: 28, background: occupant ? STYLE.gold : STYLE.panelRaise, color: occupant ? STYLE.border : STYLE.textMuted }}
              >
                {general ? general.name.slice(0, 1) : "·"}
              </button>
            )
          })}
        </div>
        <p style={{ margin: "6px 0 0", color: STYLE.textMuted }}>
          已佈 {grid.filter(Boolean).length} 人 / {GRID_COLS * GRID_ROWS} 格　（開局按此格位入場）
        </p>
      </div>

      <div style={box}>
        <p style={{ margin: "0 0 6px", color: STYLE.textMuted }}>掛機修煉（每小時 +{TRAIN_EXP_PER_HOUR} 經驗，校場每級 +3%，封頂 +60%）</p>
        {roster.generals.map((item) => {
          const since = roster.training?.[item.id]
          const spirit = spiritOf(roster, item, config)
          return (
            <div key={item.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <span>
                {item.name}　Lv.{item.level}（{expPct(item, config)}%）　精神 {spirit}
                {since ? `　修煉中 +${TRAIN_EXP_PER_HOUR}/h` : ""}
              </span>
              {since ? (
                <button type="button" onClick={() => onTrainCollect(item.id)} style={btn}>結束並結算</button>
              ) : (
                <button type="button" onClick={() => onTrainStart(item.id)} style={btn}>派遣修煉</button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
