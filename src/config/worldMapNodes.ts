/**
 * WP-38A 天下大地圖「山河卷」15 座實繪據點座標表與古道貝茲曲線。
 *
 * 座標一律採相對底圖寬高之百分比 `(x: 0..100, y: 0..100)`，
 * 畫布內層以 `aspect-ratio: 16 / 9` 與 SVG `viewBox="0 0 2720 1530"` 鎖定比例，
 * 確保任意螢幕尺寸、縮放與拖曳下熱區、名牌、城旗、行軍路線零漂移。
 */

export type WorldNodeKind = "capital" | "resource" | "bandit" | "city"
export type WorldFaction = "ally" | "enemy" | "neutral"

export interface PointPct {
  /** 0..100 相對 2720 寬度。 */
  x: number
  /** 0..100 相對 1530 高度。 */
  y: number
}

export interface WorldTribute {
  coins?: number
  food?: number
  wood?: number
  stone?: number
  iron?: number
}

export interface WorldNodeDef {
  id: string
  /** 正式繁體書面語名稱。 */
  name: string
  kind: WorldNodeKind
  /** 據點熱區中心。 */
  pos: PointPct
  /** 名牌中心錨點。 */
  nameplatePos: PointPct
  /** 城旗旗桿底部落點。 */
  flagAnchor: PointPct
  neighbors: readonly string[]
  enemyPower: number
  /** 單程基礎行軍秒數（中輕度離線節奏：近點 15–30 分鐘、中遠點 1–4 小時）。 */
  marchSeconds: number
  tributePerHour: WorldTribute
  firstClearReward: Record<string, number>
  initialFaction: WorldFaction
  initialFog: boolean
  /** 據點戰報與軍令卡簡介（純繁體書面語）。 */
  lore: string
}

export interface WorldRoadCurve {
  from: string
  to: string
  /** 二次貝茲控制點，貼合底圖古道弧度。 */
  controlPct: PointPct
}

export const WORLD_MAP_VIEWBOX = { width: 2720, height: 1530 } as const

/** WP-38 規格指定兵種呈現順序：刀 → 弓 → 盾 → 戟 → 騎 → 學 → 獸。 */
export const WORLD_TROOP_ORDER = [
  "blade",
  "bow",
  "shield",
  "halberd",
  "cavalry",
  "scholar",
  "beast",
] as const

export type WorldTroopUnit = (typeof WORLD_TROOP_ORDER)[number]

export const WORLD_UNIT_LABELS: Readonly<Record<string, string>> = {
  blade: "刀兵",
  bow: "弓兵",
  shield: "盾兵",
  halberd: "戟兵",
  cavalry: "騎兵",
  scholar: "學者",
  beast: "神獸",
}

export const WORLD_RESOURCE_LABELS: Readonly<Record<string, string>> = {
  coins: "刀幣",
  coin: "刀幣",
  food: "糧食",
  wood: "木材",
  stone: "石材",
  iron: "生鐵",
  shards: "精鐵碎片",
  prestige: "聲望",
  jade: "玉石",
}

export const WORLD_CAPITAL_ID = "node_mocheng"

export const WORLD_NODES: readonly WorldNodeDef[] = [
  {
    id: "node_mocheng",
    name: "墨城",
    kind: "capital",
    pos: { x: 50.5, y: 49.0 },
    nameplatePos: { x: 50.5, y: 37.5 },
    flagAnchor: { x: 50.0, y: 46.5 },
    neighbors: [
      "node_xianyang",
      "node_changping",
      "node_handan",
      "node_daliang",
      "node_xinzheng",
      "node_wancheng",
      "node_hexi_mine",
    ],
    enemyPower: 0,
    marchSeconds: 900,
    tributePerHour: {},
    firstClearReward: {},
    initialFaction: "ally",
    initialFog: false,
    lore: "墨門中樞王畿，四通八達，諸路遠征之兵馬皆由此拔營。",
  },
  {
    id: "node_hangu",
    name: "函谷關",
    kind: "city",
    pos: { x: 13.2, y: 58.0 },
    nameplatePos: { x: 13.2, y: 48.8 },
    flagAnchor: { x: 13.0, y: 52.0 },
    neighbors: ["node_hexi_mine", "node_wuguan"],
    enemyPower: 4200,
    marchSeconds: 7800,
    tributePerHour: { coins: 160, iron: 95, stone: 80 },
    firstClearReward: { coins: 2400, iron: 650, stone: 500, shards: 12, prestige: 90 },
    initialFaction: "enemy",
    initialFog: false,
    lore: "西扼重巒之雄關，一夫當關，控扼河西要道。",
  },
  {
    id: "node_hexi_mine",
    name: "河西鐵礦",
    kind: "resource",
    pos: { x: 26.2, y: 56.5 },
    nameplatePos: { x: 26.2, y: 47.5 },
    flagAnchor: { x: 28.5, y: 53.0 },
    neighbors: ["node_mocheng", "node_hangu", "node_wuguan"],
    enemyPower: 950,
    marchSeconds: 1080,
    tributePerHour: { iron: 120, stone: 50 },
    firstClearReward: { iron: 420, stone: 240, coins: 600, shards: 5, prestige: 25 },
    initialFaction: "neutral",
    initialFog: false,
    lore: "赤岩含精鐵，冶爐晝夜不息，可源源供輸軍械鑄造。",
  },
  {
    id: "node_xianyang",
    name: "咸陽",
    kind: "city",
    pos: { x: 25.8, y: 34.8 },
    nameplatePos: { x: 25.8, y: 28.0 },
    flagAnchor: { x: 26.0, y: 31.5 },
    neighbors: ["node_mocheng", "node_changping"],
    enemyPower: 2600,
    marchSeconds: 4200,
    tributePerHour: { coins: 135, food: 90, stone: 60 },
    firstClearReward: { coins: 1800, food: 800, stone: 420, shards: 8, prestige: 65 },
    initialFaction: "enemy",
    initialFog: false,
    lore: "關中舊都，背山面水，守軍擅弩陣與土城壁壘。",
  },
  {
    id: "node_changping",
    name: "長平",
    kind: "city",
    pos: { x: 45.2, y: 22.8 },
    nameplatePos: { x: 45.2, y: 16.0 },
    flagAnchor: { x: 45.2, y: 19.5 },
    neighbors: ["node_mocheng", "node_xianyang", "node_handan"],
    enemyPower: 2200,
    marchSeconds: 1800,
    tributePerHour: { coins: 120, iron: 75, food: 70 },
    firstClearReward: { coins: 1600, iron: 500, food: 650, shards: 7, prestige: 60 },
    initialFaction: "enemy",
    initialFog: false,
    lore: "北塞谷地古戰場，兩軍列壘對峙，奪之可護冀北糧線。",
  },
  {
    id: "node_handan",
    name: "邯鄲",
    kind: "city",
    pos: { x: 62.2, y: 23.0 },
    nameplatePos: { x: 62.2, y: 14.5 },
    flagAnchor: { x: 62.2, y: 18.5 },
    neighbors: ["node_mocheng", "node_changping", "node_jicheng", "node_daliang"],
    enemyPower: 3400,
    marchSeconds: 6600,
    tributePerHour: { coins: 150, food: 85, iron: 70 },
    firstClearReward: { coins: 2200, iron: 540, wood: 480, shards: 10, prestige: 80 },
    initialFaction: "enemy",
    initialFog: false,
    lore: "河北重鎮，胡服騎射遺風尚存，城垣高聳宏闊。",
  },
  {
    id: "node_jicheng",
    name: "薊城",
    kind: "city",
    pos: { x: 76.0, y: 12.2 },
    nameplatePos: { x: 76.0, y: 6.5 },
    flagAnchor: { x: 76.0, y: 9.5 },
    neighbors: ["node_handan"],
    enemyPower: 4800,
    marchSeconds: 10800,
    tributePerHour: { coins: 190, wood: 130, iron: 90 },
    firstClearReward: { coins: 3000, wood: 950, iron: 720, shards: 14, prestige: 110 },
    initialFaction: "enemy",
    initialFog: true,
    lore: "幽燕北隅孤城，雲霧常掩，破城可震懾邊塞諸部。",
  },
  {
    id: "node_daliang",
    name: "大梁",
    kind: "city",
    pos: { x: 66.5, y: 38.8 },
    nameplatePos: { x: 66.5, y: 32.0 },
    flagAnchor: { x: 66.5, y: 35.5 },
    neighbors: ["node_mocheng", "node_handan", "node_linzi", "node_songcheng"],
    enemyPower: 1850,
    marchSeconds: 1200,
    tributePerHour: { coins: 115, food: 110, wood: 65 },
    firstClearReward: { coins: 1450, food: 780, wood: 450, shards: 6, prestige: 50 },
    initialFaction: "enemy",
    initialFog: false,
    lore: "臨河平川要邑，商旅輻輳，水陸轉運極便。",
  },
  {
    id: "node_linzi",
    name: "臨淄",
    kind: "city",
    pos: { x: 85.5, y: 36.2 },
    nameplatePos: { x: 85.5, y: 29.5 },
    flagAnchor: { x: 85.5, y: 33.0 },
    neighbors: ["node_daliang", "node_songcheng"],
    enemyPower: 5200,
    marchSeconds: 12600,
    tributePerHour: { coins: 220, food: 120, wood: 90 },
    firstClearReward: { coins: 3400, food: 1000, stone: 680, shards: 16, prestige: 120 },
    initialFaction: "enemy",
    initialFog: true,
    lore: "東海之濱富庶名城，鹽鐵並興，歷為東方都會。",
  },
  {
    id: "node_songcheng",
    name: "宋城",
    kind: "city",
    pos: { x: 76.0, y: 51.5 },
    nameplatePos: { x: 76.0, y: 44.5 },
    flagAnchor: { x: 76.0, y: 47.8 },
    neighbors: ["node_daliang", "node_linzi", "node_xinzheng", "node_aocang"],
    enemyPower: 2500,
    marchSeconds: 5400,
    tributePerHour: { coins: 130, food: 95, stone: 60 },
    firstClearReward: { coins: 1750, food: 720, stone: 480, shards: 8, prestige: 60 },
    initialFaction: "enemy",
    initialFog: false,
    lore: "中原四戰之地，控東接南，乃通往臨淄與敖倉樞紐。",
  },
  {
    id: "node_xinzheng",
    name: "新鄭",
    kind: "city",
    pos: { x: 61.5, y: 62.2 },
    nameplatePos: { x: 61.5, y: 55.5 },
    flagAnchor: { x: 61.5, y: 58.8 },
    neighbors: ["node_mocheng", "node_songcheng", "node_wancheng", "node_aocang"],
    enemyPower: 1450,
    marchSeconds: 900,
    tributePerHour: { coins: 100, wood: 85, food: 80 },
    firstClearReward: { coins: 1200, wood: 600, food: 550, shards: 6, prestige: 45 },
    initialFaction: "enemy",
    initialFog: false,
    lore: "畿南近邑，守兵較弱，最適合新編偏師首戰取勝。",
  },
  {
    id: "node_aocang",
    name: "敖倉",
    kind: "resource",
    pos: { x: 74.2, y: 72.5 },
    nameplatePos: { x: 74.2, y: 65.0 },
    flagAnchor: { x: 74.2, y: 68.5 },
    neighbors: ["node_songcheng", "node_xinzheng", "node_yingdu"],
    enemyPower: 1250,
    marchSeconds: 3600,
    tributePerHour: { food: 180, wood: 65 },
    firstClearReward: { food: 950, wood: 320, coins: 780, shards: 5, prestige: 30 },
    initialFaction: "neutral",
    initialFog: false,
    lore: "圓倉連綿、積穀如山，奪取後大軍遠征糧秣無虞。",
  },
  {
    id: "node_wancheng",
    name: "宛城",
    kind: "city",
    pos: { x: 48.8, y: 74.5 },
    nameplatePos: { x: 48.8, y: 67.8 },
    flagAnchor: { x: 48.8, y: 71.0 },
    neighbors: ["node_mocheng", "node_xinzheng", "node_wuguan", "node_yingdu"],
    enemyPower: 1950,
    marchSeconds: 1500,
    tributePerHour: { coins: 110, iron: 70, food: 85 },
    firstClearReward: { coins: 1500, iron: 420, food: 600, shards: 7, prestige: 55 },
    initialFaction: "enemy",
    initialFog: false,
    lore: "南陽門戶，地勢平坦開闊，素為南北會師重鎮。",
  },
  {
    id: "node_wuguan",
    name: "武關",
    kind: "city",
    pos: { x: 27.2, y: 84.5 },
    nameplatePos: { x: 27.2, y: 77.2 },
    flagAnchor: { x: 27.2, y: 80.5 },
    neighbors: ["node_hangu", "node_hexi_mine", "node_wancheng", "node_yingdu"],
    enemyPower: 3800,
    marchSeconds: 9000,
    tributePerHour: { coins: 155, stone: 110, iron: 75 },
    firstClearReward: { coins: 2350, stone: 780, iron: 540, shards: 11, prestige: 85 },
    initialFaction: "enemy",
    initialFog: false,
    lore: "群峰夾峙之南塞雄關，險峻不下函谷。",
  },
  {
    id: "node_yingdu",
    name: "郢都",
    kind: "city",
    pos: { x: 63.5, y: 93.0 },
    nameplatePos: { x: 63.5, y: 86.0 },
    flagAnchor: { x: 63.5, y: 89.2 },
    neighbors: ["node_wancheng", "node_aocang", "node_wuguan"],
    enemyPower: 5800,
    marchSeconds: 14400,
    tributePerHour: { coins: 250, food: 145, stone: 95 },
    firstClearReward: { coins: 4000, food: 1200, iron: 800, shards: 20, prestige: 150 },
    initialFaction: "enemy",
    initialFog: true,
    lore: "江漢巨都，大水環繞，破此重城足以定鼎東南。",
  },
] as const

/** 與底圖古道貼合之二次貝茲曲線（每條無向邊定義一次）。 */
export const WORLD_ROAD_CURVES: readonly WorldRoadCurve[] = [
  { from: "node_mocheng", to: "node_xianyang", controlPct: { x: 37.5, y: 41.0 } },
  { from: "node_mocheng", to: "node_changping", controlPct: { x: 46.8, y: 36.2 } },
  { from: "node_mocheng", to: "node_handan", controlPct: { x: 58.2, y: 36.5 } },
  { from: "node_mocheng", to: "node_daliang", controlPct: { x: 59.0, y: 42.5 } },
  { from: "node_mocheng", to: "node_xinzheng", controlPct: { x: 55.8, y: 55.8 } },
  { from: "node_mocheng", to: "node_wancheng", controlPct: { x: 48.2, y: 61.5 } },
  { from: "node_mocheng", to: "node_hexi_mine", controlPct: { x: 38.0, y: 56.0 } },
  { from: "node_hangu", to: "node_hexi_mine", controlPct: { x: 20.0, y: 60.5 } },
  { from: "node_hangu", to: "node_wuguan", controlPct: { x: 19.5, y: 71.5 } },
  { from: "node_hexi_mine", to: "node_wuguan", controlPct: { x: 25.0, y: 70.0 } },
  { from: "node_xianyang", to: "node_changping", controlPct: { x: 35.8, y: 26.8 } },
  { from: "node_changping", to: "node_handan", controlPct: { x: 54.0, y: 24.5 } },
  { from: "node_handan", to: "node_jicheng", controlPct: { x: 70.0, y: 17.5 } },
  { from: "node_handan", to: "node_daliang", controlPct: { x: 66.8, y: 30.8 } },
  { from: "node_daliang", to: "node_linzi", controlPct: { x: 76.2, y: 35.0 } },
  { from: "node_daliang", to: "node_songcheng", controlPct: { x: 72.5, y: 44.5 } },
  { from: "node_linzi", to: "node_songcheng", controlPct: { x: 82.5, y: 45.2 } },
  { from: "node_songcheng", to: "node_xinzheng", controlPct: { x: 70.5, y: 57.5 } },
  { from: "node_songcheng", to: "node_aocang", controlPct: { x: 76.2, y: 62.5 } },
  { from: "node_xinzheng", to: "node_aocang", controlPct: { x: 67.5, y: 67.5 } },
  { from: "node_xinzheng", to: "node_wancheng", controlPct: { x: 55.8, y: 69.5 } },
  { from: "node_wancheng", to: "node_wuguan", controlPct: { x: 39.2, y: 81.8 } },
  { from: "node_wancheng", to: "node_yingdu", controlPct: { x: 54.5, y: 84.5 } },
  { from: "node_aocang", to: "node_yingdu", controlPct: { x: 70.5, y: 83.2 } },
  { from: "node_wuguan", to: "node_yingdu", controlPct: { x: 45.5, y: 92.2 } },
] as const

const NODE_MAP: ReadonlyMap<string, WorldNodeDef> = new Map(WORLD_NODES.map((node) => [node.id, node]))

export function worldNodeById(id: string): WorldNodeDef | null {
  return NODE_MAP.get(id) ?? null
}

export function findRoadCurve(a: string, b: string): WorldRoadCurve | null {
  for (const curve of WORLD_ROAD_CURVES) {
    if ((curve.from === a && curve.to === b) || (curve.from === b && curve.to === a)) return curve
  }
  return null
}

/** 百分比座標轉為 2720×1530 SVG 世界座標。 */
export function pctToViewBox(point: PointPct): { x: number; y: number } {
  return {
    x: (point.x / 100) * WORLD_MAP_VIEWBOX.width,
    y: (point.y / 100) * WORLD_MAP_VIEWBOX.height,
  }
}

/** 兩點間二次貝茲控制點（優先沿用已定義古道弧度）。 */
export function roadControlPoint(fromId: string, toId: string): PointPct {
  const curve = findRoadCurve(fromId, toId)
  if (curve) return curve.controlPct
  const a = worldNodeById(fromId)
  const b = worldNodeById(toId)
  if (!a || !b) return { x: 50, y: 50 }
  const mx = (a.pos.x + b.pos.x) / 2
  const my = (a.pos.y + b.pos.y) / 2
  const dx = b.pos.x - a.pos.x
  const dy = b.pos.y - a.pos.y
  const len = Math.hypot(dx, dy) || 1
  const curveOffset = Math.min(5.5, len * 0.14)
  return {
    x: Math.max(4, Math.min(96, mx - (dy / len) * curveOffset)),
    y: Math.max(4, Math.min(96, my + (dx / len) * curveOffset)),
  }
}

/** BFS 求最短古道路徑（供多段遠征備用）。 */
export function shortestNodePath(fromId: string, toId: string): string[] {
  if (fromId === toId) return [fromId]
  const queue: string[][] = [[fromId]]
  const visited = new Set<string>([fromId])
  while (queue.length > 0) {
    const path = queue.shift()!
    const last = path[path.length - 1]!
    const node = worldNodeById(last)
    if (!node) continue
    for (const nextId of node.neighbors) {
      if (visited.has(nextId)) continue
      const nextPath = [...path, nextId]
      if (nextId === toId) return nextPath
      visited.add(nextId)
      queue.push(nextPath)
    }
  }
  return [fromId, toId]
}

/** 產生行軍 SVG Path（終點沿切線退縮 `retractPx` 避免箭頭插進名牌／城心）。 */
export function buildMarchPathD(
  fromId: string,
  toId: string,
  retractPx = 36,
  retractStartPx = 22,
): string {
  const from = worldNodeById(fromId)
  const to = worldNodeById(toId)
  if (!from || !to) return ""
  const p0 = pctToViewBox(from.pos)
  const p2 = pctToViewBox(to.pos)
  const ctrl = pctToViewBox(roadControlPoint(fromId, toId))

  const startDx = ctrl.x - p0.x
  const startDy = ctrl.y - p0.y
  const startLen = Math.hypot(startDx, startDy) || 1
  const sx = p0.x + (startDx / startLen) * Math.min(retractStartPx, startLen * 0.25)
  const sy = p0.y + (startDy / startLen) * Math.min(retractStartPx, startLen * 0.25)

  const endDx = p2.x - ctrl.x
  const endDy = p2.y - ctrl.y
  const endLen = Math.hypot(endDx, endDy) || 1
  const ex = p2.x - (endDx / endLen) * Math.min(retractPx, endLen * 0.3)
  const ey = p2.y - (endDy / endLen) * Math.min(retractPx, endLen * 0.3)

  return `M ${sx.toFixed(1)},${sy.toFixed(1)} Q ${ctrl.x.toFixed(1)},${ctrl.y.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)}`
}
