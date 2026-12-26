import { useState, type CSSProperties } from "react"
import { buildingArt } from "../../../../art/buildings.ts"
import { HUD } from "../../hudAssets.ts"
import { Portrait } from "../../Portrait.tsx"
import { NO_TROOPS_HINT, TRAIN_MIN_MS, hasAnyTroops, trainCountdown, trainLine } from "../../../../general/drillHints.ts"
import { orderedTroops } from "../../../../config/troopOrder.ts"
import type { GeneralConfig, RosterState } from "../../../../general/types.ts"
import { expPct } from "../../../../general/engine.ts"
import { commandCapByUnit, stats2009 } from "../../../../config/generals2009.ts"
import { aggregateTech } from "../../../../config/techTree.ts"
import {
  DRILL_LEVEL_REQUIRED,
  TRAIN_COST_PER_HOUR,
  TRAIN_EXP_PER_HOUR,
  spiritOf,
  trainCost,
  troopsOf,
  troopsTotalOf,
} from "../../../../general/camp.ts"
import { FORMATION_PREFS, type FormationPref } from "../../../../general/formationPref.ts"
import { unitUnlockInfo, type ProgressionInput } from "../../../../config/progression.ts"
import brushStrokeUrl from "./assets/sanguo-brush-stroke.webp"
import scrollLightUrl from "./assets/sanguo-ink-scroll-light.webp"

const TRAIN_OPTIONS = [1, 4, 8] as const

type DotRole = "off" | "on" | "lead"

/** 三套出戰陣勢 3×3 點陣圖（平衡／鋒矢／守禦各具明確視覺辨識）。 */
const FORMATION_DOTS: Readonly<Record<FormationPref, readonly DotRole[]>> = {
  balance: ["on", "off", "off", "off", "off", "lead", "off", "on", "off"],
  spear: ["off", "on", "off", "on", "off", "lead", "off", "on", "off"],
  guard: ["on", "off", "off", "off", "lead", "off", "on", "off", "off"],
}

/**
 * 點兵校場「三國寫實水墨宣紙卷」（940px 寬級距＋卡內右上「關閉」專鈕）：
 * 雙欄水墨卷（左欄主將名冊與三套陣勢 3×3 策圖 ⇄ 右欄七兵種配兵＋底部掛機修煉坊），
 * 全數直連原版 DrillPanel 數值與操作契約。
 */
export function SanguoDrillPanel({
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
  onFillUnit: (id: string, unit: string) => void
  onTrainStart: (id: string, hours: number) => void
  onTrainCollect: (id: string) => void
  onPref: (pref: FormationPref) => void
  note?: string
  wallet: { food: number; coin: number }
  now?: number
  onGoRecruit?: () => void
  onUpgrade?: () => void
  progression?: ProgressionInput
  /** WP-77：引導第 8 步硬規定——刀兵滑桿要由玩家自己拉到最右，未拉滿不准補兵。 */
  mustFillAll?: boolean
  scale?: number
}) {
  const s = Math.min(scale, 1)
  const [pickId, setPickId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Record<string, number>>({})
  const [trainHours, setTrainHours] = useState<Record<string, number>>({})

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
  const totalPool = Object.values(roster.troops).reduce((sum, value) => sum + Math.floor(value), 0)
  const minCount = config.formation.minCount
  const pref: FormationPref = roster.formationPref ?? "balance"
  const [expandedPref, setExpandedPref] = useState<FormationPref | null>(pref)
  const pavilionPct = Math.round(
    ((1 + Math.min(0.6, Math.max(0, drillLevel - 1) * 0.03)) *
      (1 + Math.min(0.4, Math.max(0, pavilionLevel - 1) * 0.04)) -
      1) *
      100,
  )
  const drillArt = buildingArt("drill")
  const hasTroops = hasAnyTroops(roster)

  return (
    <section
      data-ui-id="drill_panel"
      data-skin="sanguo-ink"
      className="sgm-panel"
      style={{
        width: scale >= 1 ? "min(1160px, 94vw)" : Math.round(940 * s),
        maxWidth: "100%",
        boxSizing: "border-box",
      }}
    >
      {/* 頂部：三國銅龍古戰場長卷橫額（74px 高，卡內右上「關閉」專鈕） */}
      <header data-ui-id="drill_header" className="sgm-dragon-banner">
        <div
          className="sgm-banner-center-bg"
          style={HUD.stageBanner ? { backgroundImage: `url(${HUD.stageBanner})` } : undefined}
          aria-hidden="true"
        />
        <div
          className="sgm-banner-cap-left"
          style={HUD.stageBanner ? { backgroundImage: `url(${HUD.stageBanner})` } : undefined}
          aria-hidden="true"
        />
        <div
          className="sgm-banner-cap-right"
          style={HUD.stageBanner ? { backgroundImage: `url(${HUD.stageBanner})` } : undefined}
          aria-hidden="true"
        />
        <div className="sgm-banner-content">
          <div className="sgm-banner-title-wrap">
            <div className="sgm-banner-seal" aria-hidden="true">
              <span>墨</span>
              <span>陣</span>
            </div>
            <h3 className="sgm-banner-h1">點兵校場</h3>
            <span className="sgm-banner-sub-tag">調兵點將 · 陣勢切換 · 掛機修煉</span>
          </div>
          <div className="sgm-banner-right-tools">
            <span className="sgm-banner-level-pill">
              <strong>Lv.{drillLevel}</strong>
              <span>
                {drillLevel < DRILL_LEVEL_REQUIRED
                  ? ` · 校場＋仙亭 +${pavilionPct}%（Lv.${DRILL_LEVEL_REQUIRED} 全階）`
                  : ` · 校場＋仙亭 修煉 +${pavilionPct}%`}
              </span>
            </span>
            <button
              type="button"
              data-ui-id="drill_upgrade"
              className="sgm-banner-action-chip"
              disabled={!onUpgrade}
              onClick={() => onUpgrade?.()}
            >
              ⬆ 升級校場
            </button>
            <button
              type="button"
              data-ui-id="drill_close"
              aria-label="關閉點兵校場"
              className="sgm-banner-close-btn"
              onClick={onClose}
            >
              關閉
            </button>
          </div>
        </div>
      </header>

      {/* 水墨宣紙雙欄主體 */}
      <div className="sgm-scroll-surface" style={{ backgroundImage: `url(${scrollLightUrl})` }}>
        {/* 全軍無兵朱砂警示條＋前往徵兵營捷徑 */}
        {!hasTroops ? (
          <div data-ui-id="drill_no_troops" className="sgm-no-troops-bar">
            <span>{NO_TROOPS_HINT}。</span>
            {onGoRecruit ? (
              <button
                type="button"
                data-ui-id="drill_goto_recruit"
                className="sgm-btn-dragon-sm"
                style={HUD.btnPrimary ? ({ "--sgm-btn-bg": `url(${HUD.btnPrimary})` } as CSSProperties) : undefined}
                onClick={onGoRecruit}
              >
                前往徵兵營
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="sgm-drill-grid">
          {/* 左欄：點兵校場徽圖＋武將名冊＋三套出戰陣勢策 */}
          <aside className="sgm-drill-left">
            <div className="sgm-drill-hero-head">
              <div className="sgm-bldg-thumb">
                {drillArt ? <img src={drillArt} alt="點兵校場" /> : null}
              </div>
              <div className="sgm-drill-hero-copy">
                <div className="sgm-sb-title">帥帳點兵 · 一將多兵</div>
                <div className="sgm-sb-sub">麾下分兵無格數限制 · 出征自動排陣</div>
              </div>
            </div>

            <div className="sgm-sec-subhead">選擇主將／編隊將領</div>
            <div className="sgm-gen-pick-list">
              {roster.generals.map((item) => {
                const chosen = item.id === active?.id
                const main = item.id === roster.activeId
                const itemSix = stats2009(item, config)
                const training = Boolean(roster.training?.[item.id])
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-ui-id={`drill_general_${item.id}`}
                    className={chosen ? "sgm-gen-pick-card is-selected" : "sgm-gen-pick-card"}
                    onClick={() => {
                      setPickId(item.id)
                      setDraft({})
                      if (item.id !== roster.activeId) onActive(item.id)
                    }}
                  >
                    <Portrait
                      id={item.id}
                      system={item.archetype ?? "brawler"}
                      tier={itemSix.tier.id}
                      size={44}
                    />
                    <div className="sgm-gen-pick-info">
                      <div className="sgm-gen-pick-name">
                        <span>
                          {main ? "★ " : ""}
                          {item.name} · Lv.{item.level}
                        </span>
                        {training ? <span className="sgm-jade-chip">修煉中</span> : null}
                      </div>
                      <div className="sgm-gen-pick-meta">
                        {itemSix.tier.label}階 · 麾下 {troopsTotalOf(roster, item.id).toLocaleString()} 兵
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>

            <div className="sgm-sec-subhead">出戰陣勢策</div>
            <div className="sgm-form-list">
              {FORMATION_PREFS.map((row) => {
                const isActive = row.id === pref
                const isExpanded = expandedPref === row.id
                const dots = FORMATION_DOTS[row.id] ?? FORMATION_DOTS.balance
                return (
                  <div key={row.id} className={isExpanded ? "sgm-form-item is-open" : "sgm-form-item"}>
                    <button
                      type="button"
                      data-ui-id={`drill_pref_${row.id}`}
                      aria-expanded={isExpanded}
                      className={isActive ? "sgm-form-card is-active" : "sgm-form-card"}
                      onClick={() => {
                        if (row.id === pref) {
                          setExpandedPref((prev) => (prev === row.id ? null : row.id))
                        } else {
                          onPref(row.id)
                          setExpandedPref(row.id)
                        }
                      }}
                    >
                      <div className="sgm-form-dots" aria-hidden="true">
                        {dots.map((role, idx) => (
                          <span
                            key={idx}
                            className={
                              role === "lead"
                                ? "sgm-dot-cell is-lead"
                                : role === "on"
                                  ? "sgm-dot-cell is-on"
                                  : "sgm-dot-cell"
                            }
                          />
                        ))}
                      </div>
                      <div className="sgm-form-copy">
                        <div className="sgm-gen-pick-name">
                          {row.name}
                          {isActive ? "（現用）" : ""}
                        </div>
                        <div className="sgm-gen-pick-meta">{row.hint}</div>
                      </div>
                      <span className="sgm-form-chevron" aria-hidden="true">
                        {isExpanded ? "▴" : "▾"}
                      </span>
                    </button>
                    {isExpanded ? (
                      <div data-ui-id={`drill_pref_detail_${row.id}`} className="sgm-form-drawer">
                        <div className="sgm-form-drawer-head">
                          <strong>{row.archetype}</strong>
                          <span>{row.positioning}</span>
                        </div>
                        <ul className="sgm-form-drawer-list">
                          {row.details.map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </ul>
                        {row.tradeoff ? (
                          <div className="sgm-form-drawer-tradeoff">代價：{row.tradeoff}</div>
                        ) : null}
                        <div className="sgm-form-drawer-best">適用：{row.bestFor}</div>
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </aside>

          {/* 右欄：主將統帥條＋七兵種撥兵行＋掛機修煉坊 */}
          <div className="sgm-drill-right">
            {active ? (
              <>
                <div data-ui-id="drill_active_line" className="sgm-cmd-header-strip">
                  <span>
                    {active.id === roster.activeId ? "★ " : ""}
                    {active.name} · Lv.{active.level}
                  </span>
                  <span className="sgm-cmd-header-stats">
                    統帥 {six?.cmd ?? 0}（科技 +{Math.round((commandMul - 1) * 100)}%）· 麾下{" "}
                    {mineTotal.toLocaleString()} · 精神 {spiritOf(roster, active, config)} · 兵營待編{" "}
                    {totalPool.toLocaleString()}
                  </span>
                </div>

                <div data-ui-id="drill_unit_grid" className="sgm-drill-list">
                  {(() => {
                    const allTroops = orderedTroops(config.troops)
                    const unlockedRows = allTroops.filter((row) => {
                      const lock = progression ? unitUnlockInfo(row.id, progression) : null
                      return !(lock && !lock.unlocked)
                    })
                    const lockedRows = allTroops.filter((row) => {
                      const lock = progression ? unitUnlockInfo(row.id, progression) : null
                      return Boolean(lock && !lock.unlocked)
                    })
                    return (
                      <>
                        {unlockedRows.map((row) => {
                          const cap = caps?.[row.id] ?? 0
                          const own = Math.floor(mine[row.id] ?? 0)
                          const pool = Math.floor(roster.troops[row.id] ?? 0)
                          const room = Math.max(0, Math.min(cap - own, pool))
                          const raw = draft[row.id]
                          const value = Math.max(0, Math.min(room, raw ?? 0))
                          const slotIndex = roster.formation.findIndex(
                            (cell) => cell.generalId === active.id && cell.unit === row.id,
                          )
                          const target = slotIndex
                          const blocked =
                            room <= 0
                              ? cap <= own
                                ? `已達統率上限 ${cap}`
                                : "兵營無此兵種"
                              : value < minCount
                                ? `兵數需 ≥ ${minCount}`
                                : ""
                          // WP-77：引導第 8 步，未拉滿（value < 可撥 room）不准按「補兵」。
                          const mustFill = mustFillAll && row.id === "blade" && room > 0
                          const notMaxed = mustFill && value < room
                          const controlsOff = Boolean(blocked) || value <= 0 || notMaxed
                          const fillPct = cap > 0 ? Math.min(100, Math.round((own / cap) * 100)) : 0

                          return (
                            <div
                              key={row.id}
                              data-ui-id={`drill_row_${row.id}`}
                              data-locked="false"
                              className="sgm-drill-assign-row"
                            >
                              <div className="sgm-drill-unit-meta">
                                {HUD.unit[row.id] ? (
                                  <img
                                    className="sgm-unit-emblem"
                                    src={HUD.unit[row.id]}
                                    alt={row.name}
                                  />
                                ) : null}
                                <div className="sgm-drill-unit-txt">
                                  <div className="sgm-drill-unit-title">
                                    <strong>{row.name}</strong>
                                    <strong
                                      data-ui-id={`drill_own_${row.id}`}
                                      className={fillPct >= 100 ? "sgm-own-num is-full" : "sgm-own-num"}
                                    >
                                      {own.toLocaleString()}
                                    </strong>
                                    <span className="sgm-cap-txt">／上限 {cap.toLocaleString()}</span>
                                    {fillPct >= 100 ? (
                                      <span data-ui-id={`drill_full_${row.id}`} className="sgm-jade-chip">
                                        滿編
                                      </span>
                                    ) : null}
                                  </div>
                                  <div className="sgm-drill-unit-sub">
                                    <span data-ui-id={`drill_pool_${row.id}`}>
                                      兵營待編 {pool.toLocaleString()}
                                    </span>
                                    <span
                                      data-ui-id={`drill_bar_${row.id}`}
                                      data-fill={fillPct}
                                      className="sgm-mini-fill-bar"
                                      aria-hidden="true"
                                    >
                                      <span
                                        className={fillPct >= 100 ? "sgm-mini-fill-inner is-full" : "sgm-mini-fill-inner"}
                                        style={{ width: `${fillPct}%` }}
                                      />
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="sgm-drill-row-ctrl">
                                <input
                                  type="range"
                                  data-ui-id={`drill_slider_${row.id}`}
                                  className="sgm-range-input"
                                  min={0}
                                  max={Math.max(0, room)}
                                  value={value}
                                  title={`今次撥 ${value} / 可撥 ${room}`}
                                  onChange={(event) => {
                                    setDraft((prev) => ({ ...prev, [row.id]: Number(event.target.value) }))
                                  }}
                                />
                                <input
                                  type="number"
                                  data-ui-id={`drill_input_${row.id}`}
                                  className="sgm-num-input"
                                  min={0}
                                  max={room}
                                  value={value}
                                  onChange={(event) => {
                                    const next = Number(event.target.value)
                                    setDraft((prev) => ({
                                      ...prev,
                                      [row.id]: Number.isFinite(next)
                                        ? Math.max(0, Math.min(room, Math.floor(next)))
                                        : 0,
                                    }))
                                  }}
                                />
                              </div>

                              <div className="sgm-drill-row-btns">
                                <button
                                  type="button"
                                  data-ui-id={`drill_max_${row.id}`}
                                  className="sgm-ink-mini-btn"
                                  disabled={room <= 0}
                                  title="由兵營庫存一次補滿此兵種"
                                  onClick={() => {
                                    if (room <= 0) return
                                    onFillUnit(active.id, row.id)
                                    setDraft((prev) => ({ ...prev, [row.id]: 0 }))
                                  }}
                                >
                                  補滿
                                </button>
                                <button
                                  type="button"
                                  data-ui-id={`drill_assign_${row.id}`}
                                  className={controlsOff ? "sgm-ink-mini-btn sgm-drill-assign-btn" : "sgm-ink-mini-btn sgm-drill-assign-btn is-active"}
                                  disabled={controlsOff}
                                  title={notMaxed ? `請先移至滿額（可撥 ${room.toLocaleString()} 名）` : undefined}
                                  onClick={() => {
                                    if (!active || blocked || value <= 0 || notMaxed) return
                                    onAssign(target, active.id, row.id, own + value)
                                    setDraft((prev) => ({ ...prev, [row.id]: 0 }))
                                  }}
                                >
                                  {notMaxed ? "待移滿額" : "補兵"}
                                </button>
                                <button
                                  type="button"
                                  data-ui-id={`drill_return_${row.id}`}
                                  className={own > 0 ? "sgm-ink-mini-btn is-crimson" : "sgm-ink-mini-btn"}
                                  disabled={own <= 0}
                                  onClick={() => {
                                    if (!active || own <= 0) return
                                    onRecallUnit(active.id, row.id)
                                    setDraft((prev) => ({ ...prev, [row.id]: 0 }))
                                  }}
                                >
                                  遣返
                                </button>
                              </div>

                              {notMaxed ? (
                                <div data-ui-id={`drill_pull_max_${row.id}`} className="sgm-drill-pull-hint">
                                  請將金鈕移至盡處，滿額編入（可撥 {room.toLocaleString()} 名）
                                </div>
                              ) : null}
                              {value > 0 && blocked ? (
                                <div className="sgm-drill-row-warn">{blocked}</div>
                              ) : null}
                            </div>
                          )
                        })}

                        {lockedRows.length > 0 ? (
                          <div className="sgm-locked-strip" aria-label="未解鎖兵種">
                            <span className="sgm-locked-strip-lbl">未解鎖（{lockedRows.length}）：</span>
                            {lockedRows.map((row) => {
                              const lock = progression ? unitUnlockInfo(row.id, progression) : null
                              const reason = lock?.reason || "兵種尚未解鎖"
                              return (
                                <span
                                  key={row.id}
                                  data-ui-id={`drill_row_${row.id}`}
                                  data-locked="true"
                                  className="sgm-locked-chip"
                                  title={reason}
                                >
                                  {HUD.unit[row.id] ? (
                                    <img
                                      className="sgm-locked-chip-ico"
                                      src={HUD.unit[row.id]}
                                      alt={row.name}
                                    />
                                  ) : null}
                                  <strong className="sgm-locked-chip-name">{row.name}</strong>
                                  <span data-ui-id={`drill_lock_${row.id}`} className="sgm-locked-chip-req">
                                    {reason.replace(/^.*?[：:]\s*/, "")}
                                  </span>
                                </span>
                              )
                            })}
                          </div>
                        ) : null}
                      </>
                    )
                  })()}
                </div>

                <div className="sgm-drill-cmd-bar">
                  {note ? (
                    <span data-ui-id="drill_note" className="sgm-drill-note">
                      {note}
                    </span>
                  ) : (
                    <span className="sgm-drill-more-note">
                      七兵種各自計統率上限；點擊「補滿」可即時從兵營補齊該兵種。
                    </span>
                  )}
                  <div className="sgm-drill-row-btns">
                    <button
                      type="button"
                      data-ui-id="drill_fill"
                      className="sgm-btn-dragon-sm"
                      style={
                        HUD.btnPrimary ? ({ "--sgm-btn-bg": `url(${HUD.btnPrimary})` } as CSSProperties) : undefined
                      }
                      onClick={() => {
                        onFill(active.id)
                        setDraft({})
                      }}
                    >
                      全部補兵
                    </button>
                    <button
                      type="button"
                      data-ui-id="drill_recall_all"
                      className="sgm-ink-mini-btn is-crimson is-tall"
                      onClick={() => {
                        onRecallAll(active.id)
                        setDraft({})
                      }}
                    >
                      全部遣返
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="sgm-empty-note">暫無武將：完成徵兵入伍後，守城親衛長將請纓入陣</div>
            )}

            {/* 掛機修煉坊 */}
            <div className="sgm-train-box">
              <div className="sgm-sec-subhead">
                掛機修煉坊（每小時 +{TRAIN_EXP_PER_HOUR} 經驗 · 耗 {TRAIN_COST_PER_HOUR.food} 糧／
                {TRAIN_COST_PER_HOUR.coin} 幣 · 校場＋仙亭 +{pavilionPct}%）
              </div>
              {roster.generals.map((item) => {
                const since = roster.training?.[item.id]
                const hours = trainHours[item.id] ?? 4
                const estimate = Math.floor(hours * TRAIN_EXP_PER_HOUR * (1 + pavilionPct / 100))
                const cost = trainCost(hours)
                const short = wallet.food < cost.food || wallet.coin < cost.coin
                const countdown = since ? trainCountdown(since, now) : null
                const progressPct = countdown
                  ? Math.min(100, Math.max(4, Math.round((countdown.elapsedMs / TRAIN_MIN_MS) * 100)))
                  : 0

                return (
                  <div key={item.id} className="sgm-train-row">
                    <div className="sgm-train-gen-info">
                      <span>
                        {item.name} Lv.{item.level}（{expPct(item, config)}%）
                      </span>
                      <small>
                        {since ? trainLine(since, now) : `預期 +${estimate} 經驗`}
                      </small>
                    </div>
                    {since ? (
                      <div className="sgm-train-actions">
                        <div className="sgm-train-mini-progress">
                          <div
                            className="sgm-brush-progress-fill"
                            style={
                              {
                                width: `${progressPct}%`,
                                "--sgm-brush-bg": `url(${brushStrokeUrl})`,
                              } as CSSProperties
                            }
                          />
                          <span className="sgm-brush-progress-txt is-compact">
                            {countdown?.collectable ? "已達可領" : `${progressPct}%`}
                          </span>
                        </div>
                        <button
                          type="button"
                          data-ui-id={`drill_collect_${item.id}`}
                          className="sgm-btn-dragon-sm"
                          style={
                            HUD.btnPrimary
                              ? ({ "--sgm-btn-bg": `url(${HUD.btnPrimary})` } as CSSProperties)
                              : undefined
                          }
                          onClick={() => onTrainCollect(item.id)}
                        >
                          即時領取
                        </button>
                      </div>
                    ) : (
                      <div className="sgm-train-actions">
                        {TRAIN_OPTIONS.map((hoursOption) => (
                          <button
                            key={hoursOption}
                            type="button"
                            data-ui-id={`drill_hours_${item.id}_${hoursOption}`}
                            className={
                              hours === hoursOption ? "sgm-quick-chip is-active" : "sgm-quick-chip"
                            }
                            onClick={() => setTrainHours((prev) => ({ ...prev, [item.id]: hoursOption }))}
                          >
                            {hoursOption}h
                          </button>
                        ))}
                        <span
                          data-ui-id={`drill_cost_${item.id}`}
                          className={short ? "sgm-train-cost is-short" : "sgm-train-cost"}
                        >
                          {cost.food} 糧・{cost.coin} 幣
                        </span>
                        <button
                          type="button"
                          data-ui-id={`drill_train_${item.id}`}
                          className={short ? "sgm-ink-mini-btn is-crimson" : "sgm-ink-mini-btn is-active"}
                          onClick={() => onTrainStart(item.id, hours)}
                        >
                          派遣修煉
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
