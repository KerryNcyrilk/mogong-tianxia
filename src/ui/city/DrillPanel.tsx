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

/** WP-20b 點兵校場（Lv.20）：指派出戰主將／統帥調兵／12×8 開局站位／掛機修煉。 */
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
  onAuto,
  autoNote,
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
  onAuto: () => void
  autoNote?: string
}) {
  const [unitOverride, setUnitOverride] = useState<string | null>(null)
  const [countOverride, setCountOverride] = useState<number | null>(null)
  const [slot, setSlot] = useState<number>(0)
  const [pickId, setPickId] = useState<string | null>(null)
  // HOTFIX-SYMPTOM：入點兵校場自動選中首名可用武將（舊存檔 activeId 失效都唔會變「冇人可揀」）。
  const active =
    roster.generals.find((item) => item.id === pickId) ??
    roster.generals.find((item) => item.id === roster.activeId) ??
    roster.generals[0] ??
    null
  const six = active ? stats2009(active, config) : null
  const caps = six ? commandCapByUnit(six.cmd) : null
  // 自動預設「首個有庫存兵種」，唔會一入場就揀咗 0 兵兵種然後只彈「存量不足」。
  const firstStockUnit =
    config.troops.find((row) => (roster.troops[row.id] ?? 0) > 0)?.id ?? config.troops[0]?.id ?? "blade"
  const unit = unitOverride ?? firstStockUnit
  const unitCap = caps?.[unit] ?? 0
  // 兵數自動預設＝min(庫存, 統帥上限)，最少最低兵數；玩家改過就聽玩家。
  const autoCount = Math.max(config.formation.minCount, Math.min(roster.troops[unit] ?? 0, unitCap))
  const count = countOverride ?? autoCount
  const grid = roster.grid ?? []
  const minCount = config.formation.minCount
  // HOTFIX：唔再靜靜失敗——按鈕 disabled 時要講清楚差咩。
  const blockReason = !active
    ? "先揀一位出戰武將"
    : unitCap <= 0
      ? `統帥 ${six?.cmd ?? 0} 對${config.troops.find((row) => row.id === unit)?.name ?? unit}上限為 0，換統帥更高嘅武將`
      : count < minCount
        ? `兵數需 ≥ ${minCount}`
        : count > unitCap
          ? `超出統率上限 ${unitCap}`
          : (roster.troops[unit] ?? 0) < count
            ? `兵營存量不足（現有 ${Math.floor(roster.troops[unit] ?? 0)}）`
            : ""
  const formationRow = roster.formation.map((cell) => cell ?? { generalId: null, unit: null, count: 0 })
  const formedCount = formationRow.filter((cell) => cell.generalId && cell.unit && cell.count > 0).length

  return (
    <div
      data-ui-id="drill_panel"
      style={{ width: 700, maxWidth: "100%", maxHeight: "100%", overflow: "auto", ...box, fontFamily: STYLE.fontTitle, color: STYLE.text, fontSize: 12 }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
        <p style={{ margin: 0, fontSize: 16, color: STYLE.gold }}>
          點兵校場　Lv.{drillLevel}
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
                onClick={() => {
                  setPickId(item.id)
                  onActive(item.id)
                }}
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
              <button
                key={row.id}
                type="button"
                data-ui-id={`drill_unit_${row.id}`}
                onClick={() => {
                  setUnitOverride(row.id)
                  setCountOverride(null)
                }}
                style={{ ...btn, background: row.id === unit ? STYLE.gold : STYLE.panelRaise, color: row.id === unit ? STYLE.border : STYLE.text }}
              >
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
              onChange={(event) => {
                const next = Number(event.target.value)
                setCountOverride(Number.isFinite(next) ? next : 0)
              }}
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
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            <button
              type="button"
              data-ui-id="drill_assign"
              disabled={Boolean(blockReason)}
              onClick={() => {
                if (!active || blockReason) return
                onAssign(slot, active.id, unit, count)
              }}
              style={{ ...btn, background: blockReason ? STYLE.queued : STYLE.panelRaise, color: blockReason ? STYLE.textMuted : STYLE.text, cursor: blockReason ? "not-allowed" : "pointer" }}
            >
              派兵入格{formationRow[slot]?.generalId ? `（換走 ${formationRow[slot]?.count} 兵）` : ""}
            </button>
            <button
              type="button"
              data-ui-id="drill_auto"
              disabled={roster.generals.length === 0}
              onClick={() => onAuto()}
              style={{ ...btn, background: STYLE.gold, color: STYLE.border, cursor: roster.generals.length === 0 ? "not-allowed" : "pointer" }}
            >
              一鍵自動編隊
            </button>
          </div>
          <p data-ui-id="drill_block_reason" style={{ margin: "6px 0 0", color: blockReason ? STYLE.cinnabar : STYLE.textMuted, fontSize: 11 }}>
            {blockReason ? `未能派兵：${blockReason}` : `目前 ${formedCount}/${config.formation.slots} 格有兵（每位武將只可領一隊，多編要去酒館僱將）`}
          </p>
          {autoNote ? (
            <p data-ui-id="drill_auto_note" style={{ margin: "4px 0 0", color: STYLE.gold, fontSize: 11 }}>{autoNote}</p>
          ) : null}
          <p style={{ margin: "6px 0 0", color: STYLE.textMuted }}>
            {formationRow.map((cell, index) => {
              if (!cell.generalId) return `格${index + 1} 空`
              const general = roster.generals.find((item) => item.id === cell.generalId)
              const troop = config.troops.find((row) => row.id === cell.unit)
              return `格${index + 1} ${general?.name ?? "?"}·${troop?.name ?? "?"} ${cell.count}`
            }).join("　")}
          </p>
        </div>
      </div>

      <div style={{ ...box, marginBottom: 8 }}>
        <p style={{ margin: "0 0 6px", color: STYLE.textMuted }}>
          12×8 開局站位（金框「＋」＝可放；{active ? `目前放 ${active.name}` : "先揀武將"}；再點同一格撤回）
        </p>
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${GRID_COLS}, 1fr)`, gap: 2 }}>
          {Array.from({ length: GRID_COLS * GRID_ROWS }, (_, index) => {
            const occupant = grid[index]
            const general = occupant ? roster.generals.find((item) => item.id === occupant) : null
            return (
              <button
                key={index}
                type="button"
                data-ui-id={`drill_cell_${index}`}
                title={occupant ? `點一下撤回 ${general?.name ?? "此格"}` : active ? `點一下放 ${active.name} 到此格` : "先在左邊揀武將"}
                onClick={() => onPlace(index, occupant ? null : active?.id ?? null)}
                style={{
                  ...btn,
                  padding: "6px 0",
                  minHeight: 28,
                  background: occupant ? STYLE.gold : STYLE.panelRaise,
                  color: occupant ? STYLE.border : active ? STYLE.gold : STYLE.textMuted,
                  border: occupant ? `1px solid ${STYLE.gold}` : active ? `1px dashed ${STYLE.gold}` : `1px solid ${STYLE.border}`,
                  boxShadow: occupant ? `inset 0 0 0 1px ${STYLE.border}` : "none",
                }}
              >
                {general ? general.name.slice(0, 1) : active ? "＋" : "·"}
              </button>
            )
          })}
        </div>
        <p style={{ margin: "6px 0 0", color: STYLE.textMuted }}>
          已佈 {grid.filter(Boolean).length} 人 / {GRID_COLS * GRID_ROWS} 格　（開局按此格位入場）
        </p>
      </div>

      <div style={box}>
        <p style={{ margin: "0 0 6px", color: STYLE.textMuted }}>掛機修煉（每小時 +{TRAIN_EXP_PER_HOUR} 經驗，點兵校場每級 +3%，封頂 +60%）</p>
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
