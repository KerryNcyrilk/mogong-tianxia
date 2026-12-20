/**
 * WP-40 ②：S1–S10 戰棋關卡差異化——增量設定檔（零改 `data/stages.json`）。
 *
 * 三層內容：
 * 1. `terrain`：12×8 棋盤上的特色地形格（每關 4–8 格），棋盤繪製圖示、懸停可讀說明；
 * 2. `affix`：關卡專屬戰場詞綴（S4 關隘箭雨 … S10 王師護盾），數值效果由 `src/combat/board.ts` 讀取；
 * 3. `victory`：多樣化勝利條件（全殲／斬首主將／堅守 N 回合），另有 `turnLimit` 詞綴限時。
 *
 * 本檔只放資料與純查詢函數，不引用任何渲染或戰鬥模組；
 * 座標一律以 `data/stages.json` 的 12×8（x 0–11、y 0–7）為準。
 */

export type TerrainKind = "highground" | "tower" | "barricade" | "river" | "forest" | "oil"

export interface TerrainCell {
  x: number
  y: number
  kind: TerrainKind
}

export interface TerrainDef {
  label: string
  /** 棋盤格上的兩字縮寫。 */
  short: string
  note: string
  /** Pixi 繪製用的十六進位色值。 */
  tint: number
}

export const TERRAIN: Readonly<Record<TerrainKind, TerrainDef>> = {
  highground: { label: "高地", short: "高", note: "遠程部隊駐此：射程 +1、攻擊 +15%", tint: 0xc9a227 },
  tower: { label: "箭樓", short: "樓", note: "遠程部隊駐此：射程 +1、攻擊 +15%", tint: 0xc8a96b },
  barricade: { label: "拒馬", short: "拒", note: "障礙格，任何部隊不可通行", tint: 0x6b625a },
  river: { label: "河道", short: "河", note: "障礙格，任何部隊不可通行（橋位除外）", tint: 0x55603f },
  forest: { label: "密林", short: "林", note: "駐守此格受擊傷害 -20%", tint: 0x6e8b4f },
  oil: { label: "火油陣", short: "火", note: "停駐每回合結算時損失 8% 兵力", tint: 0xa5342a },
}

/** 障礙地形：不可進入、不可穿越。 */
export function terrainBlocks(kind: TerrainKind): boolean {
  return kind === "barricade" || kind === "river"
}

/** 遠程部隊在障礙地形的增益格。 */
export function terrainBoostsRanged(kind: TerrainKind): boolean {
  return kind === "highground" || kind === "tower"
}

export type AffixEffect = "none" | "arrowRain" | "openPlain" | "fireOx" | "mud" | "ambush" | "turnLimit" | "royalShield"

export interface StageAffix {
  id: string
  label: string
  note: string
  effect: AffixEffect
  /** 數值參數（按 effect 取用；none 可省）。 */
  value?: number
}

export type VictoryKind = "rout" | "decapitate" | "hold"

export interface StageVictory {
  kind: VictoryKind
  /** decapitate：敵主將所在格（必與 `data/*.json` 某一敵軍格重合）。 */
  boss?: { x: number; y: number }
  bossName?: string
  /** 王師護盾：主將左右兩名親衛所在格，未清完前主將減傷。 */
  guards?: readonly { x: number; y: number }[]
  /** hold：需堅守的回合數。 */
  rounds?: number
  label: string
  note: string
}

export interface StageDropFocus {
  /** 本關定點偏向的裝備部位（中文）。 */
  slots: readonly string[]
  /** 本關固定產出的基礎資源（中文）。 */
  resources: readonly string[]
}

export interface StageModifier {
  id: string
  name: string
  terrain: readonly TerrainCell[]
  affix: StageAffix
  victory: StageVictory
  /** 推薦克制兵種（戰前情報卡）。 */
  recommend: string
  dropFocus: StageDropFocus
}

const cells = (...pairs: ReadonlyArray<readonly [number, number, TerrainKind]>): TerrainCell[] =>
  pairs.map(([x, y, kind]) => ({ x, y, kind }))

/** 十關（S1–S10）逐關設定。地形格刻意避開出陣位（1,2／2,4／1,6）與敵軍站位。 */
export const STAGE_MODIFIERS: Readonly<Record<string, StageModifier>> = {
  s_yecun: {
    id: "s_yecun",
    name: "野村",
    terrain: cells([5, 2, "highground"], [4, 5, "forest"], [6, 4, "oil"], [3, 6, "barricade"]),
    affix: { id: "none", label: "無特殊詞綴", note: "流寇烏合，無額外加成；地形已足夠", effect: "none" },
    victory: { kind: "rout", label: "全殲敵軍", note: "擊破場上所有秦軍即勝" },
    recommend: "刀兵正面推進，騎兵繞高地側擊",
    dropFocus: { slots: ["武器", "護甲"], resources: ["糧食", "木材"] },
  },
  s_shankou: {
    id: "s_shankou",
    name: "山口",
    terrain: cells([6, 1, "barricade"], [6, 4, "barricade"], [5, 6, "highground"], [4, 3, "forest"]),
    affix: { id: "none", label: "無特殊詞綴", note: "狹口地形本身已限制騎兵衝鋒", effect: "none" },
    victory: { kind: "rout", label: "全殲敵軍", note: "擊破場上所有秦軍即勝" },
    recommend: "弓兵佔高地壓制，戟兵卡山口剋騎",
    dropFocus: { slots: ["武器", "護甲"], resources: ["糧食", "木材"] },
  },
  s_qinying: {
    id: "s_qinying",
    name: "秦營",
    terrain: cells([9, 2, "tower"], [6, 5, "oil"], [4, 2, "forest"], [5, 1, "river"]),
    affix: { id: "none", label: "無特殊詞綴", note: "秦軍前營列陣嚴整，但無特殊戰法", effect: "none" },
    // WP-60B：S3 編制只有盾兵與弓兵（`data/stages.json`），(8,6) 並無神獸，
    // 舊「斬首主將：秦營神獸」於編制上既說不通、亦判定不到，改回全殲；推薦也不再提未解鎖的學者。
    victory: { kind: "rout", label: "全殲敵軍", note: "擊破場上所有秦軍即勝" },
    recommend: "刀兵正面推進，弓兵壓制盾陣，盾兵擋箭",
    dropFocus: { slots: ["武器", "護甲"], resources: ["糧食", "生鐵"] },
  },
  s_hangu: {
    id: "s_hangu",
    name: "函谷關",
    terrain: cells([8, 2, "tower"], [6, 3, "barricade"], [5, 5, "highground"], [7, 6, "oil"], [3, 3, "forest"]),
    affix: {
      id: "arrowRain",
      label: "關隘箭雨",
      note: "首回合敵遠程射程 +1，先躲掩體再推進",
      effect: "arrowRain",
      value: 1,
    },
    victory: { kind: "rout", label: "全殲敵軍", note: "擊破場上所有秦軍即勝" },
    recommend: "盾兵頂箭雨開路，騎兵繞右翼",
    dropFocus: { slots: ["武器", "護甲"], resources: ["生鐵", "石頭"] },
  },
  s_xianyang: {
    id: "s_xianyang",
    name: "咸陽宮",
    terrain: cells([4, 1, "highground"], [4, 6, "highground"], [9, 3, "tower"], [6, 4, "oil"], [3, 4, "forest"], [5, 2, "river"]),
    // WP-44 ②：把原本實作但從未掛載的「開闊平原」正式掛上 S5；
    // 數值由 `board.ts` 的 `effectiveMove()` 讀（騎兵 +1，步弓不受限）。
    affix: { id: "openPlain", label: "開闊平原", note: "城前曠野，騎兵移動 +1；步弓不受影響", effect: "openPlain", value: 1 },
    victory: {
      kind: "decapitate",
      boss: { x: 11, y: 7 },
      bossName: "王翦親衛",
      label: "斬首主將：王翦親衛",
      note: "擊破 (11,7) 盾兵主將即勝；側翼親衛會回護",
    },
    recommend: "學者破甲後騎兵補刀，集中突破盾陣主將",
    dropFocus: { slots: ["武器", "護甲"], resources: ["生鐵", "玉石"] },
  },
  s_linzi: {
    id: "s_linzi",
    name: "臨淄書院",
    terrain: cells([4, 2, "forest"], [4, 5, "forest"], [6, 4, "oil"], [3, 6, "highground"], [9, 4, "tower"]),
    affix: { id: "none", label: "書院巷戰", note: "密林連片，適合伏擊與反打", effect: "none" },
    victory: {
      kind: "decapitate",
      boss: { x: 10, y: 1 },
      bossName: "田單",
      label: "斬首主將：田單",
      note: "擊破 (10,1) 戟兵主將即勝，敵陣自亂",
    },
    recommend: "騎兵穿密林突進，弓兵佔箭樓壓制",
    dropFocus: { slots: ["謀略飾品", "護甲"], resources: ["生鐵", "玉石"] },
  },
  s_chuishui: {
    id: "s_chuishui",
    name: "垂沙水寨",
    terrain: cells([5, 2, "river"], [6, 3, "river"], [6, 6, "river"], [3, 4, "forest"], [4, 0, "highground"], [7, 5, "barricade"]),
    affix: {
      id: "mud",
      label: "泥濘水澤",
      note: "騎兵移動 -1；步弓不受影響",
      effect: "mud",
      value: 1,
    },
    victory: { kind: "rout", label: "全殲敵軍", note: "擊破場上所有秦軍即勝" },
    recommend: "步弓為主，騎兵只作收尾，勿強渡河道",
    dropFocus: { slots: ["謀略飾品", "護甲"], resources: ["糧食", "玉石"] },
  },
  s_queu: {
    id: "s_queu",
    name: "閼與奇襲",
    terrain: cells([5, 3, "highground"], [5, 6, "highground"], [6, 2, "barricade"], [4, 4, "forest"], [7, 4, "oil"]),
    affix: {
      id: "ambush",
      label: "狹道伏兵",
      note: "第 2 回合敵側翼增援一小隊刀兵",
      effect: "ambush",
      value: 1,
    },
    victory: { kind: "rout", label: "全殲敵軍", note: "擊破場上所有秦軍（含伏兵）即勝" },
    recommend: "先佔高地，弓兵壓制狹道，戟兵剋騎",
    dropFocus: { slots: ["謀略飾品", "護甲"], resources: ["生鐵", "玉石"] },
  },
  s_julu: {
    id: "s_julu",
    name: "巨鹿堅城",
    terrain: cells([6, 3, "barricade"], [6, 5, "barricade"], [9, 4, "tower"], [6, 1, "oil"], [4, 4, "forest"]),
    affix: {
      id: "turnLimit",
      label: "破釜沉舟",
      note: "限 12 回合激戰，逾期未破城即判敗",
      effect: "turnLimit",
      value: 12,
    },
    victory: { kind: "rout", label: "全殲敵軍（12 回合內）", note: "第 12 回合結束前清光秦軍即勝" },
    recommend: "高爆發騎兵與神獸搶回合，學者破盾",
    dropFocus: { slots: ["套裝", "謀略飾品"], resources: ["玉石", "生鐵"] },
  },
  s_moshou: {
    id: "s_moshou",
    name: "墨守咸陽",
    terrain: cells([4, 3, "highground"], [4, 5, "highground"], [9, 3, "tower"], [6, 4, "oil"], [3, 2, "forest"], [5, 1, "river"]),
    affix: {
      id: "royalShield",
      label: "王師護盾",
      note: "左右親衛未清前，敵主將減傷 30%",
      effect: "royalShield",
      value: 0.3,
    },
    victory: {
      kind: "hold",
      rounds: 6,
      boss: { x: 11, y: 5 },
      bossName: "嬴政",
      guards: [
        { x: 8, y: 3 },
        { x: 9, y: 6 },
      ],
      label: "堅守 6 回合",
      note: "墨家非攻守城：撐過 6 回合敵軍攻勢即勝",
    },
    recommend: "盾兵結陣卡口，弓兵佔高地，勿主動出擊",
    dropFocus: { slots: ["神兵", "套裝"], resources: ["玉石", "生鐵"] },
  },
}

export function modifierOf(stageId: string): StageModifier | null {
  return STAGE_MODIFIERS[stageId] ?? null
}

export function terrainAt(stageId: string, x: number, y: number): TerrainCell | null {
  const stage = modifierOf(stageId)
  if (!stage) return null
  return stage.terrain.find((cell) => cell.x === x && cell.y === y) ?? null
}

/** 勝利條件的口語描述（戰前情報卡／戰場頂欄共用）。 */
export function victoryLine(victory: StageVictory): string {
  if (victory.kind === "decapitate") return victory.label
  if (victory.kind === "hold") return `堅守 ${victory.rounds ?? 6} 回合`
  return "全殲敵軍"
}

/** 戰前情報卡四行：地形／詞綴／勝利條件／推薦兵種。 */
export function intelLines(stageId: string): string[] {
  const stage = modifierOf(stageId)
  if (!stage) return []
  const kinds = [...new Set(stage.terrain.map((cell) => TERRAIN[cell.kind].label))]
  return [
    `地形：${kinds.join("、")}`,
    `詞綴：${stage.affix.label}——${stage.affix.note}`,
    `勝利：${victoryLine(stage.victory)}`,
    `推薦：${stage.recommend}`,
  ]
}
