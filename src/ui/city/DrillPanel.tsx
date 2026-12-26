import { useState, type CSSProperties } from "react"
import { STYLE } from "./tokens.ts"
import { NO_TROOPS_HINT, hasAnyTroops, trainLine } from "../../general/drillHints.ts"
import { orderedTroops } from "../../config/troopOrder.ts"
import { PanelHeader, panelBtn } from "./PanelHeader.tsx"
import { HUD } from "./hudAssets.ts"
import type { GeneralConfig, RosterState } from "../../general/types.ts"
import { expPct } from "../../general/engine.ts"
import { commandCapByUnit, stats2009 } from "../../config/generals2009.ts"
import { aggregateTech } from "../../config/techTree.ts"
import { DRILL_LEVEL_REQUIRED, TRAIN_COST_PER_HOUR, TRAIN_EXP_PER_HOUR, spiritOf, trainCost, troopsOf, troopsTotalOf } from "../../general/camp.ts"
import { FORMATION_PREFS, type FormationPref } from "../../general/formationPref.ts"
import { unitUnlockInfo, type ProgressionInput } from "../../config/progression.ts"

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

const TRAIN_OPTIONS = [1, 4, 8] as const

/**
 * WP-32 點兵校場（Lv.20）三功能：
 * ① 武將配兵（一將多兵種、滑桿撥兵／遣返、一鍵補滿／全部遣返）
 * ② 閒置武將掛機修煉（1／4／8 小時，經驗隨點兵校場等級＋仙亭加成）
 * ③ 三套出戰陣勢（平衡／鋒矢／守禦），出征自動排左側出發區
 * 12×8 手動格仔已按派單取消。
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
  onFillUnit,
  onTrainStart,
  onTrainCollect,
  onPref,
  note,
  wallet,
  now = Date.now(),
  onGoRecruit,
  onUpgrade,
  progression,
  mustFillAll = false,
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
  /** WP-59C：單一兵種一鍵補滿（0 兵／空槽亦通）。 */
  onFillUnit: (id: string, unit: string) => void
  onTrainStart: (id: string, hours: number) => void
  onTrainCollect: (id: string) => void
  onPref: (pref: FormationPref) => void
  note?: string
  /** WP-33：修煉扣費參考之現有糧秣與刀幣。 */
  wallet: { food: number; coin: number }
  /** WP-36B：每秒時鐘（主城 now，供修煉 HH:MM:SS 倒數）。 */
  now?: number
  /** WP-36B：無兵時一鍵前往徵兵營。 */
  onGoRecruit?: () => void
  /** WP-56A：點兵校場升級入口（沿用 confirmUpgrade，不再只有徵兵營可升）。 */
  onUpgrade?: () => void
  /** 四階段兵種解鎖；未傳則不鎖（舊呼叫相容）。 */
  progression?: ProgressionInput
  /** WP-77：引導第 8 步硬規定——刀兵滑桿要由玩家自己拉到最右，未拉滿不准補兵。 */
  mustFillAll?: boolean
}) {
  const [pickId, setPickId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Record<string, number>>({})
  const [trainHours, setTrainHours] = useState<Record<string, number>>({})
  // 入場自動選中主將（舊存檔 activeId 失效亦不會出現「無人可選」）。
  const active =
    roster.generals.find((item) => item.id === pickId) ??
    roster.generals.find((item) => item.id === roster.activeId) ??
    roster.generals[0] ??
    null
  const six = active ? stats2009(active, config) : null
  const commandMul = aggregateTech(roster.tech).command
  const caps = six ? commandCapByUnit(six.cmd, commandMul, drillLevel) : null
  const mine = active ? troopsOf(roster, active.id) : {}
  const mineTotal = active ? troopsTotalOf(roster, active.id) : 0
  const minCount = config.formation.minCount
  const pref = roster.formationPref ?? "balance"
  const [expandedPref, setExpandedPref] = useState<FormationPref | null>(pref)
  const prefMeta = FORMATION_PREFS.find((row) => row.id === pref) ?? FORMATION_PREFS[0]
  const pavilionPct = Math.round(((1 + Math.min(0.6, Math.max(0, drillLevel - 1) * 0.03)) * (1 + Math.min(0.4, Math.max(0, pavilionLevel - 1) * 0.04)) - 1) * 100)

  return (
    <div
      data-ui-id="drill_panel"
      style={{ width: 900, maxWidth: "100%", maxHeight: "100%", overflow: "auto", ...box, fontFamily: STYLE.fontTitle, color: STYLE.text, fontSize: 12 }}
    >
      <PanelHeader
        dataId="drill_header"
        title="點兵校場"
        level={drillLevel}
        note={drillLevel < DRILL_LEVEL_REQUIRED ? `需 Lv.${DRILL_LEVEL_REQUIRED} 全功能` : undefined}
        actions={
          <>
            <button
              type="button"
              data-ui-id="drill_upgrade"
              disabled={!onUpgrade}
              onClick={() => onUpgrade?.()}
              style={{ ...panelBtn, minWidth: 88, color: onUpgrade ? STYLE.text : STYLE.textMuted, cursor: onUpgrade ? "pointer" : "not-allowed" }}
            >
              點兵校場升級
            </button>
            <button type="button" data-ui-id="drill_close" onClick={onClose} style={panelBtn}>關閉</button>
          </>
        }
      />

      {(() => {
        if (hasAnyTroops(roster)) return null
        return (
          <div
            data-ui-id="drill_no_troops"
            style={{
              ...box,
              marginBottom: 8,
              border: `1px solid ${STYLE.cinnabar}`,
              background: STYLE.panelRaise,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            <span style={{ color: STYLE.cinnabar }}>{NO_TROOPS_HINT}。</span>
            {onGoRecruit ? (
              <button type="button" data-ui-id="drill_goto_recruit" onClick={onGoRecruit} style={{ ...btn, color: STYLE.text }}>
                前往徵兵營
              </button>
            ) : null}
          </div>
        )
      })()}

      {/* ① 武將配兵 */}
      <div style={{ ...box, marginBottom: 8 }}>
        <p style={{ margin: "0 0 6px", color: STYLE.textMuted }}>
          補兵（一將可領多兵種；麾下 {mineTotal} 兵，兵營未編入 {Object.values(roster.troops).reduce((sum, value) => sum + Math.floor(value), 0)}）
        </p>
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 8 }}>
          {roster.generals.map((item) => {
            const chosen = item.id === active?.id
            const main = item.id === roster.activeId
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
                style={{ ...btn, background: chosen ? STYLE.gold : STYLE.panelRaise, color: chosen ? STYLE.border : STYLE.text }}
              >
                {main ? "★ " : ""}{item.name}　Lv.{item.level}　{stats2009(item, config).tier.label}階　麾下 {troopsTotalOf(roster, item.id)}
              </button>
            )
          })}
        </div>

        {active ? (
          <>
            <p data-ui-id="drill_active_line" style={{ margin: "0 0 6px", color: STYLE.textMuted }}>
              {active.name}　統帥 {six?.cmd ?? 0}（科技 +{Math.round((commandMul - 1) * 100)}%）　麾下 {mineTotal}　精神 {spiritOf(roster, active, config)}
            </p>
            {/* 兩欄兵種牌：七個兵種四行排完，不必滾動即可看完全軍 */}
            <div data-ui-id="drill_unit_grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, alignItems: "start" }}>
            {orderedTroops(config.troops).map((row) => {
              const cap = caps?.[row.id] ?? 0
              const own = Math.floor(mine[row.id] ?? 0)
              const pool = Math.floor(roster.troops[row.id] ?? 0)
              const room = Math.max(0, Math.min(cap - own, pool))
              const lock = progression ? unitUnlockInfo(row.id, progression) : null
              const locked = Boolean(lock && !lock.unlocked)
              const raw = draft[row.id]
              // 滑桿代表「今次想撥幾多」，預設 0；一鍵補兵與全部遣返之後清空草稿，滑桿即返回 0，避免出現「麾下 0 但進度條滿」。
              const value = locked ? 0 : Math.max(0, Math.min(room, raw ?? 0))
              const slotIndex = roster.formation.findIndex((cell) => cell.generalId === active.id && cell.unit === row.id)
              // 無此將此兵種的格時傳 -1，由 assignTroops 先復用空槽。
              const target = slotIndex
              const blocked = locked
                ? `🔒 ${lock?.reason || "兵種尚未解鎖"}`
                : room <= 0
                  ? cap <= own
                    ? `已達統率上限 ${cap}`
                    : "兵營無此兵種"
                  : value < minCount
                    ? `兵數需 ≥ ${minCount}`
                    : ""
              // WP-77：引導第 8 步，未拉滿（value < 可撥 room）不准按「補兵」。
              const mustFill = mustFillAll && row.id === "blade" && room > 0
              const notMaxed = mustFill && value < room
              const controlsOff = locked || Boolean(blocked) || value <= 0 || notMaxed
              const fillPct = cap > 0 ? Math.min(100, Math.round((own / cap) * 100)) : 0
              return (
                <div
                  key={row.id}
                  data-ui-id={`drill_row_${row.id}`}
                  data-locked={locked ? "true" : "false"}
                  style={{
                    position: "relative",
                    marginBottom: 10,
                    background: locked ? STYLE.border : STYLE.panel,
                    boxShadow: `inset 0 0 0 1px ${locked ? STYLE.queued : STYLE.gold}, inset 0 0 0 3px ${STYLE.border}`,
                    padding: "10px 11px 10px 15px",
                  }}
                >
                  {/* 左側兵種色條：一眼分出每一行 */}
                  <span
                    aria-hidden="true"
                    style={{
                      position: "absolute",
                      left: 0,
                      top: 0,
                      bottom: 0,
                      width: 5,
                      background: locked ? STYLE.queued : fillPct >= 100 ? STYLE.complete : STYLE.gold,
                    }}
                  />
                  {/* 標題行：兵種名（大字）＋ 麾下／上限（重點數字）＋ 兵營存量 */}
                  <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                    {HUD.unit[row.id] ? (
                      <span
                        style={{
                          flex: "0 0 auto",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          width: 34,
                          height: 34,
                          background: STYLE.panelRaise,
                          boxShadow: `inset 0 0 0 1px ${locked ? STYLE.queued : STYLE.gold}`,
                        }}
                      >
                        <img
                          src={HUD.unit[row.id]}
                          alt={row.name}
                          draggable={false}
                          style={{ width: 26, height: 26, objectFit: "contain", filter: locked ? "grayscale(1) brightness(0.6)" : undefined }}
                        />
                      </span>
                    ) : null}
                    <span
                      style={{
                        minWidth: 52,
                        flex: "0 0 auto",
                        color: locked ? STYLE.textMuted : STYLE.gold,
                        fontFamily: STYLE.fontTitle,
                        fontSize: 17,
                        fontWeight: 700,
                        letterSpacing: 2,
                      }}
                    >
                      {row.name}
                    </span>
                    <span style={{ display: "flex", alignItems: "baseline", gap: 4, flex: 1, minWidth: 0, fontFamily: STYLE.fontValue }}>
                      <span style={{ fontSize: 10, color: locked ? STYLE.textMuted : STYLE.text }}>麾下</span>
                      <strong
                        data-ui-id={`drill_own_${row.id}`}
                        style={{ fontSize: 20, fontWeight: 700, lineHeight: 1, color: locked ? STYLE.textMuted : fillPct >= 100 ? STYLE.complete : STYLE.text }}
                      >
                        {own.toLocaleString()}
                      </strong>
                      <span style={{ fontSize: 11, color: STYLE.textMuted }}>
                        ／上限 <strong style={{ fontSize: 13, fontWeight: 600, color: locked ? STYLE.textMuted : STYLE.text }}>{cap.toLocaleString()}</strong>
                      </span>
                      {fillPct >= 100 ? (
                        <span data-ui-id={`drill_full_${row.id}`} style={{ marginLeft: 5, padding: "1px 6px", fontFamily: STYLE.fontTitle, fontSize: 10, fontWeight: 700, color: STYLE.border, background: STYLE.complete, letterSpacing: 2 }}>
                          滿編
                        </span>
                      ) : null}
                    </span>
                    <span
                      data-ui-id={`drill_pool_${row.id}`}
                      style={{
                        flex: "0 0 auto",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: 1,
                        minWidth: 82,
                        padding: "3px 8px",
                        background: STYLE.panelRaise,
                        boxShadow: `inset 0 0 0 1px ${locked ? STYLE.queued : STYLE.gold}`,
                        whiteSpace: "nowrap",
                      }}
                    >
                      <span style={{ fontFamily: STYLE.fontTitle, fontSize: 9, letterSpacing: 2, color: STYLE.textMuted }}>兵營</span>
                      <strong style={{ fontFamily: STYLE.fontValue, fontSize: 14, fontWeight: 700, lineHeight: 1, color: locked ? STYLE.textMuted : pool > 0 ? STYLE.complete : STYLE.textMuted }}>
                        {pool.toLocaleString()}
                      </strong>
                    </span>
                  </div>

                  {/* 編制條：麾下對上限，滿與未滿一眼可辨 */}
                  <div
                    data-ui-id={`drill_bar_${row.id}`}
                    data-fill={fillPct}
                    style={{ position: "relative", height: 8, margin: "9px 0 8px", background: STYLE.border, boxShadow: `inset 0 0 0 1px ${STYLE.panel}` }}
                  >
                    <span
                      style={{
                        display: "block",
                        height: "100%",
                        width: `${fillPct}%`,
                        background: locked ? STYLE.queued : fillPct >= 100 ? STYLE.complete : STYLE.gold,
                      }}
                    />
                  </div>

                  <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                    <input
                      type="range"
                      data-ui-id={`drill_slider_${row.id}`}
                      min={0}
                      max={Math.max(0, room)}
                      value={value}
                      disabled={locked}
                      title={`今次撥 ${value} / 可撥 ${room}`}
                      onChange={(event) => {
                        if (locked) return
                        setDraft((prev) => ({ ...prev, [row.id]: Number(event.target.value) }))
                      }}
                      style={{ flex: 1, minWidth: 40, accentColor: STYLE.gold }}
                    />
                    <input
                      type="number"
                      data-ui-id={`drill_input_${row.id}`}
                      min={0}
                      max={room}
                      value={value}
                      disabled={locked}
                      onChange={(event) => {
                        if (locked) return
                        const next = Number(event.target.value)
                        setDraft((prev) => ({ ...prev, [row.id]: Number.isFinite(next) ? Math.max(0, Math.min(room, Math.floor(next))) : 0 }))
                      }}
                      style={{ width: 76, background: locked ? STYLE.border : STYLE.panel, color: locked ? STYLE.textMuted : STYLE.text, border: 0, boxShadow: `inset 0 0 0 1px ${locked ? STYLE.queued : STYLE.gold}`, padding: "5px 6px", fontFamily: STYLE.fontValue, fontSize: 13 }}
                    />
                    <button
                      type="button"
                      data-ui-id={`drill_max_${row.id}`}
                      disabled={locked || room <= 0}
                      onClick={() => {
                        // WP-59C：直接由兵營庫存補滿此兵種（0 兵、空槽都即時建立／擴格），
                        // 不再靠草稿值兩步確認，修復「初始 0 兵按全撥永遠撥不動」。
                        if (locked || room <= 0) return
                        onFillUnit(active.id, row.id)
                        setDraft((prev) => ({ ...prev, [row.id]: 0 }))
                      }}
                      title="由兵營庫存一次補滿此兵種"
                      style={{ ...btn, minWidth: 34, padding: "4px 5px", color: locked || room <= 0 ? STYLE.textMuted : STYLE.gold, cursor: locked || room <= 0 ? "not-allowed" : "pointer" }}
                    >
                      補滿
                    </button>
                    <button
                      type="button"
                      data-ui-id={`drill_assign_${row.id}`}
                      disabled={controlsOff}
                      onClick={() => {
                        if (!active || locked || blocked || value <= 0) return
                        onAssign(target, active.id, row.id, own + value)
                        setDraft((prev) => ({ ...prev, [row.id]: 0 }))
                      }}
                      title={notMaxed ? `請先移至滿額（可撥 ${room.toLocaleString()} 名）` : undefined}
                      style={{ ...btn, minWidth: 60, background: controlsOff ? STYLE.queued : STYLE.gold, color: controlsOff ? STYLE.textMuted : STYLE.border, fontFamily: STYLE.fontTitle, cursor: controlsOff ? "not-allowed" : "pointer" }}
                    >
                      {notMaxed ? "待移滿額" : "補兵"}
                    </button>
                    <button
                      type="button"
                      data-ui-id={`drill_return_${row.id}`}
                      disabled={own <= 0}
                      onClick={() => {
                        if (!active || own <= 0) return
                        onRecallUnit(active.id, row.id)
                        setDraft((prev) => ({ ...prev, [row.id]: 0 }))
                      }}
                      style={{ ...btn, minWidth: 52, color: own <= 0 ? STYLE.textMuted : STYLE.cinnabar, cursor: own <= 0 ? "not-allowed" : "pointer" }}
                    >
                      遣返
                    </button>
                  </div>
                  {notMaxed ? (
                    <p data-ui-id={`drill_pull_max_${row.id}`} style={{ margin: "3px 0 0", color: STYLE.gold, fontSize: 10 }}>
                      請將金鈕移至盡處，滿額編入（可撥 {room.toLocaleString()} 名）
                    </p>
                  ) : null}
                  {locked ? (
                    <p data-ui-id={`drill_lock_${row.id}`} style={{ margin: "3px 0 0", color: STYLE.cinnabar, fontSize: 10 }}>{blocked}</p>
                  ) : value > 0 && blocked ? (
                    <p style={{ margin: "3px 0 0", color: STYLE.cinnabar, fontSize: 10 }}>{blocked}</p>
                  ) : null}
                </div>
              )
            })}
            </div>
            <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
              <button
                type="button"
                data-ui-id="drill_fill"
                onClick={() => {
                  if (!active) return
                  onFill(active.id)
                  // 一鍵補滿後清空草稿，滑桿、數字與編制條即時跟隨新數值。
                  setDraft({})
                }}
                style={{ ...btn, background: STYLE.gold, color: STYLE.border }}
              >
                全部補兵
              </button>
              <button
                type="button"
                data-ui-id="drill_recall_all"
                onClick={() => {
                  if (!active) return
                  onRecallAll(active.id)
                  setDraft({})
                }}
                style={{ ...btn, color: STYLE.cinnabar }}
              >
                全部遣返
              </button>
            </div>
          </>
        ) : (
          <p style={{ margin: 0, color: STYLE.cinnabar }}>暫無武將：完成徵兵入伍後，守城親衛長將請纓入陣</p>
        )}
        {note ? <p data-ui-id="drill_note" style={{ margin: "6px 0 0", color: STYLE.gold, fontSize: 11 }}>{note}</p> : null}
      </div>

      {/* ③ 三套陣勢 */}
      <div style={{ ...box, marginBottom: 8 }}>
        <p style={{ margin: "0 0 6px", color: STYLE.textMuted }}>
          出戰陣勢（現用：{prefMeta.name}——{prefMeta.hint}；出征自動排左側出發區）
        </p>
        <div style={{ display: "flex", gap: 6 }}>
          {FORMATION_PREFS.map((row) => {
            const isExpanded = expandedPref === row.id
            return (
              <button
                key={row.id}
                type="button"
                data-ui-id={`drill_pref_${row.id}`}
                aria-expanded={isExpanded}
                onClick={() => {
                  if (row.id === pref) {
                    setExpandedPref((prev) => (prev === row.id ? null : row.id))
                  } else {
                    onPref(row.id)
                    setExpandedPref(row.id)
                  }
                }}
                style={{ ...btn, flex: 1, background: row.id === pref ? STYLE.gold : STYLE.panelRaise, color: row.id === pref ? STYLE.border : STYLE.text }}
              >
                {row.name} {isExpanded ? "▴" : "▾"}
                <span style={{ display: "block", fontSize: 10, color: row.id === pref ? STYLE.border : STYLE.textMuted }}>{row.hint}</span>
              </button>
            )
          })}
        </div>
        {expandedPref === pref ? (
          <div
            data-ui-id={`drill_pref_detail_${pref}`}
            style={{
              marginTop: 6,
              padding: "6px 8px",
              background: STYLE.panelRaise,
              border: `1px solid ${STYLE.border}`,
              fontSize: 11,
              lineHeight: 1.55,
              color: STYLE.text,
            }}
          >
            <div>
              <strong style={{ color: STYLE.gold }}>{prefMeta.archetype}</strong> · {prefMeta.positioning}
            </div>
            <ul style={{ margin: "3px 0", paddingLeft: 18 }}>
              {prefMeta.details.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            {prefMeta.tradeoff ? (
              <div style={{ color: STYLE.cinnabar }}>代價：{prefMeta.tradeoff}</div>
            ) : null}
            <div style={{ color: STYLE.textMuted }}>適用：{prefMeta.bestFor}</div>
          </div>
        ) : null}
      </div>

      {/* ② 掛機修煉 */}
      <div style={box}>
        <p style={{ margin: "0 0 6px", color: STYLE.textMuted }}>
          掛機修煉（每小時 +{TRAIN_EXP_PER_HOUR} 經驗；每小時耗 {TRAIN_COST_PER_HOUR.food} 糧、{TRAIN_COST_PER_HOUR.coin} 刀幣；點兵校場＋仙亭合計 +{pavilionPct}%，經驗按預付工時封頂）
        </p>
        {roster.generals.map((item) => {
          const since = roster.training?.[item.id]
          const hours = trainHours[item.id] ?? 4
          const estimate = Math.floor(hours * TRAIN_EXP_PER_HOUR * (1 + pavilionPct / 100))
          const cost = trainCost(hours)
          const short = wallet.food < cost.food || wallet.coin < cost.coin
          return (
            <div key={item.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <span>
                {item.name}　Lv.{item.level}（{expPct(item, config)}%）
                {since ? `　${trainLine(since, now)}` : `　約 +${estimate} 經驗`}
              </span>
              {since ? (
                <button type="button" data-ui-id={`drill_collect_${item.id}`} onClick={() => onTrainCollect(item.id)} style={btn}>即時領取</button>
              ) : (
                <span style={{ display: "flex", gap: 4, alignItems: "center" }}>
                  {TRAIN_OPTIONS.map((hoursOption) => (
                    <button
                      key={hoursOption}
                      type="button"
                      data-ui-id={`drill_hours_${item.id}_${hoursOption}`}
                      onClick={() => setTrainHours((prev) => ({ ...prev, [item.id]: hoursOption }))}
                      style={{ ...btn, background: hours === hoursOption ? STYLE.gold : STYLE.panelRaise, color: hours === hoursOption ? STYLE.border : STYLE.text, padding: "4px 6px" }}
                    >
                      {hoursOption}h
                    </button>
                  ))}
                  <span data-ui-id={`drill_cost_${item.id}`} style={{ fontSize: 10, color: short ? STYLE.cinnabar : STYLE.textMuted, minWidth: 88, textAlign: "right" }}>
                    {cost.food} 糧・{cost.coin} 幣
                  </span>
                  <button
                    type="button"
                    data-ui-id={`drill_train_${item.id}`}
                    onClick={() => onTrainStart(item.id, hours)}
                    style={{ ...btn, color: short ? STYLE.cinnabar : STYLE.text }}
                  >
                    派遣修煉
                  </button>
                </span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
