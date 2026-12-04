import { useState, type CSSProperties } from "react"
import { STYLE } from "./tokens.ts"
import { PANEL } from "./hudAssets.ts"
import { textureButton, woodFrameStyle } from "./panelChrome.tsx"
import {
  MARKET_FULL,
  MARKET_KEYS,
  MARKET_LABEL,
  MARKET_MIN_AMOUNT,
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

const QUICK = [100, 500, 1000, 5000]

function fmt(value: number): string {
  return Math.max(0, Math.floor(value)).toLocaleString("en-US")
}

/** 改價倒數：M:SS。 */
function clockText(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${String(s).padStart(2, "0")}`
}

function toneColor(tone: "sell" | "buy" | "hold"): string {
  return tone === "sell" ? STYLE.cinnabar : tone === "buy" ? STYLE.complete : STYLE.textMuted
}

const slotSelect: CSSProperties = {
  width: "100%",
  border: 0,
  background: "transparent",
  color: STYLE.gold,
  fontFamily: STYLE.fontTitle,
  textAlign: "center",
  cursor: "pointer",
}

/**
 * 市集：木框絹首、左欄行情、右欄兌換。匯率與持倉一律讀現行情與倉庫。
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
  scale = 1,
}: {
  levels: Record<string, number>
  resources: Record<string, number>
  now: number
  nonce: number
  dev: boolean
  /** 官府未到解鎖級：可查看行情，但不可交易。 */
  locked: boolean
  onTrade: (from: MarketKey, to: MarketKey, amount: number) => void
  onUpgrade: () => void
  onRefreshQuotes: () => void
  onClose: () => void
  scale?: number
}) {
  const px = (n: number) => Math.round(n * scale)
  const level = facilityLevel(levels, "market")
  const cap = capFor("market", facilityLevel(levels, "gov"))
  const quotes: MarketQuote[] = rotateQuotes(marketTick(now), nonce)
  const [from, setFrom] = useState<MarketKey>("coin")
  const [to, setTo] = useState<MarketKey>("food")
  const [amount, setAmount] = useState(500)
  const rate = effectiveRate(to, quotes, level)
  const holding = Math.max(0, Math.floor(resources[from] ?? 0))
  // 兌換量以持倉夾住，避免持倉不足時確認鈕永遠按不下。
  const safeAmount = Math.min(Math.max(0, Math.floor(amount)), holding)
  const receive = tradeReceive(safeAmount, rate)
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

  const canTrade = !locked && from !== to && safeAmount >= MARKET_MIN_AMOUNT && receive > 0
  const slotBox: CSSProperties = {
    flex: 1,
    minWidth: 0,
    minHeight: px(64),
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: px(2),
    background: "rgb(18, 12, 8)",
    boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
    padding: `${px(6)}px ${px(8)}px`,
  }

  return (
    <div
      data-ui-id="market_panel"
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
      {dev ? <button type="button" data-ui-id="market_refresh" hidden onClick={onRefreshQuotes} /> : null}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: px(10),
          height: px(54),
          flex: "0 0 auto",
          padding: `0 ${px(10)}px`,
          backgroundImage: `url(${PANEL.silkHeader})`,
          backgroundSize: "100% 100%",
          backgroundRepeat: "no-repeat",
        }}
      >
        <span
          data-ui-id="market_plaque"
          style={{
            ...textureButton(PANEL.btnWood, STYLE.gold),
            cursor: "default",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            minWidth: px(72),
            height: px(32),
            fontSize: px(16),
            letterSpacing: "0.22em",
          }}
        >
          市集
        </span>
        <span data-ui-id="market_level" style={{ color: STYLE.border, fontSize: px(14), letterSpacing: "0.08em" }}>
          Lv.{level}
        </span>
        <div style={{ marginLeft: "auto", display: "flex", gap: px(6) }}>
          <button
            type="button"
            data-ui-id="market_upgrade"
            onClick={onUpgrade}
            disabled={level >= cap}
            style={{
              ...textureButton(PANEL.btnWood, level >= cap ? STYLE.textMuted : STYLE.gold),
              width: px(88),
              height: px(30),
              fontSize: px(13),
              cursor: level >= cap ? "not-allowed" : "pointer",
            }}
          >
            升級市集
          </button>
          <button
            type="button"
            data-ui-id="market_close"
            onClick={onClose}
            style={{ ...textureButton(PANEL.btnWood, STYLE.gold), width: px(64), height: px(30), fontSize: px(13) }}
          >
            關閉
          </button>
        </div>
      </div>

      <div style={{ flex: "1 1 auto", minHeight: 0, display: "grid", gridTemplateColumns: "1.15fr 0.85fr", gap: px(10), padding: `${px(8)}px ${px(12)}px 0` }}>
        <section data-ui-id="market_brief" style={{ minWidth: 0, display: "flex", flexDirection: "column" }}>
          <p style={{ margin: `0 0 ${px(6)}px`, display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span style={{ color: STYLE.gold, fontSize: px(14) }}>行情快報</span>
            <span data-ui-id="market_next_tick" style={{ color: STYLE.textMuted, fontSize: px(12), fontFamily: STYLE.fontValue }}>
              距下次改價 <span style={{ color: STYLE.complete }}>{clockText(second)}</span>
            </span>
          </p>
          {focus ? (
            <p
              data-ui-id="market_rumor"
              style={{
                margin: `0 0 ${px(8)}px`,
                padding: `${px(6)}px ${px(8)}px`,
                background: "rgb(18, 12, 8)",
                boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                color: STYLE.gold,
                lineHeight: 1.5,
                fontSize: px(12),
              }}
            >
              {marketRumor(focus, focusRate)}
            </p>
          ) : null}
          <div data-ui-id="market_table" style={{ display: "flex", flexDirection: "column" }}>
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
                    gap: px(6),
                    padding: `${px(5)}px 0`,
                    borderBottom: `1px solid ${STYLE.panelRaise}`,
                    fontSize: px(12),
                  }}
                >
                  <span style={{ color: hot ? STYLE.gold : STYLE.text }}>{MARKET_FULL[key]}</span>
                  <span style={{ color: toneColor(brief.tone) }}>{brief.note}</span>
                  <span
                    style={{
                      textAlign: "right",
                      fontFamily: STYLE.fontValue,
                      color: hot ? toneColor(brief.tone) : STYLE.textMuted,
                    }}
                  >
                    {rateText(current)}
                  </span>
                </div>
              )
            })}
          </div>
        </section>

        <section data-ui-id="market_trade" style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: px(8) }}>
          <p style={{ margin: 0, color: STYLE.gold, fontSize: px(14) }}>兌換</p>
          <div style={{ display: "flex", alignItems: "stretch", gap: px(6) }}>
            <label style={slotBox}>
              <span style={{ color: STYLE.textMuted, fontSize: px(11) }}>付出</span>
              <select
                data-ui-id="market_from"
                value={from}
                onChange={(event) => setFrom(event.target.value as MarketKey)}
                style={{ ...slotSelect, fontSize: px(16) }}
              >
                {MARKET_KEYS.map((key) => <option key={key} value={key}>{MARKET_FULL[key]}</option>)}
              </select>
            </label>
            <button
              type="button"
              data-ui-id="market_swap"
              onClick={flip}
              title="對調付出與收到"
              style={{ ...textureButton(PANEL.btnWood, STYLE.gold), width: px(36), fontSize: px(13) }}
            >
              換
            </button>
            <label style={slotBox}>
              <span style={{ color: STYLE.textMuted, fontSize: px(11) }}>收到</span>
              <select
                data-ui-id="market_to"
                value={to}
                onChange={(event) => setTo(event.target.value as MarketKey)}
                style={{ ...slotSelect, fontSize: px(16) }}
              >
                {MARKET_KEYS.map((key) => <option key={key} value={key}>{MARKET_FULL[key]}</option>)}
              </select>
            </label>
          </div>

          <div style={{ display: "flex", gap: px(4) }}>
            {QUICK.map((value) => {
              const on = safeAmount === value
              return (
                <button
                  type="button"
                  key={value}
                  data-ui-id={`market_quick_${value}`}
                  onClick={() => setAmount(Math.min(holding, value))}
                  style={{
                    ...textureButton(on ? PANEL.btnGoldChip : PANEL.btnWood, on ? STYLE.border : STYLE.gold),
                    flex: 1,
                    height: px(28),
                    fontSize: px(12),
                    fontFamily: STYLE.fontValue,
                  }}
                >
                  {value}
                </button>
              )
            })}
            <button
              type="button"
              data-ui-id="market_quick_all"
              onClick={() => setAmount(holding)}
              style={{ ...textureButton(PANEL.btnWood, STYLE.gold), flex: 1, height: px(28), fontSize: px(12) }}
            >
              全部
            </button>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: px(6) }}>
            <span style={{ color: STYLE.textMuted, whiteSpace: "nowrap", fontSize: px(11) }}>自訂</span>
            <input
              data-ui-id="market_custom"
              type="text"
              inputMode="numeric"
              value={String(safeAmount)}
              onChange={(event) => setCustom(event.target.value)}
              style={{
                width: px(72),
                height: px(26),
                textAlign: "right",
                fontFamily: STYLE.fontValue,
                fontSize: px(12),
                background: "rgb(18, 12, 8)",
                color: STYLE.gold,
                border: `1px solid ${STYLE.gold}`,
                padding: `0 ${px(6)}px`,
              }}
            />
            <span style={{ color: STYLE.textMuted, fontSize: px(11) }}>上限 {fmt(holding)}</span>
          </div>

          <div
            data-ui-id="market_preview"
            style={{
              background: "rgb(18, 12, 8)",
              boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
              padding: `${px(8)}px`,
              textAlign: "center",
              lineHeight: 1.7,
              fontSize: px(12),
            }}
          >
            <p style={{ margin: 0, color: STYLE.textMuted }}>
              持有 <span style={{ color: STYLE.text, fontFamily: STYLE.fontValue }}>{fmt(holding)}</span> {MARKET_FULL[from]}
            </p>
            <p style={{ margin: `${px(2)}px 0 0`, color: STYLE.text }}>
              付出 <span style={{ color: STYLE.gold, fontFamily: STYLE.fontValue }}>{fmt(safeAmount)}</span> {MARKET_FULL[from]}
              {" → "}實得 <span style={{ color: STYLE.gold, fontFamily: STYLE.fontValue }}>{fmt(receive)}</span> {MARKET_FULL[to]}
              <span style={{ color: STYLE.textMuted }}>　聲望 +{tradePrestige(safeAmount)}</span>
            </p>
          </div>

          <button
            type="button"
            data-ui-id="market_confirm"
            disabled={!canTrade}
            onClick={() => onTrade(from, to, safeAmount)}
            style={{
              ...textureButton(canTrade ? PANEL.btnGoldPlaque : PANEL.btnGoldPlaqueDisabled, canTrade ? STYLE.border : STYLE.textMuted),
              width: "100%",
              minHeight: px(48),
              fontSize: px(16),
              letterSpacing: "0.18em",
              cursor: canTrade ? "pointer" : "not-allowed",
            }}
          >
            確認兌換
          </button>
          <p style={{ margin: 0, color: STYLE.textMuted, fontSize: px(11), textAlign: "center" }}>
            {rateText(rate)}
            {locked ? "　需官府 Lv.2 解鎖市集" : ""}
            {!locked && from === to ? "　同一資源不可互兌" : ""}
            {!locked && from !== to && holding < 1 ? `　${MARKET_FULL[from]}不足` : ""}
            {!locked && from !== to && safeAmount < MARKET_MIN_AMOUNT ? `　最少兌換 ${MARKET_MIN_AMOUNT}` : ""}
          </p>
        </section>
      </div>

      <p
        data-ui-id="market_holdings"
        style={{
          margin: 0,
          padding: `${px(6)}px ${px(10)}px ${px(8)}px`,
          textAlign: "center",
          color: STYLE.textMuted,
          fontSize: px(12),
          fontFamily: STYLE.fontValue,
        }}
      >
        持倉：{MARKET_KEYS.map((key) => `${MARKET_LABEL[key]} ${fmt(resources[key] ?? 0)}`).join("　")}
      </p>
    </div>
  )
}
