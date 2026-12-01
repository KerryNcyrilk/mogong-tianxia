/**
 * WP-28B 40×40 單機大地圖：本地種子確定性生成，主城固定 (20,20)。
 * 切比雪夫距離分四圈：近郊 1–6／邊境 7–12／前線 13–17／禁區 18–20（含四角秦軍要塞）。
 * 同時佔領上限 `min(4, 1 + floor(官府Lv/4))`；駐守最高 12 小時離線產出。
 */

export const MAP_SIZE = 40
export const HOME = { x: 20, y: 20 } as const
export const WORLD_SEED = 20261130
export const MAX_GARRISON_H = 12

export type Ring = "suburb" | "frontier" | "battle" | "forbidden"

export const RING_LABEL: Record<Ring, string> = {
  suburb: "近郊",
  frontier: "邊境",
  battle: "前線",
  forbidden: "禁區",
}

export type TileKind = "home" | "empty" | "farm" | "forest" | "mine" | "quarry" | "bandit" | "fort" | "ruins"

export const TILE_LABEL: Record<TileKind, string> = {
  home: "墨家主城",
  empty: "荒地",
  farm: "糧田",
  forest: "林場",
  mine: "鐵礦",
  quarry: "石場",
  bandit: "匪寨",
  fort: "秦軍要塞",
  ruins: "古戰場遺跡",
}

export interface MapTile {
  x: number
  y: number
  ring: Ring
  kind: TileKind
  /** 該格產出等級（1 起，越大越多）。 */
  tier: number
}

/** 切比雪夫距離（主城為 0）。 */
export function chebyshev(x: number, y: number): number {
  return Math.max(Math.abs(x - HOME.x), Math.abs(y - HOME.y))
}

export function ringOf(x: number, y: number): Ring | "home" {
  const d = chebyshev(x, y)
  if (d === 0) return "home"
  if (d <= 6) return "suburb"
  if (d <= 12) return "frontier"
  if (d <= 17) return "battle"
  return "forbidden"
}

/** 四角秦軍要塞（禁區圈四個角落 ±）。 */
const FORT_CORNERS = [
  { x: 1, y: 1 },
  { x: 38, y: 1 },
  { x: 1, y: 38 },
  { x: 38, y: 38 },
]

/** 同一格多次取樣要一致：以格坐標混種子做 LCG。 */
function tileRandom(seed: number, x: number, y: number): number {
  let h = seed ^ (x * 73856093) ^ (y * 19349663)
  h = (h ^ (h >>> 13)) * 1274126177
  h ^= h >>> 16
  return ((h >>> 0) % 100000) / 100000
}

function kindFor(ring: Ring, r: number): TileKind {
  if (ring === "suburb") {
    if (r < 0.34) return "farm"
    if (r < 0.62) return "forest"
    if (r < 0.70) return "quarry"
    return "empty"
  }
  if (ring === "frontier") {
    if (r < 0.30) return "mine"
    if (r < 0.50) return "farm"
    if (r < 0.68) return "forest"
    if (r < 0.80) return "bandit"
    return "empty"
  }
  if (ring === "battle") {
    if (r < 0.34) return "bandit"
    if (r < 0.52) return "ruins"
    if (r < 0.68) return "mine"
    return "empty"
  }
  // forbidden
  if (r < 0.55) return "fort"
  if (r < 0.75) return "bandit"
  return "ruins"
}

/** 一次過生成整張地圖（純函數，同 seed 必同結果）。 */
export function generateWorld(seed: number = WORLD_SEED): MapTile[][] {
  const rows: MapTile[][] = []
  for (let y = 0; y < MAP_SIZE; y += 1) {
    const row: MapTile[] = []
    for (let x = 0; x < MAP_SIZE; x += 1) {
      const place = ringOf(x, y)
      if (place === "home") {
        row.push({ x, y, ring: "suburb", kind: "home", tier: 1 })
        continue
      }
      const r = tileRandom(seed, x, y)
      const fort = FORT_CORNERS.some((corner) => corner.x === x && corner.y === y)
      const kind: TileKind = fort ? "fort" : kindFor(place, r)
      const d = chebyshev(x, y)
      const tier = place === "forbidden" ? 5 : place === "battle" ? 4 : place === "frontier" ? Math.min(3, 1 + Math.floor(d / 5)) : 1
      row.push({ x, y, ring: place, kind, tier })
    }
    rows.push(row)
  }
  return rows
}

export function tileAt(world: MapTile[][], x: number, y: number): MapTile | null {
  return world[y]?.[x] ?? null
}

/** 同時佔領上限。 */
export function claimCap(governanceLevel: number): number {
  return Math.min(4, 1 + Math.floor(Math.max(0, governanceLevel) / 4))
}

export function canClaim(claimed: number, governanceLevel: number): boolean {
  return claimed < claimCap(governanceLevel)
}

/** 行軍總減時硬下限：所有來源（急行輜重＋馬廄）合計最多 −50%。 */
export const MARCH_FACTOR_FLOOR = 0.5

/** 行軍耗時（秒）；`supplyFactor` 為 1 - 急行輜重減幅 ×（1 - 馬廄行軍減時）。 */
export function marchSeconds(x: number, y: number, supplyFactor = 1): number {
  const d = chebyshev(x, y)
  return Math.max(15, Math.round(d * 12 * Math.max(MARCH_FACTOR_FLOOR, Math.min(1, supplyFactor))))
}

/** 駐守離線產出（最多 12 小時）；非資源格回零。 */
export function garrisonYield(tile: MapTile, hours: number): { food: number; wood: number; iron: number; stone: number; coin: number } {
  const capped = Math.min(MAX_GARRISON_H, Math.max(0, hours))
  const out = { food: 0, wood: 0, iron: 0, stone: 0, coin: 0 }
  if (capped <= 0) return out
  const perHour = 40 * tile.tier
  if (tile.kind === "farm") out.food = Math.floor(perHour * capped)
  else if (tile.kind === "forest") out.wood = Math.floor(perHour * capped)
  else if (tile.kind === "mine") out.iron = Math.floor(perHour * capped)
  else if (tile.kind === "quarry") out.stone = Math.floor(perHour * capped)
  else if (tile.kind === "ruins") out.coin = Math.floor(30 * tile.tier * capped)
  return out
}

/** 佔領解鎖：只有主城、近郊、邊境、前線可佔；禁區要塞要打（不可直接佔）。 */
export function claimable(tile: MapTile): boolean {
  return tile.kind !== "home" && tile.kind !== "fort" && tile.ring !== "forbidden"
}

export interface WorldStats {
  total: number
  home: number
  byRing: Record<Ring, number>
  byKind: Record<TileKind, number>
}

export function worldStats(world: MapTile[][]): WorldStats {
  const byRing: Record<Ring, number> = { suburb: 0, frontier: 0, battle: 0, forbidden: 0 }
  const byKind: Record<TileKind, number> = { home: 0, empty: 0, farm: 0, forest: 0, mine: 0, quarry: 0, bandit: 0, fort: 0, ruins: 0 }
  let home = 0
  for (const row of world) {
    for (const tile of row) {
      if (tile.kind === "home") home += 1
      byRing[tile.ring] += 1
      byKind[tile.kind] += 1
    }
  }
  return { total: MAP_SIZE * MAP_SIZE, home, byRing, byKind }
}
