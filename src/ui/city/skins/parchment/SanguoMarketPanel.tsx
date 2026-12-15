import { useState, type CSSProperties } from "react"
import { buildingArt } from "../../../../art/buildings.ts"
import { capFor, facilityLevel } from "../../../../config/facilities.ts"
import {
  MARKET_FULL,
  MARKET_KEYS,
  MARKET_LABEL,
  MARKET_MIN_AMOUNT,
  clampAmount,
  discountFactor,
  effectiveRate,
  pairRate,
  marketBriefOf,
  marketRumor,
  marketTick,
  nextQuoteAt,
  rateText,
  rotateQuotes,
  tradePrestige,
  tradeReceive,
  type MarketKey,
  type MarketQuote,
} from "../../../../config/market.ts"
import { currentStageOf, type ProgressionInput } from "../../../../config/progression.ts"
import { getSeasonModifiers, type Season } from "../../../../config/seasons.ts"
import { HUD } from "../../hudAssets.ts"
import brushStrokeUrl from "./assets/sanguo-brush-stroke.webp"
import scrollLightUrl from "./assets/sanguo-ink-scroll-light.webp"

const QUICK = [100, 500, 1000, 5000] as const

const STAGE_ORDINALS = ["壹", "貳", "參", "肆"] as const

const RES_ICON: Readonly<Record<MarketKey, string>> = {
  food: HUD.res.res_food,
  wood: HUD.res.res_wood,
  iron: HUD.res.res_iron,
  stone: HUD.res.res_stone,
  coin: HUD.res.res_coin,
}

function fmt(value: number): string {
  return Math.max(0, Math.floor(value)).toLocaleString("en-US")
}

/** 改價倒數：MM:SS。 */
function clockText(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
}

function quoteDetailText(hit: MarketQuote | undefined, tone: "sell" | "buy" | "hold", hasBuff: boolean): string {
  if (hit) {
    if (tone === "sell") return `${hit.title}・宜售`
    if (tone === "buy") return `${hit.title}・宜囤`
    return hit.title
  }
  if (hasBuff && tone === "buy") return "天時折減・宜囤"
  if (tone === "buy") return "折後價廉・宜囤"
  if (tone === "sell") return "市價走高・宜售"
  return "按需兌換"
}

/**
 * 市集面板「三國寫實水墨宣紙卷」（白日淡墨版）：
 * 與官府升級同源視覺語彙，全數直連 `src/config/market.ts` 與 `src/config/facilities.ts` 真實計算；
 * 關閉 `uiSkin.parchmentUpgradeUi` 時自動回退原版 `MarketPanel`。
 */
export function SanguoMarketPanel({
  levels,
  resources,
  now,
  nonce,
  dev,
  locked,
  lockReason,
  season,
  eventMarketRateMult = 1,
  scale = 1,
  progression,
  onTrade,
  onUpgrade,
  onRefreshQuotes,
  onClose,
}: {
  levels: Record<string, number>
  resources: Record<string, number>
  now: number
  nonce: number
  dev: boolean
  locked: boolean
  lockReason?: string
  season?: Season | null
  eventMarketRateMult?: number
  scale?: number
  progression?: ProgressionInput
  onTrade: (from: MarketKey, to: MarketKey, amount: number) => void
  onUpgrade: () => void
  onRefreshQuotes: () => void
  onClose?: () => void
}) {
  const s = Math.min(scale, 1)
  const level = facilityLevel(levels, "market")
  const cap = capFor("market", facilityLevel(levels, "gov"))
  const quotes: MarketQuote[] = rotateQuotes(marketTick(now), nonce)
  const [from, setFrom] = useState<MarketKey>("coin")
  const [to, setTo] = useState<MarketKey>("food")
  const [amount, setAmount] = useState(500)

  const factor = discountFactor(level)
  const discountPct = (100 - factor * 100).toFixed(1)
  // WP-83：成對匯率（來源 × 目標行情），來源「價高」時賣出才有實際特惠。
  const rate = pairRate(from, to, quotes, level, season, eventMarketRateMult)
  const baseRateNoBuff = pairRate(from, to, quotes, level, null, 1)
  const holding = Math.max(0, Math.floor(resources[from] ?? 0))
  const safeAmount = Math.min(Math.max(0, Math.floor(amount)), holding)
  const receive = tradeReceive(safeAmount, rate)
  const baseReceive = tradeReceive(safeAmount, baseRateNoBuff)
  const extraReceive = Math.max(0, receive - baseReceive)
  const prestigeGain = tradePrestige(safeAmount)
  const second = Math.max(0, Math.ceil((nextQuoteAt(now) - now) / 1000))
  const focus = quotes[0]
  const focusRate = focus ? effectiveRate(focus.resource, quotes, level, season, eventMarketRateMult) : rate
  // WP-83：成對匯率下，來源貴（行情高）＝賣出有特惠；來源賤＝兌換折價。
  const fromRate = effectiveRate(from, quotes, level, season, eventMarketRateMult)
  const toRate = effectiveRate(to, quotes, level, season, eventMarketRateMult)
  const pairNote =
    from === to ? null : fromRate > toRate + 0.001 ? "來源價高 · 兌換有特惠" : fromRate < toRate - 0.001 ? "來源價廉 · 兌換折價" : null
  const toBrief = marketBriefOf(toRate)

  const isAutumn = season === "autumn"
  const seasonMult = isAutumn ? getSeasonModifiers("autumn").marketRateMult : 1
  const autumnPct = isAutumn ? Math.round((seasonMult > 1 ? seasonMult - 1 : 0.2) * 100) : 0
  const eventMult = Number.isFinite(eventMarketRateMult) && eventMarketRateMult > 0 ? eventMarketRateMult : 1
  const hasEventBonus = eventMult > 1
  const eventPct = hasEventBonus ? Math.round((eventMult - 1) * 100) : 0
  const hasAnyBuff = isAutumn || hasEventBonus

  const stage = progression ? currentStageOf(progression) : 1
  const art = buildingArt("market")
  const canTrade = !locked && from !== to && safeAmount >= MARKET_MIN_AMOUNT && receive > 0
  const upgradeDisabled = locked || level >= cap

  function flip() {
    setFrom(to)
    setTo(from)
  }

  function setCustom(raw: string) {
    setAmount(clampAmount(raw, holding))
  }

  const upgradeLabel = locked ? "官府 Lv.2 解鎖" : level >= cap ? `已達上限 Lv.${cap}` : "升級市集"

  const confirmLabel = locked
    ? "未解鎖"
    : from === to
      ? "同資源不可互兌"
      : holding < MARKET_MIN_AMOUNT
        ? `${MARKET_FULL[from]}不足`
        : safeAmount < MARKET_MIN_AMOUNT
          ? `最少兌換 ${MARKET_MIN_AMOUNT}`
          : receive <= 0
            ? "不可成交"
            : "確認兌換"

  const footNote = locked
    ? "玉石與人口不在市面流通，只供糧／木／鐵／石／刀幣互兌。"
    : from === to
      ? "同一資源不可互兌，請更換付出或換取目標。"
      : holding < MARKET_MIN_AMOUNT
        ? `${MARKET_FULL[from]}持倉不足最低門檻（${MARKET_MIN_AMOUNT} 單位）。`
        : safeAmount < MARKET_MIN_AMOUNT
          ? `單筆最少兌換 ${MARKET_MIN_AMOUNT} 單位，實得按向下取整。`
          : extraReceive > 0
            ? `已套用優惠匯率，較平日多換得 ${fmt(extraReceive)} ${MARKET_FULL[to]}。`
            : "每成交 1,000 單位額外增 +1 聲望（單筆封頂 +6 聲望）。"

  const isAllActive = holding > 0 && safeAmount === holding && !QUICK.some((v) => v === holding)

  return (
    <section
      data-ui-id="market_panel"
      data-skin="sanguo-ink"
      className="sg-mkt-panel"
      style={{
        width: Math.round(940 * s),
        maxWidth: "100%",
        maxHeight: "100%",
        boxSizing: "border-box",
      }}
    >
      {/* 頂部：三國銅龍古戰場長卷橫額（卡內右上內建「關閉」專鈕） */}
      <header className="sg-mkt-banner">
        <div
          className="sg-mkt-banner-center-bg"
          style={HUD.stageBanner ? { backgroundImage: `url(${HUD.stageBanner})` } : undefined}
          aria-hidden="true"
        />
        <div
          className="sg-mkt-banner-cap-left"
          style={HUD.stageBanner ? { backgroundImage: `url(${HUD.stageBanner})` } : undefined}
          aria-hidden="true"
        />
        <div
          className="sg-mkt-banner-cap-right"
          style={HUD.stageBanner ? { backgroundImage: `url(${HUD.stageBanner})` } : undefined}
          aria-hidden="true"
        />
        <div className="sg-mkt-banner-content">
          <div className="sg-mkt-banner-title-wrap">
            <div className="sg-mkt-banner-seal" aria-hidden="true">
              <span>墨</span>
              <span>市</span>
            </div>
            <h3 className="sg-mkt-banner-h1">墨城市集</h3>
          </div>
          <div className="sg-mkt-banner-meta">
            <span className="sg-mkt-level-pill">
              <strong>Lv.{level}</strong>
              <span> · 折耗 -{discountPct}% · </span>
              <span data-ui-id="market_next_tick">改價 {clockText(second)}</span>
            </span>
            <button
              type="button"
              data-ui-id="market_upgrade"
              className={upgradeDisabled ? "sg-mkt-upg-btn is-disabled" : "sg-mkt-upg-btn is-ready"}
              style={
                upgradeDisabled
                  ? (HUD.btnDisabled ? ({ "--sg-mkt-btn-bg": `url(${HUD.btnDisabled})` } as CSSProperties) : undefined)
                  : (HUD.btnPrimary ? ({ "--sg-mkt-btn-bg": `url(${HUD.btnPrimary})` } as CSSProperties) : undefined)
              }
              disabled={upgradeDisabled}
              onClick={upgradeDisabled ? undefined : onUpgrade}
            >
              {upgradeLabel}
            </button>
            {onClose ? (
              <button
                type="button"
                data-ui-id="market_modal_close"
                aria-label="關閉墨城市集"
                className="sg-mkt-close-btn"
                onClick={onClose}
              >
                關閉
              </button>
            ) : null}
          </div>
        </div>
      </header>

      {/* 水墨宣紙長卷主體 */}
      <div
        className="sg-mkt-scroll-wrap"
        style={{ backgroundImage: `url(${scrollLightUrl})` }}
      >
        <div className="sg-mkt-scroll-body">
          {/* 左欄：水墨牙行・行情快報 */}
          <aside data-ui-id="market_brief" className="sg-mkt-ink-left">
            <div className="sg-mkt-vertical-poem" aria-hidden="true">
              <span className="sg-mkt-poem-text">貨殖通衢 平準萬物</span>
              <span className="sg-mkt-poem-chop">市</span>
            </div>

            <div className="sg-mkt-left-top-pills">
              {isAutumn ? (
                <span className="sg-mkt-season-pill">秋季天時 · 優惠 +{autumnPct}%</span>
              ) : null}
              {hasEventBonus ? (
                <span className="sg-mkt-season-pill">商路奇遇 · 優惠 +{eventPct}%</span>
              ) : null}
              <span className="sg-mkt-stage-seal-pill">
                {locked
                  ? "行市未啟 · 先覽"
                  : isAutumn
                    ? "秋收商路 · 興旺"
                    : progression
                      ? `牙行百業 · 第${STAGE_ORDINALS[stage - 1] ?? "壹"}階`
                      : "牙行百業 · 平準"}
              </span>
            </div>

            <div className="sg-mkt-stage">
              {art ? <img className="sg-mkt-hero-img" src={art} alt="市集" /> : null}
            </div>

            {focus ? (
              <div data-ui-id="market_rumor" className="sg-mkt-rumor-box">
                <strong>{isAutumn ? "【秋市快報】" : "【市井傳聞】"}</strong>
                <span>{marketRumor(focus, focusRate)}</span>
              </div>
            ) : null}

            <img className="sg-mkt-brush-divider" src={brushStrokeUrl} alt="" aria-hidden="true" />

            <div className="sg-mkt-sub-kicker">
              <span>五宗大市行情</span>
              <small>粗體為本輪異動 · 每 15 分輪換</small>
            </div>

            <div data-ui-id="market_table" className="sg-mkt-quote-table">
              {MARKET_KEYS.map((key) => {
                const current = effectiveRate(key, quotes, level, season, eventMarketRateMult)
                const brief = marketBriefOf(current)
                const hit = quotes.find((quote) => quote.resource === key)
                const hot = Boolean(hit)
                const icon = RES_ICON[key]
                return (
                  <div
                    key={key}
                    data-ui-id={`market_row_${key}`}
                    className={hot ? "sg-mkt-quote-row is-hot" : "sg-mkt-quote-row"}
                  >
                    <span className="sg-mkt-q-res">
                      {icon ? <img src={icon} alt={MARKET_FULL[key]} /> : null}
                      <span>{MARKET_FULL[key]}</span>
                    </span>
                    <span className="sg-mkt-q-note">
                      <span className={`sg-mkt-stamp is-${brief.tone}`}>{brief.label}</span>
                      <span className="sg-mkt-q-desc">{quoteDetailText(hit, brief.tone, hasAnyBuff)}</span>
                    </span>
                    <span className={`sg-mkt-q-rate is-${brief.tone}`}>{rateText(current)}</span>
                  </div>
                )
              })}
            </div>

            <p className="sg-mkt-left-foot-note">
              比率＝付出多少來源換入 1 單位（Lv.15 封頂減耗 65%）。
            </p>

            {dev ? (
              <button
                type="button"
                data-ui-id="market_refresh"
                className="sg-mkt-refresh-btn"
                onClick={onRefreshQuotes}
              >
                立即刷新行情（測試）
              </button>
            ) : null}
          </aside>

          {/* 右欄：平準兌換帳房 */}
          <div data-ui-id="market_trade" className="sg-mkt-ink-right">
            <div className="sg-mkt-ledger-kicker">
              <span>平準兌換帳房</span>
              <small>最低 {MARKET_MIN_AMOUNT} 單位 · 向下取整</small>
            </div>

            {locked ? (
              <div className="sg-mkt-lock-bar" title={`🔒 ${lockReason ?? "需官府 Lv.2 解鎖市集"}`}>
                {HUD.status.lock ? <img src={HUD.status.lock} alt="未解鎖" width={24} height={24} /> : null}
                <div>
                  <strong>{HUD.status.lock ? "" : "🔒 "}{lockReason || "需官府 Lv.2 解鎖市集交易（階段條件達成後開放）"}</strong>
                  <span>未解鎖前僅供預覽各宗資源行情；暫不扣費亦不可成交。</span>
                </div>
              </div>
            ) : null}

            {/* 付出 ⇄ 換取目標 */}
            <div className="sg-mkt-pair-row">
              <div className="sg-mkt-pair-box">
                <span className="sg-mkt-pair-lbl">付出資源</span>
                <div className="sg-mkt-pair-select-wrap">
                  {RES_ICON[from] ? <img className="sg-mkt-pair-icon" src={RES_ICON[from]} alt={MARKET_FULL[from]} /> : null}
                  <select
                    data-ui-id="market_from"
                    aria-label="付出資源"
                    className="sg-mkt-select"
                    value={from}
                    onChange={(event) => setFrom(event.target.value as MarketKey)}
                  >
                    {MARKET_KEYS.map((key) => (
                      <option key={key} value={key}>{MARKET_FULL[key]}</option>
                    ))}
                  </select>
                </div>
                <div className="sg-mkt-pair-sub">持倉 {fmt(holding)}</div>
              </div>

              <button
                type="button"
                data-ui-id="market_swap"
                className="sg-mkt-swap-btn"
                onClick={flip}
                title="對調付出與收到"
                aria-label="對調付出與收到"
              >
                ⇄
              </button>

              <div className="sg-mkt-pair-box">
                <span className="sg-mkt-pair-lbl">換取目標</span>
                <div className="sg-mkt-pair-select-wrap">
                  {RES_ICON[to] ? <img className="sg-mkt-pair-icon" src={RES_ICON[to]} alt={MARKET_FULL[to]} /> : null}
                  <select
                    data-ui-id="market_to"
                    aria-label="換取目標"
                    className="sg-mkt-select"
                    value={to}
                    onChange={(event) => setTo(event.target.value as MarketKey)}
                  >
                    {MARKET_KEYS.map((key) => (
                      <option key={key} value={key}>{MARKET_FULL[key]}</option>
                    ))}
                  </select>
                </div>
                <div className="sg-mkt-pair-sub">
                  匯率 {rateText(rate)}（{locked ? "未啟" : toBrief.label}）
                </div>
              </div>
            </div>

            {/* 快捷數額籌碼 */}
            <div className="sg-mkt-quick-row">
              {QUICK.map((value) => {
                const active = safeAmount === value && holding >= value
                return (
                  <button
                    type="button"
                    key={value}
                    data-ui-id={`market_quick_${value}`}
                    className={active ? "sg-mkt-quick-chip is-active" : "sg-mkt-quick-chip"}
                    onClick={() => setAmount(Math.min(holding, value))}
                  >
                    {value.toLocaleString("en-US")}
                  </button>
                )
              })}
              <button
                type="button"
                data-ui-id="market_quick_all"
                className={isAllActive ? "sg-mkt-quick-chip is-active" : "sg-mkt-quick-chip"}
                onClick={() => setAmount(holding)}
              >
                全部
              </button>
            </div>

            {/* 自訂兌換量 */}
            <div className="sg-mkt-custom-row">
              <label htmlFor="sg-mkt-custom-input">自訂兌換量</label>
              <input
                id="sg-mkt-custom-input"
                data-ui-id="market_custom"
                type="text"
                inputMode="numeric"
                className="sg-mkt-custom-input"
                value={String(safeAmount)}
                onChange={(event) => setCustom(event.target.value)}
              />
              <span className="sg-mkt-custom-cap">上限 {fmt(holding)}</span>
            </div>

            {/* 平準核算預覽盒 */}
            <div data-ui-id="market_preview" className="sg-mkt-preview">
              <div className="sg-mkt-preview-holding">
                當前持有 {fmt(holding)} {MARKET_FULL[from]} ·{" "}
                {locked
                  ? "行情預覽模式"
                  : isAutumn
                    ? `市集 Lv.${level} 疊加秋季商路`
                    : `市集 Lv.${level} 折耗已減 ${discountPct}%`}
              </div>
              <div className="sg-mkt-preview-equation">
                <span>{locked ? "預覽" : "付出"}</span>
                <span className="sg-mkt-preview-spend">
                  {fmt(safeAmount)} {MARKET_FULL[from]}
                </span>
                <span>➔</span>
                <span>{locked ? "預計" : "實得"}</span>
                <strong>
                  {fmt(receive)} {MARKET_FULL[to]}
                </strong>
              </div>
              <div className="sg-mkt-preview-meta">
                <span className="sg-mkt-preview-prestige">聲望 +{prestigeGain}</span>
                <span>現行匯率 {rateText(rate)}</span>
                {pairNote ? <span data-ui-id="market_pair_note">{pairNote}</span> : null}
                {isAutumn ? (
                  <span className="sg-mkt-preview-season-tag">秋季天時 · 兌換優惠 +{autumnPct}%</span>
                ) : null}
                {hasEventBonus ? (
                  <span className="sg-mkt-preview-season-tag">奇遇商路 · 兌換優惠 +{eventPct}%</span>
                ) : null}
              </div>
            </div>

            {/* 底部雕龍主按鈕 */}
            <footer className="sg-mkt-action-area">
              <button
                type="button"
                data-ui-id="market_confirm"
                className={canTrade ? "sg-mkt-trade-btn is-ready" : "sg-mkt-trade-btn is-disabled"}
                style={
                  canTrade
                    ? (HUD.btnPrimary ? { backgroundImage: `url(${HUD.btnPrimary})` } : undefined)
                    : (HUD.btnDisabled ? { backgroundImage: `url(${HUD.btnDisabled})` } : undefined)
                }
                disabled={!canTrade}
                onClick={canTrade ? () => onTrade(from, to, safeAmount) : undefined}
              >
                {confirmLabel}
              </button>
              <span className="sg-mkt-action-note">{footNote}</span>
            </footer>
          </div>
        </div>

        {/* 底部通欄：現時倉廩持倉畫軸 */}
        <div
          data-ui-id="market_holdings"
          className="sg-mkt-holdings-strip"
          style={HUD.modalHeader ? { backgroundImage: `url(${HUD.modalHeader})` } : undefined}
        >
          <span className="sg-mkt-holdings-label">現時倉廩持倉</span>
          <div className="sg-mkt-holdings-items">
            {MARKET_KEYS.map((key) => {
              const icon = RES_ICON[key]
              return (
                <span key={key} className="sg-mkt-hold-tok">
                  {icon ? <img src={icon} alt={MARKET_LABEL[key]} /> : null}
                  <span>{MARKET_LABEL[key]} {fmt(resources[key] ?? 0)}</span>
                </span>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
