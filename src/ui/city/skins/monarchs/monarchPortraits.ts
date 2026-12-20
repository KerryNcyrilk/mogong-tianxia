import moziMonarchUrl from "./assets/monarch_g75_01_mozi.webp"
import qinhualiMonarchUrl from "./assets/monarch_g75_02_qinhuali.webp"
import gongshubanMonarchUrl from "./assets/monarch_g75_03_gongshuban.webp"
import { portraitOf } from "../../../../art/portraits.ts"
import { isSanguoHudActive, readUiSkinFlags } from "../../../../config/uiSkinFlags.ts"

/**
 * 開局三位主公專屬寫實水墨頭像（方案 B：經 Vite 靜態 ES import 打包，零改動 public/art/** 紅線）。
 *
 * 與武將名冊池（`portraitOf`／Item 34 白起 g75_02、李牧 g75_03、吳起 g75_07）完全隔離：
 * - 僅供主城左上角主公頭像等主公專屬顯示位呼叫；
 * - 三國寫實水墨皮膚啟用時，g75_01（墨翟）／g75_02（禽滑釐）／g75_03（公輸般）呈現與開局底圖同源之精繪頭像；
 * - 處於 `?skin=classic` 回退模式、舊存檔主公（g75_04–06）或未知 ID 時，固定回退經典原圖，不誤觸武將池新版覆寫。
 */
export const SANGUO_MONARCH_PORTRAITS: Readonly<Record<string, string>> = {
  g75_01: moziMonarchUrl,
  g75_02: qinhualiMonarchUrl,
  g75_03: gongshubanMonarchUrl,
}

export const SANGUO_MONARCH_PORTRAIT_IDS = ["g75_01", "g75_02", "g75_03"] as const

export type MonarchPortraitOptions =
  | boolean
  | {
      /** 強制回退經典原版頭像（對應 `?skin=classic`）。 */
      classic?: boolean
      /** 顯式指定是否啟用三國寫實水墨頭像；未傳時跟隨全域皮膚旗標與網址參數。 */
      useSanguoSkin?: boolean
    }

function resolveUseSanguoSkin(opts?: MonarchPortraitOptions): boolean {
  if (typeof opts === "boolean") return opts
  if (opts && typeof opts.classic === "boolean") return !opts.classic
  if (opts && typeof opts.useSanguoSkin === "boolean") return opts.useSanguoSkin
  return isSanguoHudActive(readUiSkinFlags())
}

/**
 * 解析主公專屬頭像 URL（不影響武將池 `portraitOf`）。
 */
export function monarchPortraitOf(
  avatarId: string,
  system: string,
  opts?: MonarchPortraitOptions,
): string {
  if (resolveUseSanguoSkin(opts)) {
    const custom = SANGUO_MONARCH_PORTRAITS[avatarId]
    if (custom) return custom
  }
  return portraitOf(avatarId, system, false)
}
