/**
 * WP-20 2009 原作武將層：品階四檔（白／紅／金／暗金）＋六維＋統帥帶兵換算＋酒館機率＋爵位僱用上限＋雙系技能表。
 *
 * 唔改 data/generals.json（紅線）：舊有 4 原型（猛將／智將／統帥／儒將）繼續做基準，
 * 呢層按「原型 → 2009 系別（猛／智）」＋「品階」推算六維，作為顯示、帶兵上限與技能配置的唯一真相。
 */

import type { GeneralRecord, GeneralConfig } from "../general/types.ts"

import { darkGoldSkillOf } from "./skillsDarkGold.ts"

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

/** 品階：75 名冊武將按 `tier75` 直讀（WP-27C）；其餘由 id 種子決定（同 id 永遠同品階）。 */
export function tierOf(record: Pick<GeneralRecord, "id"> & Partial<Pick<GeneralRecord, "tier75">>): TierRow {
  const preset = record.tier75
  if (preset === "darkgold") return TIERS[3]
  if (preset === "gold") return TIERS[2]
  if (preset === "red" || preset === "red2") return TIERS[1]
  if (preset === "white") return TIERS[0]
  let hash = 0
  for (let index = 0; index < record.id.length; index += 1) hash = (hash * 31 + record.id.charCodeAt(index)) % 1_000_003
  const roll = hash % 100
  const row = roll < 42 ? TIERS[0] : roll < 74 ? TIERS[1] : roll < 95 ? TIERS[2] : TIERS[3]
  return row
}

/**
 * 六維：底座 + 品階倍率 × 系別成長 × (Lv−1) + 裝備四格加成（WP-21B）。
 * `gear` 為選填：舊調用（無裝備）行為完全不變。
 */
export function stats2009(
  record: GeneralRecord,
  config: GeneralConfig,
  gear?: Partial<SixStats>,
): SixStats & { tier: TierRow; system: GeneralSystem; level: number } {
  const tier = tierOf(record)
  const system = systemOf(record.archetype)
  const growth = DARKGOLD_GROWTH[system]
  const level = Math.max(1, Math.min(config.level.max || 60, Math.round(record.level)))
  const steps = level - 1
  // WP-27C：名冊五檔自帶 growth（0.50／0.65／0.72／0.85／1.00），優先於品階哈希倍率。
  const growthScale = typeof record.growth === "number" && Number.isFinite(record.growth) ? Math.max(0, record.growth) : tier.ratio
  const scale = (value: number) => Math.round(value * growthScale)
  const add = (key: keyof SixStats) => Math.round(gear?.[key] ?? 0)
  return {
    atk: Math.max(0, BASE_STATS.atk + scale(growth.atk) * steps + add("atk")),
    def: Math.max(0, BASE_STATS.def + scale(growth.def) * steps + add("def")),
    int: Math.max(0, BASE_STATS.int + scale(growth.int) * steps + add("int")),
    spi: Math.max(0, BASE_STATS.spi + scale(growth.spi) * steps + add("spi")),
    spd: Math.max(0, BASE_STATS.spd + scale(growth.spd) * steps + add("spd")),
    cmd: Math.max(0, BASE_STATS.cmd + scale(growth.cmd) * steps + add("cmd")),
    tier,
    system,
    level,
  }
}

/**
 * 統帥帶兵換算（2009 比例）：每 4 點統帥 = 15 步（刀／戟／弓／盾）｜5 騎｜5 學者｜2.5 神獸。
 * WP-20c 起加 `CMD_SCALE = 16` 統一倍率（選項 C）：每 4 統＝240 步／80 騎／80 學者／40 神獸，
 * Lv.1 統 8 → 步兵上限 480，與開局 3,961 兵／千兵級戰場同一數量級。
 * 此後 `commandCapByUnit` 係帶兵上限唯一準則，舊 `lead{capBase, capPer}` 只留作顯示參考。
 */
export const COMMAND_UNITS_PER_4 = { infantry: 15, cavalry: 5, scholar: 5, beast: 2.5 } as const

/** WP-20c 選項 C：統帥換算統一倍率。 */
export const CMD_SCALE = 16

/**
 * WP-59D：點兵校場 Lv.1–10 單武將基礎帶兵上限（統率 8 基準）。
 * 前期精兵（120）→ 中期整軍 → 後期千軍萬馬（6,500），每級加速遞增。
 */
export const DRILL_UNIT_CAP_TABLE = [120, 200, 340, 550, 900, 1450, 2200, 3200, 4500, 6500] as const

/** WP-59D：校場等級＋統率換算單武將帶兵上限（步兵基準；騎／學 1/3、神獸 1/6）。 */
export function drillUnitCap(drillLevel: number, cmd: number, unit: string): number {
  const lv = Math.max(1, Math.min(10, Math.round(drillLevel || 1)))
  const table = DRILL_UNIT_CAP_TABLE[lv - 1] ?? DRILL_UNIT_CAP_TABLE[0]
  const ratio = Math.max(0.5, Math.max(0, cmd) / 8)
  const times = unit === "cavalry" || unit === "scholar" ? 1 / 3 : unit === "beast" ? 1 / 6 : 1
  return Math.floor(table * ratio * times)
}

export function commandCapByUnit(cmd: number, techMul = 1, drillLevel?: number): Record<string, number> {
  const mul = Math.max(0.1, Number.isFinite(techMul) ? techMul : 1)
  if (drillLevel !== undefined) {
    return {
      blade: Math.floor(drillUnitCap(drillLevel, cmd, "blade") * mul),
      halberd: Math.floor(drillUnitCap(drillLevel, cmd, "halberd") * mul),
      bow: Math.floor(drillUnitCap(drillLevel, cmd, "bow") * mul),
      shield: Math.floor(drillUnitCap(drillLevel, cmd, "shield") * mul),
      cavalry: Math.floor(drillUnitCap(drillLevel, cmd, "cavalry") * mul),
      scholar: Math.floor(drillUnitCap(drillLevel, cmd, "scholar") * mul),
      beast: Math.floor(drillUnitCap(drillLevel, cmd, "beast") * mul),
    }
  }
  const base = (Math.max(0, Math.round(cmd)) / 4) * CMD_SCALE * mul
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

/**
 * WP-60B：校場新曲線下的單將「總帶兵」（步 4 格＋騎 1＋學 1）。
 * 舊 `totalCommandCap` 的 統×16 倍率係 WP-20c 遺留，Lv.1 開局統 16 會計出 4,480，
 * 與校場 Lv.1（120 基準）嚴重脫節；UI 一律改用本函數。
 */
export function schoolTotalCap(cmd: number, drillLevel = 1, techMul = 1): number {
  const caps = commandCapByUnit(cmd, techMul, drillLevel)
  return caps.blade * 4 + caps.cavalry + caps.scholar
}

/** 帶兵總和上限（步兵基準，用於左欄「當前帶兵 / 上限」的粗算）。 */
export function totalCommandCap(cmd: number, techMul = 1): number {
  const caps = commandCapByUnit(cmd, techMul)
  return caps.blade * 4 + caps.cavalry + caps.scholar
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
  /** 戰場結算效果代號（WP-20c；WP-34 加 jianai／shashen）；被動不設。 */
  effect?: "fenxun" | "tiebi" | "xianzhen" | "huogong" | "yibing" | "lianhuan" | "zhanhun" | "mouyi" | "jianai" | "shashen"
  /** 招式倍率（WP-34；未填沿用各 effect 預設）。 */
  power?: number
  /** 冷卻回合數。 */
  cooldown?: number
  /** 施放距離（曼哈頓）。 */
  range?: number
  /** 主將等級解鎖門檻（WP-解鎖階梯；缺省即按 `skillUnlock.ts` 查表）。 */
  unlockLevel?: number
}

export const SKILLS_2009: Readonly<Record<GeneralSystem, readonly Skill2009[]>> = {
  brawler: [
    { id: "sk_fenxun", name: "奮迅強擊", kind: "active", mp: 30, effect: "fenxun", cooldown: 2, range: 1, desc: "對前方一列造成 1.6 倍攻擊傷害，士氣 +10" },
    { id: "sk_tiebi", name: "鐵壁固守", kind: "active", mp: 25, effect: "tiebi", cooldown: 2, range: 0, desc: "本回合防禦 ×1.5，反擊傷害 +30%" },
    { id: "sk_xianzhen", name: "陷陣衝鋒", kind: "active", mp: 45, effect: "xianzhen", cooldown: 3, range: 3, desc: "直線衝鋒 2 格，撞擊傷害 1.3 倍並擊退 1 格" },
    { id: "sk_zhanhun", name: "戰魂光環", kind: "passive", mp: 0, effect: "zhanhun", desc: "全軍攻擊 +8%，武將精神力回復 +2/回合" },
  ],
  strategist: [
    { id: "sk_huogong", name: "火攻焚營", kind: "active", mp: 40, effect: "huogong", cooldown: 3, range: 3, desc: "3×3 範圍火傷，傷害 = 智力 ×1.4，持續 1 回合" },
    { id: "sk_yibing", name: "疑兵惑敵", kind: "active", mp: 20, effect: "yibing", cooldown: 3, range: 3, desc: "令目標 2 回合混亂，無法行動" },
    { id: "sk_lianhuan", name: "連環妙計", kind: "active", mp: 35, effect: "lianhuan", cooldown: 2, range: 3, desc: "對 3 個目標各 0.7 倍智力傷害，並降防 20%" },
    { id: "sk_mouyi", name: "墨家謀略", kind: "passive", mp: 0, effect: "mouyi", desc: "我軍精神力上限 +15%，計策傷害 +10%" },
  ],
}

/** WP-39D：技能效果的書面語說明（《武將技能》面板顯示）。 */
export const SKILL_EFFECT_TEXT: Readonly<Record<string, string>> = {
  fenxun: "全軍攻勢提升，前鋒突進破陣",
  tiebi: "結陣固守，大幅減傷並護住側翼",
  xianzhen: "親率精銳直突敵陣，破其前排",
  huogong: "火矢齊發，灼燒敵軍並削其士氣",
  yibing: "虛張聲勢，誘敵偏離主攻方向",
  lianhuan: "連環計鎖敵，限制其行動與調度",
  zhanhun: "士氣高昂，追擊潰敵並擴大戰果",
  mouyi: "臨陣謀議，提升全軍命中與暴擊",
  jianai: "兼愛非攻，回復友軍兵力與精神力",
  shashen: "殺神附體，短時大幅增傷",
}

export function skillsFor(record: GeneralRecord): readonly Skill2009[] {
  const exclusive = darkGoldSkillOf(record)
  if (exclusive) return [exclusive, ...SKILLS_2009[systemOf(record.archetype)]]
  return SKILLS_2009[systemOf(record.archetype)]
}

/** 精神力上限＝60 + 精神 ×3 + 等級 ×2；下限 120。WP-20c 起由 generals2009 提供，camp 只做包裝。 */
export function spiritMax2009(spi: number, level: number): number {
  return Math.max(120, 60 + Math.max(0, Math.round(spi)) * 3 + Math.max(1, Math.round(level)) * 2)
}

/** 2009 武將完整檔：品階、系別、六維、精神力上限、技能。 */
export function general2009Of(record: GeneralRecord, config: GeneralConfig, gear?: Partial<SixStats>) {
  const six = stats2009(record, config, gear)
  return { ...six, spiritMax: spiritMax2009(six.spi, six.level), skills: skillsFor(record) }
}
