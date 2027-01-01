import { useMemo, useState, type CSSProperties } from "react"
import { buildingArt } from "../../../../art/buildings.ts"
import { HUD } from "../../hudAssets.ts"
import { GENERAL_CONFIG } from "../../../../general/config.ts"
import { INTERNAL_CONFIG } from "../../../../internal/config.ts"
import { applyOrderedPick, heldBeforeOrder, recruitLimits, recruitPreview, RECRUIT_BATCH } from "../../../../demo/recruit.ts"
import { barrackSpeedMul, popCapBonus, popSpeedReduction, troopCapsOf } from "../../../../config/troopCaps.ts"
import { recruitJobSeconds } from "../../../../config/recruitQueue.ts"
import { loadMonarch, loadMonarchBonus } from "../../../../config/monarch.ts"
import type { Season } from "../../../../config/seasons.ts"
import { orderedTroops } from "../../../../config/troopOrder.ts"
import { nextUnitUnlockHint, unitUnlockState } from "../../../../config/unitUnlock.ts"
import { currentStageLabel, currentStageOf, isTestUnlockAll, type ProgressionInput } from "../../../../config/progression.ts"
import type { RosterState } from "../../../../general/types.ts"
import type { InternalState } from "../../../../internal/types.ts"
import type { RecruitJobView } from "../../../expedition/RecruitPanel.tsx"
import { STYLE } from "../../tokens.ts"
import brushStrokeUrl from "./assets/sanguo-brush-stroke.webp"
import scrollLightUrl from "./assets/sanguo-ink-scroll-light.webp"

function unitTierMeta(unitId: string): { label: string; elite: boolean } {
  if (unitId === "beast") return { label: "鎮國", elite: true }
  if (unitId === "cavalry" || unitId === "scholar") return { label: "精銳", elite: true }
  return { label: "基礎", elite: false }
}

function formatSeconds(seconds: number): string {
  if (seconds <= 0) return "—"
  const total = Math.round(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (value: number) => String(value).padStart(2, "0")
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

/**
 * 徵兵營「三國寫實水墨宣紙卷」（940px 寬級距＋卡內右上「關閉」專鈕）：
 * 完整沿用原版 RecruitPanel 的全部數值公式、七兵種獨立上限、WP-36B 單行倒數與取消退款機制。
 */
export function SanguoRecruitPanel({
  roster,
  internal,
  barrackLevel,
  drillLevel,
  focusLock = false,
  levels = {},
  progression,
  season,
  eventRecruitTimeMult = 1,
  notice,
  onRecruit,
  onClose,
  jobs = [],
  pending = 0,
  pendingReady = 0,
  onCollect,
  onUpgradeBarrack,
  onCancelJob,
  tutorialStep7 = false,
  scale = 1,
}: {
  roster: RosterState
  internal: InternalState
  barrackLevel: number
  drillLevel: number
  levels?: Readonly<Record<string, number>>
  /** WP-63B：引導「開營徵兵」步焦點鎖——除刀兵列外，全面板控制項一律禁用。 */
  focusLock?: boolean
  progression?: ProgressionInput
  season?: Season | null
  eventRecruitTimeMult?: number
  notice: string
  onRecruit: (unit: string, amount: number) => void
  onClose: () => void
  jobs?: RecruitJobView[]
  pending?: number
  pendingReady?: number
  onCollect?: () => void
  onUpgradeBarrack?: () => void
  onCancelJob?: (id: string) => void
  tutorialStep7?: boolean
  scale?: number
}) {
  const s = Math.min(scale, 1)
  // WP-77：引導第 7 步不再替玩家預填——由玩家自己把滑桿拉到最右，才准徵兵。
  const [picks, setPicks] = useState<Record<string, number>>({} as Record<string, number>)
  const [pickOrder, setPickOrder] = useState<string[]>([])
  const monarch = loadMonarch()
  const monarchBonus = loadMonarchBonus(undefined, levels.gov ?? 1)
  const building = jobs.filter((job) => job.seconds > 0)
  // WP-36B：單行倒數——只有「正在徵兵的那個兵種」鎖行，其餘兵種照常落單。
  const runningByUnit = new Map(building.map((job) => [job.unit, job]))

  const caps = useMemo(() => troopCapsOf(GENERAL_CONFIG, barrackLevel), [barrackLevel])
  const speedMul = barrackSpeedMul(barrackLevel)
  const stageLabel = progression
    ? currentStageLabel(progression)
    : isTestUnlockAll()
      ? "🔓 測試全開"
      : `階段${"一二三四"[currentStageOf({ govLevel: levels.gov ?? 1 }) - 1]}`
  const storeNote =
    progression && progression.testUnlockAll === false
      ? `四階段兵種解鎖 · 當前${stageLabel}`
      : isTestUnlockAll() || progression?.testUnlockAll === true
        ? "🔓 測試全開模式 · 七兵種全開"
        : `四階段兵種解鎖 · 當前${stageLabel}`

  const totals = useMemo(() => {
    const bag = { coin: 0, food: 0, iron: 0, wood: 0, stone: 0, jade: 0, pop: 0, men: 0 }
    for (const [unit, men] of Object.entries(picks)) {
      const safe = Math.max(0, Math.floor(men))
      if (safe === 0) continue
      const priced = recruitPreview(unit, safe, season)
      bag.coin += priced.cost.coin
      bag.food += priced.cost.food
      bag.iron += priced.cost.iron
      bag.wood += priced.cost.wood
      bag.stone += priced.cost.stone
      bag.jade += priced.cost.jade
      bag.pop += priced.cost.pop
      bag.men += safe
    }
    return bag
  }, [picks, season])

  const barrackArt = buildingArt("barrack")
  const canCollect = pendingReady > 0 && Boolean(onCollect)

  return (
    <section
      data-ui-id="recruit_panel"
      data-skin="sanguo-ink"
      className="sgm-panel"
      style={{
        width: scale >= 1 ? "min(1160px, 94vw)" : Math.round(940 * s),
        maxWidth: "100%",
        boxSizing: "border-box",
      }}
    >
      {/* 頂部：三國銅龍古戰場長卷橫額（74px 高，卡內右上「關閉」專鈕） */}
      <header data-ui-id="recruit_header" className="sgm-dragon-banner">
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
              <span>兵</span>
            </div>
            <h3 className="sgm-banner-h1">徵兵營</h3>
            <span data-ui-id="recruit_store" className="sgm-banner-sub-tag">
              {storeNote}
            </span>
          </div>
          <div className="sgm-banner-right-tools">
            <span className="sgm-banner-level-pill">
              <strong>Lv.{barrackLevel}</strong>
              <span> · 徵兵耗時×{speedMul.toFixed(2)}</span>
            </span>
            <button
              type="button"
              data-ui-id="recruit_upgrade_barrack"
              className="sgm-banner-action-chip"
              style={
                {
                  "--sgm-chip-bg": `url(${HUD.btnPrimary})`,
                  "--sgm-chip-bg-off": `url(${HUD.btnDisabled})`,
                } as CSSProperties
              }
              disabled={!onUpgradeBarrack || focusLock}
              onClick={() => onUpgradeBarrack?.()}
            >
              ⬆ 升級徵兵營
            </button>
            <button
              type="button"
              data-ui-id="recruit_close"
              aria-label="關閉徵兵營"
              className="sgm-banner-close-btn"
              onClick={onClose}
              disabled={focusLock}
              style={focusLock ? { cursor: "not-allowed" } : undefined}
            >
              關閉
            </button>
          </div>
        </div>
      </header>

      {/* 水墨宣紙主體 */}
      <div className="sgm-scroll-surface sgm-body-pad" style={{ backgroundImage: `url(${scrollLightUrl})` }}>
        {/* 頂部戰備摘要條 */}
        <div data-ui-id="recruit_pending_bar" className="sgm-summary-bar">
          <div className="sgm-bldg-thumb">
            {barrackArt ? <img src={barrackArt} alt="徵兵營" /> : null}
          </div>
          <div className="sgm-summary-mid">
            <div data-ui-id="recruit_pop_bonus" className="sgm-summary-title">
              當前人口 {Math.floor(internal.resources.pop).toLocaleString()}（加成：徵兵加速 -
              {Math.round(popSpeedReduction(internal.resources.pop) * 100)}%・基礎兵上限 +
              {popCapBonus("blade", internal.resources.pop)}・精銳 +
              {popCapBonus("cavalry", internal.resources.pop)}）
            </div>
            <div className="sgm-summary-sub">
              <span>待入列 {pending} 批</span>
              <span> · </span>
              <span className={pendingReady > 0 ? "is-ready" : ""}>可收 {pendingReady} 批</span>
              <span>（七兵種步長 1，有資源即可募兵）</span>
            </div>
            <div data-ui-id="recruit_limits_note" className="sgm-limits-note">
              各自上限：{caps.map((row) => `${row.name} ${row.cap.toLocaleString()}`).join("　")}
            </div>
          </div>
          <div className="sgm-summary-right">
            <div className="sgm-stock-pills">
              <span className="sgm-stock-pill">
                {HUD.res.res_food ? <img src={HUD.res.res_food} alt="糧食" /> : null}
                <span>{Math.floor(internal.resources.food).toLocaleString()}</span>
              </span>
              <span className="sgm-stock-pill">
                {HUD.res.res_coin ? <img src={HUD.res.res_coin} alt="刀幣" /> : null}
                <span>{Math.floor(internal.resources.coin).toLocaleString()}</span>
              </span>
              <span className="sgm-stock-pill">
                {HUD.res.res_iron ? <img src={HUD.res.res_iron} alt="生鐵" /> : null}
                <span>{Math.floor(internal.resources.iron).toLocaleString()}</span>
              </span>
            </div>
            <button
              type="button"
              data-ui-id="recruit_collect"
              disabled={!canCollect || focusLock}
              onClick={() => onCollect?.()}
              className={canCollect ? "sgm-btn-dragon-sm" : "sgm-btn-iron-sm"}
              style={
                canCollect
                  ? (HUD.btnPrimary ? ({ "--sgm-btn-bg": `url(${HUD.btnPrimary})` } as CSSProperties) : undefined)
                  : (HUD.btnDisabled ? ({ "--sgm-btn-bg": `url(${HUD.btnDisabled})` } as CSSProperties) : undefined)
              }
            >
              一鍵收兵
            </button>
          </div>
        </div>

        {/* 主公與天時增益條 */}
        {monarchBonus.text || season === "summer" || season === "winter" ? (
          <div className="sgm-buff-strip">
            {monarchBonus.text ? (
              <span data-ui-id="recruit_monarch_bonus" className="sgm-buff-pill">
                主公{monarch?.name ?? ""}加成：{monarchBonus.text}
                {monarch?.avatarId === "g75_01" && tutorialStep7 ? " · 首批徵兵額外 +10 刀兵（墨翟加成）" : ""}
                {monarch?.avatarId === "g75_02" ? ` · 當前攻擊倍率 ×${monarchBonus.troopAttackMul.toFixed(2)}` : ""}
              </span>
            ) : null}
            {season === "summer" || season === "winter" ? (
              <span
                data-ui-id="recruit_season_note"
                className={season === "summer" ? "sgm-buff-pill is-good" : "sgm-buff-pill is-warn"}
              >
                {season === "summer" ? "夏季天時 · 烈日行軍：徵兵耗時 -15%" : "冬季天時 · 寒冬固守：徵兵耗糧 +15%"}
              </span>
            ) : null}
          </div>
        ) : null}

        {/* 七兵種軍籍表（WP-63B：只列已解鎖兵種） */}
        <div className="sgm-recruit-list">
          {orderedTroops(GENERAL_CONFIG.troops)
            .filter((troupe) => unitUnlockState(troupe.id, levels, progression).unlocked)
            .map((troupe) => {
            const held = heldBeforeOrder(picks, pickOrder, troupe.id, season)
            const orderIdx = (picks[troupe.id] ?? 0) > 0 ? pickOrder.indexOf(troupe.id) : -1
            const limits = recruitLimits(
              roster,
              internal,
              GENERAL_CONFIG,
              INTERNAL_CONFIG,
              barrackLevel,
              troupe.id,
              held,
              internal.resources.pop,
              progression,
              season,
            )
            const current = Math.floor(roster.troops[troupe.id] ?? 0)
            const unlock = unitUnlockState(troupe.id, levels, progression)
            const raw = picks[troupe.id] ?? 0
            const picked = Math.min(raw, limits.max)
            const preview = recruitPreview(troupe.id, picked, season)
            const batchPreview = recruitPreview(troupe.id, RECRUIT_BATCH, season)
            const seconds =
              picked > 0
                ? recruitJobSeconds(
                    troupe.id,
                    picked,
                    drillLevel,
                    barrackLevel,
                    popSpeedReduction(internal.resources.pop),
                    season,
                    eventRecruitTimeMult,
                  )
                : 0
            const unitCap = limits.unitRoom + current
            const shortCoin = preview.cost.coin > internal.resources.coin - held.coin
            const shortFood = preview.cost.food > internal.resources.food - held.food
            const shortIron = preview.cost.iron > internal.resources.iron - held.iron
            const shortWood = preview.cost.wood > internal.resources.wood - held.wood
            const shortStone = preview.cost.stone > internal.resources.stone - held.stone
            const shortJade = preview.cost.jade > internal.resources.jade - held.jade
            const job = runningByUnit.get(troupe.id) ?? null
            const rowLocked = Boolean(job)
            const shortAny = shortCoin || shortFood || shortIron || shortWood || shortStone || shortJade
            // WP-77：引導第 7 步的刀兵行，未拉到最右（可徵上限）一律不准徵兵——硬規定。
            // WP-80：只有「新手引導第 7 步徵刀兵」這一輪，取消鍵才收暗；平時徵兵仍為硃紅。
            const dimCancel = tutorialStep7 && troupe.id === "blade"
            const mustMax = tutorialStep7 && troupe.id === "blade" && limits.max > 0
            const notMaxed = mustMax && picked < limits.max
            const disabled = rowLocked || !unlock.unlocked || picked <= 0 || shortAny || limits.max <= 0 || notMaxed
            const dim = !unlock.unlocked
            const tierMeta = unitTierMeta(troupe.id)

            const setPick = (value: number) => {
              if (rowLocked || !unlock.unlocked) return
              const next = applyOrderedPick(
                picks,
                pickOrder,
                troupe.id,
                value,
                (unit, unitHeld) =>
                  recruitLimits(
                    roster,
                    internal,
                    GENERAL_CONFIG,
                    INTERNAL_CONFIG,
                    barrackLevel,
                    unit,
                    unitHeld,
                    internal.resources.pop,
                    progression,
                    season,
                  ).max,
                season,
              )
              setPicks(next.picks)
              setPickOrder(next.pickOrder)
            }

            const rowClass = [
              "sgm-recruit-row",
              job ? "is-running" : "",
              dim ? "is-locked" : limits.max <= 0 && !job ? "is-short" : "",
            ]
              .filter(Boolean)
              .join(" ")

            return (
              <div
                key={troupe.id}
                data-troop-id={troupe.id}
                data-ui-id={`recruit-row-${troupe.id}`}
                data-locked={dim ? "true" : undefined}
                data-tutorial-focus={focusLock && troupe.id === "blade" ? "true" : undefined}
                title={dim ? `🔒 ${unlock.text}` : undefined}
                className={rowClass}
              >
                <div className="sgm-recruit-top">
                  {HUD.unit[troupe.id] ? (
                    <img
                      className={dim ? "sgm-unit-emblem is-dim" : "sgm-unit-emblem"}
                      src={HUD.unit[troupe.id]}
                      alt={troupe.name}
                    />
                  ) : null}
                  <span className="sgm-unit-name">{troupe.name}</span>
                  {focusLock && troupe.id === "blade" ? (
                    <span
                      data-ui-id="recruit_focus_seal"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        padding: "1px 6px",
                        borderRadius: 3,
                        background: STYLE.cinnabar,
                        color: STYLE.text,
                        fontFamily: STYLE.fontTitle,
                        fontSize: 10,
                        letterSpacing: 1,
                        boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
                      }}
                    >
                      ★ 當前指引
                    </span>
                  ) : null}
                  <span className={tierMeta.elite ? "sgm-unit-tag is-elite" : "sgm-unit-tag"}>
                    {tierMeta.label}
                  </span>
                  <span data-ui-id={`recruit-have-${troupe.id}`} className="sgm-unit-cap">
                    現有 {current.toLocaleString()}／{Number.isFinite(unitCap) ? unitCap.toLocaleString() : "∞"}
                  </span>
                  {orderIdx >= 0 ? (
                    <span data-ui-id={`recruit-lock-order-${troupe.id}`} className="sgm-lock-order-chip">
                      🔒 已鎖資材 · 序 {orderIdx + 1}
                    </span>
                  ) : null}
                  {notMaxed ? (
                    <span data-ui-id={`recruit-pull-max-${troupe.id}`} className="sgm-pull-max-hint">
                      請將金鈕移至盡處（滿額徵召）
                    </span>
                  ) : null}
                  <span
                    data-ui-id={`recruit-unlock-${troupe.id}`}
                    className={
                      !unlock.unlocked || limits.max <= 0
                        ? "sgm-unit-avail is-short"
                        : "sgm-unit-avail"
                    }
                  >
                    {unlock.unlocked ? `可徵 ${limits.max.toLocaleString()}` : `🔒 ${unlock.text}`}
                  </span>
                  <span className="sgm-unit-batch-cost">
                    每 {RECRUIT_BATCH}：幣 {batchPreview.cost.coin} · 糧 {batchPreview.cost.food}
                    {batchPreview.cost.iron > 0 ? ` · 鐵 ${batchPreview.cost.iron}` : ""}
                    {batchPreview.cost.wood > 0 ? ` · 木 ${batchPreview.cost.wood}` : ""}
                    {batchPreview.cost.stone > 0 ? ` · 石 ${batchPreview.cost.stone}` : ""}
                    {batchPreview.cost.jade > 0 ? ` · 玉 ${batchPreview.cost.jade}` : ""}
                  </span>
                </div>

                {job ? (
                  <div data-ui-id={`recruit-progress-${troupe.id}`} className="sgm-brush-progress-bar">
                    <div
                      className="sgm-brush-progress-fill"
                      style={
                        {
                          width: `${Math.max(4, Math.round(job.fraction * 100))}%`,
                          "--sgm-brush-bg": `url(${brushStrokeUrl})`,
                        } as CSSProperties
                      }
                    />
                    <span data-ui-id={`recruit-timer-${troupe.id}`} className="sgm-brush-progress-txt">
                      徵兵中 {job.men.toLocaleString()} 兵　餘 {formatSeconds(job.seconds)}（
                      {Math.round(job.fraction * 100)}%）
                    </span>
                    <button
                      type="button"
                      data-ui-id={`recruit-cancel-${troupe.id}`}
                      data-dim-cancel={dimCancel ? "true" : undefined}
                      disabled={!onCancelJob || dimCancel}
                      title={dimCancel ? "引導期間不可取消徵兵" : undefined}
                      onClick={() => onCancelJob?.(job.id)}
                      className={dimCancel ? "sgm-cancel-btn is-dim" : "sgm-cancel-btn"}
                    >
                      取消
                    </button>
                  </div>
                ) : (
                  <div className="sgm-recruit-ctrl">
                    <input
                      type="range"
                      data-ui-id={`recruit-slider-${troupe.id}`}
                      className="sgm-range-input"
                      min={0}
                      max={Math.max(1, limits.max)}
                      step={1}
                      value={picked}
                      disabled={rowLocked || !unlock.unlocked || limits.max <= 0}
                      onChange={(event) => setPick(Number(event.target.value))}
                    />
                    <input
                      type="number"
                      data-ui-id={`recruit-input-${troupe.id}`}
                      className="sgm-num-input"
                      min={0}
                      max={limits.max}
                      step={1}
                      value={picked}
                      disabled={rowLocked || !unlock.unlocked}
                      onChange={(event) => setPick(Number(event.target.value))}
                    />
                    {[
                      { key: "10", label: "10%", value: Math.floor(limits.max * 0.1) },
                      { key: "50", label: "50%", value: Math.floor(limits.max * 0.5) },
                      { key: "max", label: "最大", value: limits.max },
                    ].map((quick) => (
                      <button
                        key={quick.key}
                        type="button"
                        data-ui-id={`recruit-quick-${troupe.id}-${quick.key}`}
                        className="sgm-quick-chip"
                        disabled={rowLocked || !unlock.unlocked || limits.max <= 0}
                        onClick={() => setPick(quick.value)}
                      >
                        {quick.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      data-ui-id={`recruit-confirm-${troupe.id}`}
                      disabled={disabled}
                      title={
                        notMaxed
                          ? `請先移至滿額（${limits.max.toLocaleString()} 名）`
                          : disabled
                            ? limits.max <= 0
                              ? "無可徵額度"
                              : "資源不足或兵種未解鎖"
                            : `徵兵 ${picked.toLocaleString()} 名`
                      }
                      className={disabled ? "sgm-btn-iron-sm" : "sgm-btn-dragon-sm"}
                      style={
                        disabled
                          ? (HUD.btnDisabled ? ({ "--sgm-btn-bg": `url(${HUD.btnDisabled})` } as CSSProperties) : undefined)
                          : (HUD.btnPrimary ? ({ "--sgm-btn-bg": `url(${HUD.btnPrimary})` } as CSSProperties) : undefined)
                      }
                      onClick={
                        disabled
                          ? undefined
                          : () => {
                              onRecruit(troupe.id, picked)
                              setPicks((prev) => ({ ...prev, [troupe.id]: 0 }))
                              setPickOrder((prev) => prev.filter((id) => id !== troupe.id))
                            }
                      }
                    >
                      {notMaxed ? "待移滿額" : limits.max <= 0 ? "無額度" : shortAny ? "資源不足" : picked > 0 ? `徵兵 ×${picked.toLocaleString()}` : "徵兵"}
                    </button>
                  </div>
                )}

                <div data-ui-id={`recruit-preview-${troupe.id}`} className="sgm-recruit-preview-line">
                  <span>本次 {picked.toLocaleString()} 兵</span>
                  <span className={shortCoin ? "is-short" : "is-ok"}>
                    刀幣 {preview.cost.coin.toLocaleString()}
                  </span>
                  <span className={shortFood ? "is-short" : "is-ok"}>
                    糧食 {preview.cost.food.toLocaleString()}
                  </span>
                  {preview.cost.iron > 0 ? (
                    <span className={shortIron ? "is-short" : "is-ok"}>
                      生鐵 {preview.cost.iron.toLocaleString()}
                    </span>
                  ) : null}
                  {preview.cost.wood > 0 ? (
                    <span className={shortWood ? "is-short" : "is-ok"}>
                      木材 {preview.cost.wood.toLocaleString()}
                    </span>
                  ) : null}
                  {preview.cost.stone > 0 ? (
                    <span className={shortStone ? "is-short" : "is-ok"}>
                      石頭 {preview.cost.stone.toLocaleString()}
                    </span>
                  ) : null}
                  {preview.cost.jade > 0 ? (
                    <span className={shortJade ? "is-short" : "is-ok"}>
                      玉石 {preview.cost.jade.toLocaleString()}
                    </span>
                  ) : null}
                  <span>徵兵耗時 {formatSeconds(seconds)}</span>
                  {limits.max <= 0 && unlock.unlocked ? (
                    <span className="is-short">
                      {limits.unitRoom <= 0
                        ? "已達兵種上限"
                        : shortCoin
                          ? "刀幣不足"
                          : shortFood
                            ? "糧食不足"
                            : shortIron
                              ? "生鐵不足"
                              : shortWood
                                ? "木材不足"
                                : shortStone
                                  ? "石頭不足"
                                  : shortJade
                                    ? "玉石不足"
                                    : "無可徵額度"}
                    </span>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>

        {/* 底部預選合計與徵兵耗時提示 */}
        <footer className="sgm-footer-bar">
          <strong data-ui-id="recruit_basket">
            本次合計 {totals.men.toLocaleString()} 兵：刀幣 {totals.coin.toLocaleString()} · 糧食{" "}
            {totals.food.toLocaleString()}
            {totals.iron > 0 ? ` · 生鐵 ${totals.iron.toLocaleString()}` : ""}
            {totals.wood > 0 ? ` · 木材 ${totals.wood.toLocaleString()}` : ""}
            {totals.stone > 0 ? ` · 石頭 ${totals.stone.toLocaleString()}` : ""}
            {totals.jade > 0 ? ` · 玉石 ${totals.jade.toLocaleString()}` : ""}
          </strong>
          <span className={notice ? "is-notice" : ""}>
            {notice || `確認後即扣資源並入徵兵隊列（點兵場 Lv.${drillLevel}、徵兵營 Lv.${barrackLevel} 共同決定徵兵耗時）。`}
          </span>
        </footer>

        {/* 兵種解鎖預告：釘在兵種列表下緣，只留一行古風提示，隨解鎖進度自動換句。 */}
        {(() => {
          const hint = nextUnitUnlockHint(levels, progression, progression?.altarLevel ?? 0)
          return hint ? (
            <p
              data-ui-id="recruit_next_unlock"
              style={{
                position: "sticky",
                bottom: 0,
                zIndex: 3,
                boxSizing: "border-box",
                width: "100%",
                margin: "10px 0 0",
                padding: "6px 8px",
                background: STYLE.panelRaise,
                border: `1px solid ${STYLE.border}`,
                color: STYLE.gold,
                fontFamily: STYLE.fontValue,
                fontSize: 11,
                letterSpacing: 0.5,
                textAlign: "center",
              }}
            >
              {hint}
            </p>
          ) : null
        })()}
      </div>
    </section>
  )
}
