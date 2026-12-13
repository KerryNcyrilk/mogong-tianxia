/**
 * WP-62A 範圍波紋：預備移動／預備攻擊的高亮格，不再是靜態色塊。
 *
 * 節奏共分兩段：
 * 1. 換到該兵種（`highlightId` 改變）時，一道波由該部隊所在格向外「浮起」一次；
 * 2. 之後轉為低幅度緩流（波紋極慢橫移、整體呼吸很輕），保持「水面活著」而不搶戲。
 */

export const RANGE_WAVE = {
  /** 單格浮起包絡時長（0→1→0） */
  liftMs: 560,
  /** 每遠一格延後多少毫秒浮起，形成由部隊向外擴散的波 */
  staggerMs: 42,
  /** 緩流時波紋每秒橫移像素 */
  driftPxPerSec: 34,
  /** 浮起時整格最多放大幾倍 */
  liftScale: 0.11,
  /** 波紋在緩流時的基礎透明度 */
  driftAlpha: 0.26,
  /** 浮起時波紋額外加亮多少 */
  liftAlpha: 0.5,
} as const

/** 可移動格用青玉白，可打格用赤金，與格子的底色同一套語言。 */
export const RANGE_WAVE_COLOR = {
  move: 0x9bebdd,
  attack: 0xffdcaa,
} as const

export interface RangeWaveCell {
  key: string
  /** 曼哈頓格距（以觸發部隊為原點）；無原點時一律 0 */
  distance: number
  /** 每格固定相位差，避免所有格紋同步得像印花 */
  phase: number
}

export function rangeWaveCells(
  keys: Iterable<string>,
  origin: { x: number; y: number } | null,
): RangeWaveCell[] {
  const cells: RangeWaveCell[] = []
  for (const key of keys) {
    const [x, y] = key.split(",").map(Number)
    const distance =
      origin && Number.isFinite(x) && Number.isFinite(y)
        ? Math.abs(x - origin.x) + Math.abs(y - origin.y)
        : 0
    cells.push({
      key,
      distance,
      phase: (((x || 0) * 37 + (y || 0) * 61) % 64 + 64) % 64,
    })
  }
  cells.sort((a, b) => a.distance - b.distance || a.key.localeCompare(b.key))
  return cells
}

/** 浮起包絡：0（未開始）→ 1（峰）→ 0（已落地），越遠的格越遲起波。 */
export function rangeLift(ageMs: number, distance: number): number {
  const local = (ageMs - distance * RANGE_WAVE.staggerMs) / RANGE_WAVE.liftMs
  if (!Number.isFinite(local) || local <= 0 || local >= 1) return 0
  return Math.sin(local * Math.PI)
}

/** 緩流階段的波紋橫移量（像素），以毫秒為單位。 */
export function rangeDrift(nowMs: number, phase: number): number {
  return ((nowMs / 1000) * RANGE_WAVE.driftPxPerSec + phase) % 64
}
