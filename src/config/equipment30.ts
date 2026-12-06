import type { SixStats } from "../config/generals2009.ts"
import { armorSprites, bookSprites, mountSprites, weaponSprites } from "../art/items.ts"
import type { ItemSprite } from "../art/items.ts"

/** WP-21B：30 件五階裝備（E01–E30）。圖標一律沿用 B2 已交付的 25 張（武器 8／護甲 6／兵書 6／坐騎 5）。 */
export type GearTier = "white" | "green" | "red" | "gold" | "darkgold"
export type GearSlot = "weapon" | "armor" | "book" | "mount"

export const GEAR_SLOTS: readonly GearSlot[] = ["weapon", "armor", "book", "mount"]

export const SLOT_LABEL: Record<GearSlot, string> = {
  weapon: "武器",
  armor: "護甲",
  book: "兵書",
  mount: "坐騎",
}

export const TIER_LABEL: Record<GearTier, string> = {
  white: "普通",
  green: "精良",
  red: "稀有",
  gold: "史詩",
  darkgold: "傳說",
}

/** 分解回收：碎片按階，刀幣／生鐵按階遞增（白 0 碎片）。 */
export const SALVAGE_BY_TIER: Record<GearTier, { coin: number; iron: number; shard: number }> = {
  white: { coin: 60, iron: 10, shard: 0 },
  green: { coin: 180, iron: 30, shard: 1 },
  red: { coin: 520, iron: 90, shard: 3 },
  gold: { coin: 1600, iron: 260, shard: 8 },
  darkgold: { coin: 4200, iron: 700, shard: 20 },
}

export interface GearDef {
  /** E01–E30 */
  eid: string
  name: string
  slot: GearSlot
  tier: GearTier
  /** 六維加成（只列有加成的項）。 */
  bonus: Partial<SixStats>
  /** 可掉落關卡（空＝只可由古塔掉）。 */
  stages: readonly string[]
  /** 古塔起始層（1 起；0＝不經古塔）。 */
  towerFrom: number
  /** 特殊效果：只作說明與 UI 標籤，數值已折入 bonus 或戰場公式。 */
  special?: { key: string; label: string; value: number }
  art: ItemSprite
}

const g = (
  eid: string,
  name: string,
  slot: GearSlot,
  tier: GearTier,
  bonus: Partial<SixStats>,
  stages: readonly string[],
  towerFrom: number,
  art: ItemSprite,
  special?: GearDef["special"],
): GearDef => ({ eid, name, slot, tier, bonus, stages, towerFrom, art, special })

/** 30 件：白 8（S1–S3）、綠 8（S1–S5）、紅 6（S2–S8）、金 5（S4+／塔 7+）、暗金 3（S8+／塔 13+）。 */
export const GEARS: readonly GearDef[] = [
  // —— 白·普通 8 ——
  g("E01", "青銅短劍", "weapon", "white", { atk: 3 }, ["s_yecun", "s_shankou"], 1, weaponSprites.bronzeSword),
  g("E02", "粗鐵長戟", "weapon", "white", { atk: 4, cmd: 1 }, ["s_yecun", "s_shankou"], 1, weaponSprites.halberd),
  g("E03", "桑木獵弓", "weapon", "white", { atk: 3, spd: 1 }, ["s_yecun", "s_shankou"], 1, weaponSprites.bow),
  g("E04", "麻布戰袍", "armor", "white", { def: 3 }, ["s_yecun", "s_shankou"], 1, armorSprites.leather),
  g("E05", "熟牛皮甲", "armor", "white", { def: 4 }, ["s_yecun", "s_shankou"], 2, armorSprites.leather),
  g("E06", "竹簡兵錄", "book", "white", { int: 2, spi: 1 }, ["s_yecun", "s_shankou"], 2, bookSprites.simafa),
  g("E07", "墨門雜記", "book", "white", { int: 2, cmd: 1 }, ["s_yecun"], 2, bookSprites.moshou),
  g("E08", "驛站駑馬", "mount", "white", { spd: 2, cmd: 1 }, ["s_yecun", "s_shankou"], 3, mountSprites.mongol),

  // —— 綠·精良 8 ——
  g("E09", "百煉環首刀", "weapon", "green", { atk: 7, spd: 2 }, ["s_yecun", "s_shankou", "s_qinying", "s_hangu", "s_xianyang"], 3, weaponSprites.ringBlade),
  g("E10", "精鋼戈戟", "weapon", "green", { atk: 8, cmd: 2 }, ["s_shankou", "s_qinying", "s_hangu", "s_xianyang"], 3, weaponSprites.ge),
  g("E11", "墨工強弩", "weapon", "green", { atk: 7, spd: 3 }, ["s_shankou", "s_qinying", "s_hangu"], 4, weaponSprites.crossbow),
  g("E12", "鐵葉札甲", "armor", "green", { def: 8 }, ["s_shankou", "s_qinying", "s_hangu", "s_xianyang"], 3, armorSprites.lamellar),
  g("E13", "犀皮玄甲", "armor", "green", { def: 7, spd: 1 }, ["s_qinying", "s_hangu", "s_xianyang"], 4, armorSprites.rhino),
  g("E14", "司馬法殘卷", "book", "green", { int: 6, cmd: 2 }, ["s_shankou", "s_qinying", "s_hangu"], 4, bookSprites.simafa),
  g("E15", "墨子城守篇", "book", "green", { int: 5, def: 4 }, ["s_qinying", "s_hangu", "s_xianyang"], 4, bookSprites.moshou),
  g("E16", "燕北健馬", "mount", "green", { spd: 5, cmd: 2 }, ["s_shankou", "s_qinying", "s_hangu", "s_xianyang"], 5, mountSprites.hexi),

  // —— 紅·稀有 6 ——
  g("E17", "赤霄戰戈", "weapon", "red", { atk: 13, spd: 4 }, ["s_shankou", "s_qinying", "s_hangu", "s_xianyang"], 5, weaponSprites.ge,
    { key: "crit", label: "暴擊", value: 3 }),
  g("E18", "太阿名劍", "weapon", "red", { atk: 15, int: 3, spd: 3 }, ["s_qinying", "s_hangu", "s_xianyang"], 6, weaponSprites.bronzeSword,
    { key: "crit", label: "暴擊", value: 2 }),
  g("E19", "玄鐵重鎧", "armor", "red", { def: 15, spd: -1 }, ["s_shankou", "s_qinying", "s_hangu", "s_xianyang"], 5, armorSprites.black,
    { key: "reduce", label: "承傷", value: 4 }),
  g("E20", "墨家機巧甲", "armor", "red", { def: 12, cmd: 3 }, ["s_qinying", "s_hangu", "s_xianyang"], 7, armorSprites.mojia,
    { key: "reduce", label: "承傷", value: 3 }),
  g("E21", "六韜兵書", "book", "red", { int: 12, cmd: 4 }, ["s_qinying", "s_hangu", "s_xianyang"], 6, bookSprites.liutao),
  g("E22", "趙地胡駒", "mount", "red", { spd: 9, atk: 4, cmd: 3 }, ["s_hangu", "s_xianyang"], 7, mountSprites.mongol),

  // —— 金·史詩 5（S4+／塔 7+） ——
  g("E23", "干將莫邪雙劍", "weapon", "gold", { atk: 22, spd: 6 }, ["s_hangu", "s_xianyang"], 7, weaponSprites.bronzeSword,
    { key: "armyAtk", label: "全軍攻", value: 5 }),
  g("E24", "秦王黑金甲", "armor", "gold", { def: 24 }, ["s_hangu", "s_xianyang"], 8, armorSprites.black,
    { key: "reduce", label: "減傷", value: 6 }),
  g("E25", "孫子兵法全本", "book", "gold", { int: 20, cmd: 6 }, ["s_hangu", "s_xianyang"], 8, bookSprites.sunzi,
    { key: "skill", label: "技傷", value: 8 }),
  g("E26", "墨經秘典", "book", "gold", { int: 18, spi: 10 }, ["s_hangu", "s_xianyang"], 9, bookSprites.moshou,
    { key: "mpCost", label: "耗精", value: -10 }),
  g("E27", "追風白龍駒", "mount", "gold", { spd: 16, cmd: 6 }, ["s_hangu", "s_xianyang"], 9, mountSprites.hexi,
    { key: "first", label: "先手優先", value: 1 }),

  // —— 暗金·傳說 3（S8+／塔 13+；現只有古塔可出） ——
  g("E28", "軒轅墨鋒", "weapon", "darkgold", { atk: 34, spd: 10 }, [], 13, weaponSprites.wuhook,
    { key: "armyAtk", label: "全軍攻", value: 10, }),
  g("E29", "非攻玄天鎧", "armor", "darkgold", { def: 36, cmd: 6 }, [], 13, armorSprites.mojia,
    { key: "reduce", label: "承傷", value: 12 }),
  g("E30", "天機墨卷", "book", "darkgold", { int: 30, spi: 20, cmd: 8 }, [], 13, bookSprites.moshou,
    { key: "skill", label: "技傷", value: 15 }),
]

export const GEAR_BY_ID: Readonly<Record<string, GearDef>> = Object.fromEntries(GEARS.map((gear) => [gear.eid, gear]))

/** WP-49A 工坊【墨守鍛造】專屬城防軍功裝備（不計入 30 件常規掉落池，與 `gearOf` 無縫互通）。 */
export const MOSHOU_GEARS: readonly GearDef[] = [
  g("M01", "墨守玄鐵甲", "armor", "gold", { def: 28, cmd: 4 }, [], 0, armorSprites.mojia,
    { key: "reduce", label: "城防減傷", value: 8 }),
  g("M02", "非攻重盾", "armor", "darkgold", { def: 38, cmd: 6 }, [], 0, armorSprites.black,
    { key: "reduce", label: "守城減傷", value: 14 }),
  g("M03", "城頭連弩圖譜", "book", "gold", { int: 22, atk: 10, cmd: 5 }, [], 0, bookSprites.moshou,
    { key: "skill", label: "守弩破甲", value: 10 }),
  g("M04", "墨門守城戰車", "mount", "darkgold", { spd: 14, def: 18, cmd: 8 }, [], 0, mountSprites.chariot,
    { key: "reduce", label: "固守衝陣", value: 10 }),
]

export const MOSHOU_GEAR_BY_ID: Readonly<Record<string, GearDef>> = Object.fromEntries(
  MOSHOU_GEARS.map((gear) => [gear.eid, gear]),
)

export function gearOf(eid: string | null | undefined): GearDef | null {
  return eid ? GEAR_BY_ID[eid] ?? MOSHOU_GEAR_BY_ID[eid] ?? null : null
}

/** 分解回收（白 0 碎片起）。 */
export function salvageOf(eid: string | null | undefined): { coin: number; iron: number; shard: number } {
  const gear = gearOf(eid)
  return gear ? { ...SALVAGE_BY_TIER[gear.tier] } : { coin: 0, iron: 0, shard: 0 }
}

/** 30 件的六維加成合計（同部位只算一件，由呼叫方先組好四格再傳）。 */
export function gearBonusSum(eids: readonly (string | null)[]): SixStats {
  const sum: SixStats = { atk: 0, def: 0, int: 0, spi: 0, spd: 0, cmd: 0 }
  for (const eid of eids) {
    const gear = gearOf(eid)
    if (!gear) continue
    for (const [key, value] of Object.entries(gear.bonus)) {
      sum[key as keyof SixStats] += value ?? 0
    }
  }
  return sum
}

/** 每階件數（測試與總表用）：白 8／綠 8／紅 6／金 5／暗金 3。 */
export function tierCounts(): Record<GearTier, number> {
  const counts: Record<GearTier, number> = { white: 0, green: 0, red: 0, gold: 0, darkgold: 0 }
  for (const gear of GEARS) counts[gear.tier] += 1
  return counts
}
