/**
 * WP-67 開場燃燒轉場：時間軸與降級判定的純函式（可直接單測，唔依賴 WebGL／DOM）。
 *
 * 影片 10 秒：0–2.6 秒戰火原色；2.6 秒起黑影壓黑（剪影內部五官／甲紋收成純黑，只留金邊）；
 * 4.5 秒起由右下角燒向東南……實為右下→左上，1.15 秒 easeInCubic 加速，燒穿即露底層選角。
 */
export const LORD_INTRO = {
  /** 影片總長（秒）；實際以 video.duration 為準，此值只作後備。 */
  durationSec: 10,
  /** 開始壓黑的時間（秒）。 */
  shadowCrushStartSec: 2.6,
  /** 壓黑由 0 漸變到 1 所需時間（秒）。 */
  shadowCrushRampSec: 0.5,
  /** 開始燃燒的時間（秒）。 */
  burnStartSec: 4.5,
  /** 燒穿全程（毫秒）。 */
  burnDurationMs: 1150,
  /** 素材檔案；未放入時靜默降級。 */
  videoSrc: "/assets/video/lord_intro_silhouette.mp4",
  audioSrc: "/assets/audio/burn_whoosh.ogg",
} as const

/** 壓黑強度：0（戰火原色）→1（剪影純黑）。 */
export function shadowCrushAt(sec: number): number {
  const start = LORD_INTRO.shadowCrushStartSec
  const ramp = LORD_INTRO.shadowCrushRampSec
  if (sec <= start) return 0
  if (sec >= start + ramp) return 1
  return (sec - start) / ramp
}

/** 燃燒進度 0→1，`easeInCubic`（由慢轉快）。 */
export function burnProgress(elapsedMs: number, durationMs: number = LORD_INTRO.burnDurationMs): number {
  if (durationMs <= 0) return 1
  const raw = Math.min(1, Math.max(0, elapsedMs / durationMs))
  return raw * raw * raw
}

/** 是否應該播：`?intro=1` 強制重播；否則未看過才播。 */
export function shouldPlayIntro(seen: boolean, forceReplay: boolean): boolean {
  return forceReplay || !seen
}

/**
 * 是否必須降級（直接進選角）：影片未就緒、WebGL 取不到 context、影片載入出錯／超時。
 * 降級唔可以黑屏或卡死——一律 true 即卸載 overlay。
 */
export function shouldFallback(input: {
  webglOk: boolean
  videoReady: boolean
  failed: boolean
  waitedMs: number
}): boolean {
  if (input.failed) return true
  if (!input.webglOk) return true
  // 素材缺失時 canplay 永遠唔會到：最多等 5 秒就放行，唔好拿玩家時間賭檔案在不在。
  if (!input.videoReady && input.waitedMs >= 5000) return true
  return false
}

/** 重開新局用的網址：帶上 `?intro=1` 強制重播開場（保留原有其他查詢參數）。 */
export function introReplayHref(href: string): string {
  const url = new URL(href)
  url.searchParams.set("intro", "1")
  return url.toString()
}

/** 立號完成後清走 `intro`／`prologue` 調參參數，免得每次刷新都重播前奏。 */
export function clearIntroParams(href: string): string {
  const url = new URL(href)
  url.searchParams.delete("intro")
  url.searchParams.delete("prologue")
  return `${url.pathname}${url.search}${url.hash}`
}
