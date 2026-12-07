import { V3_LAYOUT } from "../../demo/cityV3.ts"
import { WIDE_WORLD } from "../../ui/city/rects.ts"

/** 信裡寫出的最高級。官方表沒有滿級欄，這只是校準器暫定。 */
export const PROVISIONAL_MAX_LEVEL = 10 as const
export const LAYOUT_DIFF_SCHEMA = "layout-v3-diff.v1"

export type LevelPreset = 1 | 5 | 10

export interface CalZone {
  id: string
  label: string
  levelKind: string | null
  fixedLevel: number | null
  polygon: [number, number][]
  badge: [number, number]
  badgeOffset: [number, number]
  level: number | null
  building: boolean
}

export interface LayoutDiffZone {
  id: string
  polygon: [number, number][]
  badgeOffset: [number, number]
  level: number | null
  building: boolean
}

export interface LayoutV3Diff {
  schema: typeof LAYOUT_DIFF_SCHEMA
  source: "data/cityLayoutV3.json"
  art: { w: number; h: number }
  provisionalMaxLevel: typeof PROVISIONAL_MAX_LEVEL
  note: string
  zones: LayoutDiffZone[]
}

export interface CalStyle {
  fillOpacity: number
  strokeOpacity: number
}

interface Snapshot {
  zones: CalZone[]
  style: CalStyle
}

/**
 * 手繪熱區的共用儲存鍵。正式版（無 ?dev=1）與開發版（?dev=1）同網域共用同一鍵，
 * 手繪一存即雙邊生效；永久固化仍以「複製 JSON」貼回 repo 為準。
 */
export const CALIBRATOR_STORE_KEY = "mogong.calibrator.v1"
const STORE_KEY = CALIBRATOR_STORE_KEY
const DEFAULT_STYLE: CalStyle = { fillOpacity: 0.18, strokeOpacity: 1 }

const listeners = new Set<() => void>()

function artSize(): { w: number; h: number } {
  return { w: V3_LAYOUT.art.w, h: V3_LAYOUT.art.h }
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, Math.round(value)))
}

function copyPoly(points: readonly (readonly [number, number])[]): [number, number][] {
  return points.map((point) => [point[0], point[1]])
}

function samePoly(left: readonly (readonly [number, number])[], right: readonly (readonly [number, number])[]): boolean {
  if (left.length !== right.length) return false
  return left.every((point, index) => point[0] === right[index]?.[0] && point[1] === right[index]?.[1])
}

function freshZones(): CalZone[] {
  return V3_LAYOUT.zones.map((zone) => ({
    id: zone.id,
    label: zone.label,
    levelKind: zone.levelKind ?? null,
    fixedLevel: zone.fixedLevel ?? null,
    polygon: copyPoly(zone.polygon),
    badge: [zone.badge[0], zone.badge[1]],
    badgeOffset: [0, 0],
    level: null,
    building: false,
  }))
}

function loadStored(): Snapshot {
  const fresh = { zones: freshZones(), style: { ...DEFAULT_STYLE } }
  try {
    const raw = window.localStorage.getItem(STORE_KEY)
    if (!raw) return fresh
    const saved = JSON.parse(raw) as { zones?: CalZone[]; style?: Partial<CalStyle> }
    if (!Array.isArray(saved.zones)) return fresh
    const zones = freshZones().map((zone) => {
      const hit = saved.zones?.find((item) => item.id === zone.id)
      if (!hit || !Array.isArray(hit.polygon) || hit.polygon.length < 3) return zone
      return {
        ...zone,
        polygon: copyPoly(hit.polygon),
        badgeOffset: offsetOf(hit.badgeOffset),
        level: hit.level ?? null,
        building: Boolean(hit.building),
      }
    })
    const style = {
      fillOpacity: clampUnit(saved.style?.fillOpacity ?? DEFAULT_STYLE.fillOpacity),
      strokeOpacity: clampUnit(saved.style?.strokeOpacity ?? DEFAULT_STYLE.strokeOpacity),
    }
    return { zones, style }
  } catch {
    return fresh
  }
}

function offsetOf(value: unknown): [number, number] {
  if (!Array.isArray(value) || value.length < 2) return [0, 0]
  return [Number(value[0]) || 0, Number(value[1]) || 0]
}

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(1, Math.max(0, value))
}

function persist(next: Snapshot): void {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(next))
  } catch {
    // 私隱模式／配額滿：唔影響今次校準，只係刷新之後要重畫。
  }
}

let snapshot: Snapshot = loadStored()

function commit(zones: CalZone[], style: CalStyle = snapshot.style): void {
  snapshot = { zones, style }
  persist(snapshot)
  for (const listener of listeners) listener()
}

function replace(id: string, next: CalZone): boolean {
  const index = snapshot.zones.findIndex((zone) => zone.id === id)
  if (index < 0) return false
  const zones = snapshot.zones.slice()
  zones[index] = next
  commit(zones)
  return true
}

export function subscribeCalibrator(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function readCalibrator(): Snapshot {
  return snapshot
}

export function resetCalibrator(): void {
  const style = { ...DEFAULT_STYLE }
  commit(freshZones(), style)
  writeDraftStore({})
  try {
    window.localStorage.removeItem(STORE_KEY)
  } catch {
    // 同上：清唔到就當下次照舊讀舊值。
  }
}

/** 手繪：整區多邊形直接換成使用者點出嚟嘅點（≥3 點，按原圖像素）。 */
export function setPolygon(zoneId: string, points: readonly (readonly [number, number])[]): boolean {
  const zone = snapshot.zones.find((item) => item.id === zoneId)
  if (!zone || points.length < 3) return false
  const polygon = points.map((point) => artPoint(point[0], point[1]))
  if (!replace(zoneId, { ...zone, polygon })) return false
  clearDraft(zoneId)
  return true
}

export function setStyle(kind: "fillOpacity" | "strokeOpacity", value: number): boolean {
  const style = { ...snapshot.style, [kind]: clampUnit(value) }
  commit(snapshot.zones, style)
  return true
}

/**
 * WP-55B：容許手繪落喺核心區外嘅延伸段。
 * 核心 2496×1440 之外，左右各留 800、上下各留 280（對應 WIDE_WORLD pano 4096×2000）。
 */
export function artPoint(x: number, y: number): [number, number] {
  const { w, h } = artSize()
  const margin = Math.round((WIDE_WORLD.w - w) / 2)
  const padY = Math.round((WIDE_WORLD.h - h) / 2)
  return [clampInt(x, -margin, w + margin), clampInt(y, -padY, h + padY)]
}

export function moveVertex(zoneId: string, index: number, x: number, y: number): boolean {
  const zone = snapshot.zones.find((item) => item.id === zoneId)
  if (!zone || index < 0 || index >= zone.polygon.length) return false
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false
  const polygon = copyPoly(zone.polygon)
  polygon[index] = artPoint(x, y)
  return replace(zoneId, { ...zone, polygon })
}

/** 名牌在原圖上的絕對座標（原點＋偏移）。 */
export function badgeAt(zone: CalZone): [number, number] {
  return [zone.badge[0] + zone.badgeOffset[0], zone.badge[1] + zone.badgeOffset[1]]
}

/** x、y 是名牌在原圖上的絕對座標，偏移相對 badge 原點。 */
export function setBadge(zoneId: string, x: number, y: number): boolean {
  const zone = snapshot.zones.find((item) => item.id === zoneId)
  if (!zone || !Number.isFinite(x) || !Number.isFinite(y)) return false
  const [ax, ay] = artPoint(x, y)
  const offset: [number, number] = [ax - zone.badge[0], ay - zone.badge[1]]
  if (zone.badgeOffset[0] === offset[0] && zone.badgeOffset[1] === offset[1]) return true
  return replace(zoneId, { ...zone, badgeOffset: offset })
}

/** 同 moveBadge 一樣寫入，但名字講明係「拖名牌」。 */
export function moveBadge(zoneId: string, x: number, y: number): boolean {
  return setBadge(zoneId, x, y)
}

/** 名牌回原點。 */
export function resetBadge(zoneId: string): boolean {
  const zone = snapshot.zones.find((item) => item.id === zoneId)
  if (!zone) return false
  if (zone.badgeOffset[0] === 0 && zone.badgeOffset[1] === 0) return true
  return replace(zoneId, { ...zone, badgeOffset: [0, 0] })
}

/** 此區實際寫入嘅點數（畫緊草稿另計）。 */
export function polygonCount(zoneId: string): number {
  return snapshot.zones.find((item) => item.id === zoneId)?.polygon.length ?? 0
}

/** 草稿（未按完成寫入嘅點）逐區存 localStorage，刷新都唔會唔見。 */
const DRAFT_KEY = "mogong.calibrator.draft.v1"

function readDraftStore(): Record<string, [number, number][]> {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY)
    if (!raw) return {}
    const data = JSON.parse(raw) as Record<string, unknown>
    const out: Record<string, [number, number][]> = {}
    for (const [id, value] of Object.entries(data)) {
      if (!Array.isArray(value)) continue
      const points = value.filter(
        (point): point is [number, number] =>
          Array.isArray(point) && point.length >= 2 && Number.isFinite(Number(point[0])) && Number.isFinite(Number(point[1])),
      )
      if (points.length > 0) out[id] = points.map((point) => [Math.round(Number(point[0])), Math.round(Number(point[1]))])
    }
    return out
  } catch {
    return {}
  }
}

function writeDraftStore(store: Record<string, [number, number][]>): void {
  try {
    const keys = Object.keys(store).filter((key) => (store[key]?.length ?? 0) > 0)
    if (keys.length === 0) {
      window.localStorage.removeItem(DRAFT_KEY)
      return
    }
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(store))
  } catch {
    // 私隱模式／配額滿：草稿只留在記憶體，唔影響寫入。
  }
}

/** localStorage 真係寫得入？（私隱模式／配額滿／企業政策封鎖時回 false）。 */
export function storageHealthy(): boolean {
  try {
    const probe = "mogong.calibrator.probe"
    window.localStorage.setItem(probe, "1")
    const ok = window.localStorage.getItem(probe) === "1"
    window.localStorage.removeItem(probe)
    return ok
  } catch {
    return false
  }
}

export function loadDraft(zoneId: string): [number, number][] {
  const points = readDraftStore()[zoneId]
  return points ? copyPoly(points) : []
}

export function saveDraft(zoneId: string, points: readonly (readonly [number, number])[]): void {
  const store = readDraftStore()
  store[zoneId] = copyPoly(points.map((point) => artPoint(point[0], point[1])))
  writeDraftStore(store)
}

export function clearDraft(zoneId: string): void {
  const store = readDraftStore()
  delete store[zoneId]
  writeDraftStore(store)
}

export function batchBuildingLevel(level: LevelPreset): string[] {
  const ids: string[] = []
  const zones = snapshot.zones.map((zone) => {
    if (!zone.levelKind) return zone
    ids.push(zone.id)
    return { ...zone, level }
  })
  commit(zones)
  return ids
}

export function toggleBuilding(zoneId: string): boolean {
  const zone = snapshot.zones.find((item) => item.id === zoneId)
  if (!zone) return false
  return replace(zoneId, { ...zone, building: !zone.building })
}

export function setAllBuilding(building: boolean): void {
  commit(snapshot.zones.map((zone) => ({ ...zone, building })))
}

export function resetZone(zoneId: string): boolean {
  const source = freshZones().find((zone) => zone.id === zoneId)
  if (!source) return false
  clearDraft(zoneId)
  return replace(zoneId, source)
}

export function layoutV3Diff(): LayoutV3Diff {
  const zones: LayoutDiffZone[] = []
  for (const zone of snapshot.zones) {
    const source = V3_LAYOUT.zones.find((item) => item.id === zone.id)
    if (!source) continue
    const polygonChanged = !samePoly(zone.polygon, source.polygon)
    const badgeChanged = zone.badgeOffset[0] !== 0 || zone.badgeOffset[1] !== 0
    const levelChanged = zone.level !== null
    const buildingChanged = zone.building
    if (!polygonChanged && !badgeChanged && !levelChanged && !buildingChanged) continue
    zones.push({
      id: zone.id,
      polygon: copyPoly(zone.polygon),
      badgeOffset: [zone.badgeOffset[0], zone.badgeOffset[1]],
      level: zone.level,
      building: zone.building,
    })
  }
  return {
    schema: LAYOUT_DIFF_SCHEMA,
    source: "data/cityLayoutV3.json",
    art: { w: V3_LAYOUT.art.w, h: V3_LAYOUT.art.h },
    provisionalMaxLevel: PROVISIONAL_MAX_LEVEL,
    note: "滿級暫映射為 Lv.10，不是官方滿級。此檔只供校準，不回寫 data/cityLayoutV3.json。",
    zones,
  }
}

export function layoutV3DiffJson(): string {
  return JSON.stringify(layoutV3Diff(), null, 2)
}

/**
 * 手繪完匯出一整份 cityLayoutV3.json：沿用原檔的 schema／id／note／art，
 * polygon 換成校準後的座標，badge 為原點＋偏移。可直接覆蓋 data/cityLayoutV3.json。
 */
export function layoutV3Json(): string {
  const file = {
    schema: V3_LAYOUT.schema,
    id: V3_LAYOUT.id,
    note: V3_LAYOUT.note,
    art: V3_LAYOUT.art,
    zones: V3_LAYOUT.zones.map((zone) => {
      const cal = snapshot.zones.find((item) => item.id === zone.id)
      return {
        ...zone,
        polygon: cal ? copyPoly(cal.polygon) : copyPoly(zone.polygon),
        badge: cal ? [zone.badge[0] + cal.badgeOffset[0], zone.badge[1] + cal.badgeOffset[1]] : [zone.badge[0], zone.badge[1]],
      }
    }),
  }
  return JSON.stringify(file, null, 2)
}

export function shownLevel(zone: CalZone): number | null {
  if (zone.level !== null) return zone.level
  if (zone.fixedLevel !== null) return zone.fixedLevel
  if (zone.levelKind) return 1
  return null
}
