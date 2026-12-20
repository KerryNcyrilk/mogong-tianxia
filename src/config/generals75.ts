/**
 * WP-27A（Gemini TASK-WP27-S6S10-GENERALS75 第 2 項）＋ Item 34（頂尖暗金女將 3 名）：78 名戰國／先秦武將池。
 *
 * 嚴格五檔（自上而下，成長倍率與酒館解鎖等級照派單）：
 * 暗金 13（1.00，酒館 Lv.10+）｜金 10（0.85，Lv.5+）｜紅 10（0.72，Lv.3+）｜
 * 次主力紅 15（0.65，Lv.2+）｜NPC 白 30（0.50，Lv.1+）。
 *
 * 本檔只做「名冊＋解鎖＋六維換算」的資料層，不接管既有 `data/generals.json`（紅線）的招募算法；
 * 名冊與 2009 層同口徑（BASE_STATS + DARKGOLD_GROWTH × growth）。
 */
import { BASE_STATS, DARKGOLD_GROWTH, type GeneralSystem, type SixStats } from "./generals2009.ts"

export type Tier75 = "darkgold" | "gold" | "red" | "red2" | "white"

export interface Tier75Meta {
  id: Tier75
  label: string
  /** 相對暗金成長倍率（派單指定）。 */
  growth: number
  /** 酒館建築等級門檻。 */
  tavernLevel: number
}

export const TIERS75: readonly Tier75Meta[] = [
  { id: "darkgold", label: "頂尖暗金", growth: 1, tavernLevel: 10 },
  { id: "gold", label: "頂級金", growth: 0.85, tavernLevel: 5 },
  { id: "red", label: "次要主力紅", growth: 0.72, tavernLevel: 3 },
  { id: "red2", label: "次主力紅", growth: 0.65, tavernLevel: 2 },
  { id: "white", label: "NPC 白", growth: 0.5, tavernLevel: 1 },
]

export interface General75 {
  id: string
  name: string
  tier: Tier75
  system: GeneralSystem
  growth: number
  tavernLevel: number
  /** 所屬國別（秦／趙／齊／楚／燕／魏／韓／墨／魯／吳／越／商）。 */
  state: string
  title: string
}

export const GENERALS75: readonly General75[] = [
  { id: "g75_01", name: "墨翟", tier: "darkgold", system: "strategist", growth: 1.00, tavernLevel: 10, state: "墨", title: "墨家钜子" },
  { id: "g75_02", name: "白起", tier: "darkgold", system: "brawler", growth: 1.00, tavernLevel: 10, state: "秦", title: "人屠" },
  { id: "g75_03", name: "李牧", tier: "darkgold", system: "brawler", growth: 1.00, tavernLevel: 10, state: "趙", title: "北疆柱石" },
  { id: "g75_04", name: "王翦", tier: "darkgold", system: "brawler", growth: 1.00, tavernLevel: 10, state: "秦", title: "翦滅六國" },
  { id: "g75_05", name: "廉頗", tier: "darkgold", system: "brawler", growth: 1.00, tavernLevel: 10, state: "趙", title: "負荊上將" },
  { id: "g75_06", name: "孫臏", tier: "darkgold", system: "strategist", growth: 1.00, tavernLevel: 10, state: "齊", title: "圍魏救趙" },
  { id: "g75_07", name: "吳起", tier: "darkgold", system: "strategist", growth: 1.00, tavernLevel: 10, state: "魏", title: "吮疽之仁" },
  { id: "g75_08", name: "樂毅", tier: "darkgold", system: "strategist", growth: 1.00, tavernLevel: 10, state: "燕", title: "下齊七十城" },
  { id: "g75_09", name: "龐涓", tier: "darkgold", system: "brawler", growth: 1.00, tavernLevel: 10, state: "魏", title: "馬陵之敗" },
  { id: "g75_10", name: "田單", tier: "darkgold", system: "strategist", growth: 1.00, tavernLevel: 10, state: "齊", title: "火牛破燕" },
  { id: "g75_11", name: "趙奢", tier: "gold", system: "brawler", growth: 0.85, tavernLevel: 5, state: "趙", title: "閼與破秦" },
  { id: "g75_12", name: "蒙恬", tier: "gold", system: "brawler", growth: 0.85, tavernLevel: 5, state: "秦", title: "北築長城" },
  { id: "g75_13", name: "蒙驁", tier: "gold", system: "brawler", growth: 0.85, tavernLevel: 5, state: "秦", title: "三朝老將" },
  { id: "g75_14", name: "王賁", tier: "gold", system: "brawler", growth: 0.85, tavernLevel: 5, state: "秦", title: "水灌大梁" },
  { id: "g75_15", name: "商鞅", tier: "gold", system: "strategist", growth: 0.85, tavernLevel: 5, state: "秦", title: "變法強秦" },
  { id: "g75_16", name: "張儀", tier: "gold", system: "strategist", growth: 0.85, tavernLevel: 5, state: "秦", title: "連橫之舌" },
  { id: "g75_17", name: "蘇秦", tier: "gold", system: "strategist", growth: 0.85, tavernLevel: 5, state: "燕", title: "合縱佩印" },
  { id: "g75_18", name: "范雎", tier: "gold", system: "strategist", growth: 0.85, tavernLevel: 5, state: "秦", title: "遠交近攻" },
  { id: "g75_19", name: "信陵君", tier: "gold", system: "strategist", growth: 0.85, tavernLevel: 5, state: "魏", title: "竊符救趙" },
  { id: "g75_20", name: "春申君", tier: "gold", system: "strategist", growth: 0.85, tavernLevel: 5, state: "楚", title: "養士三千" },
  { id: "g75_21", name: "荊軻", tier: "red", system: "brawler", growth: 0.72, tavernLevel: 3, state: "燕", title: "圖窮匕見" },
  { id: "g75_22", name: "項燕", tier: "red", system: "brawler", growth: 0.72, tavernLevel: 3, state: "楚", title: "楚雖三戶" },
  { id: "g75_23", name: "司馬錯", tier: "red", system: "brawler", growth: 0.72, tavernLevel: 3, state: "秦", title: "取蜀開疆" },
  { id: "g75_24", name: "公輸般", tier: "red", system: "strategist", growth: 0.72, tavernLevel: 3, state: "魯", title: "墨守之敵" },
  { id: "g75_25", name: "禽滑釐", tier: "red", system: "brawler", growth: 0.72, tavernLevel: 3, state: "墨", title: "墨家巨子" },
  { id: "g75_26", name: "劇辛", tier: "red", system: "brawler", growth: 0.72, tavernLevel: 3, state: "燕", title: "破齊之將" },
  { id: "g75_27", name: "田忌", tier: "red", system: "brawler", growth: 0.72, tavernLevel: 3, state: "齊", title: "賽馬之智" },
  { id: "g75_28", name: "晉鄙", tier: "red", system: "brawler", growth: 0.72, tavernLevel: 3, state: "魏", title: "救趙受阻" },
  { id: "g75_29", name: "蒙武", tier: "red", system: "brawler", growth: 0.72, tavernLevel: 3, state: "秦", title: "滅楚副將" },
  { id: "g75_30", name: "李信", tier: "red", system: "brawler", growth: 0.72, tavernLevel: 3, state: "秦", title: "少年銳將" },
  { id: "g75_31", name: "章邯", tier: "red2", system: "brawler", growth: 0.65, tavernLevel: 2, state: "秦", title: "驪山刑徒" },
  { id: "g75_32", name: "屠睢", tier: "red2", system: "brawler", growth: 0.65, tavernLevel: 2, state: "秦", title: "南征百越" },
  { id: "g75_33", name: "任囂", tier: "red2", system: "brawler", growth: 0.65, tavernLevel: 2, state: "秦", title: "嶺南尉" },
  { id: "g75_34", name: "趙括", tier: "red2", system: "strategist", growth: 0.65, tavernLevel: 2, state: "趙", title: "紙上談兵" },
  { id: "g75_35", name: "顏聚", tier: "red2", system: "brawler", growth: 0.65, tavernLevel: 2, state: "趙", title: "代地殘將" },
  { id: "g75_36", name: "扈輒", tier: "red2", system: "brawler", growth: 0.65, tavernLevel: 2, state: "趙", title: "平陽之戰" },
  { id: "g75_37", name: "龐煖", tier: "red2", system: "brawler", growth: 0.65, tavernLevel: 2, state: "趙", title: "合縱攻秦" },
  { id: "g75_38", name: "匡章", tier: "red2", system: "brawler", growth: 0.65, tavernLevel: 2, state: "齊", title: "破燕之師" },
  { id: "g75_39", name: "景陽", tier: "red2", system: "brawler", growth: 0.65, tavernLevel: 2, state: "齊", title: "楚將悍勇" },
  { id: "g75_40", name: "昭陽", tier: "red2", system: "brawler", growth: 0.65, tavernLevel: 2, state: "楚", title: "滅越之功" },
  { id: "g75_41", name: "莊蹻", tier: "red2", system: "brawler", growth: 0.65, tavernLevel: 2, state: "楚", title: "垂沙興兵" },
  { id: "g75_42", name: "公孫衍", tier: "red2", system: "strategist", growth: 0.65, tavernLevel: 2, state: "魏", title: "犀首合縱" },
  { id: "g75_43", name: "甘茂", tier: "red2", system: "strategist", growth: 0.65, tavernLevel: 2, state: "秦", title: "拔韓宜陽" },
  { id: "g75_44", name: "樗里疾", tier: "red2", system: "strategist", growth: 0.65, tavernLevel: 2, state: "秦", title: "智囊" },
  { id: "g75_45", name: "魏冉", tier: "red2", system: "brawler", growth: 0.65, tavernLevel: 2, state: "秦", title: "穰侯專權" },
  { id: "g75_46", name: "胡傷", tier: "white", system: "brawler", growth: 0.50, tavernLevel: 1, state: "趙", title: "趙軍悍卒" },
  { id: "g75_47", name: "王稽", tier: "white", system: "brawler", growth: 0.50, tavernLevel: 1, state: "秦", title: "謁者" },
  { id: "g75_48", name: "樊於期", tier: "white", system: "brawler", growth: 0.50, tavernLevel: 1, state: "秦", title: "叛將" },
  { id: "g75_49", name: "桓齮", tier: "white", system: "brawler", growth: 0.50, tavernLevel: 1, state: "秦", title: "東郡之將" },
  { id: "g75_50", name: "楊端和", tier: "white", system: "brawler", growth: 0.50, tavernLevel: 1, state: "秦", title: "剿趙之師" },
  { id: "g75_51", name: "羌瘣", tier: "white", system: "brawler", growth: 0.50, tavernLevel: 1, state: "秦", title: "井陘之兵" },
  { id: "g75_52", name: "趙蔥", tier: "white", system: "brawler", growth: 0.50, tavernLevel: 1, state: "趙", title: "趙軍左右" },
  { id: "g75_53", name: "韓倉", tier: "white", system: "brawler", growth: 0.50, tavernLevel: 1, state: "秦", title: "韓地吏" },
  { id: "g75_54", name: "蓋聶", tier: "white", system: "brawler", growth: 0.50, tavernLevel: 1, state: "燕", title: "劍客" },
  { id: "g75_55", name: "秦舞陽", tier: "white", system: "brawler", growth: 0.50, tavernLevel: 1, state: "燕", title: "少年刺客" },
  { id: "g75_56", name: "聶政", tier: "white", system: "brawler", growth: 0.50, tavernLevel: 1, state: "韓", title: "刺客" },
  { id: "g75_57", name: "豫讓", tier: "white", system: "brawler", growth: 0.50, tavernLevel: 1, state: "趙", title: "漆身吞炭" },
  { id: "g75_58", name: "要離", tier: "white", system: "brawler", growth: 0.50, tavernLevel: 1, state: "吳", title: "斷臂刺慶" },
  { id: "g75_59", name: "專諸", tier: "white", system: "brawler", growth: 0.50, tavernLevel: 1, state: "吳", title: "魚腸劍" },
  { id: "g75_60", name: "司馬尚", tier: "white", system: "brawler", growth: 0.50, tavernLevel: 1, state: "趙", title: "守邊" },
  { id: "g75_61", name: "趙忽", tier: "white", system: "brawler", growth: 0.50, tavernLevel: 1, state: "趙", title: "趙軍偏裨" },
  { id: "g75_62", name: "魏加", tier: "white", system: "strategist", growth: 0.50, tavernLevel: 1, state: "楚", title: "說楚之臣" },
  { id: "g75_63", name: "田盼", tier: "white", system: "brawler", growth: 0.50, tavernLevel: 1, state: "齊", title: "齊將" },
  { id: "g75_64", name: "觸龍", tier: "white", system: "strategist", growth: 0.50, tavernLevel: 1, state: "趙", title: "說太后" },
  { id: "g75_65", name: "唐雎", tier: "white", system: "strategist", growth: 0.50, tavernLevel: 1, state: "魏", title: "布衣之怒" },
  { id: "g75_66", name: "毛遂", tier: "white", system: "strategist", growth: 0.50, tavernLevel: 1, state: "趙", title: "自薦" },
  { id: "g75_67", name: "藺相如", tier: "white", system: "strategist", growth: 0.50, tavernLevel: 1, state: "趙", title: "完璧歸趙" },
  { id: "g75_68", name: "趙勝", tier: "white", system: "strategist", growth: 0.50, tavernLevel: 1, state: "趙", title: "平原君" },
  { id: "g75_69", name: "虞卿", tier: "white", system: "strategist", growth: 0.50, tavernLevel: 1, state: "趙", title: "萬言書" },
  { id: "g75_70", name: "樂間", tier: "white", system: "brawler", growth: 0.50, tavernLevel: 1, state: "燕", title: "樂氏遺將" },
  { id: "g75_71", name: "騎劫", tier: "white", system: "brawler", growth: 0.50, tavernLevel: 1, state: "燕", title: "即墨之敗" },
  { id: "g75_72", name: "燕武成", tier: "white", system: "brawler", growth: 0.50, tavernLevel: 1, state: "燕", title: "燕王宗室" },
  { id: "g75_73", name: "秦開", tier: "white", system: "brawler", growth: 0.50, tavernLevel: 1, state: "燕", title: "破東胡" },
  { id: "g75_74", name: "羋戎", tier: "white", system: "strategist", growth: 0.50, tavernLevel: 1, state: "秦", title: "華陽君" },
  { id: "g75_75", name: "玄甲親衛長", tier: "white", system: "brawler", growth: 0.50, tavernLevel: 1, state: "秦", title: "秦王親衛" },
  // Item 34：新增 3 名頂尖暗金先秦女戰士（不納入引導 NPC 青禾）。
  { id: "g75_76", name: "越女·阿青", tier: "darkgold", system: "brawler", growth: 1.00, tavernLevel: 10, state: "越", title: "竹林劍姬" },
  { id: "g75_77", name: "婦好", tier: "darkgold", system: "brawler", growth: 1.00, tavernLevel: 10, state: "商", title: "青銅重甲女帥" },
  { id: "g75_78", name: "鍾離春", tier: "darkgold", system: "brawler", growth: 1.00, tavernLevel: 10, state: "齊", title: "無鹽女帥" },
]

export const GENERAL75_BY_ID: Readonly<Record<string, General75>> = Object.fromEntries(
  GENERALS75.map((entry) => [entry.id, entry]),
)

export const TIER75_META: Readonly<Record<Tier75, Tier75Meta>> = Object.fromEntries(
  TIERS75.map((meta) => [meta.id, meta]),
) as Record<Tier75, Tier75Meta>

export function general75Of(id: string): General75 | null {
  return GENERAL75_BY_ID[id] ?? null
}

/** 依名查找（酒館與圖鑑以中文名對照）。 */
export function general75ByName(name: string): General75 | null {
  return GENERALS75.find((entry) => entry.name === name) ?? null
}

export function byTier75(tier: Tier75): General75[] {
  return GENERALS75.filter((entry) => entry.tier === tier)
}

export function tierCounts75(): Record<Tier75, number> {
  const counts: Record<Tier75, number> = { darkgold: 0, gold: 0, red: 0, red2: 0, white: 0 }
  for (const entry of GENERALS75) counts[entry.tier] += 1
  return counts
}

/** 酒館當前等級可解鎖的完整名冊（含更低門檻者）。 */
export function pool75ForTavern(tavernLevel: number): General75[] {
  const level = Number.isFinite(tavernLevel) ? Math.max(0, tavernLevel) : 0
  return GENERALS75.filter((entry) => level >= entry.tavernLevel)
}

/** 剛解鎖的一檔（等級跨過門檻時用作提示）。 */
export function unlockedAt75(tavernLevel: number): General75[] {
  return GENERALS75.filter((entry) => entry.tavernLevel === tavernLevel)
}

/** Lv.1 六維（與 2009 層同一底座與成長向量，只把品階倍率換成 growth）。 */
export function stats75Of(entry: General75, level = 1): SixStats & { level: number } {
  const growth = DARKGOLD_GROWTH[entry.system]
  const steps = Math.max(0, Math.round(level) - 1)
  const scale = (value: number) => Math.round(value * entry.growth)
  return {
    atk: Math.max(0, BASE_STATS.atk + scale(growth.atk) * steps),
    def: Math.max(0, BASE_STATS.def + scale(growth.def) * steps),
    int: Math.max(0, BASE_STATS.int + scale(growth.int) * steps),
    spi: Math.max(0, BASE_STATS.spi + scale(growth.spi) * steps),
    spd: Math.max(0, BASE_STATS.spd + scale(growth.spd) * steps),
    cmd: Math.max(0, BASE_STATS.cmd + scale(growth.cmd) * steps),
    level: Math.max(1, Math.round(level)),
  }
}
