import { useState, type CSSProperties } from "react"
import { STYLE } from "./tokens.ts"
import {
  MARKET_BASE_RATE,
  MARKET_KEYS,
  MARKET_LABEL,
  MARKET_MIN_AMOUNT,
  discountFactor,
  effectiveRate,
  marketAdviceOf,
  marketTick,
  nextQuoteAt,
  quoteDir,
  rateText,
  rotateQuotes,
  tradePrestige,
  tradeReceive,
  type MarketKey,
  type MarketQuote,
} from "../../config/market.ts"
import { capFor, facilityLevel } from "../../config/facilities.ts"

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

const QUICK = [100, 500, 1000, 5000]

/** 白話行情：純邏輯住 `config/market.ts`，此處只配主題色。 */
function adviceOf(rate: number): { tag: string; tip: string; color: string } {
  const advice = marketAdviceOf(rate)
  return { ...advice, color: advice.tone === "sell" ? STYLE.cinnabar : advice.tone === "buy" ? STYLE.complete : STYLE.textMuted }
}

function clockText(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${String(s).padStart(2, "0")}`
}

/**
 * WP-21 市集（2:1 動態行情）：五類資源互兌，行情 15 分鐘輪換，
 * 市集等級按比例減折耗（Lv.15 封頂 65%），每次交易小額加聲望。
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
  const holding = resources[from] ?? 0
  const second = Math.max(0, Math.ceil((nextQuoteAt(now) - now) / 1000))

  function flip() {
    setFrom(to)
    setTo(from)
  }

  return (
    <div
      data-ui-id="market_panel"
      style={{ width: 720, maxWidth: "100%", maxHeight: "100%", overflow: "auto", ...box, fontFamily: STYLE.fontTitle, color: STYLE.text, fontSize: 12 }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
        <p style={{ margin: 0, fontSize: 16, color: STYLE.gold }}>
          市集　Lv.{level}
          <span style={{ color: STYLE.textMuted, fontSize: 12 }}>
            　基準 {MARKET_BASE_RATE}:1　折耗 {(factor * 100).toFixed(1)}%（Lv.15 封頂 65%）
          </span>
        </p>
        <div style={{ display: "flex", gap: 6 }}>
          <button type="button" style={btn} onClick={onUpgrade} disabled={level >= cap}>
            {level >= cap ? `已達上限 Lv.${cap}` : `升級市集`}
          </button>
          <button type="button" onClick={onClose} style={btn}>關閉</button>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <section data-ui-id="market_quotes" style={{ ...box, boxShadow: `inset 0 0 0 1px ${STYLE.gold}`, padding: 8 }}>
          <p style={{ margin: "0 0 6px", color: STYLE.gold }}>
            行情快報（{quotes.length} 條）　<span style={{ color: STYLE.textMuted }}>距下次輪換 {clockText(second)}</span>
          </p>
          {quotes.map((quote) => {
            const dir = quoteDir(quote.rate)
            const current = effectiveRate(quote.resource, quotes, level)
            const advice = adviceOf(current)
            return (
              <div key={quote.id} style={{ display: "flex", justifyContent: "space-between", gap: 6, padding: "3px 0" }}>
                <span>
                  <span style={{ color: dir === "down" ? STYLE.complete : STYLE.cinnabar }}>{dir === "down" ? "↓" : "↑"}</span>
                  {" "}{quote.title}
                </span>
                <span style={{ color: STYLE.textMuted }}>
                  {MARKET_LABEL[quote.resource]} {rateText(quote.rate)}　現價 {rateText(current)}
                  {"　"}<span style={{ color: advice.color }}>{advice.tag}·{advice.tip}</span>
                </span>
              </div>
            )
          })}
          <div data-ui-id="market_advice" style={{ marginTop: 6, paddingTop: 6, borderTop: `1px solid ${STYLE.border}`, color: STYLE.textMuted }}>
            <p style={{ margin: "0 0 3px", color: STYLE.gold }}>白話行情（五類資源）</p>
            {MARKET_KEYS.map((key) => {
              const current = effectiveRate(key, quotes, level)
              const advice = adviceOf(current)
              return (
                <p key={key} style={{ margin: "1px 0", fontSize: 12 }}>
                  {MARKET_LABEL[key]}　{rateText(current)}　<span style={{ color: advice.color }}>{advice.tag}</span>　{advice.tip}
                </p>
              )
            })}
            <p style={{ margin: "3px 0 0", fontSize: 11 }}>箭嘴 ↑＝偏貴（宜賣）、↓＝偏平（宜買）；匯率＝「用幾多來源換 1 單位目標」。</p>
          </div>
          {dev ? (
            <button type="button" data-ui-id="market_refresh" style={{ ...btn, marginTop: 6 }} onClick={onRefreshQuotes}>
              立即刷新行情（測試）
            </button>
          ) : null}
        </section>

        <section data-ui-id="market_trade" style={{ ...box, boxShadow: `inset 0 0 0 1px ${STYLE.gold}`, padding: 8 }}>
          <p style={{ margin: "0 0 6px", color: STYLE.gold }}>兌換</p>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
            <span>付出</span>
            <select value={from} onChange={(event) => setFrom(event.target.value as MarketKey)} style={btn}>
              {MARKET_KEYS.map((key) => <option key={key} value={key}>{MARKET_LABEL[key]}</option>)}
            </select>
            <span>→ 收到</span>
            <select value={to} onChange={(event) => setTo(event.target.value as MarketKey)} style={btn}>
              {MARKET_KEYS.map((key) => <option key={key} value={key}>{MARKET_LABEL[key]}</option>)}
            </select>
            <button type="button" style={btn} onClick={flip} title="對調">⇄</button>
          </div>

          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
            {QUICK.map((value) => (
              <button type="button" key={value} style={btn} onClick={() => setAmount(value)}>{value}</button>
            ))}
            <button type="button" style={btn} onClick={() => setAmount(Math.max(MARKET_MIN_AMOUNT, Math.floor(holding)))}>全部</button>
          </div>

          <p style={{ margin: "0 0 6px" }}>
            <input
              data-ui-id="market_amount"
              type="number"
              value={amount}
              min={MARKET_MIN_AMOUNT}
              onChange={(event) => setAmount(Math.max(0, Math.floor(Number(event.target.value) || 0)))}
              style={{ width: 110, background: STYLE.panelRaise, color: STYLE.text, border: `1px solid ${STYLE.gold}`, padding: 3 }}
            />
            {" "}{MARKET_LABEL[from]}（持有 {Math.floor(holding)}）
          </p>

          <p data-ui-id="market_rate" style={{ margin: "0 0 4px", color: STYLE.gold }}>
            匯率 {rateText(rate)}　可換 {receive} {MARKET_LABEL[to]}　聲望 +{tradePrestige(amount)}
          </p>
          <p data-ui-id="market_preview" style={{ margin: "0 0 6px", color: STYLE.text }}>
            付出 <span style={{ fontFamily: STYLE.fontValue }}>{Math.max(0, Math.floor(amount))}</span> {MARKET_LABEL[from]} → 實得{" "}
            <span style={{ fontFamily: STYLE.fontValue }}>{receive}</span> {MARKET_LABEL[to]}
            <br />
            <span style={{ color: STYLE.textMuted }}>
              市集 Lv.{level}：折耗已減至 {(factor * 100).toFixed(1)}%（相對基準 2:1，省 {(100 - factor * 100).toFixed(1)}%）；距行情輪換 {clockText(second)}
            </span>
          </p>

          <button
            type="button"
            data-ui-id="market_confirm"
            style={{ ...btn, borderColor: STYLE.gold }}
            disabled={locked || from === to || amount < MARKET_MIN_AMOUNT || receive <= 0 || holding < amount}
            onClick={() => onTrade(from, to, amount)}
          >
            確認兌換
          </button>
          {locked ? <span style={{ color: STYLE.textMuted }}>　需官府 Lv.2 解鎖市集</span> : null}
          {from === to ? <span style={{ color: STYLE.textMuted }}>　同一種資源唔可以互兌</span> : null}
          {holding < amount ? <span style={{ color: STYLE.cinnabar }}>　{ MARKET_LABEL[from] }不足</span> : null}
        </section>
      </div>

      <p style={{ margin: "8px 0 0", color: STYLE.textMuted }}>
        持倉：{MARKET_KEYS.map((key) => `${MARKET_LABEL[key]} ${Math.floor(resources[key] ?? 0)}`).join("　")}
      </p>
      <p style={{ margin: "4px 0 0", color: STYLE.textMuted }}>
        行情每 15 分鐘輪換 1–2 條，只影響被點名嘅資源；未上榜資源照基準 2:1 再減折耗。兌換只影響你手上嘅來源資源，實得按向下取整。
      </p>
    </div>
  )
}
