/**
 * 北門告急 2.5D — 16/16 兵種全寫實動態圖集載入器（獨立於 siege25dAssets.ts）。
 *
 * - 唯讀接入 `public/art/units/spritesheets/{ally,enemy}_{blade,shield,halberd,archer,cavalry,scholar,beast}.{png,json}`
 *   （透過 `unitSpriteManifest.ts` 路徑與動畫規格），保留 `siege25dAssets.ts` 5 張豆包專圖規範零改動。
 * - 採「按需預載＋離屏縮放緩存（Offscreen Scaled Atlas）」，控制記憶體並保持 60fps 2D Canvas 繪製流暢度。
 */

import {
  ALLY_UNIT_CODES,
  SPRITE_GRID,
  SQUAD_ANIM,
  SQUAD_ANIM_ROWS,
  unitCodeForType,
  unitSpritesheetPaths,
  type SquadAnimState,
} from "../../combat/spriteRig/unitSpriteManifest.ts"
import type { Siege25dSpriteKey, Siege25dUnitKind } from "../../config/siege25dTypes.ts"

export interface Siege25dUnitVisualSpec {
  mode: "sheet" | "doubao"
  /** Spritesheet 代碼（mode === "sheet" 時存在）。 */
  sheetCode?: string
  /** 豆包 2.5D 攻城專圖鍵（mode === "doubao" 時存在）。 */
  spriteKey?: Siege25dSpriteKey
  /** 原圖是否天生朝左（豆包攻城敵軍朝左上，Spritesheet 皆朝右）。 */
  naturalFaceLeft: boolean
  /** 微型方陣滿編可見小兵數（3–4 人，重型／專圖為 1）。 */
  squadSize: number
}

/** 16/16 兵種全寫實視覺對照（12 常規兵走 22 幀圖集＋4 攻城專圖＝零幾何方塊）。 */
export const SIEGE_25D_UNIT_VISUAL_MAP: Readonly<Record<Siege25dUnitKind, Siege25dUnitVisualSpec>> = {
  hero: { mode: "doubao", spriteKey: "ally_guard", naturalFaceLeft: false, squadSize: 1 },
  shield: { mode: "sheet", sheetCode: unitCodeForType("shield", "attacker"), naturalFaceLeft: false, squadSize: 4 },
  blade: { mode: "sheet", sheetCode: unitCodeForType("blade", "attacker"), naturalFaceLeft: false, squadSize: 4 },
  halberd: { mode: "sheet", sheetCode: unitCodeForType("halberd", "attacker"), naturalFaceLeft: false, squadSize: 3 },
  bow: { mode: "sheet", sheetCode: unitCodeForType("bow", "attacker"), naturalFaceLeft: false, squadSize: 3 },
  cavalry: { mode: "sheet", sheetCode: unitCodeForType("cavalry", "attacker"), naturalFaceLeft: false, squadSize: 3 },
  scholar: { mode: "sheet", sheetCode: unitCodeForType("scholar", "attacker"), naturalFaceLeft: false, squadSize: 3 },
  beast: { mode: "sheet", sheetCode: unitCodeForType("beast", "attacker"), naturalFaceLeft: false, squadSize: 1 },
  eBlade: { mode: "sheet", sheetCode: unitCodeForType("blade", "defender"), naturalFaceLeft: false, squadSize: 4 },
  eShield: { mode: "sheet", sheetCode: unitCodeForType("shield", "defender"), naturalFaceLeft: false, squadSize: 4 },
  eBow: { mode: "sheet", sheetCode: unitCodeForType("bow", "defender"), naturalFaceLeft: false, squadSize: 3 },
  eHalberd: { mode: "sheet", sheetCode: unitCodeForType("halberd", "defender"), naturalFaceLeft: false, squadSize: 3 },
  eCav: { mode: "sheet", sheetCode: unitCodeForType("cavalry", "defender"), naturalFaceLeft: false, squadSize: 3 },
  eLadder: { mode: "doubao", spriteKey: "ladder", naturalFaceLeft: true, squadSize: 1 },
  eRam: { mode: "doubao", spriteKey: "ram", naturalFaceLeft: true, squadSize: 1 },
  eBoss: { mode: "doubao", spriteKey: "boss_qin", naturalFaceLeft: true, squadSize: 1 },
}

/** 既有 14 套 22 幀動態 Spritesheet 完整清單（7 我軍＋7 敵軍）。 */
export const ALL_SIEGE_25D_SHEET_CODES: readonly string[] = [
  ...ALLY_UNIT_CODES,
  ...ALLY_UNIT_CODES.map((code) => `enemy_${code.slice(5)}`),
]

export const SIEGE_25D_DOUBAO_SPRITE_KEYS: readonly Siege25dSpriteKey[] = [
  "ally_guard",
  "ram",
  "ladder",
  "boss_qin",
]

export interface CanvasSpriteFrame {
  sx: number
  sy: number
  sw: number
  sh: number
  trimX: number
  trimY: number
  origW: number
  origH: number
  anchorX: number
  anchorY: number
}

export interface CanvasUnitSheet {
  code: string
  /** 離屏縮放後的圖集畫布（或原圖降級）。 */
  source: HTMLCanvasElement | HTMLImageElement
  scale: number
  frames: Record<SquadAnimState, CanvasSpriteFrame[]>
}

interface RawFrameRect {
  x: number
  y: number
  w: number
  h: number
}

interface RawFrameMeta {
  frame: RawFrameRect
  spriteSourceSize?: RawFrameRect
  sourceSize?: { w?: number; h?: number }
  anchor?: { x?: number; y?: number }
}

interface RawSheetJson {
  frames?: Record<string, RawFrameMeta>
  animations?: Record<string, string[]>
}

/** 離屏縮放倍率：原圖 ~1541×1224 → ~540×428（降低 ~88% VRAM，2× DPR 下仍銳利）。 */
const OFFSCREEN_SCALE = 0.35

const loadedSheets = new Map<string, CanvasUnitSheet>()
const loadingCodes = new Set<string>()
const failedCodes = new Set<string>()

function resolveAnimNames(json: RawSheetJson, code: string, state: SquadAnimState): string[] | null {
  const table = json.frames ?? {}
  const total = SQUAD_ANIM[state].frames
  const listed = json.animations?.[state]
  if (Array.isArray(listed) && listed.length >= total) {
    const names = listed.slice(0, total).map(String)
    if (names.every((n) => n in table)) return names
  }
  const row = SQUAD_ANIM_ROWS[state]
  const out: string[] = []
  for (let i = 0; i < total; i += 1) {
    const hit = [`${code}_${state}_${i}`, `${state}_${i}`, `r${row}c${i}`, `row${row}col${i}`].find((n) => n in table)
    if (!hit) return null
    out.push(hit)
  }
  return out
}

function buildScaledAtlas(img: HTMLImageElement, scale: number): HTMLCanvasElement | HTMLImageElement {
  if (typeof document === "undefined") return img
  const w = Math.max(1, Math.round(img.naturalWidth * scale))
  const h = Math.max(1, Math.round(img.naturalHeight * scale))
  const off = document.createElement("canvas")
  off.width = w
  off.height = h
  const ctx = off.getContext("2d")
  if (!ctx) return img
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(img, 0, 0, w, h)
  return off
}

async function fetchAndDecodeSheet(code: string): Promise<CanvasUnitSheet | null> {
  if (typeof fetch === "undefined" || typeof Image === "undefined") return null
  const paths = unitSpritesheetPaths(code)
  let json: RawSheetJson | null = null
  try {
    const res = await fetch(paths.json, { cache: "force-cache" })
    if (!res.ok) return null
    json = (await res.json()) as RawSheetJson
  } catch {
    return null
  }
  const table = json?.frames
  if (!table || Object.keys(table).length === 0) return null

  const planned: Array<[SquadAnimState, string[]]> = []
  for (const state of Object.keys(SQUAD_ANIM) as SquadAnimState[]) {
    const names = resolveAnimNames(json, code, state)
    if (!names) return null
    planned.push([state, names])
  }

  const img = await new Promise<HTMLImageElement | null>((resolve) => {
    const el = new Image()
    el.decoding = "async"
    el.onload = () => resolve(el)
    el.onerror = () => resolve(null)
    el.src = paths.png
  })
  if (!img || img.naturalWidth <= 0) return null

  const source = buildScaledAtlas(img, OFFSCREEN_SCALE)
  const scale = source === img ? 1 : OFFSCREEN_SCALE
  const frames = {} as Record<SquadAnimState, CanvasSpriteFrame[]>

  for (const [state, names] of planned) {
    const list: CanvasSpriteFrame[] = []
    for (const name of names) {
      const meta = table[name]
      if (!meta || !meta.frame) return null
      const origW = Math.max(1, meta.sourceSize?.w ?? meta.frame.w)
      const origH = Math.max(1, meta.sourceSize?.h ?? meta.frame.h)
      list.push({
        sx: meta.frame.x * scale,
        sy: meta.frame.y * scale,
        sw: meta.frame.w * scale,
        sh: meta.frame.h * scale,
        trimX: meta.spriteSourceSize?.x ?? 0,
        trimY: meta.spriteSourceSize?.y ?? 0,
        origW,
        origH,
        anchorX: meta.anchor?.x ?? SPRITE_GRID.anchorX,
        anchorY: meta.anchor?.y ?? SPRITE_GRID.anchorY,
      })
    }
    frames[state] = list
  }
  return { code, source, scale, frames }
}

/** 按需非同步載入單一兵種圖集（含負快取與去重）。 */
export function requestSiege25dUnitSheet(code: string): void {
  if (loadedSheets.has(code) || loadingCodes.has(code) || failedCodes.has(code)) return
  if (typeof window === "undefined") return
  loadingCodes.add(code)
  void fetchAndDecodeSheet(code)
    .then((sheet) => {
      loadingCodes.delete(code)
      if (sheet) loadedSheets.set(code, sheet)
      else failedCodes.add(code)
    })
    .catch(() => {
      loadingCodes.delete(code)
      failedCodes.add(code)
    })
}

/** 預載一組兵種種類對應之 Spritesheet（僅對走圖集者發起）。 */
export function preloadSiege25dKinds(kinds: readonly Siege25dUnitKind[]): void {
  for (const kind of kinds) {
    const spec = SIEGE_25D_UNIT_VISUAL_MAP[kind]
    if (spec.mode === "sheet" && spec.sheetCode) {
      requestSiege25dUnitSheet(spec.sheetCode)
    }
  }
}

/** 同步取得已就緒圖集；未就緒則觸發按需載入並回傳 null（渲染器暫時降級）。 */
export function getSiege25dUnitSheet(kind: Siege25dUnitKind): CanvasUnitSheet | null {
  const spec = SIEGE_25D_UNIT_VISUAL_MAP[kind]
  if (spec.mode !== "sheet" || !spec.sheetCode) return null
  const ready = loadedSheets.get(spec.sheetCode)
  if (ready) return ready
  requestSiege25dUnitSheet(spec.sheetCode)
  if (spec.sheetCode.startsWith("enemy_")) {
    const allyFallback = loadedSheets.get(`ally_${spec.sheetCode.slice(6)}`)
    if (allyFallback) return allyFallback
  }
  return null
}

/** 依動畫狀態與時間取得對應畫格（遵循 SQUAD_ANIM fps／loop／clamp 規格）。 */
export function sampleSiege25dAnimFrame(
  sheet: CanvasUnitSheet,
  state: SquadAnimState,
  animTimeSec: number,
): CanvasSpriteFrame | null {
  const list = sheet.frames[state]
  if (!list || list.length === 0) return null
  const spec = SQUAD_ANIM[state]
  const rawIdx = Math.floor(Math.max(0, animTimeSec) * spec.fps)
  const idx = spec.loop ? rawIdx % list.length : Math.min(list.length - 1, rawIdx)
  return list[idx] ?? list[0] ?? null
}

export function getSiege25dUnitVisualSpec(kind: Siege25dUnitKind): Siege25dUnitVisualSpec {
  return SIEGE_25D_UNIT_VISUAL_MAP[kind]
}

export function resetSiege25dSheetCacheForTest(): void {
  loadedSheets.clear()
  loadingCodes.clear()
  failedCodes.clear()
}
