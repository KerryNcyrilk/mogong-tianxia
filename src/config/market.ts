/**
 * WP-21 市集行情底座（單一真相）。
 *
 * 一次定義：五類可兌資源、基準匯率 2:1、市集等級折耗、30 條戰國古風行情快報、
 * 15 分鐘輪換規則、兌換與聲望獎勵。
 * 純函數，唔讀 localStorage（刷新 offset 由 UI 傳入），唔碰任何紅線檔。
 */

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

/** P0 白話行情：rate＝換 1 單位要付幾多來源，愈高＝愈貴。 */
export interface MarketAdvice {
  tag: "偏貴" | "偏平" | "平價"
  tip: string
  tone: "sell" | "buy" | "hold"
}

export function marketAdviceOf(rate: number): MarketAdvice {
  if (rate > MARKET_BASE_RATE * 1.05) return { tag: "偏貴", tip: "建議賣出換刀幣", tone: "sell" }
  if (rate < MARKET_BASE_RATE * 0.95) return { tag: "偏平", tip: "建議買入囤貨", tone: "buy" }
  return { tag: "平價", tip: "按需要兌換", tone: "hold" }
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
 * 有效匯率：行情倍率（無行情則基準 2）× 折耗係數，取兩位小數。
 * 例：Lv.1 遇上「關中豐登 1.55」＝ 1.55；Lv.15 遇上＝ 1.01。
 */
export function effectiveRate(resource: MarketKey, quotes: readonly MarketQuote[], marketLevel: number): number {
  const hit = quotes.find((quote) => quote.resource === resource)
  const base = hit ? hit.rate : MARKET_BASE_RATE
  return Math.round(base * discountFactor(marketLevel) * 100) / 100
}

/** 付出 amount 可換得幾多目標（向下取整，最少 0）。 */
export function tradeReceive(amount: number, rate: number): number {
  const spend = Math.max(0, Math.floor(amount))
  if (rate <= 0) return 0
  return Math.floor(spend / rate)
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
