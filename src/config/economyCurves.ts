/**
 * WP-60C 六者聯動經濟大曲線（單一真相，零依賴純常數／純函數）。
 * WP-62A 前期節奏壓緊：資源田 Lv.1–3 提速至 1,500／2,400／3,600，
 * 建造 Lv.1→4 走快曲線、徵兵 Lv.1–2 兵營快曲線，S1–S3 首通與重打／掃蕩補貼；
 * Lv.4+／Lv.5+ 平滑接返 WP-60C 原有「中放緩、後拉高」曲線。
 *
 * 呢個檔刻意唔 import 任何模組：`economy.ts`（倉容／刀幣）與 `balance/wp13.ts`（成本）
 * 都靠佢，避免互相 import 造成循環。
 */

/**
 * WP-62A：單一資源田產速（每小時），Lv.1–10；Lv.11+ 按 1.25 倍外推。
 * Lv.1–3 為前期提速值（1,500／2,400／3,600）；Lv.4 取 max(原 2,400, Lv.3 3,600)=3,600
 * 避免升級倒退；Lv.5 起逐級完全接回 WP-60C 原表（3,600／6,000／9,500／17,000／24,000／30,000）。
 */
export const RATE_CURVE: readonly number[] = [1500, 2400, 3600, 3600, 3600, 6000, 9500, 17000, 24000, 30000]

/** 四資源倉容（每種），跟官府等級，Lv.1–10。 */
export const RESOURCE_CAP_CURVE: readonly number[] = [2000, 4000, 6800, 14000, 27000, 52000, 95000, 220000, 360000, 540000]

/** 刀幣倉容，跟官府等級，Lv.1–10。 */
export const COIN_CAP_CURVE: readonly number[] = [4500, 8000, 15000, 28000, 58000, 105000, 200000, 320000, 620000, 1100000]

/** 刀幣產速，跟官府等級，Lv.1–10（Lv.1 1,200/時，Lv.10 90,000/時）。 */
export const COIN_RATE_CURVE: readonly number[] = [1200, 2100, 3600, 6000, 9000, 18000, 30000, 48000, 72000, 90000]

const CURVE_MIN_LEVEL = 1
const CURVE_TABLE_LEVEL = 10
const CURVE_MAX_LEVEL = 30
const CURVE_GROWTH = 1.25

function curveAt(curve: readonly number[], level: number): number {
  const lv = Math.max(CURVE_MIN_LEVEL, Math.min(CURVE_MAX_LEVEL, Math.round(level || CURVE_MIN_LEVEL)))
  if (lv <= CURVE_TABLE_LEVEL) return curve[lv - 1]
  return Math.round(curve[CURVE_TABLE_LEVEL - 1] * Math.pow(CURVE_GROWTH, lv - CURVE_TABLE_LEVEL))
}

/** 資源田單項產速（每小時）。四個資源共用同一曲線。 */
export function resourceRateAt(level: number): number {
  return curveAt(RATE_CURVE, level)
}

/** 四資源倉容（每種）。 */
export function resourceCapAt(govLevel: number): number {
  return curveAt(RESOURCE_CAP_CURVE, govLevel)
}

/** 刀幣倉容。 */
export function coinCapAt(govLevel: number): number {
  return curveAt(COIN_CAP_CURVE, govLevel)
}

/** 刀幣產速（每小時）。 */
export function coinRateAt(govLevel: number): number {
  return curveAt(COIN_RATE_CURVE, govLevel)
}

/** 滿倉所需小時（倉容 ÷ 產速），用於驗收曲線節奏。 */
export function fullHours(cap: number, rate: number): number {
  return rate > 0 ? cap / rate : Number.POSITIVE_INFINITY
}

/**
 * 建築升級成本佔「同階倉容」比例：前期 15–30%、中期 35–55%、後期 60–85%。
 * Lv.2–10 逐級查表，Lv.11+ 每級 +1%，封頂 85%。
 */
export function buildCostFraction(nextLevel: number): number {
  const lv = Math.max(2, Math.round(nextLevel))
  const table = [0.15, 0.22, 0.35, 0.4, 0.45, 0.5, 0.6, 0.68, 0.75]
  if (lv <= 10) return table[lv - 2]
  return Math.min(0.85, 0.75 + 0.01 * (lv - 10))
}


/* ───────────────────────── WP-62A 前期節奏壓緊（S1→S2 無斷層銜接） ───────────────────────── */

/**
 * 前期建造快曲線（絕對秒數，未計主公建造加速）：
 * - Lv.1 → Lv.2：官府 15 秒；其餘建築 8–12 秒（按基準建造工時比例 9–12 秒）。
 * - Lv.2 → Lv.3：官府 35 秒；其餘建築 20–30 秒。
 * - Lv.3 → Lv.4：官府 90 秒；其餘建築 45–75 秒。
 * - Lv.5 起（目標等級 ≥5）及 Lv.1 首次營建：接回引擎既有 `base × (1 + 0.15 × (lv−1)) / speed`。
 */
export const EARLY_BUILD_GOV_SECONDS: Readonly<Record<2 | 3 | 4, number>> = { 2: 15, 3: 35, 4: 90 }
export const EARLY_BUILD_OTHER_BOUNDS: Readonly<Record<2 | 3 | 4, readonly [number, number]>> = {
  2: [8, 12],
  3: [20, 30],
  4: [45, 75],
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

/** 其餘建築 Lv.1→4 快曲線（按基準建造工時線性映射，全部落於規格區間）。 */
export function earlyOtherBuildSeconds(baseSeconds: number, nextLevel: 2 | 3 | 4): number {
  const base = Math.max(1, baseSeconds)
  const [lo, hi] = EARLY_BUILD_OTHER_BOUNDS[nextLevel]
  if (nextLevel === 2) return clampNumber(Math.round(8 + base / 90), lo, hi)
  if (nextLevel === 3) return clampNumber(Math.round(20 + base / 36), lo, hi)
  return clampNumber(Math.round(45 + base / 12), lo, hi)
}

/**
 * 建築目標等級 → 建造工時（秒）。
 * WP-62A：目標 Lv.2–4 走前期快曲線；其餘（Lv.1 及 Lv.5+）沿用既有公式。
 */
export function buildSecondsAt(kind: string, nextLevel: number, baseSeconds: number, speed = 1): number {
  const level = Math.max(1, Math.round(nextLevel || 1))
  const mult = Math.max(0.01, speed)
  let seconds: number
  if (level >= 2 && level <= 4) {
    const target = level as 2 | 3 | 4
    seconds = kind === "gov" ? EARLY_BUILD_GOV_SECONDS[target] : earlyOtherBuildSeconds(baseSeconds, target)
  } else {
    seconds = baseSeconds * (1 + 0.15 * Math.max(0, level - 1))
  }
  return Math.max(1, Math.round(seconds / mult))
}

/** 徵兵快曲線：Lv.1–2 兵營壓緊（Lv.1 100 刀兵 15 秒；Lv.2 160 兵約 21 秒、220 兵約 28 秒），Lv.3 過渡，Lv.4+ 維持原節奏。 */
export const EARLY_RECRUIT_SPEED_MULT: Readonly<Record<number, number>> = { 1: 0.1, 2: 0.09, 3: 0.5 }
export const EARLY_RECRUIT_MIN_SECONDS = 15

/** 套用前期徵兵壓緊：只縮短，不放大；Lv.1–2 保底 15 秒，Lv.4+ 原值不變。 */
export function earlyRecruitSeconds(baseSeconds: number, barrackLevel: number): number {
  if (!Number.isFinite(baseSeconds) || baseSeconds <= 0) return Math.max(0, Math.round(baseSeconds || 0))
  const lv = Math.max(1, Math.round(barrackLevel || 1))
  const mult = EARLY_RECRUIT_SPEED_MULT[lv] ?? 1
  const seconds = Math.max(1, Math.round(baseSeconds * mult))
  return lv <= 2 ? Math.max(EARLY_RECRUIT_MIN_SECONDS, seconds) : seconds
}

export type ResourceBag = Record<"coin" | "food" | "wood" | "iron" | "stone", number>
export type StagePacingId = "s_yecun" | "s_shankou" | "s_qinying"

export interface StagePacingDef {
  id: StagePacingId
  /** 典型出戰編制（用於估算戰損補兵成本；每百人成本對齊 WP-60C RECRUIT_PRICE）。 */
  expectedArmy: ReadonlyArray<{ unit: "blade" | "bow" | "shield"; men: number }>
  /** 預期戰損比例。 */
  lossPct: number
  /** 首次通關資源禮包（程式層直入，允許突破倉容）。 */
  firstClear: ResourceBag
  /** 重打／一鍵掃蕩定額資源掉落（本身已 ≥ 預期戰損補兵成本 × 1.8）。 */
  repeatDrop: ResourceBag
}

/** 資源折算刀幣值（1:1 保守口徑；保證以最嚴口徑都達標）。 */
export const RESOURCE_COIN_VALUE: Readonly<Record<keyof ResourceBag, number>> = {
  coin: 1,
  food: 1,
  wood: 1,
  iron: 1,
  stone: 1,
}

/** 每百人補兵總成本（刀幣等值），對齊 WP-60C RECRUIT_PRICE（刀 700+700／弓 800+400+400／盾 1,100+600+280+420）。 */
const REPLENISH_PER_100: Readonly<Record<"blade" | "bow" | "shield", number>> = {
  blade: 1400,
  bow: 1600,
  shield: 2400,
}

/**
 * WP-62C：S1–S3 首通木／石／鐵收窄 40%（刀幣與糧草全額保留）。
 * 早期首通不再一次送滿建材，四田（農田／森林／石窟／礦山）升級因此有實際動機；
 * 禮包仍直接入賬、允許突破倉容上限（overflow-safe），S1→S2 零空窗守衛照舊成立。
 */
export const FIRST_CLEAR_RESOURCE_TRIM = 0.4

/**
 * WP-62C：四田升級完工「即時收成」＝新等級 15 分鐘產量（每小時產速 ÷ 4）。
 * 在線完工、離線完工同走同一入帳路徑，且不受倉容封頂吞掉。
 */
export const INSTANT_HARVEST_HOURS = 0.25

/** 以每小時產速換算即時收成（四捨五入至整數）。 */
export function instantHarvestGain(hourlyRate: number): number {
  const rate = Number.isFinite(hourlyRate) && hourlyRate > 0 ? hourlyRate : 0
  return Math.round(rate * INSTANT_HARVEST_HOURS)
}

/** WP-62A／WP-62C：S1–S3 首通禮包／重打掃蕩掉落表。 */
export const STAGE_PACING: Readonly<Record<StagePacingId, StagePacingDef>> = {
  s_yecun: {
    id: "s_yecun",
    expectedArmy: [{ unit: "blade", men: 100 }],
    lossPct: 0.4,
    // WP-62C：木 1,800→1,050、石 1,200→700、鐵 1,000→600（刀幣／糧草不變）。
    firstClear: { coin: 2800, food: 1800, wood: 1050, iron: 600, stone: 700 },
    repeatDrop: { coin: 400, food: 400, wood: 300, iron: 150, stone: 200 },
  },
  s_shankou: {
    id: "s_shankou",
    // 執行期敵軍 170（stageScale P0 覆寫 30+60+80），預期出戰 100 刀＋70 弓。
    expectedArmy: [{ unit: "blade", men: 100 }, { unit: "bow", men: 70 }],
    lossPct: 0.4,
    // WP-62C：木 3,500→2,100、石 2,500→1,500、鐵 2,000→1,200（刀幣／糧草不變）。
    firstClear: { coin: 5500, food: 3500, wood: 2100, iron: 1200, stone: 1500 },
    repeatDrop: { coin: 1000, food: 800, wood: 600, iron: 350, stone: 450 },
  },
  s_qinying: {
    id: "s_qinying",
    expectedArmy: [
      { unit: "blade", men: 280 },
      { unit: "bow", men: 160 },
      { unit: "shield", men: 80 },
    ],
    lossPct: 0.4,
    // WP-62C：木 5,500→3,300、石 4,200→2,500、鐵 3,500→2,100（刀幣／糧草不變）。
    firstClear: { coin: 9000, food: 5500, wood: 3300, iron: 2100, stone: 2500 },
    repeatDrop: { coin: 2000, food: 1600, wood: 1200, iron: 800, stone: 950 },
  },
}

export function stagePacingOf(stageId: string): StagePacingDef | null {
  return (STAGE_PACING as Record<string, StagePacingDef | undefined>)[stageId] ?? null
}

/** 某關預期戰損補兵成本（刀幣等值）。 */
export function stageExpectedReplenishCost(stageId: string): number {
  const def = stagePacingOf(stageId)
  if (!def) return 0
  let cost = 0
  for (const row of def.expectedArmy) {
    cost += (row.men * def.lossPct * REPLENISH_PER_100[row.unit]) / 100
  }
  return Math.round(cost)
}

/** 資源包折算刀幣總值。 */
export function resourceBagValue(bag: Partial<ResourceBag>): number {
  let total = 0
  for (const key of Object.keys(RESOURCE_COIN_VALUE) as (keyof ResourceBag)[]) {
    total += (bag[key] ?? 0) * RESOURCE_COIN_VALUE[key]
  }
  return total
}

/** 重打／掃蕩掉落總值（repeatDrop 本身；另加戰場既有戰利品只會更高）。 */
export function stageRepeatDropValue(stageId: string): number {
  const def = stagePacingOf(stageId)
  return def ? resourceBagValue(def.repeatDrop) : 0
}

/** 重打／掃蕩淨賺保證倍率。 */
export const STAGE_REPEAT_NET_MULTIPLIER = 1.8

/** 首通資源禮包（未列關卡回 null）。 */
export function stageFirstClearPack(stageId: string): ResourceBag | null {
  const def = stagePacingOf(stageId)
  return def ? { ...def.firstClear } : null
}

/** 重打／掃蕩資源掉落（未列關卡回 null）。 */
export function stageRepeatDrop(stageId: string): ResourceBag | null {
  const def = stagePacingOf(stageId)
  return def ? { ...def.repeatDrop } : null
}

/** S1–S3 出戰門檻（建議總帶兵＝該關敵軍總兵量；供 S1→S2 資源守衛引用）。 */
export const STAGE_FIELD_THRESHOLD: Readonly<Record<StagePacingId, number>> = {
  s_yecun: 80,
  s_shankou: 170,
  s_qinying: 520,
}
