/**
 * WP-21 市集行情底座（單一真相）。
 *
 * 一次定義：五類可兌資源、基準匯率 2:1、市集等級折耗、30 條戰國古風行情快報、
 * 15 分鐘輪換規則、兌換與聲望獎勵。
 * 純函數，唔讀 localStorage（刷新 offset 由 UI 傳入），唔碰任何紅線檔。
 */

import { getSeasonModifiers, isSeason, type Season } from "./seasons.ts"

/** 市集只做糧／木／鐵／石／刀幣互兌（玉、人口不在市面流通）。 */
export type MarketKey = "food" | "wood" | "iron" | "stone" | "coin"

export const MARKET_KEYS: readonly MarketKey[] = ["food", "wood", "iron", "stone", "coin"]

export const MARKET_LABEL: Readonly<Record<MarketKey, string>> = {
  food: "糧",
  wood: "木",
  iron: "鐵",
  stone: "石",
  coin: "刀幣",
}

/** 基準匯率：2 來源換 1 目標（無行情時生效）。 */
export const MARKET_BASE_RATE = 2

/** 行情每 15 分鐘輪換一次，每次 1–2 條。 */
export const MARKET_QUOTE_MINUTES = 15
export const MARKET_TICK_MS = MARKET_QUOTE_MINUTES * 60 * 1000

/** 市集每升 1 級減免 2.5% 折耗，Lv.15 封頂 65%。 */
export const MARKET_DISCOUNT_PER_LEVEL = 0.025
export const MARKET_DISCOUNT_FLOOR = 0.65

/** 往返交易手續費下限：pairRate(A,B) * pairRate(B,A) >= 1.05，杜絕疊加增益後 < 1 無限套利。 */
export const MARKET_ROUND_TRIP_FLOOR = 1.05
const MIN_BASE_PAIR_RATE = Math.sqrt(MARKET_ROUND_TRIP_FLOOR)

/** 每次成功交易最少換得 1 單位，最低交易量 10。 */
export const MARKET_MIN_AMOUNT = 10

export type QuoteDir = "down" | "up"

export interface MarketQuote {
  id: string
  /** 被行情影響兌換倍率嘅目標資源。 */
  resource: MarketKey
  /** 古風快報名。 */
  title: string
  /** 1.55（賤）～2.45（貴），即 1 目標要付幾多來源。 */
  rate: number
}

/** 30 條行情：每類 6 條（3 降 3 漲），rate 對比基準 2 定漲跌。 */
export const MARKET_QUOTES: readonly MarketQuote[] = [
  // 糧
  { id: "q_food_1", resource: "food", title: "關中豐登", rate: 1.55 },
  { id: "q_food_2", resource: "food", title: "魏國開倉", rate: 1.65 },
  { id: "q_food_3", resource: "food", title: "江南漕運", rate: 1.75 },
  { id: "q_food_4", resource: "food", title: "北疆旱蝗", rate: 2.25 },
  { id: "q_food_5", resource: "food", title: "大軍糧道", rate: 2.35 },
  { id: "q_food_6", resource: "food", title: "寒霜早臨", rate: 2.45 },
  // 木
  { id: "q_wood_1", resource: "wood", title: "巴蜀浮木", rate: 1.55 },
  { id: "q_wood_2", resource: "wood", title: "墨門節用", rate: 1.80 },
  { id: "q_wood_3", resource: "wood", title: "隴西堆木", rate: 1.70 },
  { id: "q_wood_4", resource: "wood", title: "趕造攻城車", rate: 2.20 },
  { id: "q_wood_5", resource: "wood", title: "連營紮寨", rate: 2.35 },
  { id: "q_wood_6", resource: "wood", title: "山陵大木", rate: 2.45 },
  // 鐵
  { id: "q_iron_1", resource: "iron", title: "韓地新爐", rate: 1.60 },
  { id: "q_iron_2", resource: "iron", title: "宛城鐵市", rate: 1.70 },
  { id: "q_iron_3", resource: "iron", title: "舊器回爐", rate: 1.85 },
  { id: "q_iron_4", resource: "iron", title: "甲兵急徵", rate: 2.25 },
  { id: "q_iron_5", resource: "iron", title: "邯鄲缺鐵", rate: 2.35 },
  { id: "q_iron_6", resource: "iron", title: "秦楚交兵", rate: 2.45 },
  // 石
  { id: "q_stone_1", resource: "stone", title: "太行開山", rate: 1.55 },
  { id: "q_stone_2", resource: "stone", title: "渭水採石", rate: 1.70 },
  { id: "q_stone_3", resource: "stone", title: "殘垣取石", rate: 1.80 },
  { id: "q_stone_4", resource: "stone", title: "諸侯築關", rate: 2.20 },
  { id: "q_stone_5", resource: "stone", title: "宮室大興", rate: 2.35 },
  { id: "q_stone_6", resource: "stone", title: "諸侯會盟", rate: 2.45 },
  // 刀幣
  { id: "q_coin_1", resource: "coin", title: "市中錢賤", rate: 1.60 },
  { id: "q_coin_2", resource: "coin", title: "齊刀鑄新", rate: 1.75 },
  { id: "q_coin_3", resource: "coin", title: "楚金入境", rate: 1.80 },
  { id: "q_coin_4", resource: "coin", title: "秦錢緊缺", rate: 2.25 },
  { id: "q_coin_5", resource: "coin", title: "歲末清帳", rate: 2.35 },
  { id: "q_coin_6", resource: "coin", title: "軍中犒賞", rate: 2.45 },
]

/** 行情漲跌箭頭：低於基準 2 即「賤」（綠↓），高於即「貴」（紅↑）。 */
export function quoteDir(rate: number): QuoteDir {
  return rate < MARKET_BASE_RATE ? "down" : "up"
}

/** 目前行情時間格（15 分鐘一格），UI 見格變即重算。 */
export function marketTick(now = Date.now()): number {
  return Math.floor(now / MARKET_TICK_MS)
}

/** 下一格開始時間（毫秒）。 */
export function nextQuoteAt(now = Date.now()): number {
  return (marketTick(now) + 1) * MARKET_TICK_MS
}

/**
 * 輪換行情：每格 1–2 條，同資源不重複。
 * `nonce` 由「立即刷新」測試鈕推進，令同一格內可重擲（唔改系統時鐘）。
 * 完全決定性，方便測試對拍。
 */
export function rotateQuotes(tick: number, nonce = 0): MarketQuote[] {
  const total = MARKET_QUOTES.length
  const count = (tick + nonce) % 2 === 0 ? 1 : 2
  const step = 7
  const first = (tick * step + nonce * 11) % total
  const out: MarketQuote[] = [MARKET_QUOTES[first]!]
  if (count === 2) {
    let second = (first + 13 + nonce) % total
    if (MARKET_QUOTES[second]!.resource === MARKET_QUOTES[first]!.resource) second = (second + 1) % total
    out.push(MARKET_QUOTES[second]!)
  }
  return out
}

/** 市集等級折耗係數：Lv.1 = 1，每級 −2.5%，Lv.15 及以後 = 0.65。 */
export function discountFactor(marketLevel: number): number {
  const lv = Math.max(1, Math.round(marketLevel))
  return Math.max(MARKET_DISCOUNT_FLOOR, 1 - MARKET_DISCOUNT_PER_LEVEL * (lv - 1))
}

/**
 * 有效匯率：行情倍率（無行情則基準 2）× 折耗係數 ÷（天時匯率優惠 × 奇遇商路增益）。
 * 非季節／增益修正時取兩位小數；有優惠時保留精準比率以配合 tradeReceive 精算。
 */
export function effectiveRate(
  resource: MarketKey,
  quotes: readonly MarketQuote[],
  marketLevel: number,
  season?: Season | null,
  eventMarketRateMult = 1,
): number {
  const hit = quotes.find((quote) => quote.resource === resource)
  const base = hit ? hit.rate : MARKET_BASE_RATE
  const seasonMult = isSeason(season) ? getSeasonModifiers(season).marketRateMult : 1
  const buffMult = Number.isFinite(eventMarketRateMult) && eventMarketRateMult > 0 ? eventMarketRateMult : 1
  const totalMult = seasonMult * buffMult
  const factor = Math.max(MIN_BASE_PAIR_RATE / MARKET_BASE_RATE, discountFactor(marketLevel) / totalMult)
  if (totalMult === 1) return Math.round(base * factor * 100) / 100
  return base * factor
}

/** 行情倍率（相對基準 2:1，不含折耗）：有行情用行情價，否則回 1。 */
export function quoteMult(resource: MarketKey, quotes: readonly MarketQuote[]): number {
  const hit = quotes.find((quote) => quote.resource === resource)
  return (hit ? hit.rate : MARKET_BASE_RATE) / MARKET_BASE_RATE
}

/**
 * 成對匯率：付出 1 單位 `to` 需要幾多單位 `from`。
 *
 * 舊版只看目標行情，來源資源的漲跌完全被忽略——木材報「價高、宜售」，
 * 但拿木材換糧食仍按目標的 2.00 結算，玩家看不到任何特惠。此處以兩邊行情合成：
 * `2 × (目標行情 / 來源行情) × 折耗`。對稱可逆：木材 2.35 對糧食 2.00 得 1.70，
 * 反過來糧食換木材則得 2.35，兩邊都跟各自行情一致。
 */
export function pairRate(
  from: MarketKey,
  to: MarketKey,
  quotes: readonly MarketQuote[],
  marketLevel: number,
  season?: Season | null,
  eventMarketRateMult = 1,
): number {
  if (from === to) return 1
  const seasonMult = isSeason(season) ? getSeasonModifiers(season).marketRateMult : 1
  const buffMult = Number.isFinite(eventMarketRateMult) && eventMarketRateMult > 0 ? eventMarketRateMult : 1
  const totalMult = seasonMult * buffMult
  const unitRate = Math.max(MIN_BASE_PAIR_RATE, (MARKET_BASE_RATE * discountFactor(marketLevel)) / totalMult)
  const raw = unitRate * (quoteMult(to, quotes) / quoteMult(from, quotes))
  if (totalMult === 1) return Math.round(raw * 100) / 100
  return raw
}

/** 付出 amount 可換得幾多目標（向下取整，最少 0；加 1e-9 消浮點誤差）。 */
export function tradeReceive(amount: number, rate: number): number {
  const spend = Math.max(0, Math.floor(amount))
  if (rate <= 0) return 0
  return Math.floor(spend / rate + 1e-9)
}

/** 想換取 want 單位目標，最少要付幾多來源。 */
export function tradeCost(want: number, rate: number): number {
  return Math.ceil(Math.max(0, Math.floor(want)) * Math.max(0, rate))
}

/** 每次成功交易聲望：2 起，每 1,000 單位多 1，封頂 6。 */
export function tradePrestige(amount: number): number {
  return Math.min(6, 2 + Math.floor(Math.max(0, amount) / 1000))
}

/** UI 顯示用：把倍率寫成「1.55 : 1」。 */
export function rateText(rate: number): string {
  return `${rate.toFixed(2)} : 1`
}

/** 匯出快報全文（dev 控制台下載／信件引用）。 */
export function exportQuoteBook(): Record<string, unknown> {
  return {
    schema: 1,
    baseRate: MARKET_BASE_RATE,
    tickMinutes: MARKET_QUOTE_MINUTES,
    discount: { perLevel: MARKET_DISCOUNT_PER_LEVEL, floor: MARKET_DISCOUNT_FLOOR },
    quotes: MARKET_QUOTES.map((quote) => ({
      ...quote,
      dir: quoteDir(quote.rate),
      rateLv1: effectiveRate(quote.resource, [quote], 1),
      rateLv15: effectiveRate(quote.resource, [quote], 15),
    })),
  }
}

/** 五資源全名（行情表與傳聞用，區別於簡稱）。 */
export const MARKET_FULL: Readonly<Record<MarketKey, string>> = {
  food: "糧食",
  wood: "木材",
  iron: "生鐵",
  stone: "石料",
  coin: "刀幣",
}

export type BriefTone = "sell" | "buy" | "hold"

/** 行情提示（一律繁體書面語，不得用粵語口語或市井白話）。 */
export interface MarketBrief {
  tone: BriefTone
  label: "價高" | "價廉" | "照常"
  note: string
}

export function marketBriefOf(rate: number): MarketBrief {
  if (rate > MARKET_BASE_RATE * 1.05) return { tone: "sell", label: "價高", note: "今日價高，宜趁高售出" }
  if (rate < MARKET_BASE_RATE * 0.95) return { tone: "buy", label: "價廉", note: "今日價廉，宜買入囤積" }
  return { tone: "hold", label: "照常", note: "照常，按需兌換" }
}

/**
 * 焦點傳聞句（全書面語）：
 * `殘垣取石：石料今日價廉，1.80 換 1，宜趁低買入囤積。`
 */
export function marketRumor(quote: MarketQuote, rate: number): string {
  const brief = marketBriefOf(rate)
  const tail = brief.tone === "buy" ? "宜趁低買入囤積" : brief.tone === "sell" ? "宜趁高售出獲利" : "宜按需兌換"
  return `${quote.title}：${MARKET_FULL[quote.resource]}今日${brief.label}，${rate.toFixed(2)} 換 1，${tail}。`
}

/**
 * 自訂兌換量：只取正整數，並即時夾在持有量之內（上限保護）。
 * 空白或非數字視為 0。
 */
export function clampAmount(raw: string | number, holding: number): number {
  const cap = Math.max(0, Math.floor(holding))
  const digits = typeof raw === "number" ? String(Math.max(0, Math.floor(raw))) : raw.replace(/[^0-9]/g, "")
  const parsed = digits ? Number(digits) : 0
  return Math.min(cap, Math.max(0, Math.floor(parsed)))
}
