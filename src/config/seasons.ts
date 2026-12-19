/**
 * WP-50 城池四季循環（純函式天時模組，零外部依賴）。
 *
 * 固定節奏：春 → 夏 → 秋 → 冬，每 6 小時換一季，24 小時完整輪迴一次。
 * 離線歸來按時間戳直接換算，無需額外計時器輪詢。
 */

export type Season = "spring" | "summer" | "autumn" | "winter"

export const SEASONS: readonly Season[] = ["spring", "summer", "autumn", "winter"] as const

/** 單季持續時間：6 小時（毫秒）。 */
export const SEASON_DURATION_MS = 6 * 3600 * 1000

/** 四季完整輪迴：24 小時（毫秒）。 */
export const SEASON_CYCLE_MS = SEASON_DURATION_MS * SEASONS.length

export interface SeasonMeta {
  id: Season
  shortName: string
  glyph: string
  subtitle: string
  title: string
  summary: string
  effects: readonly string[]
}

export interface SeasonModifiers {
  foodProdMult: number
  popGrowthMult: number
  recruitTimeMult: number
  recruitFoodCostMult: number
  expeditionSpiritCostMult: number
  marketRateMult: number
  coinTaxMult: number
  siegeDefenseBonus: number
}

export const SEASON_META: Readonly<Record<Season, SeasonMeta>> = {
  spring: {
    id: "spring",
    shortName: "春季",
    glyph: "春",
    subtitle: "萬物滋長",
    title: "春季 · 萬物滋長",
    summary: "農田糧食產出 +30%、民居人口增速 +20%",
    effects: ["農田糧食產出 +30%", "民居人口增速 +20%"],
  },
  summer: {
    id: "summer",
    shortName: "夏季",
    glyph: "夏",
    subtitle: "烈日行軍",
    title: "夏季 · 烈日行軍",
    summary: "徵兵工期 -15%、出征武將精神力消耗 -15%",
    effects: ["徵兵工期 -15%", "出征武將精神力消耗 -15%"],
  },
  autumn: {
    id: "autumn",
    shortName: "秋季",
    glyph: "秋",
    subtitle: "商旅雲集",
    title: "秋季 · 商旅雲集",
    summary: "市集兌換匯率優惠 +20%、收稅刀幣產出 +15%",
    effects: ["市集兌換匯率優惠 +20%", "收稅刀幣產出 +15%"],
  },
  winter: {
    id: "winter",
    shortName: "冬季",
    glyph: "冬",
    subtitle: "寒冬固守",
    title: "冬季 · 寒冬固守",
    summary: "北門城牆耐久與守城全軍減傷 +20%、徵兵耗糧 +15%",
    effects: ["北門城牆耐久與守城全軍減傷 +20%", "徵兵耗糧 +15%"],
  },
} as const

const NEUTRAL_MODIFIERS: SeasonModifiers = {
  foodProdMult: 1,
  popGrowthMult: 1,
  recruitTimeMult: 1,
  recruitFoodCostMult: 1,
  expeditionSpiritCostMult: 1,
  marketRateMult: 1,
  coinTaxMult: 1,
  siegeDefenseBonus: 0,
}

const SEASON_MODIFIERS: Readonly<Record<Season, SeasonModifiers>> = {
  spring: { ...NEUTRAL_MODIFIERS, foodProdMult: 1.3, popGrowthMult: 1.2 },
  summer: { ...NEUTRAL_MODIFIERS, recruitTimeMult: 0.85, expeditionSpiritCostMult: 0.85 },
  autumn: { ...NEUTRAL_MODIFIERS, marketRateMult: 1.2, coinTaxMult: 1.15 },
  winter: { ...NEUTRAL_MODIFIERS, siegeDefenseBonus: 0.2, recruitFoodCostMult: 1.15 },
}

export function isSeason(value: unknown): value is Season {
  return value === "spring" || value === "summer" || value === "autumn" || value === "winter"
}

export function nextSeasonOf(season: Season): Season {
  const index = SEASONS.indexOf(season)
  return SEASONS[(index + 1) % SEASONS.length] ?? "spring"
}

function cyclePosition(nowMs: number): number {
  const safe = Number.isFinite(nowMs) ? nowMs : 0
  return ((safe % SEASON_CYCLE_MS) + SEASON_CYCLE_MS) % SEASON_CYCLE_MS
}

/** 依時間戳取得當前天時；若傳入合法 `devOverrideSeason` 則優先回傳覆寫值。 */
export function getSeasonAt(nowMs: number, devOverrideSeason?: Season | null): Season {
  if (isSeason(devOverrideSeason)) return devOverrideSeason
  const slot = Math.floor(cyclePosition(nowMs) / SEASON_DURATION_MS) % SEASONS.length
  return SEASONS[slot] ?? "spring"
}

/** 格式化剩餘毫秒為 HH:MM:SS（未滿 1 秒進位至 1 秒，0 毫秒顯示 00:00:00）。 */
export function formatCountdownHMS(ms: number): string {
  const totalSec = ms <= 0 ? 0 : Math.ceil(ms / 1000)
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  return [h, m, s].map((part) => String(part).padStart(2, "0")).join(":")
}

/** 計算距離下一季切換之倒數資訊。 */
export function getNextSeasonCountdown(
  nowMs: number,
  devOverrideSeason?: Season | null,
): { nextSeason: Season; remainingMs: number; label: string } {
  const pos = cyclePosition(nowMs)
  const slot = Math.floor(pos / SEASON_DURATION_MS) % SEASONS.length
  const elapsedInSlot = pos - slot * SEASON_DURATION_MS
  const remainingMs = Math.max(0, SEASON_DURATION_MS - elapsedInSlot)
  const current = isSeason(devOverrideSeason) ? devOverrideSeason : (SEASONS[slot] ?? "spring")
  const nextSeason = nextSeasonOf(current)
  return {
    nextSeason,
    remainingMs,
    label: `距${SEASON_META[nextSeason].shortName}還餘 ${formatCountdownHMS(remainingMs)}`,
  }
}

/** 取得指定季節之統一倍率表（永遠回傳完整物件拷貝）。 */
/**
 * WP-53B：四季數值加成暫時停用，等「起神壇」建成後才恢復。
 * false 時 getSeasonModifiers 一律回中性值；季節名稱、倒數、天色照舊運作，
 * 原倍率表完整保留，日後把此開關扳 true 即原樣復活（接口零刪除）。
 */
/** WP-53B 全局暫停旗標保留給舊測試；WP-55B 起改由起神壇是否建成逐局開關。 */
export const SEASON_MODIFIERS_ACTIVE = false

let altarSeasonBoost = SEASON_MODIFIERS_ACTIVE

/** WP-55B：由主城／引擎按 `internal.altarBuilt` 同步；未建神壇一律中性。 */
export function syncSeasonBoost(active: boolean): void {
  altarSeasonBoost = active
}

export function seasonBoostActive(): boolean {
  return altarSeasonBoost
}

/**
 * WP-57B：神壇等級放大四季加成幅度（Lv.1 → Lv.5 線性 1.0× → 1.6×）。
 * 只放大「偏離 1 的部分」，中性倍率（1）永遠維持 1，不會無中生有加成。
 */
export const ALTAR_SEASON_AMPLITUDE: readonly number[] = [1, 1.15, 1.3, 1.45, 1.6] as const

/** 神壇等級 → 四季加成幅度（未建＝1，等級超界一律夾在 1–5）。 */
export function altarSeasonAmplitude(level: number): number {
  const safe = Number.isFinite(level) ? Math.floor(level) : 0
  if (safe <= 0) return 1
  const index = Math.min(ALTAR_SEASON_AMPLITUDE.length, safe) - 1
  return ALTAR_SEASON_AMPLITUDE[index] ?? 1
}

let altarAmplitude = 1

/** WP-57B：由主城／引擎按 `internal.altarLevel` 同步。 */
export function syncAltarAmplitude(level: number): void {
  altarAmplitude = altarSeasonAmplitude(level)
}

export function seasonAmplitude(): number {
  return altarAmplitude
}

/** WP-57B：「祈天轉季」累計轉季數（每次 +1 季），由引擎／主城同步。 */
let altarSeasonShift = 0

export function syncSeasonShift(shift: number): void {
  const safe = Number.isFinite(shift) ? Math.floor(shift) : 0
  altarSeasonShift = ((safe % SEASONS.length) + SEASONS.length) % SEASONS.length
}

export function seasonShiftCount(): number {
  return altarSeasonShift
}

/** 把天時往後推 `shift` 季（四季循環，負數亦安全）。 */
export function shiftSeason(season: Season, shift: number = altarSeasonShift): Season {
  const safe = Number.isFinite(shift) ? Math.floor(shift) : 0
  const index = SEASONS.indexOf(season)
  if (index < 0) return season
  const size = SEASONS.length
  return SEASONS[(((index + safe) % size) + size) % size] ?? season
}

function scaleModifiers(base: SeasonModifiers, amplitude: number): SeasonModifiers {
  if (amplitude === 1) return { ...base }
  const scale = (value: number) => 1 + (value - 1) * amplitude
  return {
    foodProdMult: scale(base.foodProdMult),
    popGrowthMult: scale(base.popGrowthMult),
    recruitTimeMult: scale(base.recruitTimeMult),
    recruitFoodCostMult: scale(base.recruitFoodCostMult),
    expeditionSpiritCostMult: scale(base.expeditionSpiritCostMult),
    marketRateMult: scale(base.marketRateMult),
    coinTaxMult: scale(base.coinTaxMult),
    siegeDefenseBonus: base.siegeDefenseBonus * amplitude,
  }
}

export function getSeasonModifiers(season: Season): SeasonModifiers {
  if (!altarSeasonBoost) return { ...NEUTRAL_MODIFIERS }
  return scaleModifiers(SEASON_MODIFIERS[season], altarAmplitude)
}

/** 計算套用天時後的出征技能精神力消耗（正數保底 1，零消耗技能仍為 0）。 */
export function calcExpeditionSpiritCost(baseCost: number, season?: Season | null): number {
  if (!Number.isFinite(baseCost) || baseCost <= 0) return 0
  const mult = isSeason(season) ? getSeasonModifiers(season).expeditionSpiritCostMult : 1
  return Math.max(1, Math.round(baseCost * mult))
}
