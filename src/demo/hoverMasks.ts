/**
 * WP-89：選中微高亮貼邊剪影遮罩表（核心 2496×1440 座標）。
 * 由 `scripts/build-hover-masks.py` 用 GrabCut 從 v16 原底圖抽出，唔改 data/*.json。
 */
export interface HoverMask { src: string; x: number; y: number; w: number; h: number }

export const HOVER_MASKS: Readonly<Record<string, HoverMask>> = {
  gov: { src: "/art/hover_masks/gov.webp", x: 1234, y: 702, w: 684, h: 606 },
  drill: { src: "/art/hover_masks/drill.webp", x: 380, y: 742, w: 648, h: 334 },
  gate_n: { src: "/art/hover_masks/gate_n.webp", x: 839, y: 294, w: 312, h: 189 },
  market: { src: "/art/hover_masks/market.webp", x: 1194, y: 402, w: 226, h: 232 },
  barrack: { src: "/art/hover_masks/barrack.webp", x: 1397, y: 330, w: 431, h: 151 },
  workshop: { src: "/art/hover_masks/workshop.webp", x: 0, y: 529, w: 224, h: 205 },
  stable: { src: "/art/hover_masks/stable.webp", x: 209, y: 476, w: 312, h: 221 },
  tavern: { src: "/art/hover_masks/tavern.webp", x: 2134, y: 893, w: 306, h: 232 },
  house: { src: "/art/hover_masks/house.webp", x: 1749, y: 1253, w: 747, h: 187 },
  farm: { src: "/art/hover_masks/farm.webp", x: 1356, y: 148, w: 206, h: 112 },
  pond: { src: "/art/hover_masks/pond.webp", x: 2138, y: 532, w: 358, h: 370 },
  pavilion: { src: "/art/hover_masks/pavilion.webp", x: 107, y: 739, w: 257, h: 276 },
  shrine: { src: "/art/hover_masks/shrine.webp", x: 0, y: 715, w: 110, h: 241 },
  forest: { src: "/art/hover_masks/forest.webp", x: 226, y: 218, w: 230, h: 197 },
  mine: { src: "/art/hover_masks/mine.webp", x: 1138, y: 14, w: 222, h: 137 },
  quarry: { src: "/art/hover_masks/quarry.webp", x: 542, y: 183, w: 215, h: 181 },
  academy: { src: "/art/hover_masks/academy.webp", x: 34, y: 1045, w: 553, h: 389 },
}

export function hoverMaskFor(id: string): HoverMask | null {
  return HOVER_MASKS[id] ?? null
}
