import type { CSSProperties } from "react"
import { PANEL } from "./hudAssets.ts"
import { STYLE } from "./tokens.ts"

/** 木框九宮格切片。512 圖的黃銅包角約落在外側 48px。 */
export const PANEL_FRAME_SLICE = 48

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
    backgroundColor: STYLE.panel,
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
