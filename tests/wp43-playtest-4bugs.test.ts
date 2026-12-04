/**
 * 2026-12-02 實機試玩四項回報（Kerry 截圖）：
 * ① 戰鬥倒數後入唔到畫面（黑幕每 250ms 被重開）
 * ② 徵兵只開一個兵種（七兵種建築鎖）
 * ③ 對話欄拉高後左邊 HUD 不對齊
 * ④ 底圖左右留邊未填滿
 */
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "vitest"
import { troopBandTopOf, cityFrame, v3CoverFrame, V3_ART_SIZE, profileOf } from "../src/ui/city/rects.ts"
import { UNIT_UNLOCK, unitUnlockState } from "../src/config/unitUnlock.ts"
import { curtainTotal } from "../src/ui/battle/InvasionCurtain.tsx"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")
const read = (relative: string) => readFileSync(join(ROOT, relative), "utf8")

const CURTAIN = read("src/ui/battle/InvasionCurtain.tsx")
const EXPEDITION = read("src/ui/expedition/ExpeditionView.tsx")
const CITY = read("src/ui/city/CityScreen.tsx")
const LEFT = read("src/ui/city/LeftPanel.tsx")
const RECRUIT = read("src/ui/expedition/RecruitPanel.tsx")

describe("① 出征黑幕：父層心跳唔再重開計時器", () => {
  test("onDone 以 ref 承載，effect 只依賴 totalMs", () => {
    expect(CURTAIN).toContain("const doneRef = useRef(onDone)")
    expect(CURTAIN).toContain("doneRef.current = onDone")
    expect(CURTAIN).toContain("}, [totalMs])")
    expect(CURTAIN).not.toContain("[totalMs, onDone]")
  })

  test("黑幕可點擊跳過，任何時鐘異常都入得到戰場", () => {
    expect(CURTAIN).toContain("onClick={() => doneRef.current()}")
    expect(CURTAIN).toContain('pointerEvents: "auto"')
  })

  test("主城 250ms 心跳仍然存在（黑幕必須容忍父層重繪）", () => {
    expect(CITY).toContain("window.setInterval(() => setNow(Date.now()), 250)")
    expect(EXPEDITION).toContain("InvasionCurtain")
    expect(curtainTotal("")).toBe(1000)
    expect(curtainTotal("?dev=1")).toBe(160)
  })
})

describe("② 徵兵：四階段兵種解鎖（舊「全開」規格已被取代）", () => {
  test("解鎖表對齊四階段：刀兵 1／弓盾 3／戟騎 5／學獸 7", () => {
    expect(UNIT_UNLOCK.blade).toEqual({ stage: 1, gov: 1 })
    expect(UNIT_UNLOCK.bow).toEqual({ stage: 2, gov: 3 })
    expect(UNIT_UNLOCK.shield).toEqual({ stage: 2, gov: 3 })
    expect(UNIT_UNLOCK.halberd).toEqual({ stage: 3, gov: 5 })
    expect(UNIT_UNLOCK.cavalry).toEqual({ stage: 3, gov: 5 })
    expect(UNIT_UNLOCK.scholar).toEqual({ stage: 4, gov: 7 })
    expect(UNIT_UNLOCK.beast).toEqual({ stage: 4, gov: 7 })
  })

  test("只傳建築等級：官府達標即開，唔達標即鎖", () => {
    expect(unitUnlockState("blade", { gov: 1 }).unlocked).toBe(true)
    expect(unitUnlockState("bow", { gov: 1 }).unlocked).toBe(false)
    expect(unitUnlockState("bow", { gov: 3 }).unlocked).toBe(true)
    expect(unitUnlockState("cavalry", { gov: 3 }).unlocked).toBe(false)
    expect(unitUnlockState("cavalry", { gov: 5 }).unlocked).toBe(true)
    expect(unitUnlockState("beast", { gov: 5 }).unlocked).toBe(false)
    expect(unitUnlockState("beast", { gov: 7 }).unlocked).toBe(true)
  })

  test("徵兵面板文案明示全開，且每行仍各自落單", () => {
    expect(RECRUIT).toContain("七兵種全開")
    expect(RECRUIT).toContain("recruit-confirm-")
    expect(RECRUIT).toContain("onRecruit(troupe.id, picked)")
  })
})

describe("③ 左 HUD 兵力帶跟底欄同一水平帶", () => {
  test("720 基準、底欄 160 高 → 兵力帶頂線 560", () => {
    expect(troopBandTopOf(160, 1)).toBe(560)
    expect(troopBandTopOf(304, 1.9)).toBe(560)
  })

  test("底欄被拉高，頂線隨之上升（永遠 = 720 − barH/scale）", () => {
    expect(troopBandTopOf(220, 1)).toBe(500)
    expect(troopBandTopOf(120, 1)).toBe(600)
    // 夾限：極端值不會把兵力帶推出 360–640
    expect(troopBandTopOf(0, 1)).toBe(640)
    expect(troopBandTopOf(2000, 1)).toBe(360)
  })

  test("主城把換算值傳入左欄；兵力帶獨立成層", () => {
    expect(CITY).toContain("troopBandTopOf(barH, scale)")
    expect(CITY).toContain("troopBandTop={barBandTop}")
    expect(LEFT).toContain('data-ui-id="left_troop_panel"')
    expect(LEFT).toContain("top: troopBandTop")
    expect(LEFT).toContain("height: 720 - troopBandTop")
    // 兵力帶要緊貼底欄頂線：一條金色細線做接縫
    expect(LEFT).toContain("inset 0 1px 0 ${STYLE.gold}")
  })
})

describe("④ 底圖左右帶用同圖模糊補滿", () => {
  test("世界層加了 bleed 層（cover＋blur），維持 contain 構圖不裁熱區", () => {
    expect(CITY).toContain('data-ui-id="v3_world_bleed"')
    expect(CITY).toContain('backgroundSize: "cover"')
    expect(CITY).toContain("blur(22px)")
    expect(CITY).toContain("scale(1.12)")
  })

  test("contain frame 仍按安全區等比縮放（不裁 shrine）", () => {
    const frame = v3CoverFrame(0.4, { ...profileOf(1280), screenW: 2036, screenH: 1136, safe: { x: 0, y: 0, w: 2036, h: 1136 } })
    const k = Math.min(2036 / V3_ART_SIZE.w, 1136 / V3_ART_SIZE.h)
    expect(frame.w).toBeCloseTo(V3_ART_SIZE.w * k, 6)
    expect(frame.h).toBeCloseTo(V3_ART_SIZE.h * k, 6)
    // 左右留帶存在，交由 bleed 補滿
    expect(frame.x).toBeGreaterThan(0)
  })

  test("1592×900 與 2560×1440 都唔會負寬", () => {
    for (const [vw, vh] of [[1592, 900], [2560, 1440], [1512, 982]]) {
      const f = cityFrame(vw, vh)
      expect(f.mapW).toBeGreaterThan(0)
      expect(f.mapH).toBeGreaterThan(0)
      expect(troopBandTopOf(f.barH, f.scale)).toBeGreaterThanOrEqual(360)
      expect(troopBandTopOf(f.barH, f.scale)).toBeLessThanOrEqual(640)
    }
  })
})
