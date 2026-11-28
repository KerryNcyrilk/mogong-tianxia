import { artboardFrame, cityFrame, profileOf, v3CoverFrame, type ScreenBox } from "../../ui/city/rects.ts"

export interface MapFrames {
  scale: number
  leftW: number
  barH: number
  mapW: number
  mapH: number
  /** 主城實際鋪圖框（zoom 0.4 不夠大時會拉滿安全區）。 */
  cover: ScreenBox
  /** 未拉伸的 zoom=0.4 畫框。 */
  zoom04: ScreenBox
}

/**
 * 與 CityScreen 同一組版面：直接吃 cityFrame（左欄 276×scale、底欄 70×scale、按高度貼滿）。
 * 內層固定用 1280 檔——1920 只是 1.5 倍，外層 transform 已經做咗，再揀 1920 會雙重放大。
 * 多邊形疊在 cover 上；zoom=0.4 邊界畫 zoom04。
 */
export function mapFrames(vw: number, vh: number): MapFrames {
  const frame = cityFrame(vw, vh)
  const profile = profileOf(1280)
  const fitted = { ...profile, screenW: frame.mapW, screenH: frame.mapH, safe: { x: 0, y: 0, w: frame.mapW, h: frame.mapH } }
  return {
    scale: frame.scale,
    leftW: frame.leftW,
    barH: frame.barH,
    mapW: frame.mapW,
    mapH: frame.mapH,
    cover: v3CoverFrame(0.4, fitted),
    zoom04: artboardFrame(0.4, fitted),
  }
}
