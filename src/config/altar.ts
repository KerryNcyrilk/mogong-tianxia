/**
 * WP-55B：起神壇。
 *
 * 神壇唔入 `FACILITIES`／`LATE_FACILITY_IDS`：登記表同 `data/cityLayoutV3.json`
 * 嘅 17 個熱區嚴格一對一（紅線檔唔改），神壇係 WP-53B 預留、WP-55B 落地嘅
 * 額外特殊建築，熱區由 `V3WorldLayer` 以 UI 疊層畫，唔佔校準資料。
 */

import type { ProgressionInput } from "./progression.ts"

export const ALTAR = {
  id: "altar",
  label: "起神壇",
  /** WP-59A／WP-59C：官府 Lv.6 解鎖（測試全開時不受官府等級限制）。 */
  unlockGov: 6,
  cost: { coin: 6000, wood: 800, stone: 600, iron: 200 },
  seconds: 300,
} as const

export function altarUnlocked(progression: ProgressionInput | undefined, govLevel: number): boolean {
  // WP-59A：測試全開（?dev=1 右上角「測試全開」）一律亮出神壇熱區，
  // 否則官府 Lv.3 開全開時仍然見唔到起神壇。
  if (progression?.testUnlockAll) return true
  if (!progression) return Math.max(1, Math.round(govLevel)) >= ALTAR.unlockGov
  if (!progression.tutorialCompleted) return false
  return Math.max(1, Math.round(progression.govLevel)) >= ALTAR.unlockGov
}

export function altarLockNotice(progression: ProgressionInput | undefined, govLevel: number): string {
  if (progression && !progression.tutorialCompleted) return "🔒 未解鎖：完成新手引導後開啟"
  const gov = progression ? progression.govLevel : govLevel
  return `🔒 未解鎖：官府 Lv.${ALTAR.unlockGov}（現 Lv.${Math.max(1, Math.round(gov))}）`
}

/* ───────────────────────── WP-57B：起神壇深化玩法 ───────────────────────── */

import type { InternalState, ResourceKey } from "../internal/types.ts"
import type { RosterState } from "../general/types.ts"
import { grantItems } from "../general/treasury.ts"
import { altarSeasonAmplitude, syncAltarAmplitude, syncSeasonBoost, syncSeasonShift } from "./seasons.ts"

export { altarSeasonAmplitude }

/**
 * WP-57B：神壇熱區框（核心底圖 2496×1440 座標）。
 * 對位主城「石階青銅鼎紅瓦祭殿庭院」：青銅鼎中心約 (2028, 498)，庭院石階範圍約
 * x 1965–2130、y 478–572；刻意收在池塘熱區（x ≥ 2138）左側，避免誤觸。
 */
export const ALTAR_HOTSPOT = { x: 1965, y: 478, w: 165, h: 94 } as const

/** 神壇最高等級。 */
export const ALTAR_MAX_LEVEL = 5

/** Lv.2–Lv.5 逐級造價與建造工時（Lv.1 沿用 `ALTAR.cost`／`ALTAR.seconds`）。 */
export const ALTAR_UPGRADES: Readonly<Record<number, { cost: Partial<Record<ResourceKey, number>>; seconds: number }>> = {
  2: { cost: { coin: 9000, wood: 1200, stone: 900, iron: 300 }, seconds: 600 },
  3: { cost: { coin: 14000, wood: 1800, stone: 1400, iron: 500 }, seconds: 900 },
  4: { cost: { coin: 20000, wood: 2600, stone: 2000, iron: 800 }, seconds: 1200 },
  5: { cost: { coin: 28000, wood: 3600, stone: 2800, iron: 1200 }, seconds: 1800 },
} as const

/** 升到 `nextLevel`（1–5）所需之造價與建造工時。 */
export function altarUpgradeSpec(nextLevel: number): { cost: Partial<Record<ResourceKey, number>>; seconds: number } {
  if (nextLevel <= 1) return { cost: { ...ALTAR.cost }, seconds: ALTAR.seconds }
  const spec = ALTAR_UPGRADES[nextLevel]
  return spec ? { cost: { ...spec.cost }, seconds: spec.seconds } : { cost: {}, seconds: 0 }
}

/** 神壇現時等級（舊存檔只有 `altarBuilt` 者視為 Lv.1）。 */
export function altarLevelOf(state: Pick<InternalState, "altarBuilt" | "altarLevel"> | null | undefined): number {
  if (!state) return 0
  const raw = Number(state.altarLevel)
  if (Number.isFinite(raw) && raw > 0) return Math.min(ALTAR_MAX_LEVEL, Math.floor(raw))
  return state.altarBuilt === true ? 1 : 0
}

/* ── 祈天轉季（Lv.3 解鎖）── */

export const ALTAR_PRAYER = {
  unlockLevel: 3,
  /** 冷卻 4 小時（牆鐘持久化）。 */
  cooldownMs: 4 * 3600 * 1000,
  cost: { food: 600, wood: 300, stone: 300 } as Partial<Record<ResourceKey, number>>,
} as const

/** 上次祈天後可再次祈天的牆鐘時間。 */
export function prayerReadyAt(state: Pick<InternalState, "altarPrayerAt"> | null | undefined): number {
  const at = Number(state?.altarPrayerAt)
  return (Number.isFinite(at) ? at : 0) + ALTAR_PRAYER.cooldownMs
}

export type AltarReason = "locked" | "cooldown" | "not-enough-resource" | "not-built" | "incense-not-full" | "max-level"

export function canPray(
  state: InternalState,
  nowMs: number,
): { ok: boolean; reason?: AltarReason; remainingMs: number } {
  const level = altarLevelOf(state)
  if (level < ALTAR_PRAYER.unlockLevel) return { ok: false, reason: "locked", remainingMs: 0 }
  const remainingMs = Math.max(0, prayerReadyAt(state) - nowMs)
  if (remainingMs > 0) return { ok: false, reason: "cooldown", remainingMs }
  const enough = Object.entries(ALTAR_PRAYER.cost).every(([key, amount]) => state.resources[key as ResourceKey] >= (amount ?? 0))
  if (!enough) return { ok: false, reason: "not-enough-resource", remainingMs: 0 }
  return { ok: true, remainingMs: 0 }
}

/** 祈天轉季：扣祭品、累計轉季 +1、寫入牆鐘冷卻。 */
export function pray(state: InternalState, nowMs: number): { state: InternalState; ok: boolean; reason?: AltarReason } {
  const check = canPray(state, nowMs)
  if (!check.ok) return { state, ok: false, reason: check.reason }
  const next: InternalState = { ...state, resources: { ...state.resources }, altarPrayerAt: nowMs }
  for (const [key, amount] of Object.entries(ALTAR_PRAYER.cost)) {
    next.resources[key as ResourceKey] -= amount ?? 0
  }
  next.altarSeasonShift = Math.max(0, Math.floor(Number(next.altarSeasonShift) || 0)) + 1
  return { state: next, ok: true }
}

/* ── 香火獻祭（Lv.4–5 解鎖）── */

export const ALTAR_INCENSE = {
  /** Lv.4 起可奉獻與兌換寶庫道具。 */
  unlockLevel: 4,
  /** Lv.5 起可啟動神獸祝福。 */
  blessingUnlockLevel: 5,
  /** 香火值滿格。 */
  full: 1000,
  /** 每次奉獻的資源量與可得香火值。 */
  offer: { food: 1000, wood: 1000, stone: 1000 } as Partial<Record<ResourceKey, number>>,
  gain: 100,
} as const

export type IncenseKey = "food" | "wood" | "stone"

export function incenseValueOf(state: Pick<InternalState, "altarIncense"> | null | undefined): number {
  const raw = Number(state?.altarIncense)
  if (!Number.isFinite(raw) || raw <= 0) return 0
  return Math.min(ALTAR_INCENSE.full, Math.floor(raw))
}

/** 奉獻一次（1,000 單位）糧／木／石，累積香火值。 */
export function offerIncense(state: InternalState, key: IncenseKey): { state: InternalState; ok: boolean; reason?: AltarReason; gained: number } {
  if (altarLevelOf(state) < ALTAR_INCENSE.unlockLevel) return { state, ok: false, reason: "locked", gained: 0 }
  const before = incenseValueOf(state)
  const after = Math.min(ALTAR_INCENSE.full, before + ALTAR_INCENSE.gain)
  const gained = after - before
  if (gained <= 0) return { state, ok: false, reason: "max-level", gained: 0 }
  const amount = ALTAR_INCENSE.offer[key] ?? 0
  if (amount <= 0) return { state, ok: false, reason: "not-enough-resource", gained: 0 }
  if (state.resources[key] < amount) return { state, ok: false, reason: "not-enough-resource", gained: 0 }
  return {
    state: { ...state, resources: { ...state.resources, [key]: state.resources[key] - amount }, altarIncense: after },
    ok: true,
    gained,
  }
}

export interface AltarRedeemOption {
  id: string
  label: string
  desc: string
  itemId?: string
  itemCount?: number
  jade?: number
}

/** 香火滿格可兌換之寶庫道具／玉石（全部接既有寶庫與資源系統）。 */
export const ALTAR_REDEEM_OPTIONS: readonly AltarRedeemOption[] = [
  { id: "rush", label: "急築令 ×2", desc: "頒於營造或徵兵隊列，每枚扣減十五分鐘建造工時。", itemId: "item_rush_order", itemCount: 2 },
  { id: "shard", label: "百煉精鐵碎片 ×15", desc: "工坊定向鍛造之材，集齊即可指定品階打造兵甲。", itemId: "item_iron_shard", itemCount: 15 },
  { id: "jade", label: "玉石 ×300", desc: "入庫玉石三百，可用於寶庫兌換與增開營造隊列。", jade: 300 },
] as const

/** 神獸祝福：指定兵種於時限內攻防加成（接既有兵種加成路徑 `buildSquads`）。 */
export const ALTAR_BLESSING = {
  unlockLevel: 5,
  durationMs: 24 * 3600 * 1000,
  atk: 0.1,
  def: 0.1,
} as const

export type BlessingUnit = "cavalry" | "blade" | "beast" | "bow" | "scholar" | "halberd" | "shield"

export const ALTAR_BLESSING_UNITS: readonly { id: BlessingUnit; label: string }[] = [
  { id: "cavalry", label: "騎兵" },
  { id: "blade", label: "刀兵" },
  { id: "beast", label: "神獸" },
  { id: "bow", label: "弓兵" },
  { id: "scholar", label: "策士" },
  { id: "halberd", label: "戟兵" },
  { id: "shield", label: "盾兵" },
] as const

export function blessingOf(
  state: Pick<InternalState, "altarBlessing"> | null | undefined,
  nowMs: number,
): { unit: BlessingUnit; atk: number; def: number; remainingMs: number } | null {
  const raw = state?.altarBlessing
  if (!raw || typeof raw !== "object") return null
  const until = Number(raw.until)
  if (!Number.isFinite(until) || until <= nowMs) return null
  return { unit: raw.unit as BlessingUnit, atk: ALTAR_BLESSING.atk, def: ALTAR_BLESSING.def, remainingMs: until - nowMs }
}

/** 香火滿格時兌換：道具入寶庫（roster）、玉石入內政資源；成功即清空香火值。 */
export function redeemIncense(
  state: InternalState,
  roster: RosterState,
  optionId: string,
): { state: InternalState; roster: RosterState; ok: boolean; reason?: AltarReason } {
  if (altarLevelOf(state) < ALTAR_INCENSE.unlockLevel) return { state, roster, ok: false, reason: "locked" }
  if (incenseValueOf(state) < ALTAR_INCENSE.full) return { state, roster, ok: false, reason: "incense-not-full" }
  const option = ALTAR_REDEEM_OPTIONS.find((item) => item.id === optionId)
  if (!option) return { state, roster, ok: false, reason: "incense-not-full" }
  const nextState: InternalState = { ...state, altarIncense: 0 }
  let nextRoster = roster
  if (option.itemId && option.itemCount) nextRoster = grantItems(roster, option.itemId, option.itemCount)
  if (option.jade) {
    nextState.resources = { ...state.resources, jade: (state.resources.jade ?? 0) + option.jade }
  }
  return { state: nextState, roster: nextRoster, ok: true }
}

/** 啟動神獸祝福（Lv.5）：指定兵種於 24 小時內攻防 +10%，覆蓋舊祝福。 */
export function activateBlessing(
  state: InternalState,
  unit: BlessingUnit,
  nowMs: number,
): { state: InternalState; ok: boolean; reason?: AltarReason } {
  if (altarLevelOf(state) < ALTAR_BLESSING.unlockLevel) return { state, ok: false, reason: "locked" }
  if (incenseValueOf(state) < ALTAR_INCENSE.full) return { state, ok: false, reason: "incense-not-full" }
  return {
    state: { ...state, altarIncense: 0, altarBlessing: { unit, until: nowMs + ALTAR_BLESSING.durationMs } },
    ok: true,
  }
}

/** 新局重置：清掉模組層天時快取（轉季偏移／幅度），由 `resetNewGameProgress` 呼叫。 */
export function resetAltarSeasonCache(): void {
  syncAltarSeasonCache(null)
}

/** 由引擎／主城同步神壇對天時的影響（幅度＋轉季偏移）。 */
export function syncAltarSeasonCache(state: Pick<InternalState, "altarBuilt" | "altarLevel" | "altarSeasonShift"> | null): void {
  syncSeasonBoost(state ? state.altarBuilt === true || altarLevelOf(state) > 0 : false)
  syncAltarAmplitude(state ? altarLevelOf(state) : 0)
  syncSeasonShift(state ? Number(state.altarSeasonShift) || 0 : 0)
}
