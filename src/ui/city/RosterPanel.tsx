import { useState } from "react"
import { STYLE } from "./tokens.ts"
import { PanelHeader, panelBtn } from "./PanelHeader.tsx"
import { Portrait } from "./Portrait.tsx"
import type { RosterState } from "../../general/types.ts"
import { general75Of, GENERALS75, TIER75_META, type Tier75 } from "../../config/generals75.ts"
import { troopsTotalOf } from "../../general/camp.ts"
import { LINEUP_SLOTS, isProtectedGeneral, lineupIds, lineupLimit } from "../../general/lineup.ts"
import { generalSlotRequirementText } from "../../config/generalSlots.ts"
import type { ProgressionInput } from "../../config/progression.ts"

const box = {
  background: STYLE.panel,
  boxShadow: `inset 0 0 0 2px ${STYLE.border}, inset 0 0 0 3px ${STYLE.gold}`,
} as const

const TIER_COLOR: Record<Tier75, string> = {
  darkgold: STYLE.gold,
  gold: STYLE.complete,
  red: STYLE.cinnabar,
  red2: STYLE.cinnabar,
  white: STYLE.textMuted,
}

type FilterId = "all" | Tier75

const FILTERS: { id: FilterId; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "darkgold", label: "暗金" },
  { id: "gold", label: "金" },
  { id: "red", label: "紅" },
  { id: "white", label: "白" },
]

/**
 * WP-39D《麾下武將列表》：上排出戰位 1–4（聲望解鎖），下排全名冊。
 * 換下必定先遣返殘兵回兵營池（結算交回主城）；酒館招募不再受出戰位上限阻擋。
 */
export function RosterPanel({
  roster,
  prestige,
  progression,
  tavernLevel,
  onClose,
  onAssign,
  onBench,
  onDismiss,
}: {
  roster: RosterState
  prestige: number
  progression?: ProgressionInput
  /** WP-63B：酒館等級（出戰位改由酒館等級解鎖，不再看聲望）。 */
  tavernLevel?: number
  onClose: () => void
  onAssign: (id: string, slotIndex: number) => void
  onBench: (slotIndex: number) => void
  onDismiss: (id: string) => void
}) {
  const [pickedSlot, setPickedSlot] = useState(0)
  const [filter, setFilter] = useState<FilterId>("all")
  const [view, setView] = useState<"mine" | "all75">("mine")
  const limit = lineupLimit(prestige, progression, tavernLevel)
  const pickedLocked = pickedSlot >= limit
  const pickedReason = generalSlotRequirementText(pickedSlot + 1)
  const garrisonId = roster.northGateDefense?.garrisonGeneralId ?? null
  const lineup = lineupIds(roster, prestige, progression, tavernLevel).map(
    (id) => (id ? roster.generals.find((row) => row.id === id) ?? null : null),
  )
  const rows = roster.generals
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => {
      if (filter === "all") return true
      const tier = (general75Of(row.id)?.tier ?? row.tier75 ?? "white") as Tier75
      if (filter === "red") return tier === "red" || tier === "red2"
      return tier === filter
    })

  return (
    <div
      data-ui-id="roster_panel"
      style={{ width: 760, maxWidth: "100%", maxHeight: "100%", overflow: "auto", padding: 10, ...box, fontFamily: STYLE.fontTitle, color: STYLE.text, fontSize: 12 }}
    >
      <PanelHeader
        dataId="roster_header"
        title="麾下武將"
        note={`名冊 ${roster.generals.length} 人 · 出戰位 ${limit}/${LINEUP_SLOTS}（四階段解鎖）`}
        actions={<button type="button" data-ui-id="roster_close" aria-label="關閉" onClick={onClose} style={panelBtn}>關閉</button>}
      />

      <div data-ui-id="roster_view_tabs" style={{ display: "flex", gap: 6, marginBottom: 8 }}>
        {([
          { id: "mine" as const, label: `麾下 ${roster.generals.length}` },
          { id: "all75" as const, label: `全名冊 ${GENERALS75.length}` },
        ]).map((tab) => (
          <button
            key={tab.id}
            type="button"
            data-ui-id={`roster_view_${tab.id}`}
            onClick={() => setView(tab.id)}
            style={{
              ...panelBtn,
              padding: "7px 16px",
              letterSpacing: 1,
              background: view === tab.id ? STYLE.gold : STYLE.panelRaise,
              color: view === tab.id ? STYLE.border : STYLE.text,
            }}
          >
            {tab.label}
          </button>
        ))}
        <span style={{ marginLeft: "auto", alignSelf: "center", fontSize: 11, color: STYLE.textMuted }}>
          名將錄共 {GENERALS75.length} 人，頭像依品階上框
        </span>
      </div>

      {view === "all75" ? (
        <div data-ui-id="roster_all75" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 5 }}>
          {[...GENERALS75].map((entry) => {
            const owned = roster.generals.find((row) => row.id === entry.id)
            const tier = entry.tier
            return (
              <div
                key={entry.id}
                data-ui-id={`roster75_${entry.id}`}
                data-owned={owned ? "true" : "false"}
                title={`${entry.name}（${entry.state}）· ${entry.title}`}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "4px 6px",
                  background: owned ? STYLE.panelRaise : STYLE.panel,
                  boxShadow: `inset 0 0 0 1px ${owned ? STYLE.gold : STYLE.border}`,
                }}
              >
                <Portrait id={entry.id} system={entry.system} tier={tier} size={34} />
                <span style={{ display: "flex", flexDirection: "column", minWidth: 0, gap: 1 }}>
                  <span style={{ display: "flex", alignItems: "baseline", gap: 4 }}>
                    <span style={{ fontFamily: STYLE.fontTitle, fontSize: 12, color: TIER_COLOR[tier] }}>{entry.name}</span>
                    <span style={{ fontFamily: STYLE.fontValue, fontSize: 9, color: STYLE.textMuted }}>{entry.state}</span>
                  </span>
                  <span style={{ fontFamily: STYLE.fontValue, fontSize: 9, color: STYLE.textMuted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {TIER75_META[tier].label} · {entry.title}
                  </span>
                  <span style={{ fontFamily: STYLE.fontValue, fontSize: 9, color: owned ? STYLE.complete : STYLE.queued }}>
                    {owned ? `已入麾下 Lv.${owned.level}` : `未招募 · 酒館 Lv.${entry.tavernLevel}`}
                  </span>
                </span>
              </div>
            )
          })}
        </div>
      ) : (
      <>
      <div data-ui-id="roster_lineup" style={{ display: "grid", gridTemplateColumns: `repeat(${LINEUP_SLOTS}, minmax(0, 1fr))`, gap: 6, marginBottom: 8 }}>
        {lineup.map((row, index) => {
          const locked = index >= limit
          const slotLocked = locked
          const active = index === pickedSlot
          return (
            <div
              key={`slot_${index}`}
              data-ui-id={`roster_slot_${index}`}
              data-locked={slotLocked ? "true" : undefined}
              title={slotLocked ? `🔒 出戰位 ${index + 1}：${generalSlotRequirementText(index + 1)}` : undefined}
              onClick={() => setPickedSlot(index)}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 4,
                padding: 6,
                cursor: "pointer",
                background: slotLocked ? STYLE.border : active ? STYLE.panelRaise : STYLE.panel,
                boxShadow: slotLocked
                  ? `inset 0 0 0 1px ${STYLE.queued}`
                  : active ? `inset 0 0 0 2px ${STYLE.gold}` : `inset 0 0 0 1px ${STYLE.border}`,
              }}
            >
              <span style={{ fontSize: 10, color: slotLocked ? STYLE.textMuted : STYLE.gold }}>出戰位 {index + 1}{slotLocked ? "（未解鎖）" : ""}</span>
              {slotLocked ? (
                <span style={{ display: "grid", placeItems: "center", height: 92, color: STYLE.textMuted, fontSize: 11, textAlign: "center", lineHeight: 1.4 }}>
                  🔒 未解鎖（{generalSlotRequirementText(index + 1)}）
                </span>
              ) : row ? (
                <>
                  <Portrait id={row.id} system={row.archetype} size={44} />
                  <span style={{ fontSize: 12, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.name}</span>
                  <span style={{ fontFamily: STYLE.fontValue, fontSize: 10, color: STYLE.textMuted }}>Lv.{row.level} · 兵 {troopsTotalOf(roster, row.id)}</span>
                  <button
                    type="button"
                    data-ui-id={`roster_bench_${index}`}
                    title="撤下出戰轉為閒置，殘兵無損退回徵兵營"
                    onClick={(event) => {
                      event.stopPropagation()
                      onBench(index)
                    }}
                    style={{ ...panelBtn, padding: "4px 8px", fontSize: 11 }}
                  >
                    撤下出戰
                  </button>
                </>
              ) : (
                <span style={{ display: "grid", placeItems: "center", height: 92, color: STYLE.textMuted, fontSize: 11 }}>
                  空位
                </span>
              )}
            </div>
          )
        })}
      </div>

      <div data-ui-id="roster_filters" style={{ display: "flex", gap: 4, marginBottom: 6, flexWrap: "wrap" }}>
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            data-ui-id={`roster_filter_${item.id}`}
            onClick={() => setFilter(item.id)}
            style={{
              ...panelBtn,
              padding: "6px 10px",
              background: filter === item.id ? STYLE.gold : STYLE.panelRaise,
              color: filter === item.id ? STYLE.border : STYLE.text,
            }}
          >
            {item.label}
          </button>
        ))}
        <span style={{ marginLeft: "auto", alignSelf: "center", fontSize: 11, color: STYLE.textMuted }}>
          點上排出戰位選位，再按「上陣／替換」；「撤下出戰」會轉為閒置並把殘兵全數退回兵營
        </span>
      </div>

      <div data-ui-id="roster_list" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {rows.length === 0 ? <p style={{ margin: 0, color: STYLE.textMuted }}>此品階暫無武將。</p> : null}
        {rows.map(({ row }) => {
          const tier = (general75Of(row.id)?.tier ?? row.tier75 ?? "white") as Tier75
          const label = TIER75_META[tier].label
          const isGarrisoned = row.id === garrisonId
          const fieldIndex = lineup.findIndex((g) => g?.id === row.id)
          const onField = fieldIndex >= 0
          const atPicked = fieldIndex === pickedSlot
          const protectedOne = isProtectedGeneral(row.id) || roster.generals.length <= 1
          return (
            <div
              key={row.id}
              data-ui-id={`roster_row_${row.id}`}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "5px 8px",
                background: STYLE.panelRaise,
                boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
              }}
            >
              <Portrait id={row.id} system={row.archetype} tier={tier} size={30} />
              <span style={{ minWidth: 74, color: TIER_COLOR[tier] }}>{row.name}</span>
              <span style={{ fontFamily: STYLE.fontValue, fontSize: 11, color: STYLE.textMuted, minWidth: 56 }}>Lv.{row.level}</span>
              <span style={{ fontSize: 11, color: TIER_COLOR[tier], minWidth: 66 }}>{label}</span>
              <span style={{ fontFamily: STYLE.fontValue, fontSize: 11, color: STYLE.textMuted, minWidth: 64 }}>帶兵 {troopsTotalOf(roster, row.id)}</span>
              <span style={{ fontSize: 11, color: isGarrisoned ? STYLE.gold : onField ? STYLE.complete : STYLE.textMuted, minWidth: 56 }}>
                {isGarrisoned
                  ? "北門駐防"
                  : onField
                    ? "出戰中"
                    : roster.training?.[row.id]
                      ? "修煉中"
                      : roster.busyReasons?.[row.id] === "world_march"
                        ? "遠征中"
                        : "閒置"}
              </span>
              <span style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
                {onField ? (
                  <button
                    type="button"
                    data-ui-id={`roster_bench_row_${row.id}`}
                    onClick={() => onBench(fieldIndex)}
                    style={{ ...panelBtn, padding: "5px 9px", fontSize: 11, color: STYLE.gold }}
                  >
                    撤下出戰
                  </button>
                ) : null}
                <button
                  type="button"
                  data-ui-id={`roster_assign_${row.id}`}
                  disabled={atPicked || pickedLocked || isGarrisoned}
                  title={isGarrisoned ? "北門駐防中不可兼任出戰位" : pickedLocked ? `🔒 ${pickedReason}` : undefined}
                  onClick={() => onAssign(row.id, pickedSlot)}
                  style={{ ...panelBtn, padding: "5px 9px", fontSize: 11, color: atPicked || pickedLocked || isGarrisoned ? STYLE.textMuted : STYLE.text }}
                >
                  {isGarrisoned ? "北門駐防" : atPicked ? "已在此位" : pickedLocked ? `🔒 位 ${pickedSlot + 1} 未解鎖` : "上陣／替換"}
                </button>
                <button
                  type="button"
                  data-ui-id={`roster_dismiss_${row.id}`}
                  disabled={protectedOne}
                  onClick={() => onDismiss(row.id)}
                  style={{ ...panelBtn, padding: "5px 9px", fontSize: 11, color: protectedOne ? STYLE.textMuted : STYLE.cinnabar }}
                >
                  解僱
                </button>
              </span>
            </div>
          )
        })}
      </div>

      <p style={{ margin: "8px 0 0", fontSize: 11, color: STYLE.textMuted, lineHeight: 1.5 }}>
        名冊不設上限：酒館可持續招募全部名將；出戰位隨四階段成長（階段一 1 位 → 階段四 4 位）。開局君主不可解僱。
      </p>
      </>
      )}
    </div>
  )
}
