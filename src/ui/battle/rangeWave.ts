/**
 * WP-62A 範圍波紋：預備移動／預備攻擊的高亮格，不再是靜態色塊。
 *
 * WP-74d：主戲改為「單格浮起」——每格由地面鼓起（alpha 0→滿、scale 0.86→1、y +10→0），
 * 以曼哈頓距離做 78ms／格 的階梯延遲，由部隊所在格向外一格格擴散；
 * 舊的統一呼吸只留作極輕緩流底紋，唔再蓋過出場。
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

/** WP-74d：單格出場節奏（逐格淡入＋鼓起，取代整層統一呼吸）。 */
export const RANGE_RISE = {
  /** 每遠一格延後幾多毫秒才開始鼓起 */
  staggerMs: 150,
  /** 單格由 0 浮到滿所需的毫秒 */
  riseMs: 480,
  /** 攻擊格在移動格波前之後再等幾多毫秒，令青玉波與赤金波分得開 */
  attackDelayMs: 160,
  /** 未浮起時的起始縮放 */
  startScale: 0.86,
  /** 未浮起時向下沉幾多像素（浮起即回到 0） */
  startLiftY: 10,
  /** 格內出場環的時長 */
  ringMs: 620,
  /** 由部隊腳下向外擴散的大環時長 */
  coreRingMs: 780,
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

export interface RangeRise {
  /** 出場進度：0＝仍在地面以下、1＝完全浮起 */
  a: number
  /** 該格此刻的縮放（0.86 → 1） */
  s: number
  /** 該格此刻要向下的位移（10 → 0） */
  y: number
}

/**
 * WP-74d 單格出場：以「該格與部隊的曼哈頓距離」做階梯延遲，逐格由地面鼓起。
 * 攻擊格整段再延 `attackDelayMs`，令青玉波先走完、赤金波才接上。
 */
export function rangeRise(ageMs: number, distance: number, attack = false): RangeRise {
  const delay = distance * RANGE_RISE.staggerMs + (attack ? RANGE_RISE.attackDelayMs : 0)
  const t = (ageMs - delay) / RANGE_RISE.riseMs
  if (!Number.isFinite(t) || t <= 0) {
    return { a: 0, s: RANGE_RISE.startScale, y: RANGE_RISE.startLiftY }
  }
  if (t >= 1) return { a: 1, s: 1, y: 0 }
  const e = 1 - (1 - t) ** 3
  return {
    a: e,
    s: RANGE_RISE.startScale + (1 - RANGE_RISE.startScale) * e,
    y: (1 - e) * RANGE_RISE.startLiftY,
  }
}

/** 格內出場環進度：0 → 1（環由格心擴到格緣並淡出）。 */
export function rangeRing(ageMs: number, distance: number, attack = false): number {
  const delay = distance * RANGE_RISE.staggerMs + (attack ? RANGE_RISE.attackDelayMs : 0)
  const t = (ageMs - delay) / RANGE_RISE.ringMs
  if (!Number.isFinite(t) || t <= 0) return 0
  return Math.min(1, t)
}

/** 由部隊腳下向外擴散的大環進度：0 → 1。 */
export function rangeCoreRing(ageMs: number): number {
  const t = ageMs / RANGE_RISE.coreRingMs
  if (!Number.isFinite(t) || t <= 0) return 0
  return Math.min(1, t)
}
