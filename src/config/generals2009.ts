/**
 * WP-20 2009 原作武將層：品階四檔（白／紅／金／暗金）＋六維＋統帥帶兵換算＋酒館機率＋爵位僱用上限＋雙系技能表。
 *
 * 唔改 data/generals.json（紅線）：舊有 4 原型（猛將／智將／統帥／儒將）繼續做基準，
 * 呢層按「原型 → 2009 系別（猛／智）」＋「品階」推算六維，作為顯示、帶兵上限與技能配置的唯一真相。
 */

import type { GeneralRecord, GeneralConfig } from "../general/types.ts"

export type GeneralSystem = "brawler" | "strategist"
export type GeneralTier = "white" | "red" | "gold" | "darkgold"

export interface TierRow {
  id: GeneralTier
  label: string
  /** 相對暗金嘅成長倍率。 */
  ratio: number
  color: string
}

export const TIERS: readonly TierRow[] = [
  { id: "white", label: "白", ratio: 0.5, color: "#d8d2c4" },
  { id: "red", label: "紅", ratio: 0.65, color: "#b5432f" },
  { id: "gold", label: "金", ratio: 0.8, color: "#d8b24a" },
  { id: "darkgold", label: "暗金", ratio: 1, color: "#7a5c1e" },
]

/** 暗金每級成長（原作對齊）：猛將 攻11／防5／智5／精5／速10／統4；智將 攻5／防5／智11／精5／速10／統4。 */
export const DARKGOLD_GROWTH: Readonly<Record<GeneralSystem, SixStats>> = {
  brawler: { atk: 11, def: 5, int: 5, spi: 5, spd: 10, cmd: 4 },
  strategist: { atk: 5, def: 5, int: 11, spi: 5, spd: 10, cmd: 4 },
}

/** Lv.1 起始六維（兩系共用底座）。 */
export const BASE_STATS: SixStats = { atk: 20, def: 15, int: 15, spi: 12, spd: 12, cmd: 8 }

export interface SixStats {
  atk: number
  def: number
  int: number
  spi: number
  spd: number
  cmd: number
}

export const STAT_LABEL: Readonly<Record<keyof SixStats, string>> = {
  atk: "攻擊",
  def: "防禦",
  int: "智力",
  spi: "精神",
  spd: "神速",
  cmd: "統帥",
}

/** 舊原型 → 2009 系別。 */
export function systemOf(archetype: string): GeneralSystem {
  return archetype === "strategist" || archetype === "scholar" ? "strategist" : "brawler"
}

/** 品階：由 id 種子決定（同 id 永遠同品階，方便截圖與測試）。 */
export function tierOf(record: Pick<GeneralRecord, "id">): TierRow {
  let hash = 0
  for (let index = 0; index < record.id.length; index += 1) hash = (hash * 31 + record.id.charCodeAt(index)) % 1_000_003
  const roll = hash % 100
  const row = roll < 42 ? TIERS[0] : roll < 74 ? TIERS[1] : roll < 95 ? TIERS[2] : TIERS[3]
  return row
}

/** 六維：底座 + 品階倍率 × 系別成長 × (Lv−1)。 */
export function stats2009(record: GeneralRecord, config: GeneralConfig): SixStats & { tier: TierRow; system: GeneralSystem; level: number } {
  const tier = tierOf(record)
  const system = systemOf(record.archetype)
  const growth = DARKGOLD_GROWTH[system]
  const level = Math.max(1, Math.min(config.level.max || 60, Math.round(record.level)))
  const steps = level - 1
  const scale = (value: number) => Math.round(value * tier.ratio)
  return {
    atk: BASE_STATS.atk + scale(growth.atk) * steps,
    def: BASE_STATS.def + scale(growth.def) * steps,
    int: BASE_STATS.int + scale(growth.int) * steps,
    spi: BASE_STATS.spi + scale(growth.spi) * steps,
    spd: BASE_STATS.spd + scale(growth.spd) * steps,
    cmd: BASE_STATS.cmd + scale(growth.cmd) * steps,
    tier,
    system,
    level,
  }
}

/**
 * 統帥帶兵換算（2009 比例）：每 4 點統帥 = 15 步（刀／戟／弓／盾）｜5 騎｜5 學者｜2.5 神獸。
 * 回傳每兵種的帶兵上限（整數，向下取整）。
 */
export const COMMAND_UNITS_PER_4 = { infantry: 15, cavalry: 5, scholar: 5, beast: 2.5 } as const

export function commandCapByUnit(cmd: number): Record<string, number> {
  const base = Math.max(0, Math.round(cmd)) / 4
  return {
    blade: Math.floor(base * COMMAND_UNITS_PER_4.infantry),
    halberd: Math.floor(base * COMMAND_UNITS_PER_4.infantry),
    bow: Math.floor(base * COMMAND_UNITS_PER_4.infantry),
    shield: Math.floor(base * COMMAND_UNITS_PER_4.infantry),
    cavalry: Math.floor(base * COMMAND_UNITS_PER_4.cavalry),
    scholar: Math.floor(base * COMMAND_UNITS_PER_4.scholar),
    beast: Math.floor(base * COMMAND_UNITS_PER_4.beast),
  }
}

/** 帶兵總和上限（步兵基準，用於左欄「當前帶兵 / 上限」的粗算）。 */
export function totalCommandCap(cmd: number): number {
  return commandCapByUnit(cmd).blade * 4 + commandCapByUnit(cmd).cavalry + commandCapByUnit(cmd).scholar
}

/** 爵位可僱用武將上限：平民 1 → 始皇帝 4。 */
export function hireCapByRank(rank: number): number {
  return [1, 1, 2, 2, 3, 3, 4, 4, 4][Math.max(0, Math.min(8, Math.round(rank)))]
}

/** 酒館刷出品階機率：等級越高，金／暗金越易出。 */
export function tavernOdds(level: number): { white: number; red: number; gold: number; darkgold: number } {
  const lv = Math.max(1, Math.min(15, Math.round(level)))
  const gold = 6 + (lv - 1) * 2.2
  const dark = 0.1 + (lv - 1) * 0.75
  const red = 26 + (lv - 1) * 1.2
  const white = Math.max(0, 100 - gold - dark - red)
  return { white: Number(white.toFixed(1)), red: Number(red.toFixed(1)), gold: Number(gold.toFixed(1)), darkgold: Number(dark.toFixed(1)) }
}

/** 雙系技能表（含精神力成本；戰場施展屬 WP-20b）。 */
export interface Skill2009 {
  id: string
  name: string
  kind: "active" | "passive"
  mp: number
  desc: string
}

export const SKILLS_2009: Readonly<Record<GeneralSystem, readonly Skill2009[]>> = {
  brawler: [
    { id: "sk_fenxun", name: "奮迅強擊", kind: "active", mp: 30, desc: "對前方一列造成 1.6 倍攻擊傷害，士氣 +10" },
    { id: "sk_tiebi", name: "鐵壁固守", kind: "active", mp: 25, desc: "本回合防禦 ×1.5，反擊傷害 +30%" },
    { id: "sk_xianzhen", name: "陷陣衝鋒", kind: "active", mp: 45, desc: "直線衝鋒 2 格，撞擊傷害 1.3 倍並擊退 1 格" },
    { id: "sk_zhanhun", name: "戰魂光環", kind: "passive", mp: 0, desc: "全軍攻擊 +8%，武將精神力回復 +2/回合" },
  ],
  strategist: [
    { id: "sk_huogong", name: "火攻焚營", kind: "active", mp: 40, desc: "3×3 範圍火傷，傷害 = 智力 ×1.4，持續 1 回合" },
    { id: "sk_yibing", name: "疑兵惑敵", kind: "active", mp: 20, desc: "令目標 2 回合混亂，無法行動" },
    { id: "sk_lianhuan", name: "連環妙計", kind: "active", mp: 35, desc: "對 3 個目標各 0.7 倍智力傷害，並降防 20%" },
    { id: "sk_mouyi", name: "墨家謀略", kind: "passive", mp: 0, desc: "我軍精神力上限 +15%，計策傷害 +10%" },
  ],
}

export function skillsFor(record: GeneralRecord): readonly Skill2009[] {
  return SKILLS_2009[systemOf(record.archetype)]
}
