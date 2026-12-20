import baiqiUrl from "./assets/portrait-sanguo-baiqi.webp"
import limuUrl from "./assets/portrait-sanguo-limu.webp"
import wuqiUrl from "./assets/portrait-sanguo-wuqi.webp"
import aqingUrl from "./assets/portrait-sanguo-aqing.webp"
import fuhaoUrl from "./assets/portrait-sanguo-fuhao.webp"
import zhonglichunUrl from "./assets/portrait-sanguo-zhonglichun.webp"

/**
 * 頂尖暗金 3 男 3 女寫實頭像靜態資產（Scheme B：經 Vite 打包，零改動 public/art/** 紅線）。
 * - 既有暗金三男（白起／李牧／吳起）：三國水墨皮膚啟用時覆寫，`?skin=classic` 自動回退經典原圖。
 * - 新增暗金三女（越女·阿青／婦好／鍾離春）：於任意皮膚下皆走本模組打包資產，絕不破圖。
 */

/** 既有三男暗金覆寫（不觸碰 g75_01 墨翟）。 */
export const SANGUO_PORTRAIT_OVERRIDES: Readonly<Record<string, string>> = {
  g75_02: baiqiUrl,
  g75_03: limuUrl,
  g75_07: wuqiUrl,
}

/** 新增三女暗金專屬頭像（不含城主引導員青禾）。 */
export const SANGUO_NEW_GENERAL_PORTRAITS: Readonly<Record<string, string>> = {
  g75_76: aqingUrl,
  g75_77: fuhaoUrl,
  g75_78: zhonglichunUrl,
}

export const SANGUO_NEW_PORTRAIT_IDS = ["g75_76", "g75_77", "g75_78"] as const

export const SANGUO_TOP6_PORTRAITS: Readonly<Record<string, string>> = {
  ...SANGUO_PORTRAIT_OVERRIDES,
  ...SANGUO_NEW_GENERAL_PORTRAITS,
}

/**
 * 解析三國頂尖暗金 6 將頭像：
 * - `g75_76`／`g75_77`／`g75_78` 恆回傳新版 WebP（確保 `?skin=classic` 亦不破圖）。
 * - `g75_02`／`g75_03`／`g75_07` 僅在 `useSanguoSkin === true` 時覆寫，否則回 `null` 由上層退回經典圖。
 */
export function resolveSanguoPortrait(id: string, useSanguoSkin: boolean): string | null {
  const added = SANGUO_NEW_GENERAL_PORTRAITS[id]
  if (added) return added
  if (!useSanguoSkin) return null
  return SANGUO_PORTRAIT_OVERRIDES[id] ?? null
}
