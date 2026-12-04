import { useState, type CSSProperties } from "react"
import { STYLE } from "./tokens.ts"
import { PANEL } from "./hudAssets.ts"
import { textureButton, woodFrameStyle } from "./panelChrome.tsx"
import { NO_TROOPS_HINT, hasAnyTroops, trainLine } from "../../general/drillHints.ts"
import type { GeneralConfig, RosterState } from "../../general/types.ts"
import { expPct } from "../../general/engine.ts"
import { commandCapByUnit, stats2009 } from "../../config/generals2009.ts"
import { aggregateTech } from "../../config/techTree.ts"
import { TRAIN_COST_PER_HOUR, TRAIN_EXP_PER_HOUR, spiritOf, trainCost, troopsOf, troopsTotalOf } from "../../general/camp.ts"
import { FORMATION_PREFS, type FormationPref } from "../../general/formationPref.ts"

const TRAIN_OPTIONS = [1, 4, 8] as const
const SLOT_NAME = ["格1", "格2", "格3"] as const

/**
 * 點兵校場：補兵、三套出戰陣勢、掛機修煉。不鋪 12×8 戰陣。
 */
export function DrillPanel({
  roster,
  config,
  drillLevel,
  pavilionLevel,
  onClose,
  onActive,
  onAssign,
  onRecallUnit,
  onRecallAll,
  onFill,
  onTrainStart,
  onTrainCollect,
  onPref,
  note,
  wallet,
  now = Date.now(),
  onGoRecruit,
  scale = 1,
}: {
  roster: RosterState
  config: GeneralConfig
  drillLevel: number
  pavilionLevel: number
  onClose: () => void
  onActive: (id: string) => void
  onAssign: (slotIndex: number, id: string, unit: string, count: number) => void
  onRecallUnit: (id: string, unit: string) => void
  onRecallAll: (id: string) => void
  onFill: (id: string) => void
  onTrainStart: (id: string, hours: number) => void
  onTrainCollect: (id: string) => void
  onPref: (pref: FormationPref) => void
  note?: string
  wallet: { food: number; coin: number }
  now?: number
  onGoRecruit?: () => void
  scale?: number
}) {
  const px = (n: number) => Math.round(n * scale)
  const [pickId, setPickId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Record<string, number>>({})
  const [trainHours, setTrainHours] = useState<Record<string, number>>({})
  const [slotPick, setSlotPick] = useState(() => {
    const index = FORMATION_PREFS.findIndex((row) => row.id === (roster.formationPref ?? "balance"))
    return index >= 0 ? index : 0
  })
  const active =
    roster.generals.find((item) => item.id === pickId) ??
    roster.generals.find((item) => item.id === roster.activeId) ??
    roster.generals[0] ??
    null
  const six = active ? stats2009(active, config) : null
  const commandMul = aggregateTech(roster.tech).command
  const caps = six ? commandCapByUnit(six.cmd, commandMul) : null
  const mine = active ? troopsOf(roster, active.id) : {}
  const mineTotal = active ? troopsTotalOf(roster, active.id) : 0
  const minCount = config.formation.minCount
  const pref = roster.formationPref ?? "balance"
  const prefMeta = FORMATION_PREFS.find((row) => row.id === pref) ?? FORMATION_PREFS[0]
  const pavilionBonus = 1 + Math.min(0.6, Math.max(0, drillLevel - 1) * 0.03)
  const pavilionExtra = 1 + Math.min(0.4, Math.max(0, pavilionLevel - 1) * 0.04)
  const expFactor = pavilionBonus * pavilionExtra

  function sendDraft() {
    if (!active) return
    for (const row of config.troops) {
      const room = Math.max(0, Math.min((caps?.[row.id] ?? 0) - Math.floor(mine[row.id] ?? 0), Math.floor(roster.troops[row.id] ?? 0)))
      const value = Math.max(0, Math.min(room, draft[row.id] ?? 0))
      if (value < minCount) continue
      const own = Math.floor(mine[row.id] ?? 0)
      const slotIndex = roster.formation.findIndex((cell) => cell?.generalId === active.id && cell?.unit === row.id)
      const target = slotIndex >= 0 ? slotIndex : slotPick
      onAssign(target, active.id, row.id, own + value)
      setDraft((prev) => ({ ...prev, [row.id]: 0 }))
      return
    }
  }

  const chip = (on: boolean): CSSProperties => ({
    ...textureButton(on ? PANEL.btnGoldChip : PANEL.btnWood, on ? STYLE.border : STYLE.text),
    minHeight: px(28),
    fontSize: px(12),
    cursor: "pointer",
  })

  return (
    <div
      data-ui-id="drill_panel"
      style={{
        ...woodFrameStyle(px(16)),
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        fontFamily: STYLE.fontTitle,
        color: STYLE.text,
        fontSize: px(12),
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: px(10),
          height: px(52),
          flex: "0 0 auto",
          padding: `0 ${px(10)}px`,
          backgroundImage: `url(${PANEL.silkHeader})`,
          backgroundSize: "100% 100%",
          backgroundRepeat: "no-repeat",
        }}
      >
        <span
          data-ui-id="drill_header"
          style={{
            ...textureButton(PANEL.btnWood, STYLE.gold),
            cursor: "default",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            minWidth: px(108),
            height: px(32),
            padding: `0 ${px(8)}px`,
            fontSize: px(15),
            letterSpacing: "0.12em",
          }}
        >
          點兵校場
        </span>
        <span style={{ color: STYLE.border, fontSize: px(14) }}>Lv.{drillLevel}</span>
        <button
          type="button"
          onClick={onClose}
          style={{ ...textureButton(PANEL.btnWood, STYLE.gold), marginLeft: "auto", width: px(64), height: px(30), fontSize: px(13) }}
        >
          關閉
        </button>
      </div>

      <div style={{ flex: "0 0 auto", display: "flex", alignItems: "center", gap: px(6), padding: `${px(6)}px ${px(12)}px 0`, flexWrap: "wrap" }}>
        <span style={{ color: STYLE.textMuted }}>指派出戰主將</span>
        {roster.generals.map((item) => {
          const chosen = item.id === active?.id
          const main = item.id === roster.activeId
          const row = stats2009(item, config)
          return (
            <button
              key={item.id}
              type="button"
              data-ui-id={`drill_general_${item.id}`}
              onClick={() => {
                setPickId(item.id)
                setDraft({})
                if (item.id !== roster.activeId) onActive(item.id)
              }}
              style={chip(chosen)}
            >
              {main ? "★ " : ""}{item.name}　Lv.{item.level}　{row.tier.label}階　統 {row.cmd}
            </button>
          )
        })}
      </div>

      {!hasAnyTroops(roster) ? (
        <div
          data-ui-id="drill_no_troops"
          style={{
            margin: `${px(6)}px ${px(12)}px 0`,
            padding: `${px(6)}px ${px(8)}px`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: px(8),
            background: "rgb(18, 12, 8)",
            boxShadow: `inset 0 0 0 1px ${STYLE.cinnabar}`,
          }}
        >
          <span style={{ color: STYLE.cinnabar }}>{NO_TROOPS_HINT}。</span>
          {onGoRecruit ? (
            <button type="button" data-ui-id="drill_goto_recruit" onClick={onGoRecruit} style={{ ...chip(false), color: STYLE.gold }}>
              前往徵兵營
            </button>
          ) : null}
        </div>
      ) : null}

      <div style={{ flex: "1 1 auto", minHeight: 0, display: "grid", gridTemplateColumns: "1.2fr 0.8fr", gap: px(10), padding: `${px(8)}px ${px(12)}px 0` }}>
        <section style={{ minWidth: 0, display: "flex", flexDirection: "column", minHeight: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: px(4) }}>
            <span style={{ color: STYLE.gold }}>補兵</span>
            {active ? (
              <span data-ui-id="drill_active_line" style={{ color: STYLE.text }}>
                {active.name}　統 {six?.cmd ?? 0}　麾下 {mineTotal}　精神 {spiritOf(roster, active, config)}
              </span>
            ) : null}
          </div>
          {active ? (
            <div style={{ flex: "1 1 auto", minHeight: 0, overflow: "auto" }}>
              {config.troops.map((row) => {
                const cap = caps?.[row.id] ?? 0
                const own = Math.floor(mine[row.id] ?? 0)
                const pool = Math.floor(roster.troops[row.id] ?? 0)
                const room = Math.max(0, Math.min(cap - own, pool))
                const raw = draft[row.id]
                const value = Math.max(0, Math.min(room, raw ?? 0))
                const slotIndex = roster.formation.findIndex((cell) => cell?.generalId === active.id && cell?.unit === row.id)
                const target = slotIndex
                const blocked =
                  room <= 0
                    ? cap <= own
                      ? `已達統率上限 ${cap}`
                      : "兵營無此兵種"
                    : value > 0 && value < minCount
                      ? `兵數需 ≥ ${minCount}`
                      : ""
                return (
                  <div key={row.id} data-ui-id={`drill_row_${row.id}`} style={{ marginBottom: px(3) }}>
                    <div style={{ display: "flex", alignItems: "center", gap: px(4) }}>
                      <span style={{ width: px(36) }}>{row.name}</span>
                      <input
                        type="range"
                        data-ui-id={`drill_slider_${row.id}`}
                        min={0}
                        max={Math.max(0, room)}
                        value={value}
                        onChange={(event) => setDraft((prev) => ({ ...prev, [row.id]: Number(event.target.value) }))}
                        style={{ flex: 1, accentColor: STYLE.gold }}
                      />
                      <input
                        type="number"
                        data-ui-id={`drill_input_${row.id}`}
                        min={0}
                        max={room}
                        value={value}
                        onChange={(event) => {
                          const next = Number(event.target.value)
                          setDraft((prev) => ({ ...prev, [row.id]: Number.isFinite(next) ? Math.max(0, Math.min(room, Math.floor(next))) : 0 }))
                        }}
                        style={{
                          width: px(52),
                          background: "rgb(18, 12, 8)",
                          color: STYLE.gold,
                          border: `1px solid ${STYLE.gold}`,
                          fontFamily: STYLE.fontValue,
                          textAlign: "right",
                        }}
                      />
                      <span style={{ width: px(72), textAlign: "right", fontFamily: STYLE.fontValue, color: own > cap ? STYLE.cinnabar : STYLE.text }}>
                        {own}／{cap}
                      </span>
                      <button
                        type="button"
                        data-ui-id={`drill_assign_${row.id}`}
                        disabled={Boolean(blocked) || value <= 0}
                        onClick={() => {
                          if (!active || blocked || value <= 0) return
                          onAssign(target, active.id, row.id, own + value)
                          setDraft((prev) => ({ ...prev, [row.id]: 0 }))
                        }}
                        style={{ ...chip(false), width: px(44), color: blocked || value <= 0 ? STYLE.textMuted : STYLE.gold, cursor: blocked || value <= 0 ? "not-allowed" : "pointer" }}
                      >
                        補兵
                      </button>
                      <button
                        type="button"
                        data-ui-id={`drill_return_${row.id}`}
                        disabled={own <= 0}
                        onClick={() => {
                          if (!active || own <= 0) return
                          onRecallUnit(active.id, row.id)
                        }}
                        style={{ ...chip(false), width: px(44), color: own <= 0 ? STYLE.textMuted : STYLE.cinnabar, cursor: own <= 0 ? "not-allowed" : "pointer" }}
                      >
                        遣返
                      </button>
                    </div>
                    {value > 0 && blocked ? <p style={{ margin: "1px 0 0", color: STYLE.cinnabar, fontSize: px(11) }}>{blocked}</p> : null}
                  </div>
                )
              })}
            </div>
          ) : (
            <p style={{ margin: 0, color: STYLE.cinnabar }}>未有武將，請先至酒館延攬</p>
          )}
          <div style={{ display: "flex", gap: px(6), marginTop: px(6), alignItems: "center" }}>
            <span
              style={{
                minWidth: px(64),
                height: px(30),
                display: "grid",
                placeItems: "center",
                background: "rgb(18, 12, 8)",
                boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                color: STYLE.gold,
                fontFamily: STYLE.fontValue,
              }}
            >
              {mineTotal}
            </span>
            <button
              type="button"
              data-ui-id="drill_fill"
              onClick={() => active && onFill(active.id)}
              style={{ ...textureButton(PANEL.btnGoldChip, STYLE.border), width: px(72), height: px(30), fontSize: px(13) }}
            >
              補兵
            </button>
            <button
              type="button"
              data-ui-id="drill_recall_all"
              onClick={() => active && onRecallAll(active.id)}
              style={{ ...chip(false), color: STYLE.cinnabar }}
            >
              全部遣返
            </button>
          </div>
          {note ? <p data-ui-id="drill_note" style={{ margin: `${px(4)}px 0 0`, color: STYLE.gold, fontSize: px(11) }}>{note}</p> : null}
        </section>

        <section style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: px(6) }}>
          <span style={{ color: STYLE.gold }}>預先編排隊伍</span>
          <p style={{ margin: 0, color: STYLE.textMuted, fontSize: px(11) }}>出戰陣勢　現用 {prefMeta.name}</p>
          {FORMATION_PREFS.map((row, index) => {
            const on = row.id === pref || index === slotPick
            const picked = index === slotPick
            return (
              <button
                key={row.id}
                type="button"
                data-ui-id={`drill_pref_${row.id}`}
                onClick={() => {
                  setSlotPick(index)
                  onPref(row.id)
                }}
                style={{
                  flex: 1,
                  minHeight: px(36),
                  textAlign: "left",
                  padding: `0 ${px(10)}px`,
                  background: "rgb(18, 12, 8)",
                  color: picked ? STYLE.gold : STYLE.text,
                  border: 0,
                  boxShadow: picked ? `inset 0 0 0 2px ${STYLE.gold}` : `inset 0 0 0 1px ${STYLE.panelRaise}`,
                  fontFamily: STYLE.fontTitle,
                  fontSize: px(14),
                  cursor: "pointer",
                }}
              >
                {SLOT_NAME[index] ?? row.name}
                <span style={{ display: "block", fontSize: px(11), color: on ? STYLE.complete : STYLE.textMuted }}>{row.name}</span>
              </button>
            )
          })}
          <div style={{ display: "flex", gap: px(6) }}>
            <button type="button" onClick={sendDraft} style={{ ...chip(false), flex: 1, color: STYLE.gold }}>
              派兵入格
            </button>
            <button
              type="button"
              onClick={() => onPref(pref)}
              style={{ ...textureButton(PANEL.btnGoldChip, STYLE.border), flex: 1.2, height: px(30), fontSize: px(12) }}
            >
              一鍵自動編隊
            </button>
          </div>
        </section>
      </div>

      <div style={{ flex: "0 0 auto", display: "flex", alignItems: "center", gap: px(8), padding: `${px(6)}px ${px(12)}px ${px(8)}px`, flexWrap: "wrap" }}>
        <span style={{ color: STYLE.gold }}>掛機修煉</span>
        {roster.generals.map((item) => {
          const since = roster.training?.[item.id]
          const hours = trainHours[item.id] ?? 4
          const cost = trainCost(hours)
          const foodDue = TRAIN_COST_PER_HOUR.food * hours
          const coinDue = TRAIN_COST_PER_HOUR.coin * hours
          const short = wallet.food < cost.food || wallet.coin < cost.coin
          const estimate = Math.floor(hours * TRAIN_EXP_PER_HOUR * expFactor)
          return (
            <span key={item.id} style={{ display: "inline-flex", alignItems: "center", gap: px(4) }}>
              <span>
                {item.name}　Lv.{item.level}（{expPct(item, config)}%）　精神 {spiritOf(roster, item, config)}
                {since ? `　${trainLine(since, now)}` : ""}
              </span>
              {since ? (
                <button type="button" data-ui-id={`drill_collect_${item.id}`} onClick={() => onTrainCollect(item.id)} style={chip(true)}>
                  即時領取
                </button>
              ) : (
                <>
                  {TRAIN_OPTIONS.map((hoursOption) => (
                    <button
                      key={hoursOption}
                      type="button"
                      data-ui-id={`drill_hours_${item.id}_${hoursOption}`}
                      onClick={() => setTrainHours((prev) => ({ ...prev, [item.id]: hoursOption }))}
                      style={{ ...chip(hours === hoursOption), minWidth: px(28), padding: `0 ${px(4)}px` }}
                    >
                      {hoursOption}時
                    </button>
                  ))}
                  <span data-ui-id={`drill_cost_${item.id}`} style={{ fontSize: px(11), color: short ? STYLE.cinnabar : STYLE.textMuted }}>
                    {foodDue} 糧・{coinDue} 幣
                  </span>
                  <button
                    type="button"
                    data-ui-id={`drill_train_${item.id}`}
                    title={`約 +${estimate} 經驗`}
                    onClick={() => onTrainStart(item.id, hours)}
                    style={{ ...chip(true), color: short ? STYLE.cinnabar : STYLE.border }}
                  >
                    派遣修煉
                  </button>
                </>
              )}
            </span>
          )
        })}
      </div>
    </div>
  )
}
