/**
 * WP-75 開場燃燒轉場「唔可以再靜靜卡死」：素材慢／未就緒時必須自己收場。
 *
 * 病徵：按「重開新局」帶 `?intro=1` 進場，玩家只見到選角畫面，完全冇動畫。
 * 根因三層：
 *  ① effect 依賴 `onComplete`（父層每次重渲都換新函數）→ 元件不停重掛，計時重置；
 *  ② 完全冇週期性超時檢查，只有 draw 迴圈內才檢查，而 draw 由 loadeddata 啟動；
 *  ③ 影片未就緒時 canvas 透明，玩家唔知發生咩事。
 */
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { LORD_INTRO, shouldFallback } from "../src/ui/city/lordIntro.ts"

const overlay = readFileSync("src/ui/city/LordIntroBurnOverlay.tsx", "utf8")
const startPanel = readFileSync("src/ui/city/GameStartPanel.tsx", "utf8")

describe("WP-75 開場看門狗", () => {
  it("以 250ms 週期檢查，唔靠 draw 迴圈先檢查", () => {
    expect(overlay).toContain("window.setInterval(")
    expect(overlay).toContain("}, 250)")
    expect(overlay).toContain("window.clearInterval(watchdog)")
  })

  it("超時後轉替身燒穿，而唔係一直透明", () => {
    expect(overlay).toContain("degraded = true")
    expect(overlay).toContain("degradedStart = performance.now()")
    // 替身需要一個唔依賴影片貼圖的底色分支
    expect(overlay).toContain("uNoTex")
  })

  it("已轉替身後唔再被 5 秒超時判死", () => {
    expect(overlay).toContain("waitedMs: degraded || everPlayed ? 0")
  })

  it("onComplete 走 ref，避免父層重渲令 effect 重掛", () => {
    expect(overlay).toContain("onDoneRef.current()")
    expect(overlay).toContain("}, [videoSrc])")
    expect(overlay).not.toContain("[onComplete, videoSrc]")
  })

  it("唔再於 effect 內 setState（否則重渲 → 重掛 → 看門狗永遠跑唔到）", () => {
    expect(overlay).not.toContain("setLoadingHint")
    expect(overlay).toContain("hintRef")
  })

  it("立號面板已開著時再重開，亦會重播", () => {
    // WP-84：replayIntro 由 boolean 改為遞增序號，連按兩次亦會重播。
    expect(startPanel).toContain("if (replayIntro > 0) setBurn(true)")
    expect(startPanel).toContain("urlIntro || replayIntro > 0")
  })

  it("WP-84 重開局每次都會推序號，不會因已為 true 而卡住", () => {
    const city = readFileSync(new URL("../src/ui/city/CityScreen.tsx", import.meta.url), "utf8")
    expect(city).toContain("setIntroReplay((n) => n + 1)")
    expect(city).toContain("setIntroReplay(0)")
    expect(city).not.toContain("setIntroReplay(true)")
  })

  it("素材缺失／超時仍然 5 秒放行（收場唔會黑屏卡死）", () => {
    expect(shouldFallback({ webglOk: true, videoReady: false, failed: false, waitedMs: 5000 })).toBe(true)
    expect(shouldFallback({ webglOk: true, videoReady: false, failed: false, waitedMs: 4990 })).toBe(false)
    expect(LORD_INTRO.videoSrc).toBe("/assets/video/lord_intro_silhouette.mp4")
  })
})
