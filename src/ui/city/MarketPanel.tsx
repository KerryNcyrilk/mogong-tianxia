import { useState, type CSSProperties } from "react"
import { STYLE } from "./tokens.ts"
import {
  MARKET_FULL,
  MARKET_KEYS,
  MARKET_LABEL,
  MARKET_MIN_AMOUNT,
  discountFactor,
  effectiveRate,
  clampAmount,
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
} from "../../config/market.ts"
import { capFor, facilityLevel } from "../../config/facilities.ts"

const frame: CSSProperties = {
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
  padding: "9px 12px",
  cursor: "pointer",
}

const field: CSSProperties = {
  background: STYLE.border,
  color: STYLE.text,
  border: `1px solid ${STYLE.gold}`,
  fontFamily: STYLE.fontTitle,
  fontSize: 12,
  lineHeight: 1.2,
  padding: "9px 8px",
  cursor: "pointer",
}

const QUICK = [100, 500, 1000, 5000]

function fmt(value: number): string {
  return Math.max(0, Math.floor(value)).toLocaleString("en-US")
}

/** 改價倒數：MM:SS。 */
function clockText(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${String(s).padStart(2, "0")}`
}

function toneColor(tone: "sell" | "buy" | "hold"): string {
  return tone === "sell" ? STYLE.cinnabar : tone === "buy" ? STYLE.complete : STYLE.textMuted
}

/**
 * WP-33 市集（按參考圖重設）：木框山水橫幅、左欄行情快報（傳聞條＋五資源行情表）、
 * 右欄兌換（快捷＋自訂量＋深底金框預覽）、底欄持倉；全繁體書面語。
 */
export function MarketPanel({
  levels,
  resources,
  now,
  nonce,
  dev,
  locked,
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
  /** 官府未到 Lv.2：睇得到行情，但唔准交易。 */
  locked: boolean
  onTrade: (from: MarketKey, to: MarketKey, amount: number) => void
  onUpgrade: () => void
  onRefreshQuotes: () => void
  onClose: () => void
}) {
  const level = facilityLevel(levels, "market")
  const cap = capFor("market", facilityLevel(levels, "gov"))
  const quotes: MarketQuote[] = rotateQuotes(marketTick(now), nonce)
  const [from, setFrom] = useState<MarketKey>("coin")
  const [to, setTo] = useState<MarketKey>("food")
  const [amount, setAmount] = useState(500)
  const factor = discountFactor(level)
  const rate = effectiveRate(to, quotes, level)
  const receive = tradeReceive(amount, rate)
  const holding = Math.max(0, Math.floor(resources[from] ?? 0))
  const second = Math.max(0, Math.ceil((nextQuoteAt(now) - now) / 1000))
  const focus = quotes[0]
  const focusRate = focus ? effectiveRate(focus.resource, quotes, level) : rate

  function flip() {
    setFrom(to)
    setTo(from)
  }

  /** 自訂量：只收正整數，即時夾在持有量之內（上限保護）。 */
  function setCustom(raw: string) {
    setAmount(clampAmount(raw, holding))
  }

  const canTrade = !locked && from !== to && amount >= MARKET_MIN_AMOUNT && receive > 0 && holding >= amount

  return (
    <div
      data-ui-id="market_panel"
      style={{ width: 720, maxWidth: "100%", maxHeight: "100%", overflow: "auto", ...frame, fontFamily: STYLE.fontTitle, color: STYLE.text, fontSize: 12 }}
    >
      {/* 木框山水橫幅 */}
      <header
        data-ui-id="market_header"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: "8px 10px",
          marginBottom: 8,
          boxShadow: `inset 0 0 0 2px ${STYLE.gold}, inset 0 0 0 4px ${STYLE.border}, inset 0 -3px 0 0 ${STYLE.border}`,
          backgroundImage: [
            `radial-gradient(120px 56px at 18% 132%, ${STYLE.grass} 0%, ${STYLE.grass} 62%, ${STYLE.panel} 63%)`,
            `radial-gradient(160px 72px at 64% 138%, ${STYLE.building} 0%, ${STYLE.building} 58%, ${STYLE.panel} 59%)`,
            `linear-gradient(180deg, ${STYLE.panelRaise} 0%, ${STYLE.panel} 68%, ${STYLE.border} 100%)`,
          ].join(", "),
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span
            data-ui-id="market_plate"
            style={{
              background: STYLE.border,
              color: STYLE.gold,
              border: `2px solid ${STYLE.gold}`,
              padding: "3px 12px",
              fontSize: 16,
              letterSpacing: 2,
            }}
          >
            市集
          </span>
          <span style={{ color: STYLE.text, fontFamily: STYLE.fontValue, fontSize: 13 }}>Lv.{level}</span>
          <span style={{ color: STYLE.textMuted, fontSize: 11 }}>
            折耗已減 {(100 - factor * 100).toFixed(1)}%（Lv.15 封頂 65%）
          </span>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" data-ui-id="market_upgrade" style={btn} onClick={onUpgrade} disabled={level >= cap}>
            {level >= cap ? `已達上限 Lv.${cap}` : "升級市集"}
          </button>
          <button type="button" data-ui-id="market_close" style={btn} onClick={onClose}>
            關閉
          </button>
        </div>
      </header>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {/* 左欄：行情快報 */}
        <section data-ui-id="market_brief" style={{ ...frame, boxShadow: `inset 0 0 0 1px ${STYLE.gold}`, padding: 10 }}>
          <p style={{ margin: "0 0 8px", display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span style={{ color: STYLE.gold, fontSize: 14 }}>行情快報</span>
            <span data-ui-id="market_next_tick" style={{ color: STYLE.textMuted, fontSize: 11, fontFamily: STYLE.fontValue }}>
              距下次改價 {clockText(second)}
            </span>
          </p>

          {focus ? (
            <p
              data-ui-id="market_rumor"
              style={{
                margin: "0 0 8px",
                padding: "7px 9px",
                background: STYLE.panelRaise,
                boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                color: STYLE.gold,
                lineHeight: 1.5,
              }}
            >
              {marketRumor(focus, focusRate)}
            </p>
          ) : null}

          <div data-ui-id="market_table">
            {MARKET_KEYS.map((key) => {
              const current = effectiveRate(key, quotes, level)
              const brief = marketBriefOf(current)
              const hot = quotes.some((quote) => quote.resource === key)
              return (
                <div
                  key={key}
                  data-ui-id={`market_row_${key}`}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "52px 1fr 78px",
                    alignItems: "baseline",
                    gap: 6,
                    padding: "4px 0",
                    borderBottom: `1px solid ${STYLE.border}`,
                  }}
                >
                  <span style={{ color: hot ? STYLE.gold : STYLE.text, fontWeight: hot ? 700 : 400 }}>
                    {MARKET_FULL[key]}
                  </span>
                  <span style={{ color: toneColor(brief.tone), fontWeight: hot ? 700 : 400 }}>{brief.note}</span>
                  <span
                    style={{
                      textAlign: "right",
                      fontFamily: STYLE.fontValue,
                      color: hot ? toneColor(brief.tone) : STYLE.textMuted,
                      fontWeight: hot ? 700 : 400,
                    }}
                  >
                    {rateText(current)}
                  </span>
                </div>
              )
            })}
          </div>

          <p style={{ margin: "6px 0 0", color: STYLE.textMuted, fontSize: 11 }}>
            比率＝付出多少來源換入 1 單位；粗體為本輪異動項。每 15 分鐘改價 1–2 條。
          </p>
          {dev ? (
            <button type="button" data-ui-id="market_refresh" style={{ ...btn, marginTop: 6 }} onClick={onRefreshQuotes}>
              立即刷新行情（測試）
            </button>
          ) : null}
        </section>

        {/* 右欄：兌換 */}
        <section data-ui-id="market_trade" style={{ ...frame, boxShadow: `inset 0 0 0 1px ${STYLE.gold}`, padding: 10 }}>
          <p style={{ margin: "0 0 8px", color: STYLE.gold, fontSize: 14 }}>兌換</p>

          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
            <span style={{ color: STYLE.textMuted }}>付出</span>
            <select
              data-ui-id="market_from"
              value={from}
              onChange={(event) => setFrom(event.target.value as MarketKey)}
              style={{ ...field, flex: 1, minWidth: 0 }}
            >
              {MARKET_KEYS.map((key) => <option key={key} value={key}>{MARKET_LABEL[key]}</option>)}
            </select>
            <button type="button" data-ui-id="market_swap" style={btn} onClick={flip} title="對調付出與收到">
              換
            </button>
            <span style={{ color: STYLE.textMuted }}>收到</span>
            <select
              data-ui-id="market_to"
              value={to}
              onChange={(event) => setTo(event.target.value as MarketKey)}
              style={{ ...field, flex: 1, minWidth: 0 }}
            >
              {MARKET_KEYS.map((key) => <option key={key} value={key}>{MARKET_LABEL[key]}</option>)}
            </select>
          </div>

          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
            {QUICK.map((value) => (
              <button
                type="button"
                key={value}
                data-ui-id={`market_quick_${value}`}
                style={btn}
                onClick={() => setAmount(Math.min(holding, value))}
              >
                {value}
              </button>
            ))}
            <button type="button" data-ui-id="market_quick_all" style={btn} onClick={() => setAmount(holding)}>
              全部
            </button>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
            <span style={{ color: STYLE.textMuted, whiteSpace: "nowrap" }}>自訂兌換量</span>
            <input
              data-ui-id="market_custom"
              type="text"
              inputMode="numeric"
              value={String(amount)}
              onChange={(event) => setCustom(event.target.value)}
              style={{ ...field, width: 92, textAlign: "right", fontFamily: STYLE.fontValue, cursor: "text" }}
            />
            <span style={{ color: STYLE.textMuted, fontSize: 11 }}>上限 {fmt(holding)}</span>
          </div>

          <div
            data-ui-id="market_preview"
            style={{
              background: STYLE.border,
              boxShadow: `inset 0 0 0 2px ${STYLE.gold}`,
              padding: "10px 8px",
              marginBottom: 8,
              textAlign: "center",
              lineHeight: 1.7,
            }}
          >
            <p style={{ margin: 0, color: STYLE.textMuted, fontSize: 11 }}>
              持有 <span style={{ color: STYLE.text, fontFamily: STYLE.fontValue }}>{fmt(holding)}</span> {MARKET_FULL[from]}
            </p>
            <p style={{ margin: "4px 0 0", color: STYLE.text }}>
              付出 <span style={{ color: STYLE.gold, fontFamily: STYLE.fontValue }}>{fmt(amount)}</span> {MARKET_FULL[from]}
              {" → "}實得 <span style={{ color: STYLE.gold, fontFamily: STYLE.fontValue }}>{fmt(receive)}</span> {MARKET_FULL[to]}
              <span style={{ color: STYLE.textMuted }}>　聲望 +{tradePrestige(amount)}</span>
            </p>
          </div>

          <button
            type="button"
            data-ui-id="market_confirm"
            style={{
              ...btn,
              width: "100%",
              background: STYLE.gold,
              color: STYLE.border,
              border: `1px solid ${STYLE.complete}`,
              fontSize: 14,
              fontWeight: 700,
              cursor: canTrade ? "pointer" : "not-allowed",
            }}
            disabled={!canTrade}
            onClick={() => onTrade(from, to, amount)}
          >
            確認兌換
          </button>
          <p style={{ margin: "6px 0 0", color: STYLE.textMuted, fontSize: 11 }}>
            匯率 {rateText(rate)}
            {locked ? "　需官府 Lv.2 解鎖市集" : ""}
            {!locked && from === to ? "　同一資源不可互兌" : ""}
            {!locked && from !== to && holding < amount ? `　${MARKET_FULL[from]}不足` : ""}
            {!locked && from !== to && amount > 0 && amount < MARKET_MIN_AMOUNT ? `　最少兌換 ${MARKET_MIN_AMOUNT}` : ""}
          </p>
        </section>
      </div>

      {/* 底欄：持倉總覽 */}
      <p
        data-ui-id="market_holdings"
        style={{
          margin: "8px 0 0",
          padding: "7px 10px",
          background: STYLE.panelRaise,
          boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
          textAlign: "center",
          color: STYLE.textMuted,
        }}
      >
        持倉：{MARKET_KEYS.map((key) => `${MARKET_LABEL[key]} ${fmt(resources[key] ?? 0)}`).join("　")}
      </p>
      <p style={{ margin: "6px 0 0", color: STYLE.textMuted, fontSize: 11 }}>
        行情每 15 分鐘輪換 1–2 條，只影響被點名資源；未上榜資源照基準 2:1 再減折耗。實得按向下取整，每次交易最少 10 單位。
      </p>
    </div>
  )
}
