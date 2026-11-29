/**
 * WP-27B B3：16 區建築插畫（`public/art/buildings/*.webp`），等軸 45° 水墨建築畫。
 * 只做「插畫」用途（升級面板、載入過場），不改 `data/cityLayoutV3.json` 底圖與熱區。
 */
import { asset } from "../lib/asset.ts"

const b = (name: string) => asset(`/art/buildings/${name}.webp`)

export const BUILDING_ART: Readonly<Record<string, string>> = {
  gov: b("gov"),
  drill: b("drill"),
  gate_n: b("gate_n"),
  market: b("market"),
  barrack: b("barrack"),
  workshop: b("workshop"),
  stable: b("stable"),
  tavern: b("tavern"),
  house: b("house"),
  farm: b("farm"),
  pond: b("pond"),
  pavilion: b("pavilion"),
  shrine: b("shrine"),
  forest: b("forest"),
  mine: b("mine"),
  quarry: b("quarry"),
}

export const BUILDING_ART_IDS = Object.keys(BUILDING_ART)

export function buildingArt(zoneId: string): string | null {
  return BUILDING_ART[zoneId] ?? null
}

/** 載入／過場用的墨色城樓剪影。 */
export const LOADING_ART = b("loading")
