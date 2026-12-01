/**
 * WP-28A 書院科技樹：內政 4／軍事 5／城防 3，共 12 項，每項 Lv.1–5。
 * 成本 `base × 1.65^(L-1)`，名義工時 `180 × 2^(L-1)` 秒；單機即時研習（唔入營造隊列），
 * `?dev=1` 只影響顯示倍率，不影響資源扣減。
 */

export type TechGroup = "domestic" | "military" | "defence"
export type TechLevel = 1 | 2 | 3 | 4 | 5

export interface TechDef {
  id: string
  name: string
  group: TechGroup
  /** 每級效果描述（%），Lv 由 1 起。 */
  effect: string
  /** Lv.1 基準成本（刀幣為主，另配一至兩種資源）。 */
  base: { coin: number; wood?: number; stone?: number; iron?: number }
}

export const TECH_GROUP_LABEL: Record<TechGroup, string> = {
  domestic: "內政 · 興產",
  military: "軍事 · 練兵",
  defence: "城防 · 守土",
}

export const TECH_TREE: readonly TechDef[] = [
  // 內政 4
  { id: "irrigate", name: "水利屯田", group: "domestic", effect: "農田產量 +6%／級", base: { coin: 2600, wood: 320 } },
  { id: "timber", name: "伐木巧械", group: "domestic", effect: "森林產量 +6%／級", base: { coin: 2400, wood: 240 } },
  { id: "bellows", name: "鼓風冶礦", group: "domestic", effect: "礦山產量 +6%／級", base: { coin: 2800, stone: 300 } },
  { id: "levy", name: "均輸稅法", group: "domestic", effect: "民居稅收 +4%／級", base: { coin: 3200, stone: 200 } },
  // 軍事 5
  { id: "shield_wall", name: "步盾合陣", group: "military", effect: "盾兵防 +5%／級", base: { coin: 3000, iron: 260 } },
  { id: "repeater", name: "連弩機括", group: "military", effect: "弓兵攻 +4%／級", base: { coin: 3400, wood: 360 } },
  { id: "swift_horse", name: "良駒輕騎", group: "military", effect: "騎兵攻 +3%／級", base: { coin: 3600, iron: 220 } },
  { id: "mozhang", name: "墨經籌算", group: "military", effect: "全軍經驗 +5%／級", base: { coin: 4200, wood: 300 } },
  { id: "beast", name: "機關神獸", group: "military", effect: "神獸攻 +8%／級", base: { coin: 5200, iron: 420, stone: 260 } },
  // 城防 3
  { id: "wall", name: "墨守城垣", group: "defence", effect: "城牆減傷 +2%／級", base: { coin: 3800, stone: 520 } },
  { id: "command", name: "兵法統御", group: "defence", effect: "統御 +3%／級", base: { coin: 4000, iron: 200 } },
  { id: "supply", name: "急行輜重", group: "defence", effect: "行軍耗時 -8%／級（至多 -32%）", base: { coin: 3400, wood: 280 } },
]

/** 由來單對照，方便 UI 一次過列三組。 */
export function techByGroup(group: TechGroup): TechDef[] {
  return TECH_TREE.filter((def) => def.group === group)
}

export const TECH_MAX_LEVEL = 5

/**
 * WP-36B：書院等級解鎖門檻。
 * 12 項科技按組內序位逐級解鎖——內政 Lv.1–4、軍事 Lv.1–5、城防 Lv.1–3，
 * 故書院 Lv.1 只開三組各自首項，滿 12 項需書院 Lv.5。純函數，UI 與測試共用。
 */
export function techUnlockLevel(def: TechDef): number {
  const sameGroup = TECH_TREE.filter((item) => item.group === def.group)
  const index = sameGroup.findIndex((item) => item.id === def.id)
  return Math.max(1, index + 1)
}

/** 該科技在書院 `academyLevel` 級時是否已解鎖（未解鎖只可看說明）。 */
export function techUnlockedAt(def: TechDef, academyLevel: number): boolean {
  return Math.max(1, Math.floor(academyLevel)) >= techUnlockLevel(def)
}

/** Lv `level` 升 Lv `level+1` 的成本（level 為現級，0 表未研）。 */
export function techCost(def: TechDef, level: number): { coin: number; wood: number; stone: number; iron: number } {
  const factor = 1.65 ** level
  return {
    coin: Math.round((def.base.coin ?? 0) * factor),
    wood: Math.round((def.base.wood ?? 0) * factor),
    stone: Math.round((def.base.stone ?? 0) * factor),
    iron: Math.round((def.base.iron ?? 0) * factor),
  }
}

/** 名義工時（秒）；單機即時研習，只作顯示。 */
export function techSeconds(level: number, dev = false): number {
  const base = 180 * 2 ** level
  return dev ? Math.round(base / 10) : base
}

export function techLevelOf(tech: Readonly<Record<string, number>> | undefined, id: string): number {
  const value = tech?.[id] ?? 0
  return Number.isFinite(value) ? Math.min(TECH_MAX_LEVEL, Math.max(0, Math.floor(value))) : 0
}

/** 是否可再研（未滿 5 級）。 */
export function techCapped(level: number): boolean {
  return level >= TECH_MAX_LEVEL
}

/** 累加型加成（百分比小數，例 0.06）。 */
export function techBonusOf(tech: Readonly<Record<string, number>> | undefined, id: string, perLevel: number): number {
  return techLevelOf(tech, id) * perLevel
}

/** 一次性把 14 項加總成一份「效果表」，其他系統直接讀。 */
export function aggregateTech(tech: Readonly<Record<string, number>> | undefined) {
  return {
    farm: 1 + techBonusOf(tech, "irrigate", 0.06),
    forest: 1 + techBonusOf(tech, "timber", 0.06),
    mine: 1 + techBonusOf(tech, "bellows", 0.06),
    tax: 1 + techBonusOf(tech, "levy", 0.04),
    shieldDef: 1 + techBonusOf(tech, "shield_wall", 0.05),
    bowAtk: 1 + techBonusOf(tech, "repeater", 0.04),
    cavalryAtk: 1 + techBonusOf(tech, "swift_horse", 0.03),
    exp: 1 + techBonusOf(tech, "mozhang", 0.05),
    beastAtk: 1 + techBonusOf(tech, "beast", 0.08),
    wallReduce: Math.min(0.20, techBonusOf(tech, "wall", 0.02)),
    command: 1 + techBonusOf(tech, "command", 0.03),
    marchFactor: Math.max(0.68, 1 - techBonusOf(tech, "supply", 0.08)),
  }
}

/** 純函數升級：返回新 tech 表；資源檢查交 UI／呼叫方，測試可獨立驗證。 */
export function applyTech(tech: Readonly<Record<string, number>> | undefined, id: string): Record<string, number> {
  const next = { ...(tech ?? {}) }
  const level = techLevelOf(tech, id)
  if (level >= TECH_MAX_LEVEL) return next
  next[id] = level + 1
  return next
}

/** 已研項數／總項數（給 UI 顯示進度）。 */
export function techProgress(tech: Readonly<Record<string, number>> | undefined): { learned: number; total: number } {
  return { learned: TECH_TREE.filter((def) => techLevelOf(tech, def.id) > 0).length, total: TECH_TREE.length }
}
