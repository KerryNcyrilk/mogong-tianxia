/**
 * WP-74：城市分層切片座標表（由 `scripts/gen-city-split.py` 產生，2496×1440 核心原點）。
 *
 * 空城底圖 `public/art/city_split/base_empty_pano.webp` 只留地面與牆體；
 * 17 棟建築各自一張帶投影的透明 PNG／webp，按 polygon 質心 y 排序疊回去，
 * 令每棟可以獨立抬升、加影、單獨做施工／解鎖特效，而唔係整層縮放。
 * 整流只是座標與圖檔，不動 `data/*.json`（紅線）。
 */
export interface SplitSprite { src: string; x: number; y: number; w: number; h: number }

export const SPLIT_BASE = {
  /** 核心 2496×1440 版，備用（非 wide 渲染）。 */
  core: "/art/city_split/base_empty.webp",
  /** 4096×2000 pano 版，主城 actual 用這張（核心置中、左右各 800、上下各 280）。 */
  pano: "/art/city_split/base_empty_pano.webp",
} as const

export const SPLIT_SPRITES: Record<string, SplitSprite> = {
  gov: { src: "/art/city_split/gov.webp", x: 1223, y: 686, w: 709, h: 647 },
  drill: { src: "/art/city_split/drill.webp", x: 362, y: 723, w: 687, h: 376 },
  market: { src: "/art/city_split/market.webp", x: 1172, y: 376, w: 272, h: 287 },
  barrack: { src: "/art/city_split/barrack.webp", x: 1380, y: 294, w: 469, h: 211 },
  workshop: { src: "/art/city_split/workshop.webp", x: 0, y: 501, w: 243, h: 257 },
  stable: { src: "/art/city_split/stable.webp", x: 187, y: 449, w: 355, h: 271 },
  tavern: { src: "/art/city_split/tavern.webp", x: 2115, y: 869, w: 357, h: 276 },
  house: { src: "/art/city_split/house.webp", x: 1734, y: 1229, w: 762, h: 211 },
  farm: { src: "/art/city_split/farm.webp", x: 1319, y: 121, w: 263, h: 167 },
  pavilion: { src: "/art/city_split/pavilion.webp", x: 82, y: 711, w: 305, h: 325 },
  shrine: { src: "/art/city_split/shrine.webp", x: 0, y: 692, w: 136, h: 291 },
  academy: { src: "/art/city_split/academy.webp", x: 19, y: 1025, w: 579, h: 415 },
}

export function splitSpriteFor(id: string): SplitSprite | null {
  return SPLIT_SPRITES[id] ?? null
}
