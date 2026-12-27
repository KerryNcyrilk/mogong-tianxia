/**
 * WP-18 設施管理底座（單一真相表）。
 *
 * 一次定義全城 17 棟設施：解鎖條件、等級上限公式、成本／建造工時基準、產出曲線、聲望獎勵。
 * 解鎖門檻一律對齊 `src/config/progression.ts` 的四階段（unlockGov 只作官府等級下限）。
 * 唔改任何紅線檔（data/units.json、data/stages.json、public/art/v3/**、data/cityLayout.json）；
 * data/internal.json 亦唔改：森林／礦山／石窟嘅建築定義喺呢度生成，運行時併入 INTERNAL_CONFIG。
 */
import {
  isTestUnlockAll,
  facilityUnlockInfo,
  type ProgressionInput,
} from "./progression.ts"
import { instantHarvestGain, resourceRateAt } from "./economyCurves.ts"
import { loadMonarchBonus, type MonarchBonus } from "./monarch.ts"

export type FacilityGroup = "gov" | "resource" | "population" | "military" | "special"

export interface FacilityDef {
  /** 與 data/cityLayoutV3.json 的 zone id 對齊（gate_n 即北門城牆）。 */
  id: string
  label: string
  group: FacilityGroup
  maxLevel: number
  /** 官府最少要幾級先解鎖（1 = 開局即有）。 */
  unlockGov: number
  /** 民居／官府我先計人口上限。 */
  popPerLevel?: number
  /** 四項資源設施的產出鍵與 Lv.1 每小時基礎值。 */
  product?: { key: "food" | "wood" | "iron" | "stone"; base: number }
  /** 升級基準成本（Lv.1 → Lv.2），之後走 wp13 的 buildCostForLevel 曲線。 */
  cost: Record<string, number>
  /** Lv.1 → Lv.2 基準建造工時（秒），每級 +15%（engine duration()）。 */
  seconds: number
  /** 用途說明（選填；目前供墨家書院等特殊建築在彈窗／隊列補充一句）。 */
  note?: string
}

/** 官府滿級。 */
export const GOV_MAX_LEVEL = 15

/**
 * 四項資源設施產出（WP-60C／WP-62A）：四資源共用 `economyCurves.ts` 的 RATE_CURVE，
 * WP-62A 前期提速：Lv.1 1,500 → Lv.2 2,400 → Lv.3 3,600；Lv.4 平滑過渡 3,600；
 * Lv.5 起接回 WP-60C 原表：Lv.5 3,600 → Lv.7 9,500 → Lv.10 30,000。
 */
export function productionPerHour(id: string, level: number): number {
  const def = FACILITIES.find((item) => item.id === id)
  if (!def?.product) return 0
  // WP-76：Lv.0＝未建，零產出（唔可以當 Lv.1 白送產能）。
  if (Math.round(level) <= 0) return 0
  const lv = Math.max(1, Math.min(def.maxLevel, Math.round(level)))
  return resourceRateAt(lv)
}

/** 升一級即刻多幾多每小時（用於升級彈窗「現階段 → 下階段（+Δ/時）」）。 */
export function productionDelta(id: string, nextLevel: number): number {
  return productionPerHour(id, nextLevel) - productionPerHour(id, nextLevel - 1)
}

/* ───────────────────── WP-62C：四田即時收成與官府軟前置 ───────────────────── */

/** 四田（資源田）：農田、森林、石窟、礦山。次序即官府條件區與提示的顯示次序。 */
export const RESOURCE_FIELD_IDS = ["farm", "forest", "quarry", "mine"] as const
export type ResourceFieldId = (typeof RESOURCE_FIELD_IDS)[number]

/** 是否四田之一。 */
export function isResourceField(id: string): id is ResourceFieldId {
  return (RESOURCE_FIELD_IDS as readonly string[]).includes(id)
}

/** 四田產出的資源鍵（糧／木／石／鐵）。 */
export function fieldProductKey(id: string): "food" | "wood" | "stone" | "iron" | null {
  const def = FACILITIES.find((item) => item.id === id)
  return def?.product?.key ?? null
}

/**
 * 四田升級完工即時收成：新等級 15 分鐘產量（`Math.round(newHourlyRate × 0.25)`）。
 * 非四田（含民居、官府等）回 0，唔會無中生有送資源。
 */
export function instantHarvestFor(id: string, nextLevel: number): number {
  if (!isResourceField(id)) return 0
  const level = Math.max(1, Math.round(nextLevel))
  return instantHarvestGain(productionPerHour(id, level))
}

/**
 * 官府軟前置：Lv.1→2 無前置（保 S1→S2 零空窗），Lv.2→3 需四田皆 Lv.2，Lv.3→4 需四田皆 Lv.3。
 * 表值＝目標官府等級對應的四田最低等級；未列（1／2）＝0＝無前置。
 */
export const GOV_FIELD_PREREQ: Readonly<Record<number, number>> = { 2: 0, 3: 2, 4: 3 }

export interface GovFieldPrereqRow {
  id: ResourceFieldId
  label: string
  current: number
  required: number
  met: boolean
}

/** 官府升往 targetGovLevel 時，四田各自的達標狀態（無前置時 required＝0、全部視為達標）。 */
export function govFieldPrereqRows(levels: Record<string, number>, targetGovLevel: number): GovFieldPrereqRow[] {
  const target = Math.max(0, Math.round(targetGovLevel))
  const required = GOV_FIELD_PREREQ[target] ?? 0
  return RESOURCE_FIELD_IDS.map((id) => {
    const current = facilityLevel(levels, id)
    return {
      id,
      label: FACILITIES.find((item) => item.id === id)?.label ?? id,
      current,
      required,
      met: current >= required,
    }
  })
}

/** 官府升級前置是否全部達標（無前置時恆為 true）。 */
export function govFieldPrereqMet(levels: Record<string, number>, targetGovLevel: number): boolean {
  return govFieldPrereqRows(levels, targetGovLevel).every((row) => row.met)
}

/** 未達標的官府軟前置文字（全達標回空字串）。 */
export function govFieldPrereqNotice(levels: Record<string, number>, targetGovLevel: number): string {
  const rows = govFieldPrereqRows(levels, targetGovLevel)
  const unmet = rows.filter((row) => !row.met)
  if (unmet.length === 0) return ""
  return `官府升至 Lv.${Math.round(targetGovLevel)} 前，四田須先達 Lv.${rows[0]?.required ?? 0}：${unmet
    .map((row) => `${row.label} Lv.${row.current}`)
    .join("、")}`
}

/** 官府等級 → 該設施當前上限（硬上限 + 官府聯動）。WP-76：官府 Lv.0 時保底可建一級。 */
export function capFor(id: string, govLevel: number): number {
  const def = FACILITIES.find((item) => item.id === id)
  if (!def) return 0
  const gov = Math.max(0, Math.min(GOV_MAX_LEVEL, Math.round(govLevel)))
  switch (def.group) {
    case "gov":
      return GOV_MAX_LEVEL
    case "resource":
      return Math.min(30, Math.max(1, gov * 3))
    case "population":
      // WP-18B：官府 Lv.1 時 +2 打底，避免落成即封頂。
      return Math.min(25, Math.max(2, gov * 2 + 2))
    case "military":
      // WP-19：開局 +1 打底（點兵校場／北門城牆 Lv.1 即可升一級）。
      return Math.min(20, Math.max(1, Math.floor(gov * 1.5) + 1))
    case "special":
      return Math.min(def.maxLevel, Math.max(1, gov))
  }
}

/** 四檔建築上限（官府升級對照用；與 `capFor` 同一公式）。 */
export interface CapTiers {
  resource: number
  population: number
  military: number
  special: number
}

export function capTiersOf(govLevel: number): CapTiers {
  const gov = Math.max(0, Math.min(GOV_MAX_LEVEL, Math.round(govLevel)))
  return {
    resource: Math.min(30, Math.max(1, gov * 3)),
    population: Math.min(25, Math.max(2, gov * 2 + 2)),
    military: Math.min(20, Math.max(1, Math.floor(gov * 1.5) + 1)),
    special: Math.min(15, Math.max(1, gov)),
  }
}

/**
 * 官府等級／四階段 → 可否興建。傳入 `progression` 時以完整四階段判定（官府＋里程碑＋測試全開）；
 * 未傳時先看測試全開，再退回單純官府等級下限。
 */
export function isUnlocked(id: string, govLevel: number, progression?: ProgressionInput): boolean {
  if (progression) return facilityUnlockInfo(id, progression).unlocked
  if (isTestUnlockAll()) return true
  const def = FACILITIES.find((item) => item.id === (CAP_ALIAS[id] ?? id))
  if (!def) return false
  return Math.max(1, Math.round(govLevel)) >= def.unlockGov
}

/** 舊存檔／舊建築（例如倉庫）嘅兼容上限。 */
const CAP_ALIAS: Record<string, string> = { storage: "house", gate: "gate_n" }

export function capForKind(kind: string, govLevel: number): number {
  return capFor(CAP_ALIAS[kind] ?? kind, govLevel)
}

/** 目前級數（WP-76：明確 0 級＝未建；舊存檔缺鍵一律當 Lv.1）。 */
export function facilityLevel(levels: Record<string, number>, id: string): number {
  const value = levels[id] ?? levels[CAP_ALIAS[id] ?? id] ?? 1
  return Math.max(0, Math.round(value))
}

/**
 * 人口上限：官府 +60/級、民居 +80/級，Lv.1＋Lv.1 打底 80，兩者疊加。
 * 白手興家版：官府 (1,1)=80、(2,1)=140、(1,2)=160、(2,2)=220、(1,3)=240。
 * WP-76：官府與民居皆未建（0,0）時僅有城內原有住戶 20 人。
 */
export function popCapacity(govLevel: number, houseLevel: number, bonus: MonarchBonus = loadMonarchBonus()): number {
  const g = Math.max(0, Math.round(govLevel))
  const h = Math.max(0, Math.round(houseLevel))
  // 主公加成（禽滑釐）：人口上限 +5%。bonus 可注入，測試隔離唔使靠 localStorage。
  const base = g <= 0 ? 20 : 80 + (g - 1) * 60
  return Math.floor((base + Math.max(0, h - 1) * 80) * bonus.popCapacityMul)
}

/** 升級聲望：每次升級 4 × 目標等級（Lv.2→8 … Lv.15→60）。 */
export function upgradePrestige(nextLevel: number): number {
  return 4 * Math.max(2, Math.round(nextLevel))
}

/** 關卡勝場／首通聲望。 */
export const STAGE_WIN_PRESTIGE = 30
export const STAGE_FIRST_CLEAR_PRESTIGE = 60

/** 官府 Lv.1–15 解鎖總覽：每級有邊幾棟新開、四層上限各是多少。 */
export interface GovUnlockRow {
  govLevel: number
  unlocked: string[]
  newlyUnlocked: string[]
  caps: { resource: number; population: number; military: number; special: number }
}

export function govUnlockTable(): GovUnlockRow[] {
  const rows: GovUnlockRow[] = []
  let seen = new Set<string>()
  for (let level = 1; level <= GOV_MAX_LEVEL; level += 1) {
    const unlocked = FACILITIES.filter((item) => item.unlockGov <= level).map((item) => item.id)
    const newlyUnlocked = unlocked.filter((id) => !seen.has(id))
    seen = new Set(unlocked)
    rows.push({
      govLevel: level,
      unlocked,
      newlyUnlocked,
      caps: {
        resource: Math.min(30, level * 3),
        population: Math.min(25, level * 2 + 2),
        military: Math.min(20, Math.floor(level * 1.5) + 1),
        special: Math.min(15, level),
      },
    })
  }
  return rows
}

/** 升級前檢核：回傳阻擋原因（空字串＝可升）。 */
export function upgradeBlock(id: string, levels: Record<string, number>, progression?: ProgressionInput): string {
  const def = FACILITIES.find((item) => item.id === (CAP_ALIAS[id] ?? id))
  if (!def) return "未知設施"
  const gov = facilityLevel(levels, "gov")
  if (progression) {
    const info = facilityUnlockInfo(def.id, progression)
    if (!info.unlocked) return `🔒 ${info.reason}`
  } else if (!isUnlocked(def.id, gov)) {
    return `需官府 Lv.${def.unlockGov}`
  }
  const current = facilityLevel(levels, id)
  const cap = capFor(id, gov)
  if (current >= cap) return cap >= def.maxLevel ? `已滿級（Lv.${def.maxLevel}）` : `已達當前上限 Lv.${cap}（需升官府）`
  return ""
}

/** 匯出 `facilities-config.json`（dev 控制台下載用；唔含時間戳，方便 diff）。 */
export function exportFacilitiesConfig(): Record<string, unknown> {
  return {
    schema: 1,
    govMaxLevel: GOV_MAX_LEVEL,
    prestige: { upgradePerLevel: 4, stageWin: STAGE_WIN_PRESTIGE, stageFirstClear: STAGE_FIRST_CLEAR_PRESTIGE },
    production: { formula: "WP-62A 前期提速 Lv.1 1,500 → Lv.3 3,600 → Lv.10 30,000/時（Lv.4 起接回 WP-60C）", lv1: { food: 1500, wood: 1500, iron: 1500, stone: 1500 } },
    caps: { resource: "min(30, 官府×3)", population: "min(25, 官府×2+2)", military: "min(20, floor(官府×1.5)+1)", special: "官府Lv" },
    facilities: FACILITIES.map((item) => ({
      ...item,
      capAtGov15: capFor(item.id, GOV_MAX_LEVEL),
      productLv1: item.product ? productionPerHour(item.id, 1) : null,
      productLvMax: item.product ? productionPerHour(item.id, capFor(item.id, GOV_MAX_LEVEL)) : null,
    })),
  }
}

/** 17 棟設施（次序即官府解鎖次序，方便 UI 表照排）。四階段門檻見 progression.ts。 */
export const FACILITIES: readonly FacilityDef[] = [
  { id: "gov", label: "官府", group: "gov", maxLevel: GOV_MAX_LEVEL, unlockGov: 1, popPerLevel: 60, cost: { coin: 8000, wood: 900, stone: 600 }, seconds: 300 },
  { id: "house", label: "民居", group: "population", maxLevel: 25, unlockGov: 1, popPerLevel: 80, cost: { coin: 600, food: 320, wood: 380, stone: 200 }, seconds: 120 },
  { id: "farm", label: "農田", group: "resource", maxLevel: 30, unlockGov: 1, product: { key: "food", base: 120 }, cost: { coin: 900, wood: 200 }, seconds: 90 },
  { id: "forest", label: "森林", group: "resource", maxLevel: 30, unlockGov: 1, product: { key: "wood", base: 120 }, cost: { coin: 900, wood: 200 }, seconds: 120 },
  { id: "mine", label: "礦山", group: "resource", maxLevel: 30, unlockGov: 1, product: { key: "iron", base: 80 }, cost: { coin: 1100, stone: 200 }, seconds: 150 },
  { id: "quarry", label: "石窟", group: "resource", maxLevel: 30, unlockGov: 1, product: { key: "stone", base: 80 }, cost: { coin: 1100, wood: 250 }, seconds: 180 },
  { id: "barrack", label: "徵兵營", group: "population", maxLevel: 25, unlockGov: 1, cost: { coin: 3000, wood: 500, stone: 300 }, seconds: 240 },
  { id: "drill", label: "點兵校場", group: "military", maxLevel: 20, unlockGov: 1, cost: { coin: 3000, wood: 500, stone: 300 }, seconds: 240 },
  { id: "gate_n", label: "北門城牆", group: "military", maxLevel: 20, unlockGov: 3, cost: { coin: 5000, stone: 1200 }, seconds: 360 },
  { id: "market", label: "市集", group: "special", maxLevel: 15, unlockGov: 2, cost: { coin: 2000, wood: 400 }, seconds: 150 },
  { id: "tavern", label: "酒館", group: "special", maxLevel: 15, unlockGov: 3, cost: { coin: 1800, wood: 350 }, seconds: 150 },
  { id: "pond", label: "池塘", group: "special", maxLevel: 15, unlockGov: 5, cost: { coin: 1200, wood: 300 }, seconds: 140 },
  { id: "workshop", label: "工坊", group: "special", maxLevel: 15, unlockGov: 3, cost: { coin: 2200, wood: 450, stone: 200 }, seconds: 180 },
  { id: "pavilion", label: "亭院", group: "special", maxLevel: 15, unlockGov: 4, cost: { coin: 1600, wood: 350 }, seconds: 160 },
  // WP-36B 覆寫（2026-12-02）：馬廐還原原樣，墨家書院改為獨立第 17 區 `academy`。
  { id: "stable", label: "馬廐", group: "special", maxLevel: 15, unlockGov: 4, cost: { coin: 2600, wood: 500, iron: 100 }, seconds: 200 },
  {
    id: "academy",
    label: "墨家書院",
    group: "special",
    maxLevel: 15,
    unlockGov: 5,
    cost: { coin: 2600, wood: 500, iron: 100 },
    seconds: 200,
    note: "研習內政、軍事、城防 12 項墨經科技，書院等級決定高階科技解鎖門檻",
  },
  { id: "shrine", label: "寶塔", group: "special", maxLevel: 15, unlockGov: 5, cost: { coin: 4000, stone: 800, iron: 150 }, seconds: 300 },
  // WP-55B：起神壇——官府中期（階段三）解鎖，建成後才啟用四季天氣粒子與季節加成。
] as const

/**
 * 基礎建築 8 棟（階段一・立基）：新手引導內由少到多逐步點亮，官府 Lv.1／Lv.2 即開。
 * 後期 9 棟見 `LATE_FACILITIES`，須完成新手引導並達階段二／三／四條件。
 */
export const BASIC_FACILITY_IDS = ["gov", "house", "farm", "forest", "mine", "quarry", "barrack", "drill"] as const

/** 後期建築 9 棟（階段二～四）：市集、北門塔、墨家書院、池塘、工坊、馬廐、酒館、亭院、寶塔。 */
export const LATE_FACILITY_IDS = ["market", "gate_n", "academy", "pond", "workshop", "stable", "tavern", "pavilion", "shrine"] as const

export const BASIC_FACILITIES: readonly FacilityDef[] = BASIC_FACILITY_IDS
  .map((id) => FACILITIES.find((item) => item.id === id))
  .filter((item): item is FacilityDef => Boolean(item))

export const LATE_FACILITIES: readonly FacilityDef[] = LATE_FACILITY_IDS
  .map((id) => FACILITIES.find((item) => item.id === id))
  .filter((item): item is FacilityDef => Boolean(item))

/** 聲望底座：localStorage 持久化，任何來源都可以經 addPrestige 入帳。 */
const PRESTIGE_KEY = "mogong.prestige.v1"
const PRESTIGE_START = 1280

function readStoredPrestige(): number {
  try {
    const raw = window.localStorage.getItem(PRESTIGE_KEY)
    if (!raw) return PRESTIGE_START
    const parsed = Number(JSON.parse(raw))
    return Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : PRESTIGE_START
  } catch {
    return PRESTIGE_START
  }
}

let prestigeValue = typeof window === "undefined" ? PRESTIGE_START : readStoredPrestige()
const prestigeListeners = new Set<() => void>()

export function readPrestige(): number {
  return prestigeValue
}

export function addPrestige(delta: number): number {
  const next = Math.max(0, Math.floor(prestigeValue + delta))
  prestigeValue = next
  try {
    window.localStorage.setItem(PRESTIGE_KEY, JSON.stringify(next))
  } catch {
    // 私隱模式／quota 失敗時只保留記憶體值，唔阻撓主流程。
  }
  for (const listener of prestigeListeners) listener()
  return next
}

export function subscribePrestige(listener: () => void): () => void {
  prestigeListeners.add(listener)
  return () => prestigeListeners.delete(listener)
}

/** 測試用：重置聲望。 */
export function resetPrestigeForTest(value = PRESTIGE_START): void {
  prestigeValue = value
  for (const listener of prestigeListeners) listener()
}

/** 只補 internal.json 冇嘅設施（森林／礦山／石窟），其餘沿用官方表。 */
export function facilityBuildings(): { kind: string; label: string; seconds: number; cost: Record<string, number> }[] {
  return FACILITIES.filter((item) => NEW_BUILDING_KINDS.includes(item.id)).map((item) => ({
    kind: item.id,
    label: item.label,
    seconds: item.seconds,
    cost: { ...item.cost },
  }))
}

/** WP-19：其餘 6 棟（酒館／池塘／工坊／亭院／馬廐／寶塔）＋北門城牆亦併入，全部可真升級。 */
const NEW_BUILDING_KINDS = ["forest", "mine", "quarry", "tavern", "pond", "workshop", "pavilion", "stable", "academy", "shrine", "gate_n"]
