/**
 * WP-61A 資產目錄規範與載入快取。
 *
 * 約定落點：`public/art/units/spritesheets/<unitCode>.png` ＋ 同名 `.json`（PixiJS Spritesheet 格式）。
 * 原圖由美術後補；圖集未到齊期間，`ensureUnitSpriteSet()` 一律回 null，
 * 呼叫端即走舊渲染（零白塊、零報錯、不重複請求）。
 */
import { Assets, Rectangle, Texture } from "pixi.js"
import { asset } from "../../lib/asset.ts"
import type { Side, UnitType } from "../types.ts"

/** 七個我方兵種代碼。 */
export const ALLY_UNIT_CODES = [
  "ally_blade",
  "ally_halberd",
  "ally_cavalry",
  "ally_archer",
  "ally_shield",
  "ally_scholar",
  "ally_beast",
] as const

export type AllyUnitCode = (typeof ALLY_UNIT_CODES)[number]

/** 敵方代碼：有專屬圖集即用，無則鏡像複用同兵種我方圖集。 */
export function unitCodeForType(type: UnitType, side: Side): string {
  const table: Record<UnitType, AllyUnitCode> = {
    blade: "ally_blade",
    halberd: "ally_halberd",
    cavalry: "ally_cavalry",
    bow: "ally_archer",
    shield: "ally_shield",
    scholar: "ally_scholar",
    beast: "ally_beast",
  }
  const ally = table[type]
  return side === "defender" ? `enemy_${ally.slice(5)}` : ally
}

/**
 * 單格與網格約定。原圖尺寸以 JSON frames 為準，此處只作預設比例與工具換算。
 *
 * 注意軸向語意：`cols` 是幀軸（最多 6 幀：move／attack 各 6），`rows` 是動作軸（5 個動作）。
 * 派單原文寫「5 列 × 6 欄」，與「Col 0–5 共 6 幀」及「2048×1536 / 341×307」互斥；
 * 6×341=2046、5×307=1535 才對得上 2048×1536，故一律以 6 欄 × 5 列為準。
 */
export const SPRITE_GRID = {
  cols: 6,
  rows: 5,
  cellWidth: 341,
  cellHeight: 307,
  /** 腳底錨點：0.5 = 水平居中，0.88 = 圖格內人物腳位置。 */
  anchorX: 0.5,
  anchorY: 0.88,
} as const

export const UNIT_SPRITE_ROOT = "/art/units/spritesheets"

export function unitSpritesheetPaths(code: string): { png: string; json: string } {
  return {
    png: asset(`${UNIT_SPRITE_ROOT}/${code}.png`),
    json: asset(`${UNIT_SPRITE_ROOT}/${code}.json`),
  }
}

export type SquadAnimState = "idle" | "move" | "attack" | "hit" | "die"

export interface AnimSpec {
  /** 該狀態用了幾幀（第 0 幀起連續取用）。 */
  frames: number
  loop: boolean
  /** 播完停在末幀（死亡用）。 */
  clamp: boolean
  /** PixiJS 原生值，保留作對齊規格書。 */
  animationSpeed: number
  /** 實際每秒播放幀數（= animationSpeed × 60）。 */
  fps: number
  /** 播到第幾幀（0 基底）觸發 onImpact。 */
  impactFrame?: number
}

export const SQUAD_ANIM: Readonly<Record<SquadAnimState, AnimSpec>> = {
  idle: { frames: 4, loop: true, clamp: false, animationSpeed: 0.12, fps: 7.2 },
  move: { frames: 6, loop: true, clamp: false, animationSpeed: 0.18, fps: 10.8 },
  attack: { frames: 6, loop: false, clamp: false, animationSpeed: 0.22, fps: 13.2, impactFrame: 2 },
  hit: { frames: 2, loop: false, clamp: false, animationSpeed: 0.16, fps: 9.6 },
  die: { frames: 4, loop: false, clamp: true, animationSpeed: 0.14, fps: 8.4 },
}

/** 依規格書列序：Row 0 idle、Row 1 move、Row 2 attack、Row 3 hit、Row 4 die；Row 5 預留。 */
export const SQUAD_ANIM_ROWS: Readonly<Record<SquadAnimState, number>> = {
  idle: 0,
  move: 1,
  attack: 2,
  hit: 3,
  die: 4,
}

export interface SpriteFrameDesc {
  x: number
  y: number
  w: number
  h: number
}

export interface UnitSpriteSet {
  code: string
  /** 狀態 → 已切好的貼圖序列。 */
  frames: Record<SquadAnimState, Texture[]>
  /** 每狀態單格尺寸（供顯示縮放換算）。 */
  cell: { width: number; height: number }
}

type LoadState = "pending" | "ready" | "missing"

const cache = new Map<string, UnitSpriteSet>()
const status = new Map<string, LoadState>()
/** 負快取：缺檔不重複請求（每回合重畫都會問一次，否則會造成 404 風暴）。 */
const missingCodes = new Set<string>()
const inflight = new Map<string, Promise<UnitSpriteSet | null>>()

interface SpritesheetJson {
  frames?: Record<string, { frame: SpriteFrameDesc }>
  meta?: { size?: { w?: number; h?: number }; scale?: string | number }
}

/** 由 JSON 的 frame 名取格：支援 `r{row}c{col}` 與 `<state>_<index>` 兩種命名。 */
function collectFrames(json: SpritesheetJson): Map<string, SpriteFrameDesc> {
  const out = new Map<string, SpriteFrameDesc>()
  const rows = json.frames ?? {}
  for (const [name, value] of Object.entries(rows)) {
    if (!value || !value.frame) continue
    out.set(name, value.frame)
  }
  return out
}

function pickFrame(
  table: Map<string, SpriteFrameDesc>,
  state: SquadAnimState,
  index: number,
): SpriteFrameDesc | null {
  const row = SQUAD_ANIM_ROWS[state]
  const candidates = [`${state}_${index}`, `r${row}c${index}`, `row${row}col${index}`]
  for (const key of candidates) {
    const hit = table.get(key)
    if (hit) return hit
  }
  return null
}

async function loadSet(code: string): Promise<UnitSpriteSet | null> {
  status.set(code, "pending")
  const paths = unitSpritesheetPaths(code)
  let json: SpritesheetJson | null = null
  try {
    const response = await fetch(paths.json, { cache: "force-cache" })
    if (!response.ok) {
      status.set(code, "missing")
      return null
    }
    json = (await response.json()) as SpritesheetJson
  } catch {
    status.set(code, "missing")
    return null
  }
  if (!json || !json.frames || Object.keys(json.frames).length === 0) {
    status.set(code, "missing")
    return null
  }
  const table = collectFrames(json)
  const needed: Array<[SquadAnimState, number]> = []
  for (const state of Object.keys(SQUAD_ANIM) as SquadAnimState[]) {
    for (let index = 0; index < SQUAD_ANIM[state].frames; index += 1) needed.push([state, index])
  }
  for (const [state, index] of needed) {
    if (!pickFrame(table, state, index)) {
      status.set(code, "missing")
      return null
    }
  }

  let base: Texture | null = null
  try {
    base = (await Assets.load(paths.png)) as Texture
  } catch {
    status.set(code, "missing")
    return null
  }
  if (!base || !base.source) {
    status.set(code, "missing")
    return null
  }

  const frames = {} as Record<SquadAnimState, Texture[]>
  let cell: { width: number; height: number } = { width: SPRITE_GRID.cellWidth, height: SPRITE_GRID.cellHeight }
  for (const state of Object.keys(SQUAD_ANIM) as SquadAnimState[]) {
    const list: Texture[] = []
    for (let index = 0; index < SQUAD_ANIM[state].frames; index += 1) {
      const desc = pickFrame(table, state, index)
      if (!desc) {
        status.set(code, "missing")
        return null
      }
      if (state === "idle" && index === 0) cell = { width: desc.w, height: desc.h }
      list.push(
        new Texture({
          source: base.source,
          frame: new Rectangle(desc.x, desc.y, desc.w, desc.h),
        }),
      )
    }
    frames[state] = list
  }

  const set: UnitSpriteSet = { code, frames, cell }
  cache.set(code, set)
  status.set(code, "ready")
  return set
}

/**
 * 取得圖集（含快取）。失敗只回 null，永不拋錯。
 * 敵方代碼缺失時自動回退到同兵種我方圖集（由繪製端做水平鏡像）。
 */
export function ensureUnitSpriteSet(code: string): Promise<UnitSpriteSet | null> {
  const ready = cache.get(code)
  if (ready) return Promise.resolve(ready)
  if (missingCodes.has(code)) {
    if (code.startsWith("enemy_")) return ensureUnitSpriteSet(`ally_${code.slice(6)}`)
    return Promise.resolve(null)
  }
  const running = inflight.get(code)
  if (running) return running
  const job = loadSet(code)
    .catch(() => null)
    .then((result) => {
      inflight.delete(code)
      if (result) return result
      missingCodes.add(code)
      if (code.startsWith("enemy_")) return ensureUnitSpriteSet(`ally_${code.slice(6)}`)
      return null
    })
  inflight.set(code, job)
  return job
}

/** 同步取已載入的圖集；未載入或缺失一律 null（繪製端即降級）。 */
export function getUnitSpriteSet(code: string): UnitSpriteSet | null {
  return cache.get(code) ?? (code.startsWith("enemy_") ? cache.get(`ally_${code.slice(6)}`) ?? null : null)
}

export function getUnitSpriteStatus(code: string): LoadState {
  return status.get(code) ?? "pending"
}

/** 測試用：清空快取與狀態。 */
export function resetUnitSpriteCacheForTest(): void {
  cache.clear()
  status.clear()
  inflight.clear()
  missingCodes.clear()
}
