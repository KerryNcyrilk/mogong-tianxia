import type { CSSProperties } from "react"
import { PANEL } from "./hudAssets.ts"
import { STYLE } from "./tokens.ts"

/**
 * 木框九宮格切片。512 圖的黃銅包角約落在外側 48px，
 * 中心是不透明深木（約 49,28,20），所以 slice 要帶 fill。
 */
export const PANEL_FRAME_SLICE = 48

/** 1280×720 設計座標。左欄仍是 276，不跟著合稿裡 320 的欄寬改。 */
export const HUD_DESIGN_LEFT = 276
export const GOV_PANEL_BOX = { x: 336, y: 16, w: 540, h: 488 } as const
export const PAVILION_PANEL_BOX = { x: 336, y: 16, w: 760, h: 400 } as const
/** 市集與點兵校場同一鎖定位：右緣 1096，不蓋出城三掣。 */
export const MARKET_PANEL_BOX = { x: 336, y: 16, w: 760, h: 488 } as const
export const DRILL_PANEL_BOX = { x: 336, y: 16, w: 760, h: 488 } as const
export const POND_PANEL_BOX = { x: 336, y: 16, w: 760, h: 488 } as const
export const SHRINE_PANEL_BOX = { x: 336, y: 16, w: 760, h: 488 } as const

export function woodFrameStyle(borderPx: number): CSSProperties {
  const edge = Math.max(8, Math.round(borderPx))
  return {
    borderStyle: "solid",
    borderWidth: edge,
    borderColor: "transparent",
    borderImageSource: `url(${PANEL.woodFrame})`,
    borderImageSlice: `${PANEL_FRAME_SLICE} fill`,
    borderImageWidth: edge,
    borderImageRepeat: "stretch",
    backgroundColor: "rgb(49, 28, 20)",
    boxSizing: "border-box",
  }
}

export function textureButton(src: string, color: string): CSSProperties {
  return {
    border: 0,
    padding: 0,
    backgroundColor: "transparent",
    backgroundImage: `url(${src})`,
    backgroundRepeat: "no-repeat",
    backgroundSize: "100% 100%",
    color,
    fontFamily: STYLE.fontTitle,
    cursor: "pointer",
  }
}

/**
 * 1280 設計座標換成螢幕像素。彈窗層蓋滿整個視口（不是地圖內座標），
 * 所以 (336,16) 就是螢幕上的位置，不用再減左欄 276。
 * 右側預留出城鈕，1280 寬時亭院右緣停在 1096。
 */
export function placeDesignBox(
  box: { x: number; y: number; w: number; h: number },
  scale: number,
  mapW: number,
  mapH: number,
  compact: boolean,
): { left: number; top: number; width: number; height: number } {
  const safe = Number.isFinite(scale) && scale > 0 ? scale : 1
  const leftW = compact ? 0 : Math.round(HUD_DESIGN_LEFT * safe)
  const viewW = leftW + mapW
  const margin = Math.max(4, Math.round(8 * safe))
  const reserveRight = Math.max(margin, Math.round(56 * safe))
  let left = Math.round(box.x * safe)
  let top = Math.round(box.y * safe)
  let width = Math.round(box.w * safe)
  let height = Math.round(box.h * safe)
  const maxRight = Math.max(leftW + margin, viewW - reserveRight)
  const maxBottom = Math.max(margin + 1, mapH - margin)
  if (left < leftW + margin) left = leftW + margin
  if (top < margin) top = margin
  if (left + width > maxRight) width = Math.max(Math.round(280 * safe), maxRight - left)
  if (top + height > maxBottom) height = Math.max(Math.round(180 * safe), maxBottom - top)
  if (left + width > maxRight) left = Math.max(leftW + margin, maxRight - width)
  return { left, top, width, height }
}
