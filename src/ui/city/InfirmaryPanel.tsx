import { useMemo, useState, type CSSProperties } from "react"
import "../../sanguoInfirmary.css"
import { HUD } from "./hudAssets.ts"
import { GENERAL_CONFIG } from "../../general/config.ts"
import {
  INFIRMARY,
  INFIRMARY_UNIT_ORDER,
  infirmaryBaseHealSeconds,
  infirmaryBedCap,
  infirmaryFreshCost,
  infirmaryHealCost,
  infirmaryHealJobsOf,
  infirmaryHealSeconds,
  infirmaryJadeRushCost,
  infirmaryLevelOf,
  infirmaryOccupiedBeds,
  infirmarySpeedReduction,
  infirmaryWoundedOf,
  infirmaryWoundedTotal,
} from "../../config/infirmary.ts"
import type { InternalState } from "../../internal/types.ts"
import brushStrokeUrl from "./skins/parchment/assets/sanguo-brush-stroke.webp"
import scrollLightUrl from "./skins/parchment/assets/sanguo-ink-scroll-light.webp"

function fmtHMS(seconds: number): string {
  const total = Math.max(0, Math.round(seconds))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (v: number) => String(v).padStart(2, "0")
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

function unitNameOf(unitId: string): string {
  return GENERAL_CONFIG.troops.find((t) => t.id === unitId)?.name ?? unitId
}

function unitTierOf(unitId: string): { label: string; elite: boolean } {
  if (unitId === "beast") return { label: "鎮國", elite: true }
  if (unitId === "cavalry" || unitId === "scholar") return { label: "精銳", elite: true }
  return { label: "基礎", elite: false }
}

export interface InfirmaryPanelProps {
  internal: InternalState
  nowMs?: number
  scale?: number
  /** true = 三國水墨 1160px 皮膚；false = ?skin=classic 回退樣式。 */
  sanguoSkin?: boolean
  /** 升級按鈕停用原因（null＝可升級）。 */
  upgradeReason?: string | null
  notice?: string
  onHeal: (unit: string, men: number) => void
  onHealAll: () => void
  onCancelJob: (jobId: string) => void
  onRushJob: (jobId: string) => void
  onUpgrade: () => void
  onClose: () => void
}

/**
 * item:56：墨城醫館面板（三國銅龍水墨 1160px 級距＋?skin=classic 回退）。
 * 顯示傷兵床位、35% 糧幣治療費（免鐵木石玉）、治療進度條＋玉石速成＋取消退 50%、一鍵全治（僅限醫館內）。
 */
export function InfirmaryPanel({
  internal,
  nowMs = Date.now(),
  scale = 1,
  sanguoSkin = true,
  upgradeReason = null,
  notice = "",
  onHeal,
  onHealAll,
  onCancelJob,
  onRushJob,
  onUpgrade,
  onClose,
}: InfirmaryPanelProps) {
  const level = Math.max(1, infirmaryLevelOf(internal))
  const bedCap = infirmaryBedCap(level)
  const occupied = infirmaryOccupiedBeds(internal)
  const bedPct = bedCap > 0 ? Math.min(100, Math.round((occupied / bedCap) * 100)) : 0
  const speedPct = Math.round(infirmarySpeedReduction(level) * 100)
  const wounded = infirmaryWoundedOf(internal)
  const jobs = infirmaryHealJobsOf(internal)
  const waitingTotal = infirmaryWoundedTotal(internal)

  const [picks, setPicks] = useState<Record<string, number>>({})

  const orderedActive = useMemo(() => {
    const known = INFIRMARY_UNIT_ORDER.filter((u) => (wounded[u] ?? 0) > 0)
    const extra = Object.keys(wounded).filter((u) => !(INFIRMARY_UNIT_ORDER as readonly string[]).includes(u) && (wounded[u] ?? 0) > 0)
    return [...known, ...extra]
  }, [wounded])

  const zeroUnits = useMemo(
    () => INFIRMARY_UNIT_ORDER.filter((u) => (wounded[u] ?? 0) <= 0),
    [wounded],
  )

  const healAllTotals = useMemo(() => {
    let coin = 0
    let food = 0
    let freshCoin = 0
    let freshFood = 0
    let skipIron = 0
    let skipWood = 0
    let skipStone = 0
    let skipJade = 0
    let seconds = 0
    let baseSeconds = 0
    for (const unit of orderedActive) {
      const men = wounded[unit] ?? 0
      const hCost = infirmaryHealCost(unit, men)
      const fCost = infirmaryFreshCost(unit, men)
      coin += hCost.coin
      food += hCost.food
      freshCoin += fCost.coin
      freshFood += fCost.food
      skipIron += fCost.iron
      skipWood += fCost.wood
      skipStone += fCost.stone
      skipJade += fCost.jade
      seconds += infirmaryHealSeconds(unit, men, level)
      baseSeconds += infirmaryBaseHealSeconds(unit, men)
    }
    return {
      coin,
      food,
      savedCoin: Math.max(0, freshCoin - coin),
      savedFood: Math.max(0, freshFood - food),
      skipIron,
      skipWood,
      skipStone,
      skipJade,
      seconds,
      baseSeconds,
    }
  }, [orderedActive, wounded, level])

  const healingByUnit = useMemo(() => {
    const map = new Map<string, number>()
    for (const job of jobs) map.set(job.unit, (map.get(job.unit) ?? 0) + job.men)
    return map
  }, [jobs])

  const canHealAll =
    waitingTotal > 0 &&
    internal.resources.coin >= healAllTotals.coin &&
    internal.resources.food >= healAllTotals.food

  const skipSummary = [
    healAllTotals.skipIron > 0 ? `生鐵 ${healAllTotals.skipIron.toLocaleString()}` : "",
    healAllTotals.skipStone > 0 ? `石材 ${healAllTotals.skipStone.toLocaleString()}` : "",
    healAllTotals.skipWood > 0 ? `木材 ${healAllTotals.skipWood.toLocaleString()}` : "",
    healAllTotals.skipJade > 0 ? `玉石 ${healAllTotals.skipJade.toLocaleString()}` : "",
  ]
    .filter(Boolean)
    .join(" · ")

  if (!sanguoSkin) {
    return (
      <section
        data-ui-id="infirmary_panel"
        data-skin="classic"
        className="sgi-classic"
        style={{ width: Math.round(780 * Math.min(scale, 1)) }}
      >
        <div className="sgi-classic-hd">
          <div>
            <strong style={{ fontSize: 18 }}>墨城醫館 Lv.{level}</strong>
            <span className="sgi-classic-sub">
              傷兵床位 {occupied} / {bedCap} · 治療加速 -{speedPct}%
            </span>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              data-ui-id="infirmary_upgrade_btn"
              disabled={Boolean(upgradeReason)}
              title={upgradeReason ?? "升級醫館"}
              onClick={onUpgrade}
            >
              {upgradeReason ? `升級醫館（${upgradeReason}）` : "⬆ 升級醫館"}
            </button>
            <button type="button" data-ui-id="infirmary_close_btn" onClick={onClose}>關閉</button>
          </div>
        </div>
        <p style={{ fontSize: 13, margin: "8px 0" }}>
          戰後陣亡 30% 轉傷兵（與守禦陣疊加合計救回 58%）；治療費僅需重徵糧幣 35%（免鐵／木／石／玉）。
        </p>
        {jobs.length > 0 ? (
          <div style={{ marginBottom: 8, display: "flex", flexDirection: "column", gap: 6 }}>
            {jobs.map((job, idx) => {
              const remSec = job.status === "healing" && Number.isFinite(job.endsAt)
                ? Math.max(0, Math.ceil(((job.endsAt as number) - nowMs) / 1000))
                : job.remaining
              const rushCost = infirmaryJadeRushCost(remSec)
              return (
                <div key={job.id} className="sgi-classic-job">
                  <span>
                    {job.status === "healing" ? "治療中" : `排隊 #${idx}`}：{unitNameOf(job.unit)} {job.men} 名 · 餘 {fmtHMS(remSec)}
                  </span>
                  {job.status === "healing" ? (
                    <button
                      type="button"
                      data-ui-id={`infirmary_rush_${job.id}`}
                      disabled={internal.resources.jade < rushCost}
                      onClick={() => onRushJob(job.id)}
                    >
                      玉石 {rushCost} 速成
                    </button>
                  ) : null}
                  <button type="button" data-ui-id={`infirmary_cancel_${job.id}`} onClick={() => onCancelJob(job.id)}>
                    取消（退 50%）
                  </button>
                </div>
              )
            })}
          </div>
        ) : null}
        {orderedActive.length === 0 ? (
          <div className="sgi-classic-empty">目前無待治傷兵。</div>
        ) : (
          orderedActive.map((unit) => {
            const avail = wounded[unit] ?? 0
            const pick = Math.min(avail, Math.max(1, picks[unit] ?? avail))
            const hCost = infirmaryHealCost(unit, pick)
            const canAfford = internal.resources.coin >= hCost.coin && internal.resources.food >= hCost.food
            return (
              <div key={unit} data-ui-id={`infirmary_row_${unit}`} className="sgi-classic-row">
                <strong style={{ minWidth: 46 }}>{unitNameOf(unit)}</strong>
                <span>待治 {avail}</span>
                <input
                  type="range"
                  min={1}
                  max={avail}
                  value={pick}
                  onChange={(e) => setPicks((prev) => ({ ...prev, [unit]: Number(e.target.value) }))}
                />
                <span>{pick} 名（幣 {hCost.coin} · 糧 {hCost.food}）</span>
                <button type="button" data-ui-id={`infirmary_heal_${unit}`} disabled={!canAfford} onClick={() => onHeal(unit, pick)}>
                  治療 ×{pick}
                </button>
              </div>
            )
          })
        )}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10 }}>
          <span style={{ fontSize: 13 }}>
            {notice || `全部待治 ${waitingTotal} 名：幣 ${healAllTotals.coin} · 糧 ${healAllTotals.food}`}
          </span>
          <button
            type="button"
            data-ui-id="infirmary_heal_all"
            disabled={!canHealAll}
            onClick={onHealAll}
          >
            一鍵全治（{waitingTotal}）
          </button>
        </div>
      </section>
    )
  }

  return (
    <section
      data-ui-id="infirmary_panel"
      data-skin="sanguo-ink"
      className="sgi-panel"
      style={{
        width: scale >= 1 ? "min(1160px, 94vw)" : Math.round(940 * Math.min(scale, 1)),
        maxWidth: "100%",
        boxSizing: "border-box",
      }}
    >
      {/* 頂部：三國銅龍長卷橫額（墨醫紅印＋升級醫館＋卡內右上「關閉」，無浮動 ✕） */}
      <header data-ui-id="infirmary_header" className="sgi-banner">
        <div
          className="sgi-banner-bg"
          style={HUD.stageBanner ? { backgroundImage: `url(${HUD.stageBanner})` } : undefined}
          aria-hidden="true"
        />
        <div className="sgi-banner-in">
          <div className="sgi-banner-left">
            <div className="sgi-seal" aria-hidden="true">
              <span>墨</span>
              <span>醫</span>
            </div>
            <h3 className="sgi-h1">墨城醫館</h3>
            <span data-ui-id="infirmary_status_pill" className="sgi-subtag">
              Lv.{level} · 傷兵床位 {occupied.toLocaleString()} / {bedCap.toLocaleString()} · 治療加速 -{speedPct}%
            </span>
          </div>
          <div className="sgi-banner-right">
            <button
              type="button"
              data-ui-id="infirmary_upgrade_btn"
              className="sgi-up-btn"
              style={
                {
                  "--sgi-up-bg": `url(${HUD.btnPrimary})`,
                  "--sgi-up-bg-off": `url(${HUD.btnDisabled})`,
                } as CSSProperties
              }
              disabled={Boolean(upgradeReason)}
              title={upgradeReason ?? "升級醫館"}
              onClick={upgradeReason ? undefined : onUpgrade}
            >
              {level >= INFIRMARY.maxLevel ? "已滿級" : "⬆ 升級醫館"}
            </button>
            <button
              type="button"
              data-ui-id="infirmary_close_btn"
              className="sgi-close-btn"
              onClick={onClose}
            >
              關閉
            </button>
          </div>
        </div>
      </header>

      <div
        className="sgi-scroll"
        style={{ backgroundImage: `url(${scrollLightUrl})` }}
      >
        {/* 摘要條 + 病床進度 + 資源庫存 */}
        <div className="sgi-summary">
          <div>
            <div className="sgi-sum-title">戰後傷兵搶救中心 · 陣亡折損 30% 自動送醫</div>
            <div className="sgi-sum-sub">
              治療費僅需重徵 <strong>糧食與刀幣 35%</strong>，<strong>免耗生鐵／石材／木材／玉石</strong>；傷兵康復即歸還徵兵營兵池。
            </div>
          </div>
          <div className="sgi-bed-wrap">
            <div className="sgi-bed-top">
              <span>傷兵床位使用率</span>
              <span data-ui-id="infirmary_beds">
                {occupied.toLocaleString()} / {bedCap.toLocaleString()}（{bedPct}%）
              </span>
            </div>
            <div className="sgi-bed-track">
              <div
                className={bedPct >= 100 ? "sgi-bed-fill is-full" : "sgi-bed-fill"}
                style={{ width: `${bedPct}%` }}
              />
            </div>
          </div>
          <div className="sgi-stock">
            <span className="sgi-pill">
              <img src={HUD.res.res_coin} alt="刀幣" />
              刀幣 {Math.floor(internal.resources.coin).toLocaleString()}
            </span>
            <span className="sgi-pill">
              <img src={HUD.res.res_food} alt="糧食" />
              糧食 {Math.floor(internal.resources.food).toLocaleString()}
            </span>
            <span className="sgi-pill">
              <img src={HUD.res.res_jade} alt="玉石" />
              玉石 {Math.floor(internal.resources.jade).toLocaleString()}
            </span>
          </div>
        </div>

        <div className="sgi-buff-bar">
          <span className="sgi-buff is-jade">醫館搶救率：30%（Lv.≥1 常駐）</span>
          <span className="sgi-buff is-gold">守禦陣疊加：先直返 40%，餘 60% 再救 30%（共救回 58%）</span>
          <span className="sgi-buff is-jade">治療速度：Lv.{level} 縮短耗時 -{speedPct}%</span>
        </div>

        {/* 治療佇列（進行中＋排隊中） */}
        {jobs.length > 0 ? (
          <div data-ui-id="infirmary_queue" className="sgi-queue-box">
            {jobs.map((job, idx) => {
              const isActive = job.status === "healing"
              const remSec =
                isActive && Number.isFinite(job.endsAt)
                  ? Math.max(0, Math.ceil(((job.endsAt as number) - nowMs) / 1000))
                  : job.remaining
              const pct = isActive ? Math.max(4, Math.min(100, Math.round(((job.seconds - remSec) / Math.max(1, job.seconds)) * 100))) : 0
              const rushCost = infirmaryJadeRushCost(remSec)
              return (
                <div
                  key={job.id}
                  data-ui-id={`infirmary_job_${job.unit}_${idx}`}
                  className={isActive ? "sgi-active-heal" : "sgi-active-heal is-queued"}
                >
                  {HUD.unit[job.unit] ? (
                    <img className="sgi-unit-ico" src={HUD.unit[job.unit]} alt={unitNameOf(job.unit)} />
                  ) : null}
                  {isActive ? (
                    <div className="sgi-progress-box">
                      <div
                        className="sgi-progress-fill"
                        style={
                          {
                            width: `${pct}%`,
                            "--sgi-brush-bg": `url(${brushStrokeUrl})`,
                          } as CSSProperties
                        }
                      />
                      <div className="sgi-progress-txt">
                        正在治療：{unitNameOf(job.unit)} {job.men.toLocaleString()} 名 · 餘 {fmtHMS(remSec)}（{pct}%｜-{speedPct}% 加速）
                      </div>
                    </div>
                  ) : (
                    <div className="sgi-queue-label">
                      排隊中 #{idx}：{unitNameOf(job.unit)} {job.men.toLocaleString()} 名 · 預計耗時 {fmtHMS(job.seconds)}
                    </div>
                  )}
                  {isActive ? (
                    <button
                      type="button"
                      data-ui-id={`infirmary_rush_${job.id}`}
                      className="sgi-jade-btn"
                      disabled={internal.resources.jade < rushCost}
                      onClick={() => onRushJob(job.id)}
                    >
                      <img src={HUD.res.res_jade} alt="玉石" />
                      玉石 {rushCost} 速成
                    </button>
                  ) : null}
                  <button
                    type="button"
                    data-ui-id={`infirmary_cancel_${job.id}`}
                    className="sgi-cancel-chip"
                    onClick={() => onCancelJob(job.id)}
                  >
                    取消（退 50%）
                  </button>
                </div>
              )
            })}
          </div>
        ) : null}

        {/* 待治傷兵列 */}
        {orderedActive.length === 0 ? (
          <div data-ui-id="infirmary_empty" className="sgi-empty-state">
            目前無待治傷兵。出征戰後折損兵力的 30%（守禦陣後剩餘折損）將自動送入醫館病床。
          </div>
        ) : (
          <div className="sgi-list">
            {orderedActive.map((unit) => {
              const avail = wounded[unit] ?? 0
              const inQueue = healingByUnit.get(unit) ?? 0
              const pick = Math.min(avail, Math.max(1, Math.floor(picks[unit] ?? avail)))
              const hCost = infirmaryHealCost(unit, pick)
              const fCost = infirmaryFreshCost(unit, pick)
              const hSec = infirmaryHealSeconds(unit, pick, level)
              const bSec = infirmaryBaseHealSeconds(unit, pick)
              const shortCoin = internal.resources.coin < hCost.coin
              const shortFood = internal.resources.food < hCost.food
              const disabled = shortCoin || shortFood
              const tier = unitTierOf(unit)
              const skipTags = [
                fCost.iron > 0 ? `免生鐵 ${fCost.iron.toLocaleString()}` : "",
                fCost.stone > 0 ? `免石材 ${fCost.stone.toLocaleString()}` : "",
                fCost.wood > 0 ? `免木材 ${fCost.wood.toLocaleString()}` : "",
                fCost.jade > 0 ? `免玉石 ${fCost.jade.toLocaleString()}` : "",
              ].filter(Boolean)

              return (
                <div
                  key={unit}
                  data-ui-id={`infirmary_row_${unit}`}
                  className={disabled ? "sgi-row is-short" : "sgi-row"}
                >
                  <div className="sgi-row-top">
                    {HUD.unit[unit] ? (
                      <img className="sgi-unit-ico" src={HUD.unit[unit]} alt={unitNameOf(unit)} />
                    ) : null}
                    <span className="sgi-unit-name">{unitNameOf(unit)}</span>
                    <span className={tier.elite ? "sgi-tier is-elite" : "sgi-tier"}>{tier.label}</span>
                    <span className="sgi-wounded-num">
                      待治傷兵 {avail.toLocaleString()} 名{inQueue > 0 ? `（${inQueue.toLocaleString()} 名佇列中）` : ""}
                    </span>
                    <span className="sgi-save-tag">
                      {skipTags.length > 0 ? skipTags.join(" · ") : "省 65% · 免裝備料"}
                    </span>
                  </div>

                  <div className="sgi-row-ctrl">
                    <input
                      type="range"
                      data-ui-id={`infirmary_slider_${unit}`}
                      className="sgi-range"
                      min={1}
                      max={avail}
                      step={1}
                      value={pick}
                      onChange={(e) => setPicks((prev) => ({ ...prev, [unit]: Number(e.target.value) }))}
                    />
                    <input
                      type="number"
                      data-ui-id={`infirmary_input_${unit}`}
                      className="sgi-num-input"
                      min={1}
                      max={avail}
                      step={1}
                      value={pick}
                      onChange={(e) => setPicks((prev) => ({ ...prev, [unit]: Number(e.target.value) }))}
                    />
                    <button
                      type="button"
                      className="sgi-qchip"
                      onClick={() => setPicks((prev) => ({ ...prev, [unit]: Math.max(1, Math.floor(avail * 0.5)) }))}
                    >
                      50%
                    </button>
                    <button
                      type="button"
                      className="sgi-qchip"
                      onClick={() => setPicks((prev) => ({ ...prev, [unit]: avail }))}
                    >
                      全部
                    </button>
                    <button
                      type="button"
                      data-ui-id={`infirmary_heal_${unit}`}
                      className="sgi-dragon-btn"
                      disabled={disabled}
                      style={
                        {
                          "--sgi-btn-bg": `url(${disabled ? HUD.btnDisabled : HUD.btnPrimary})`,
                        } as CSSProperties
                      }
                      onClick={() => {
                        onHeal(unit, pick)
                        setPicks((prev) => {
                          const next = { ...prev }
                          delete next[unit]
                          return next
                        })
                      }}
                    >
                      {disabled ? "資源不足" : `${inQueue > 0 ? "加治" : "治療"} ×${pick.toLocaleString()}`}
                    </button>
                  </div>

                  <div className="sgi-row-meta">
                    <span>
                      本次治療費：
                      <strong className={shortCoin ? "is-short" : undefined}>
                        刀幣 {hCost.coin.toLocaleString()}
                      </strong>
                      {" · "}
                      <strong className={shortFood ? "is-short" : undefined}>
                        糧食 {hCost.food.toLocaleString()}
                      </strong>
                      {"（"}
                      <s>重徵 {fCost.coin.toLocaleString()} / {fCost.food.toLocaleString()}</s>
                      {"）"}
                    </span>
                    <span>
                      預計耗時：<strong>{fmtHMS(hSec)}</strong>（<s>原 {fmtHMS(bSec)}</s>）
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {zeroUnits.length > 0 ? (
          <div className="sgi-empty-chips">
            <span>其他兵種（目前無傷兵）：</span>
            {zeroUnits.map((unit) => (
              <span key={unit} className="sgi-empty-chip">
                {HUD.unit[unit] ? <img src={HUD.unit[unit]} alt={unitNameOf(unit)} /> : null}
                {unitNameOf(unit)} 0
              </span>
            ))}
          </div>
        ) : null}

        <footer className="sgi-footer">
          <div>
            <div className="sgi-footer-main">
              全部待治 {waitingTotal.toLocaleString()} 名｜合計：刀幣 {healAllTotals.coin.toLocaleString()} · 糧食{" "}
              {healAllTotals.food.toLocaleString()}
              {waitingTotal > 0
                ? `（較重徵省 ${healAllTotals.savedCoin.toLocaleString()} 幣 / ${healAllTotals.savedFood.toLocaleString()} 糧）`
                : ""}
            </div>
            <div className="sgi-footer-sub">
              {notice ||
                (waitingTotal > 0
                  ? `${skipSummary ? `另免耗 ${skipSummary} · ` : ""}依序總耗時 ${fmtHMS(healAllTotals.seconds)}（原 ${fmtHMS(healAllTotals.baseSeconds)}） · 治畢自動歸還徵兵營`
                  : "醫館與守禦陣串聯嚴格守恆；升級醫館可擴充病床並加速治療")}
            </div>
          </div>
          <button
            type="button"
            data-ui-id="infirmary_heal_all"
            className="sgi-dragon-btn is-lg"
            disabled={!canHealAll}
            style={
              {
                "--sgi-btn-bg": `url(${canHealAll ? HUD.btnPrimary : HUD.btnDisabled})`,
              } as CSSProperties
            }
            onClick={canHealAll ? onHealAll : undefined}
          >
            一鍵全治（{waitingTotal.toLocaleString()}）
          </button>
        </footer>
      </div>
    </section>
  )
}
