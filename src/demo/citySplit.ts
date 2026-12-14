/**
 * WP-74：城市分層切片座標表（2496×1440 核心原點）。
 *
 * 兩套素材並存，用 query 參數選：
 * - `?split=1`：v1（`scripts/gen-city-split.py` 直接由原底圖裁切），位置與原圖像素級吻合，畫質同原圖；
 * - `?split=2`：v2（`scripts/post-split-assets.py` 由 AI 重繪後去背），單棟質感較乾淨，
 *   但 AI 構圖與原建築不同，對位只能落在熱區 polygon 內，邊緣仍有偏差。
 * 位置以熱區 polygon 為框（玩法熱區＝polygon，建築必須落在同一框內），唔動 `data/*.json`（紅線）。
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

/** v2：AI 重繪素材（乾淨透明、統一程式投影），構圖與原建築有出入，只作對照試玩。 */
export const SPLIT_V2_BASE = {
  core: "/art/city_split_v2/base_empty.webp",
  pano: "/art/city_split_v2/base_empty_pano.webp",
} as const

export const SPLIT_V2_SPRITES: Record<string, SplitSprite> = {
  gov: { src: "/art/city_split_v2/gov.png", x: 1120, y: 711, w: 915, h: 716 },
  drill: { src: "/art/city_split_v2/drill.png", x: 277, y: 634, w: 858, h: 522 },
  market: { src: "/art/city_split_v2/market.png", x: 1143, y: 365, w: 330, h: 321 },
  barrack: { src: "/art/city_split_v2/barrack.png", x: 1329, y: 260, w: 572, h: 255 },
  workshop: { src: "/art/city_split_v2/workshop.png", x: -44, y: 524, w: 296, h: 243 },
  stable: { src: "/art/city_split_v2/stable.png", x: 148, y: 548, w: 433, h: 169 },
  tavern: { src: "/art/city_split_v2/tavern.png", x: 2076, y: 836, w: 435, h: 334 },
  house: { src: "/art/city_split_v2/house.png", x: 1645, y: 1248, w: 953, h: 236 },
  shrine: { src: "/art/city_split_v2/shrine.png", x: -29, y: 617, w: 164, h: 402 },
  academy: { src: "/art/city_split_v2/academy.png", x: -64, y: 879, w: 748, h: 654 },
  pavilion: { src: "/art/city_split_v2/pavilion.png", x: 53, y: 638, w: 364, h: 441 },
  // 農田屬地形（坡面梯田），抽出來會變成孤立田塊浮在山上，故沿用 v1 原底圖裁切。
  farm: { src: "/art/city_split/farm.webp", x: 1319, y: 121, w: 263, h: 167 },
}

export function splitSpriteFor(id: string, flavor: "v1" | "v2" = "v1"): SplitSprite | null {
  const table = flavor === "v2" ? SPLIT_V2_SPRITES : SPLIT_SPRITES
  return table[id] ?? null
}
