import layoutJson from "../../data/cityLayoutV3.json"

/**
 * v3 換皮座標權威：data/cityLayoutV3.json（2496×1440 原圖像素）。
 * 舊 data/cityLayout.json 不動，灰盒渲染繼續讀它。
 */
export interface V3Zone {
  id: string
  label: string
  kind: string
  levelKind?: string
  /** 城外資源點用固定等級牌（唔跟內政等級走）。 */
  fixedLevel?: number
  action: string
  tag?: string
  badge: [number, number]
  polygon: [number, number][]
  /** WP-18B：獨立建築貼圖（覆蓋在底圖之上，透明 PNG）。 */
  sprite?: { src: string; x: number; y: number; w: number; h: number; anchor?: string }
}

export interface V3Layout {
  schema: number
  id: string
  note: string
  art: { src: string; w: number; h: number }
  zones: V3Zone[]
}

export const V3_LAYOUT = layoutJson as V3Layout

export interface V3Box {
  x: number
  y: number
  w: number
  h: number
}

export function zoneBounds(zone: V3Zone): V3Box {
  const xs = zone.polygon.map((point) => point[0])
  const ys = zone.polygon.map((point) => point[1])
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

/**
 * WP-64A（P1）：建築 sprite 疊圖表。
 * 由 scripts/gen-building-sprites.py 從 city_full_base_v11_2496x1440 同一底圖裁出、
 * 以 zone polygon 內縮＋羽化做 alpha，座標為 2496×1440 核心原點。
 * 只放 sprite 表、不動 data/*.json（紅線）：美術日後補正式透明 PNG 只需換檔、改此表。
 */
export const BUILDING_SPRITES: Record<string, { src: string; x: number; y: number; w: number; h: number }> = {
  gov: { src: "/art/city_sprites/gov.webp", x: 1216, y: 681, w: 723, h: 658 },
  academy: { src: "/art/city_sprites/academy.webp", x: 16, y: 1024, w: 588, h: 416 },
  drill: { src: "/art/city_sprites/drill.webp", x: 356, y: 723, w: 700, h: 377 },
  market: { src: "/art/city_sprites/market.webp", x: 1174, y: 378, w: 268, h: 284 },
  barrack: { src: "/art/city_sprites/barrack.webp", x: 1378, y: 298, w: 474, h: 204 },
  tavern: { src: "/art/city_sprites/tavern.webp", x: 2116, y: 871, w: 356, h: 273 },
}

/** 取該區可用 sprite：data 內建的優先，否則用程式內 sprite 表（不污染 data/*.json）。 */
export function spriteFor(zone: V3Zone): { src: string; x: number; y: number; w: number; h: number } | null {
  return zone.sprite ?? BUILDING_SPRITES[zone.id] ?? null
}

export function zoneById(id: string): V3Zone | null {
  return V3_LAYOUT.zones.find((zone) => zone.id === id) ?? null
}

export function v3zones(): V3Zone[] {
  return V3_LAYOUT.zones
}
