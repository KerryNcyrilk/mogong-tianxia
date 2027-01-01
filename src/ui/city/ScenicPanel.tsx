import { useState, type CSSProperties } from "react"
import { buildingArt } from "../../art/buildings.ts"
import { STYLE } from "./tokens.ts"
import { GENERAL_CONFIG } from "../../general/config.ts"
import { TRAIN_MIN_MS, trainCountdown, trainLine } from "../../general/drillHints.ts"
import { TRAIN_COST_PER_HOUR, TRAIN_EXP_PER_HOUR, trainCost, troopsTotalOf } from "../../general/camp.ts"
import { expPct } from "../../general/engine.ts"
import type { GeneralConfig, RosterState } from "../../general/types.ts"
import { stats2009 } from "../../config/generals2009.ts"
import { useUiSkinFlags } from "../../config/uiSkinFlags.ts"
import { HUD } from "./hudAssets.ts"
import { Portrait } from "./Portrait.tsx"
import {
  PAVILION_EVENTS,
  POND_POOL,
  TOWER_FLOORS,
  pavilionExpBonus,
  pavilionReady,
  pondFarmBonus,
  towerAura,
  towerFloor,
  type PavilionEvent,
} from "../../config/scenic.ts"
import { LockBar } from "./LockBar.tsx"
import brushStrokeUrl from "./skins/parchment/assets/sanguo-brush-stroke.webp"
import scrollLightUrl from "./skins/parchment/assets/sanguo-ink-scroll-light.webp"

const TRAIN_OPTIONS = [1, 4, 8] as const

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
  lineHeight: 1.2,
  padding: "5px 8px",
  cursor: "pointer",
}

const btnGold: CSSProperties = { ...btn, borderColor: STYLE.gold, color: STYLE.gold }

/** 亭院橫幅右側小鈕（升級／關閉），貼圖比例隨橫幅高度。 */
const btnSm: CSSProperties = { ...btn, minWidth: 62, minHeight: 28, background: STYLE.panelRaise, boxShadow: `inset 0 0 0 1px ${STYLE.gold}` }

export type ScenicKind = "pond" | "pavilion" | "shrine"

/** WP-39B：敵軍編制一律顯示正式繁體中文兵種名，零英文殘留。 */
function unitName(id: string): string {
  return GENERAL_CONFIG.troops.find((row) => row.id === id)?.name ?? ({
    blade: "刀兵",
    halberd: "戟兵",
    bow: "弓兵",
    shield: "盾兵",
    cavalry: "騎兵",
    scholar: "學者",
    beast: "神獸",
  } as Record<string, string>)[id] ?? id
}

const TITLE: Record<ScenicKind, string> = {
  pond: "池塘 · 水韻聚福",
  pavilion: "亭院 · 名士雅集",
  shrine: "寶塔 · 墨家鎮城塔",
}

function clockText(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h > 0 ? `${h} 時 ${m} 分` : `${m} 分 ${s} 秒`
}

/** WP-21＋Item 57 三景共用面板：池塘垂釣／亭院（武將掛機修煉＋名士奇遇）／寶塔爬塔。 */
export function ScenicPanel({
  kind,
  level,
  cap,
  now,
  dev,
  locked,
  lockReason,
  fishLeft,
  lastFish,
  pavilionReadyAtMs,
  pendingEvent,
  lastPavilion,
  towerBest,
  lastTower,
  onFish,
  onRollPavilion,
  onForcePavilion,
  onChoosePavilion,
  onFightTower,
  onUpgrade,
  onResetPond,
  onClose,
  roster,
  config = GENERAL_CONFIG,
  drillLevel = 1,
  wallet = { food: 0, coin: 0 },
  onTrainStart,
  onTrainCollect,
  sanguoSkin,
  scale = 1,
}: {
  kind: ScenicKind
  level: number
  cap: number
  now: number
  dev: boolean
  /** 未達階段門檻：可查看玩法，但不可啟動。 */
  locked: boolean
  /** 鎖定原因（四階段條件文案）。 */
  lockReason?: string
  fishLeft: number
  lastFish: string
  pavilionReadyAtMs: number
  pendingEvent: PavilionEvent | null
  lastPavilion: string
  towerBest: number
  lastTower: string
  onFish: () => void
  onRollPavilion: () => void
  onForcePavilion: () => void
  onChoosePavilion: (optionId: string) => void
  onFightTower: (floor: number) => void
  onUpgrade: () => void
  onResetPond: () => void
  onClose: () => void
  /** Item 57：亭院武將掛機修煉狀態與操作（點兵校場遷入）。 */
  roster?: RosterState
  config?: GeneralConfig
  drillLevel?: number
  wallet?: { food: number; coin: number }
  onTrainStart?: (id: string, hours: number) => void
  onTrainCollect?: (id: string) => void
  /** 預設跟隨全域三國宣紙皮膚（1160px），?skin=classic 或顯式 false 回退經典版。 */
  sanguoSkin?: boolean
  scale?: number
}) {
  const uiSkin = useUiSkinFlags()
  const useSanguoPavilion = kind === "pavilion" && (sanguoSkin ?? uiSkin.parchmentUpgradeUi)
  const s = Math.min(scale, 1)

  const [floor, setFloor] = useState(() => Math.min(TOWER_FLOORS, towerBest + 1))
  // WP-37A：亭院 6 名士頁籤預覽（未到訪時可逐頁睇奇遇，只預覽不可領）。
  const [pavilionTab, setPavilionTab] = useState(0)
  const [trainHours, setTrainHours] = useState<Record<string, number>>({})

  const aura = towerAura(level)
  const ready = pavilionReady(pavilionReadyAtMs, now)
  const shown = pendingEvent ?? PAVILION_EVENTS[Math.min(PAVILION_EVENTS.length - 1, pavilionTab)]!
  const pavilionUnbuilt = kind === "pavilion" && level <= 0
  const actionable = Boolean(pendingEvent) && !locked && !pavilionUnbuilt

  const drillBonus = 1 + Math.min(0.6, Math.max(0, drillLevel - 1) * 0.03)
  const pavilionPct = Math.round((drillBonus * pavilionExpBonus(level) - 1) * 100)
  const generals = roster?.generals ?? []
  const garrisonGeneralId = roster?.northGateDefense?.garrisonGeneralId ?? null
  const pavilionArt = kind === "pavilion" ? buildingArt("pavilion") : null

  if (useSanguoPavilion) {
    return (
      <section
        data-ui-id="scenic_pavilion"
        data-skin="sanguo-ink"
        className="sgm-panel"
        style={{
          width: scale >= 1 ? "min(1160px, 94vw)" : Math.round(940 * s),
          maxWidth: "100%",
          boxSizing: "border-box",
        }}
      >
        <header data-ui-id="pavilion_header" className="sgm-dragon-banner">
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
                <span>亭</span>
              </div>
              <h3 data-ui-id="pavilion_plaque" className="sgm-banner-h1">
                亭院
              </h3>
              <span className="sgm-banner-sub-tag">武將掛機修煉 · 名士雅集奇遇</span>
            </div>
            <div className="sgm-banner-right-tools">
              <span data-ui-id="pavilion_level" className="sgm-banner-level-pill">
                <strong>{pavilionUnbuilt ? "名士雅集 · 未建" : `名士雅集 Lv.${level}`}</strong>
                <span> · 修煉加成 +{pavilionPct}%</span>
              </span>
              <button
                type="button"
                data-ui-id="pavilion_upgrade"
                className="sgm-banner-action-chip"
                style={
                  {
                    "--sgm-chip-bg": `url(${HUD.btnPrimary})`,
                    "--sgm-chip-bg-off": `url(${HUD.btnDisabled})`,
                  } as CSSProperties
                }
                disabled={locked || level >= cap}
                onClick={onUpgrade}
              >
                {locked ? "🔒 未解鎖" : pavilionUnbuilt ? "營建" : level >= cap ? `已達上限 Lv.${cap}` : "⬆ 升級亭院"}
              </button>
              <button
                type="button"
                data-ui-id="pavilion_close"
                aria-label="關閉"
                className="sgm-banner-close-btn"
                onClick={onClose}
              >
                關閉
              </button>
            </div>
          </div>
        </header>

        <div
          data-ui-id="pavilion_panel"
          className="sgm-scroll-surface"
          style={{ backgroundImage: `url(${scrollLightUrl})` }}
        >
          {locked ? <LockBar reason={lockReason} hint="池塘／亭院／寶塔玩法仍可預覽，未解鎖前不會生效。" /> : null}

          <div className="sgm-pavilion-grid">
            {/* 左欄：武將掛機修煉坊 */}
            <div className="sgm-pavilion-left">
              <div className="sgm-drill-hero-head">
                <div className="sgm-bldg-thumb">
                  {pavilionArt ? <img src={pavilionArt} alt="亭院" /> : null}
                </div>
                <div className="sgm-drill-hero-copy">
                  <div className="sgm-sb-title">亭院靜修 · 武將掛機修煉</div>
                  <div className="sgm-sb-sub">
                    每小時 +{TRAIN_EXP_PER_HOUR} 經驗 · 耗 {TRAIN_COST_PER_HOUR.food} 糧／{TRAIN_COST_PER_HOUR.coin} 刀幣 · 經驗按預付工時封頂
                  </div>
                </div>
              </div>

              <div className="sgm-sec-subhead">
                掛機修煉坊（點兵校場＋亭院合計 +{pavilionPct}% · 現存 {Math.floor(wallet.food).toLocaleString()} 糧／
                {Math.floor(wallet.coin).toLocaleString()} 幣）
              </div>

              <div data-ui-id="pavilion_train_box" className="sgm-train-box">
                {generals.length === 0 ? (
                  <div className="sgm-empty-note">
                    暫無麾下武將：完成徵兵入伍或於酒館招賢後，即可派遣閒置武將入亭修煉
                  </div>
                ) : (
                  generals.map((item) => {
                    const since = roster?.training?.[item.id]
                    const hours = trainHours[item.id] ?? 4
                    const estimate = Math.floor(hours * TRAIN_EXP_PER_HOUR * (1 + pavilionPct / 100))
                    const cost = trainCost(hours)
                    const short = wallet.food < cost.food || wallet.coin < cost.coin
                    const countdown = since ? trainCountdown(since, now) : null
                    const progressPct = countdown
                      ? Math.min(100, Math.max(4, Math.round((countdown.elapsedMs / TRAIN_MIN_MS) * 100)))
                      : 0
                    const itemSix = stats2009(item, config)
                    const isMain = item.id === roster?.activeId
                    const isGarrison = item.id === garrisonGeneralId
                    const isWorldMarch = roster?.busyReasons?.[item.id] === "world_march"
                    const ownTroops = roster ? troopsTotalOf(roster, item.id) : 0
                    const roleTag = since
                      ? "修煉中"
                      : isMain
                        ? "主將"
                        : isGarrison
                          ? "北門駐防"
                          : isWorldMarch
                            ? "遠征山河"
                            : ownTroops > 0
                              ? `帶兵 ${ownTroops}`
                              : "閒置可修"

                    return (
                      <div key={item.id} className="sgm-train-row">
                        <div className="sgm-train-gen-head">
                          <Portrait
                            id={item.id}
                            system={item.archetype ?? "brawler"}
                            tier={itemSix.tier.id}
                            size={38}
                          />
                          <div className="sgm-train-gen-copy">
                            <div className="sgm-train-gen-title">
                              <span>
                                {item.name} Lv.{item.level}（{expPct(item, config)}%）
                              </span>
                              <span
                                className={
                                  since ? "sgm-train-role-tag is-training" : "sgm-train-role-tag"
                                }
                              >
                                {roleTag}
                              </span>
                            </div>
                            <span className="sgm-train-gen-sub">
                              {since ? trainLine(since, now) : `預期 +${estimate} 經驗`}
                            </span>
                          </div>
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
                              data-ui-id={`pavilion_collect_${item.id}`}
                              className="sgm-btn-dragon-sm"
                              style={
                                HUD.btnPrimary
                                  ? ({ "--sgm-btn-bg": `url(${HUD.btnPrimary})` } as CSSProperties)
                                  : undefined
                              }
                              onClick={() => onTrainCollect?.(item.id)}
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
                                data-ui-id={`pavilion_hours_${item.id}_${hoursOption}`}
                                className={
                                  hours === hoursOption ? "sgm-quick-chip is-active" : "sgm-quick-chip"
                                }
                                onClick={() =>
                                  setTrainHours((prev) => ({ ...prev, [item.id]: hoursOption }))
                                }
                              >
                                {hoursOption}h
                              </button>
                            ))}
                            <span
                              data-ui-id={`pavilion_cost_${item.id}`}
                              className={short ? "sgm-train-cost is-short" : "sgm-train-cost"}
                            >
                              {cost.food} 糧・{cost.coin} 幣
                            </span>
                            <button
                              type="button"
                              data-ui-id={`pavilion_train_${item.id}`}
                              disabled={locked || pavilionUnbuilt}
                              className={
                                short ? "sgm-ink-mini-btn is-crimson" : "sgm-ink-mini-btn is-active"
                              }
                              onClick={() => onTrainStart?.(item.id, hours)}
                            >
                              派遣修煉
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })
                )}
              </div>
            </div>

            {/* 右欄：主城隨機奇遇狀態＋名士雅集六篇二選一 */}
            <div className="sgm-pavilion-right">
              <div
                data-ui-id="pavilion_hint"
                className={
                  locked ? "sgm-pavilion-status-strip is-locked" : "sgm-pavilion-status-strip"
                }
              >
                <span
                  className={
                    locked || pavilionUnbuilt
                      ? "sgm-pavilion-status-chip is-off"
                      : "sgm-pavilion-status-chip"
                  }
                >
                  {pavilionUnbuilt ? "主城奇遇：未啟" : "主城奇遇：已啟用"}
                </span>
                <span>
                  {locked
                    ? "官府未解鎖，只可預覽"
                    : pavilionUnbuilt
                      ? "尚未營建亭院：建成後主城開始觸發隨機奇遇事件，並開放名士雅集"
                      : ready
                        ? "門外有名士候見"
                        : `距下次名士來訪：${clockText(pavilionReadyAtMs - now)}`}
                </span>
              </div>

              <section data-ui-id="pavilion_event" className="sgm-pavilion-event-card">
                <p data-ui-id="pavilion_event_title" className="sgm-pavilion-event-title">
                  {shown.title}
                </p>
                <p data-ui-id="pavilion_event_desc" className="sgm-pavilion-event-desc">
                  {shown.desc}
                </p>
                <div className="sgm-pavilion-choices">
                  {shown.options.map((option) => (
                    <button
                      type="button"
                      key={option.id}
                      data-ui-id={`pavilion_option_${option.id}`}
                      disabled={!actionable}
                      onClick={() => onChoosePavilion(option.id)}
                      title={
                        actionable
                          ? option.note
                          : locked
                            ? "官府未解鎖，只可預覽"
                            : "名士未到，先迎其入席"
                      }
                      className="sgm-pavilion-choice"
                    >
                      <span className="sgm-pavilion-choice-title">{option.label}</span>
                      <span className="sgm-pavilion-choice-note">{option.note}</span>
                    </button>
                  ))}
                </div>
              </section>

              <div data-ui-id="pavilion_tabs" className="sgm-pavilion-tabs">
                {PAVILION_EVENTS.map((event, index) => {
                  const active = !pendingEvent && index === pavilionTab
                  return (
                    <button
                      type="button"
                      key={event.id}
                      data-ui-id={`pavilion_tab_${event.id}`}
                      data-active={active ? "1" : "0"}
                      onClick={() => setPavilionTab(index)}
                      className={active ? "sgm-pavilion-tab is-active" : "sgm-pavilion-tab"}
                    >
                      {event.title}
                    </button>
                  )
                })}
              </div>

              <div className="sgm-pavilion-toolbar">
                {pendingEvent ? null : (
                  <button
                    type="button"
                    data-ui-id="pavilion_roll"
                    className="sgm-btn-dragon-sm"
                    style={
                      HUD.btnPrimary
                        ? ({ "--sgm-btn-bg": `url(${HUD.btnPrimary})` } as CSSProperties)
                        : undefined
                    }
                    disabled={locked || pavilionUnbuilt || !ready}
                    onClick={onRollPavilion}
                  >
                    迎名士入席
                  </button>
                )}
                {dev ? (
                  <button
                    type="button"
                    data-ui-id="pavilion_force"
                    className="sgm-ink-mini-btn"
                    onClick={onForcePavilion}
                  >
                    觸發奇遇（測試）
                  </button>
                ) : null}
                {lastPavilion ? (
                  <span data-ui-id="pavilion_result" className="sgm-pavilion-result">
                    {lastPavilion}
                  </span>
                ) : null}
                <span data-ui-id="pavilion_bonus" className="sgm-pavilion-bonus">
                  被動：亭院修煉經驗 ×{pavilionExpBonus(level).toFixed(2)}（每級 +4%）
                </span>
              </div>

              <p data-ui-id="pavilion_foot" className="sgm-pavilion-foot">
                建成亭院後主城開始觸發隨機奇遇事件；名士每隔六小時來訪，每次二選一。
              </p>
            </div>
          </div>
        </div>
      </section>
    )
  }

  return (
    <div
      data-ui-id={`scenic_${kind}`}
      style={{ width: kind === "pavilion" ? 880 : 720, maxWidth: "100%", maxHeight: "100%", overflow: "auto", boxSizing: "border-box", ...box, fontFamily: STYLE.fontTitle, color: STYLE.text, fontSize: 12 }}
    >
      {kind === "pavilion" ? null : (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
          <p style={{ margin: 0, fontSize: 16, color: STYLE.gold }}>
            {TITLE[kind]}　Lv.{level}
            {locked ? <span style={{ color: STYLE.textMuted, fontSize: 12 }}>（未解鎖，只可預覽）</span> : null}
          </p>
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" style={btn} onClick={onUpgrade} disabled={level >= cap || locked}>
              {locked ? "🔒 未解鎖" : level >= cap ? `已達上限 Lv.${cap}` : "升級"}
            </button>
            <button type="button" data-ui-id={`${kind}_close`} aria-label="關閉" onClick={onClose} style={btn}>關閉</button>
          </div>
        </div>
      )}

      {locked ? <LockBar reason={lockReason} hint="池塘／亭院／寶塔玩法仍可預覽，未解鎖前不會生效。" /> : null}

      {kind === "pond" ? (
        <>
          <p data-ui-id="pond_bonus" style={{ margin: "0 0 6px", color: STYLE.textMuted }}>
            被動：農田糧產 +{(pondFarmBonus(level) * 100).toFixed(1)}%（每級 +2.5%）
          </p>
          <button
            type="button"
            data-ui-id="pond_fish"
            style={btnGold}
            disabled={locked || fishLeft <= 0}
            onClick={onFish}
          >
            {fishLeft > 0 ? "垂釣一次（今日 1 次）" : "今日已垂釣"}
          </button>
          {dev ? (
            <button type="button" data-ui-id="pond_reset" style={{ ...btn, marginLeft: 6 }} onClick={onResetPond}>
              重置垂釣（測試）
            </button>
          ) : null}
          {lastFish ? <p data-ui-id="pond_result" style={{ margin: "6px 0", color: STYLE.gold }}>{lastFish}</p> : null}
          <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 6 }}>
            <thead>
              <tr>
                <th style={th}>檔位</th><th style={th}>權重</th><th style={th}>內容（按池塘等級）</th>
              </tr>
            </thead>
            <tbody>
              {POND_POOL.map((item) => (
                <tr key={item.id}>
                  <td style={td}>{item.label}</td>
                  <td style={td}>{item.weight}%</td>
                  <td style={td}>
                    {[
                      item.jade ? `玉 +${item.jade(level)}` : "",
                      item.coin ? `刀幣 +${item.coin(level)}` : "",
                      item.wood ? `木 +${item.wood(level)}` : "",
                      item.food ? `糧 +${item.food(level)}` : "",
                      item.buildBoostSeconds ? `營造 −${item.buildBoostSeconds} 秒` : "",
                      item.spiritFull ? "全員精神力回滿" : "",
                      item.prestige ? `聲望 +${item.prestige}` : "",
                    ].filter(Boolean).join("、")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}

      {kind === "pavilion" ? (
        <div data-ui-id="pavilion_panel" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              minHeight: 46,
              backgroundImage: `url(${HUD.modalHeader})`,
              backgroundSize: "100% 100%",
              backgroundRepeat: "no-repeat",
              padding: "2px 12px",
            }}
          >
            <span
              data-ui-id="pavilion_plaque"
              style={{
                background: "rgb(18,13,9)",
                color: STYLE.gold,
                border: "1px solid rgb(122,98,52)",
                boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
                padding: "3px 14px",
                fontSize: 16,
                letterSpacing: "0.22em",
              }}
            >
              亭院
            </span>
            <span data-ui-id="pavilion_level" style={{ color: STYLE.border, fontSize: 13, letterSpacing: "0.08em" }}>
              {pavilionUnbuilt ? "名士雅集 · 未建" : `名士雅集 Lv.${level}`}
            </span>
            <div style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
              <button type="button" data-ui-id="pavilion_upgrade" style={btnSm} onClick={onUpgrade} disabled={locked || level >= cap}>
                {locked ? "🔒 未解鎖" : pavilionUnbuilt ? "營建" : level >= cap ? `已達上限 Lv.${cap}` : "升級"}
              </button>
              <button type="button" data-ui-id="pavilion_close" aria-label="關閉" style={btnSm} onClick={onClose}>關閉</button>
            </div>
          </div>

          <div
            data-ui-id="pavilion_hint"
            style={{
              textAlign: "center",
              fontSize: 12,
              lineHeight: 1.7,
              color: locked ? STYLE.cinnabar : STYLE.textMuted,
              background: "rgb(241,229,202)",
              border: `1px solid ${STYLE.border}`,
              boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
              padding: "3px 8px",
            }}
          >
            {locked
              ? "官府未解鎖，只可預覽"
              : pavilionUnbuilt
                ? "尚未營建亭院：建成後主城開始觸發隨機奇遇事件，並開放名士雅集"
                : ready
                  ? "門外有名士候見"
                  : `距下次名士來訪：${clockText(pavilionReadyAtMs - now)}`}
          </div>

          <section
            data-ui-id="pavilion_event"
            style={{
              background: "linear-gradient(180deg, rgb(246,238,219) 0%, rgb(235,222,196) 100%)",
              border: "2px solid rgb(122,98,52)",
              boxShadow: "inset 0 0 0 3px rgb(217,199,157)",
              padding: "10px 16px 12px",
              color: STYLE.panel,
            }}
          >
            <p
              data-ui-id="pavilion_event_title"
              style={{ margin: 0, textAlign: "center", fontSize: 18, letterSpacing: "0.2em", color: "rgb(51,37,26)" }}
            >
              {shown.title}
            </p>
            <p
              data-ui-id="pavilion_event_desc"
              style={{ margin: "6px 0 10px", textAlign: "center", fontSize: 12, lineHeight: 1.9, color: "rgb(90,74,52)" }}
            >
              {shown.desc}
            </p>
            <div style={{ display: "flex", gap: 12 }}>
              {shown.options.map((option) => (
                <button
                  type="button"
                  key={option.id}
                  data-ui-id={`pavilion_option_${option.id}`}
                  disabled={!actionable}
                  onClick={() => onChoosePavilion(option.id)}
                  title={actionable ? option.note : locked ? "官府未解鎖，只可預覽" : "名士未到，先迎其入席"}
                  style={{
                    flex: 1,
                    minHeight: 54,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 2,
                    background: actionable ? STYLE.border : "rgb(138,128,114)",
                    backgroundImage: `url(${actionable ? HUD.btnPrimary : HUD.btnDisabled})`,
                    backgroundSize: "100% 100%",
                    backgroundRepeat: "no-repeat",
                    border: 0,
                    color: actionable ? STYLE.gold : "rgb(227,216,192)",
                    fontFamily: STYLE.fontTitle,
                    cursor: actionable ? "pointer" : "not-allowed",
                  }}
                >
                  <span style={{ fontSize: 14, letterSpacing: "0.14em" }}>{option.label}</span>
                  <span style={{ fontSize: 11, letterSpacing: "0.04em" }}>{option.note}</span>
                </button>
              ))}
            </div>
          </section>

          <div data-ui-id="pavilion_tabs" style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 4 }}>
            {PAVILION_EVENTS.map((event, index) => {
              const active = !pendingEvent && index === pavilionTab
              return (
                <button
                  type="button"
                  key={event.id}
                  data-ui-id={`pavilion_tab_${event.id}`}
                  data-active={active ? "1" : "0"}
                  onClick={() => setPavilionTab(index)}
                  style={{
                    minHeight: 30,
                    background: active ? STYLE.gold : "rgb(36,26,18)",
                    color: active ? STYLE.border : STYLE.text,
                    border: `1px solid ${active ? STYLE.gold : STYLE.border}`,
                    boxShadow: `inset 0 0 0 1px ${active ? "rgb(138,111,58)" : STYLE.border}`,
                    fontFamily: STYLE.fontTitle,
                    fontSize: 12,
                    cursor: "pointer",
                  }}
                >
                  {event.title}
                </button>
              )
            })}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            {pendingEvent ? null : (
              <button type="button" data-ui-id="pavilion_roll" style={btnGold} disabled={locked || pavilionUnbuilt || !ready} onClick={onRollPavilion}>
                迎名士入席
              </button>
            )}
            {dev ? (
              <button type="button" data-ui-id="pavilion_force" style={btn} onClick={onForcePavilion}>
                觸發奇遇（測試）
              </button>
            ) : null}
            {lastPavilion ? (
              <span data-ui-id="pavilion_result" style={{ color: STYLE.gold }}>{lastPavilion}</span>
            ) : null}
            <span data-ui-id="pavilion_bonus" style={{ marginLeft: "auto", color: STYLE.textMuted, fontSize: 11 }}>
              被動：亭院修煉經驗 ×{pavilionExpBonus(level).toFixed(2)}（每級 +4%）
            </span>
          </div>

          {/* Item 57：武將掛機修煉（經典皮膚回退版） */}
          <div data-ui-id="pavilion_train_box" style={box}>
            <p style={{ margin: "0 0 6px", color: STYLE.textMuted }}>
              掛機修煉（每小時 +{TRAIN_EXP_PER_HOUR} 經驗；每小時耗 {TRAIN_COST_PER_HOUR.food} 糧、{TRAIN_COST_PER_HOUR.coin} 刀幣；點兵校場＋亭院合計 +{pavilionPct}%，經驗按預付工時封頂）
            </p>
            {generals.length === 0 ? (
              <p style={{ margin: 0, color: STYLE.textMuted }}>
                暫無麾下武將：招募武將後可派遣閒置將領入亭修煉
              </p>
            ) : (
              generals.map((item) => {
                const since = roster?.training?.[item.id]
                const hours = trainHours[item.id] ?? 4
                const estimate = Math.floor(hours * TRAIN_EXP_PER_HOUR * (1 + pavilionPct / 100))
                const cost = trainCost(hours)
                const short = wallet.food < cost.food || wallet.coin < cost.coin
                return (
                  <div key={item.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 4, flexWrap: "wrap" }}>
                    <span>
                      {item.name}　Lv.{item.level}（{expPct(item, config)}%）
                      {since ? `　${trainLine(since, now)}` : `　約 +${estimate} 經驗`}
                    </span>
                    {since ? (
                      <button type="button" data-ui-id={`pavilion_collect_${item.id}`} onClick={() => onTrainCollect?.(item.id)} style={btn}>即時領取</button>
                    ) : (
                      <span style={{ display: "flex", gap: 4, alignItems: "center", flexWrap: "wrap" }}>
                        {TRAIN_OPTIONS.map((hoursOption) => (
                          <button
                            key={hoursOption}
                            type="button"
                            data-ui-id={`pavilion_hours_${item.id}_${hoursOption}`}
                            onClick={() => setTrainHours((prev) => ({ ...prev, [item.id]: hoursOption }))}
                            style={{ ...btn, background: hours === hoursOption ? STYLE.gold : STYLE.panelRaise, color: hours === hoursOption ? STYLE.border : STYLE.text, padding: "4px 6px" }}
                          >
                            {hoursOption}h
                          </button>
                        ))}
                        <span data-ui-id={`pavilion_cost_${item.id}`} style={{ fontSize: 10, color: short ? STYLE.cinnabar : STYLE.textMuted, minWidth: 88, textAlign: "right" }}>
                          {cost.food} 糧・{cost.coin} 幣
                        </span>
                        <button
                          type="button"
                          data-ui-id={`pavilion_train_${item.id}`}
                          disabled={locked || pavilionUnbuilt}
                          onClick={() => onTrainStart?.(item.id, hours)}
                          style={{ ...btn, color: short ? STYLE.cinnabar : STYLE.text }}
                        >
                          派遣修煉
                        </button>
                      </span>
                    )}
                  </div>
                )
              })
            )}
          </div>

          <p data-ui-id="pavilion_foot" style={{ margin: 0, color: STYLE.textMuted, fontSize: 11, letterSpacing: "0.08em" }}>
            建成亭院後主城開始觸發隨機奇遇事件；名士每隔六小時來訪，每次二選一。
          </p>
        </div>
      ) : null}

      {kind === "shrine" ? (
        <div data-ui-id="tower_panel" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div
            data-ui-id="tower_header"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              minHeight: 44,
              backgroundImage: `url(${HUD.modalHeader})`,
              backgroundSize: "100% 100%",
              backgroundRepeat: "no-repeat",
              padding: "2px 12px",
            }}
          >
            <span
              data-ui-id="tower_plaque"
              style={{
                background: "rgb(18,13,9)",
                color: STYLE.gold,
                border: "1px solid rgb(122,98,52)",
                boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
                padding: "3px 14px",
                fontSize: 16,
                letterSpacing: "0.22em",
              }}
            >
              寶塔
            </span>
            <span data-ui-id="tower_level" style={{ color: STYLE.border, fontSize: 13, letterSpacing: "0.08em" }}>
              墨家鎮城塔 Lv.{level}
            </span>
            <span data-ui-id="tower_best" style={{ marginLeft: "auto", color: STYLE.border, fontSize: 12 }}>
              已通 {towerBest}／{TOWER_FLOORS} 層
            </span>
          </div>

          <p data-ui-id="tower_aura" style={{ margin: 0, color: STYLE.textMuted, fontSize: 11 }}>
            全軍光環：暴擊 +{(aura.crit * 100).toFixed(1)}%　防禦 +{(aura.defBonus * 100).toFixed(1)}%（每級 +0.8%／+1.5%）
          </p>

          <div className="sg-tower-grid" style={{ display: "grid", gridTemplateColumns: "228px minmax(0, 1fr)", gap: 10, alignItems: "start" }}>
            <div
              data-ui-id="tower_floors"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 6,
                background: STYLE.panelRaise,
                boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
                padding: 6,
              }}
            >
              {Array.from({ length: 5 }, (_, seg) => {
                const from = seg * 3 + 1
                const to = Math.min(TOWER_FLOORS, from + 2)
                return (
                  <div key={seg} data-ui-id={`tower_seg_${seg + 1}`} style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                    <span style={{ fontSize: 10, color: STYLE.textMuted, letterSpacing: 2 }}>
                      第 {from}–{to} 段
                    </span>
                    <div style={{ display: "grid", gridTemplateColumns: `repeat(${to - from + 1}, minmax(0, 1fr))`, gap: 3 }}>
                      {Array.from({ length: to - from + 1 }, (_, offset) => {
                        const n = from + offset
                        const cleared = n <= towerBest
                        const open = n === towerBest + 1
                        const picked = n === floor
                        return (
                          <button
                            key={n}
                            type="button"
                            data-ui-id={`tower_floor_${n}`}
                            data-state={cleared ? "cleared" : open ? "open" : "locked"}
                            onClick={() => setFloor(n)}
                            title={`第 ${n} 層`}
                            style={{
                              height: 26,
                              border: 0,
                              padding: 0,
                              cursor: "pointer",
                              fontFamily: STYLE.fontValue,
                              fontSize: 11,
                              fontVariantNumeric: "tabular-nums",
                              color: picked ? STYLE.border : cleared ? STYLE.complete : open ? STYLE.gold : STYLE.textMuted,
                              background: picked ? STYLE.gold : cleared ? STYLE.panel : STYLE.panelRaise,
                              boxShadow: picked
                                ? `inset 0 0 0 1px ${STYLE.gold}, inset 0 0 0 2px ${STYLE.complete}`
                                : `inset 0 0 0 1px ${open ? STYLE.gold : STYLE.border}`,
                            }}
                          >
                            {n}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>

            {(() => {
              const row = towerFloor(floor)
              const cleared = floor <= towerBest
              const open = floor === towerBest + 1
              return (
                <div
                  data-ui-id="tower_detail"
                  style={{ background: STYLE.panelRaise, boxShadow: `inset 0 0 0 1px ${STYLE.gold}`, padding: 10, display: "flex", flexDirection: "column", gap: 7, minWidth: 0 }}
                >
                  <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                    <span data-ui-id="tower_detail_name" style={{ color: STYLE.gold, fontSize: 15, letterSpacing: "0.1em" }}>{row.name}</span>
                    <span style={{ color: STYLE.textMuted, fontSize: 11 }}>第 {row.floor} 層</span>
                    <span
                      data-ui-id="tower_detail_state"
                      style={{ marginLeft: "auto", fontSize: 11, color: cleared ? STYLE.complete : open ? STYLE.gold : STYLE.textMuted }}
                    >
                      {cleared ? "已通關" : open ? "可挑戰" : "未解鎖"}
                    </span>
                  </div>
                  <div data-ui-id="tower_detail_enemy" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {row.enemy.map((draft, index) => (
                      <span
                        key={`${draft.type}_${index}`}
                        style={{ display: "flex", alignItems: "center", gap: 4, padding: "2px 6px", background: STYLE.panel, boxShadow: `inset 0 0 0 1px ${STYLE.border}` }}
                      >
                        <span style={{ color: STYLE.text, fontSize: 12 }}>{unitName(draft.type)}</span>
                        <span style={{ color: STYLE.cinnabar, fontSize: 11, fontVariantNumeric: "tabular-nums" }}>×{draft.count}</span>
                      </span>
                    ))}
                  </div>
                  <div style={{ display: "flex", gap: 14, fontSize: 11, color: STYLE.text }}>
                    <span>首通聲望 <b style={{ color: STYLE.gold, fontFamily: STYLE.fontValue }}>+{row.prestige}</b></span>
                    <span>玉石 <b style={{ color: STYLE.complete, fontFamily: STYLE.fontValue }}>{row.jade}</b></span>
                    <span>生鐵 <b style={{ color: STYLE.complete, fontFamily: STYLE.fontValue }}>{row.iron}</b></span>
                  </div>
                  <p style={{ margin: 0, fontSize: 11, color: STYLE.textMuted }}>
                    試煉用幻影兵制，敗陣不損真實兵馬；通關才發獎，重複通關只給少量鐵玉（無聲望）。
                  </p>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    {open ? (
                      <button
                        type="button"
                        data-ui-id="tower_fight"
                        style={btnGold}
                        disabled={locked}
                        onClick={() => onFightTower(floor)}
                      >
                        挑戰本層
                      </button>
                    ) : null}
                    {cleared ? (
                      <button
                        type="button"
                        data-ui-id="tower_sweep"
                        style={btnGold}
                        disabled={locked}
                        onClick={() => onFightTower(floor)}
                      >
                        一鍵掃蕩（重複通關）
                      </button>
                    ) : null}
                    {!cleared && !open ? (
                      <span style={{ fontSize: 11, color: STYLE.textMuted }}>先通第 {floor - 1} 層方可挑戰</span>
                    ) : null}
                    {dev ? (
                      <select value={floor} onChange={(event) => setFloor(Number(event.target.value))} style={{ ...btn, fontSize: 11 }}>
                        {Array.from({ length: TOWER_FLOORS }, (_, index) => index + 1).map((value) => (
                          <option key={value} value={value}>第 {value} 層</option>
                        ))}
                      </select>
                    ) : null}
                  </div>
                  {lastTower ? <p data-ui-id="tower_result" style={{ margin: 0, color: STYLE.gold, fontSize: 11 }}>{lastTower}</p> : null}
                </div>
              )
            })()}
          </div>
        </div>
      ) : null}
    </div>
  )
}

const th: CSSProperties = { textAlign: "left", borderBottom: `1px solid ${STYLE.gold}`, padding: "3px 4px", color: STYLE.gold, fontWeight: 400 }
const td: CSSProperties = { borderBottom: `1px solid ${STYLE.border}`, padding: "3px 4px" }
