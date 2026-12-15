import type { CSSProperties } from "react"
import avatarFrameAUrl from "./assets/sanguo-avatar-frame-a.webp"
import btnDragonGoldUrl from "./assets/sanguo-btn-dragon-gold.png"
import inkScrollDarkUrl from "./assets/sanguo-ink-scroll-dark.webp"
import brushStrokeUrl from "../parchment/assets/sanguo-brush-stroke.webp"

/**
 * 三國寫實水墨 HUD 靜態匯入資產（經 Vite 打包，不改動 public/art/** 紅線）。
 * 全程採用已拍板之 Frame A「玄銅雲雷紋」透空雕框，重用 repo 既有飛白筆觸紋理。
 */
export const SANGUO_HUD_ASSETS = {
  avatarFrameA: avatarFrameAUrl,
  inkScrollDark: inkScrollDarkUrl,
  btnDragonGold: btnDragonGoldUrl,
  brushStroke: brushStrokeUrl,
} as const

/** 掛載於三國水墨 HUD 根節點的 CSS 變數，供 `src/sanguoHud.css` 使用。 */
export const SANGUO_HUD_VARS = {
  "--sg-hud-frame-a": `url("${avatarFrameAUrl}")`,
  "--sg-hud-scroll-dark": `url("${inkScrollDarkUrl}")`,
  "--sg-hud-btn-dragon-gold": `url("${btnDragonGoldUrl}")`,
  "--sg-hud-brush-stroke": `url("${brushStrokeUrl}")`,
} as CSSProperties
