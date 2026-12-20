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
  house: { src: "/art/city_plots/plot_house.webp", x: 1720, y: 1230, w: 776, h: 210 },
  farm: { src: "/art/city_plots/plot_farm.webp", x: 1250, y: 40, w: 550, h: 300 },
  forest: { src: "/art/city_plots/plot_forest.webp", x: 195, y: 185, w: 310, h: 260 },
  mine: { src: "/art/city_plots/plot_mine.webp", x: 1090, y: 0, w: 320, h: 195 },
  quarry: { src: "/art/city_plots/plot_quarry.webp", x: 500, y: 140, w: 300, h: 260 },
}

/** 取該設施嘅「未建空地」貼片；冇對應貼片（如後期九棟）回 null。 */
export function cityPlotFor(id: string): CityPlot | null {
  return CITY_PLOTS[id] ?? null
}