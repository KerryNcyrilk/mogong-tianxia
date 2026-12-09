/**
 * WP-19 內政經濟底座（單一真相）。
 *
 * 一次定義：徵兵工期、刀幣儲存上限、民居城稅、徵兵營儲兵上限、北門城牆耐久／減傷、九階俸祿。
 * 全部係純函數 + 兩個 localStorage 時間戳，唔改任何紅線檔。
 */
import { facilityLevel } from "./facilities.ts"
import { barrackSpeedMul, RECRUIT_BATCH_CAP_SECONDS } from "./troopCaps.ts"
import { getSeasonModifiers, isSeason, type Season } from "./seasons.ts"

/** 單兵基礎耗時（秒）：步／戟／弓 1.5、盾 2、騎 3、學者 4、神獸 15。 */
export const RECRUIT_SECONDS: Readonly<Record<string, number>> = {
  blade: 1.5,
  halberd: 1.5,
  bow: 1.5,
  shield: 2,
  cavalry: 3,
  scholar: 4,
  beast: 15,
}

/** 點兵場每級縮短徵兵工期 3.5%，Lv.20 封頂 −66.5%。 */
export const DRILL_SPEED_PER_LEVEL = 0.035
export const DRILL_SPEED_FLOOR = 0.335

export function drillSpeed(drillLevel: number): number {
  const lv = Math.max(1, Math.round(drillLevel))
  return Math.max(DRILL_SPEED_FLOOR, 1 - DRILL_SPEED_PER_LEVEL * (lv - 1))
}

/** 徵兵總工期（秒，最少 1 秒）；WP-32C：徵兵營每級再縮 3%，封頂 −50%；WP-50：夏季 -15%；WP-48A：奇遇徵兵加速增益。 */
export function recruitSeconds(
  unit: string,
  men: number,
  drillLevel = 1,
  barrackLevel = 1,
  season?: Season | null,
  eventRecruitTimeMult = 1,
): number {
  const per = RECRUIT_SECONDS[unit] ?? 2
  const base = (per * Math.max(0, Math.floor(men))) / drillSpeed(drillLevel)
  const seasonMult = isSeason(season) ? getSeasonModifiers(season).recruitTimeMult : 1
  const buffMult = Number.isFinite(eventRecruitTimeMult) && eventRecruitTimeMult > 0 ? eventRecruitTimeMult : 1
  const seconds = Math.max(1, Math.round(base * barrackSpeedMul(barrackLevel) * seasonMult * buffMult))
  // WP-59D：單批時間封頂，後期千軍萬馬亦唔會卡同一個批次。
  return Math.min(seconds, RECRUIT_BATCH_CAP_SECONDS)
}

/**
 * WP-57A：四項基礎資源（糧／木／鐵／石）倉容上限（單一真相）。
 *
 * 舊版用 `data/internal.json` 的 `cap.base + cap.unit × levels` 並以「資源等級鏡像」
 * 當 levels；`createState()` 會把鏡像種子成 `cap.levels`（70），故 Lv.1 開局即算出
 * 2 + 900×70 = 63,002。改為由資源建築等級與官府等級決定：
 * Lv.1 農田／森林／礦山／石窟 + 官府 Lv.1 = 12,000；其後每級資源建築 +6,000、每級官府 +4,000。
 */
export const RESOURCE_CAP_BASE = 12000
export const RESOURCE_CAP_PER_FACILITY_LEVEL = 6000
export const RESOURCE_CAP_PER_GOV_LEVEL = 4000

/** 資源鍵 → 產出該資源的建築 id。 */
export const RESOURCE_FACILITY: Readonly<Record<string, string>> = {
  food: "farm",
  wood: "forest",
  iron: "mine",
  stone: "quarry",
}

export function resourceStorageCap(key: string, levels: Readonly<Record<string, number>>): number {
  const facility = RESOURCE_FACILITY[key]
  if (!facility) return Number.POSITIVE_INFINITY
  const lv = facilityLevel(levels as Record<string, number>, facility)
  const gov = facilityLevel(levels as Record<string, number>, "gov")
  return (
    RESOURCE_CAP_BASE +
    RESOURCE_CAP_PER_FACILITY_LEVEL * Math.max(0, lv - 1) +
    RESOURCE_CAP_PER_GOV_LEVEL * Math.max(0, gov - 1)
  )
}

/** 民居每升 1 級 +25,000 刀幣儲存上限（Lv.1 即有 25,000）。 */
export const COIN_CAP_PER_HOUSE_LEVEL = 25000

export function coinCapFor(houseLevel: number): number {
  return COIN_CAP_PER_HOUSE_LEVEL * Math.max(1, Math.round(houseLevel))
}

/** 城稅：每 4 小時一筆，金額 = 民居 Lv × 350，最多囤 12 小時（3 筆）。 */
export const TAX_INTERVAL_HOURS = 4
export const TAX_MAX_BATCHES = 3

export function taxPerBatch(houseLevel: number, season?: Season | null, eventCoinTaxMult = 1): number {
  const base = Math.max(0, Math.round(houseLevel)) * 350
  const mult = isSeason(season) ? getSeasonModifiers(season).coinTaxMult : 1
  const buffMult = Number.isFinite(eventCoinTaxMult) && eventCoinTaxMult > 0 ? eventCoinTaxMult : 1
  return Math.round(base * mult * buffMult)
}

export function taxClaimable(
  houseLevel: number,
  lastClaimAt: number,
  now = Date.now(),
  season?: Season | null,
  eventCoinTaxMult = 1,
): { batches: number; coin: number; accrueHours: number } {
  const elapsed = Math.max(0, now - lastClaimAt) / 3_600_000
  const accrueHours = Math.min(TAX_MAX_BATCHES * TAX_INTERVAL_HOURS, elapsed)
  const batches = Math.min(TAX_MAX_BATCHES, Math.floor(accrueHours / TAX_INTERVAL_HOURS))
  return { batches, coin: batches * taxPerBatch(houseLevel, season, eventCoinTaxMult), accrueHours }
}

/** 徵兵營儲兵上限：2,000 + (Lv−1) × 1,200（Lv.25 = 30,800）。 */
export const BARRACK_BASE_CAP = 2000
/** 開局七行已有 3,961 兵：Lv.1 下限設 4,000，避免「一入住即滿倉鎖死」。 */
export const BARRACK_START_FLOOR = 4000

export function barrackCapFor(level: number): number {
  const lv = Math.max(1, Math.round(level))
  return Math.max(BARRACK_START_FLOOR, BARRACK_BASE_CAP + (lv - 1) * 1200)
}

/** 北門城牆耐久：1,000 × Lv^1.45（取整）。 */
export function wallDurability(level: number): number {
  return Math.round(1000 * Math.pow(Math.max(1, Math.round(level)), 1.45))
}

/** 守城減傷：每級 +2.5%，封頂 50%（Lv.20）。 */
export function wallReduction(level: number): number {
  return Math.min(0.5, 0.025 * Math.max(0, Math.round(level)))
}

/** 九階俸祿：聲望門檻 → 爵位、每日刀幣／玉石。 */
export interface PeerageRow {
  rank: number
  name: string
  prestige: number
  coin: number
  jade: number
}

export const PEERAGES: readonly PeerageRow[] = [
  { rank: 0, name: "平民", prestige: 0, coin: 200, jade: 1 },
  { rank: 1, name: "里正", prestige: 600, coin: 350, jade: 2 },
  { rank: 2, name: "亭長", prestige: 1200, coin: 550, jade: 3 },
  { rank: 3, name: "縣令", prestige: 2000, coin: 800, jade: 4 },
  { rank: 4, name: "郡守", prestige: 3200, coin: 1150, jade: 6 },
  { rank: 5, name: "將軍", prestige: 4800, coin: 1600, jade: 8 },
  { rank: 6, name: "列侯", prestige: 6800, coin: 2200, jade: 11 },
  { rank: 7, name: "王", prestige: 9200, coin: 3000, jade: 15 },
  { rank: 8, name: "始皇帝", prestige: 12000, coin: 4000, jade: 20 },
]

export function peerageOf(prestige: number): PeerageRow {
  let row = PEERAGES[0]
  for (const item of PEERAGES) if (prestige >= item.prestige) row = item
  return row
}

/** 本地日期鍵（YYYY-MM-DD），用於每日俸祿與一次性領取。 */
export function dayKey(now = Date.now()): string {
  const date = new Date(now)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

const TAX_KEY = "mogong.coinTax.v1"
const SALARY_KEY = "mogong.salary.v1"

function readNumber(key: string, fallback: number): number {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return fallback
    const parsed = Number(JSON.parse(raw))
    return Number.isFinite(parsed) ? parsed : fallback
  } catch {
    return fallback
  }
}

function writeValue(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // 私隱模式／quota 失敗時只保留記憶體值。
  }
}

let taxStamp = typeof window === "undefined" ? Date.now() : readNumber(TAX_KEY, Date.now())
let salaryDay = ""
try {
  salaryDay = typeof window === "undefined" ? "" : String(JSON.parse(window.localStorage.getItem(SALARY_KEY) ?? '""'))
} catch {
  salaryDay = ""
}

export function readTaxStamp(): number {
  return taxStamp
}

/** 收稅：回傳本次可收金額，並把時間戳推進到「已收批次對應的現在」。 */
export function collectTax(
  houseLevel: number,
  now = Date.now(),
  season?: Season | null,
  eventCoinTaxMult = 1,
): { coin: number; batches: number } {
  const state = taxClaimable(houseLevel, taxStamp, now, season, eventCoinTaxMult)
  if (state.batches <= 0) return { coin: 0, batches: 0 }
  taxStamp = now
  writeValue(TAX_KEY, taxStamp)
  return { coin: state.coin, batches: state.batches }
}

export function readSalaryDay(): string {
  return salaryDay
}

/** 領當日俸祿：同一日只可一次。 */
export function claimSalary(rank: number, day = dayKey()): { ok: boolean; coin: number; jade: number } {
  const row = PEERAGES.find((item) => item.rank === rank) ?? PEERAGES[0]
  if (salaryDay === day) return { ok: false, coin: 0, jade: 0 }
  salaryDay = day
  writeValue(SALARY_KEY, salaryDay)
  return { ok: true, coin: row.coin, jade: row.jade }
}

/** 測試用：重置兩個時間戳。 */
export function resetEconomyForTest(now = Date.now()): void {
  taxStamp = now
  salaryDay = ""
}
