/**
 * WP-86：開局零建築「舊基空地」貼片表（2496×1440 核心座標）。
 *
 * 背景：WP-76 起正式局八棟基礎設施（官府、民居、農田、林場、礦山、石窟、徵兵營、點兵校場）
 * 開局 Lv.0＝空地待建，但 v16 底圖係「全城建好」嘅畫，熱區寫「待建」而底圖畫住完整宮殿。
 * 做法：AI 局部重繪（scripts/build-city-plots.py）將每棟原位改畫成舊基／荒地，輸出 RGBA 貼片；
 * 運行時只喺該設施 Lv.0 時疊上底圖（蓋過原本嘅建成畫像），Lv.1 落成就自動消失、露出真建築。
 *
 * 紅線：唔改 data/*.json、唔改 public/art/v3/** 原圖；貼片係新增資產 `public/art/city_plots/`。
 * 每張貼片嘅 alpha 已由腳本按「AI 圖 vs 原裁片」差異遮罩外擴＋羽化做好，直接整張疊上即可。
 */
export interface CityPlot {
  src: string
  /** 貼片左上角（核心 2496×1440 像素）。 */
  x: number
  y: number
  w: number
  h: number
}

export const CITY_PLOTS: Readonly<Record<string, CityPlot>> = {
  gov: { src: "/art/city_plots/plot_gov.webp", x: 1020, y: 600, w: 1150, h: 840 },
  drill: { src: "/art/city_plots/plot_drill.webp", x: 310, y: 680, w: 790, h: 460 },
  barrack: { src: "/art/city_plots/plot_barrack.webp", x: 1330, y: 250, w: 580, h: 320 },
  house: { src: "/art/city_plots/plot_house.webp", x: 1560, y: 1100, w: 936, h: 430 },
  farm: { src: "/art/city_plots/plot_farm.webp", x: 1250, y: 40, w: 550, h: 300 },
  forest: { src: "/art/city_plots/plot_forest.webp", x: 195, y: 185, w: 310, h: 260 },
  mine: { src: "/art/city_plots/plot_mine.webp", x: 1090, y: 0, w: 320, h: 195 },
  quarry: { src: "/art/city_plots/plot_quarry.webp", x: 500, y: 140, w: 300, h: 260 },
  // WP-86 wave2：後期七棟同樣開局 Lv.0 挂空地貼片（workshop 向左跨出核心界 40px，貼片左緣被容器裁切）。
  academy: { src: "/art/city_plots/plot_academy.webp", x: 0, y: 1005, w: 635, h: 435 },
  market: { src: "/art/city_plots/plot_market.webp", x: 1120, y: 365, w: 340, h: 305 },
  pavilion: { src: "/art/city_plots/plot_pavilion.webp", x: 85, y: 700, w: 310, h: 345 },
  stable: { src: "/art/city_plots/plot_stable.webp", x: 175, y: 435, w: 385, h: 300 },
  tavern: { src: "/art/city_plots/plot_tavern.webp", x: 2080, y: 845, w: 416, h: 330 },
  workshop: { src: "/art/city_plots/plot_workshop.webp", x: -40, y: 480, w: 315, h: 295 },
  shrine: { src: "/art/city_plots/plot_shrine.webp", x: 0, y: 685, w: 160, h: 310 },
}

/**
 * WP-86 wave3：唔屬 17 熱區登記表、以 UI 疊層熱區呈現嘅兩座特殊建築——
 * 醫館（item:56）與起神壇（WP-55B）。佢哋同樣喺 v16 底圖畫成已建成，Lv.0 時
 * 要用空地貼片蓋過（唔可以寫入 CITY_PLOTS，因 wp86 測試要求 CITY_PLOTS 同 17 棟一對一）。
 */
export const SPECIAL_PLOT_IDS = ["altar", "infirmary"] as const

export const SPECIAL_CITY_PLOTS: Readonly<Record<string, CityPlot>> = {
  altar: { src: "/art/city_plots/plot_altar.webp", x: 1900, y: 365, w: 445, h: 235 },
  infirmary: { src: "/art/city_plots/plot_infirmary.webp", x: 1740, y: 280, w: 320, h: 200 },
}

/** 取特殊建築（醫館／起神壇）嘅空地貼片。 */
export function specialPlotFor(id: string): CityPlot | null {
  return SPECIAL_CITY_PLOTS[id] ?? null
}

/** WP-86 wave2 新增的七棟（basic 八棟之外）。 */
export const WAVE2_PLOT_IDS = [
  "academy",
  "market",
  "pavilion",
  "stable",
  "tavern",
  "workshop",
  "shrine",
] as const

/** 取該設施嘅「未建空地」貼片；冇對應貼片（如後期九棟）回 null。 */
export function cityPlotFor(id: string): CityPlot | null {
  return CITY_PLOTS[id] ?? null
}