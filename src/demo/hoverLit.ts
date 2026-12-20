/**
 * WP-90：選中微高亮「AI 原位亮版」（方案 2）座標表（核心 2496×1440 座標）。
 * 由 `scripts/build-hover-lit.py` 生成；RGB＝AI 同構圖暖光微亮版，A＝剪影 × 實際提亮量。
 */
export interface HoverLit { src: string; x: number; y: number; w: number; h: number }

export const HOVER_LIT: Readonly<Record<string, HoverLit>> = {
  gov: { src: "/art/hover_lit/gov.webp", x: 1218, y: 686, w: 716, h: 638 },
  drill: { src: "/art/hover_lit/drill.webp", x: 364, y: 726, w: 680, h: 366 },
  gate_n: { src: "/art/hover_lit/gate_n.webp", x: 823, y: 278, w: 344, h: 220 },
  market: { src: "/art/hover_lit/market.webp", x: 1178, y: 386, w: 258, h: 264 },
  barrack: { src: "/art/hover_lit/barrack.webp", x: 1381, y: 314, w: 462, h: 182 },
  workshop: { src: "/art/hover_lit/workshop.webp", x: 0, y: 513, w: 240, h: 236 },
  stable: { src: "/art/hover_lit/stable.webp", x: 193, y: 460, w: 344, h: 252 },
  tavern: { src: "/art/hover_lit/tavern.webp", x: 2118, y: 877, w: 338, h: 264 },
  house: { src: "/art/hover_lit/house.webp", x: 1733, y: 1237, w: 762, h: 202 },
  farm: { src: "/art/hover_lit/farm.webp", x: 1340, y: 132, w: 238, h: 144 },
  pond: { src: "/art/hover_lit/pond.webp", x: 2122, y: 516, w: 374, h: 402 },
  pavilion: { src: "/art/hover_lit/pavilion.webp", x: 91, y: 723, w: 288, h: 308 },
  shrine: { src: "/art/hover_lit/shrine.webp", x: 0, y: 699, w: 126, h: 272 },
  forest: { src: "/art/hover_lit/forest.webp", x: 210, y: 202, w: 262, h: 228 },
  mine: { src: "/art/hover_lit/mine.webp", x: 1122, y: 0, w: 254, h: 166 },
  quarry: { src: "/art/hover_lit/quarry.webp", x: 526, y: 167, w: 246, h: 212 },
  academy: { src: "/art/hover_lit/academy.webp", x: 18, y: 1029, w: 584, h: 410 },
}

export function hoverLitFor(id: string): HoverLit | null {
  return HOVER_LIT[id] ?? null
}
