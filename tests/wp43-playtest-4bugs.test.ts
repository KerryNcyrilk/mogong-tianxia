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
import { cityFrame, v3CoverFrame, V3_ART_SIZE, profileOf } from "../src/ui/city/rects.ts"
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
  test("onDone 以 ref 承載，計時 effect 唔依賴 onDone（P0-BATTLE-PRELOAD 後改為純時鐘）", () => {
    expect(CURTAIN).toContain("const doneRef = useRef(onDone)")
    expect(CURTAIN).toContain("doneRef.current = onDone")
    // 計時器只負責走錶，揭幕由 ready 閘門決定，故依賴陣列保持空。
    expect(CURTAIN).toContain("return () => window.clearInterval(timer)")
    expect(CURTAIN).not.toContain("[totalMs, onDone]")
    expect(CURTAIN).not.toContain("[onDone]")
  })

  test("黑幕可點擊跳過，但未就緒時要等（不再半成品入場）", () => {
    expect(CURTAIN).toContain("if (!ready || firedRef.current) return")
    expect(CURTAIN).toContain("doneRef.current()")
    expect(CURTAIN).toContain("firedRef.current = true")
    expect(CURTAIN).toContain("cursor: ready ? \"pointer\" : \"progress\"")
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

describe("③ 左 HUD 兵力跟武將資訊同一塊", () => {
  test("兵力在武將塊內、緊接技能與裝備，伸到左欄底，不再釘在聊天欄", () => {
    const order = ["left_war_panel", "left_general_name", "left_btn_skill", "left_btn_equip", "left_troop_title", "left_troop_matrix"]
    let cursor = -1
    for (const id of order) {
      const at = LEFT.indexOf(`data-ui-id="${id}"`)
      expect(at).toBeGreaterThan(cursor)
      cursor = at
    }
    expect(LEFT).toContain("height: panel.h - (warPanel.y - panel.y)")
    expect(LEFT).toContain('gridColumn: spanFull ? "1 / -1" : undefined')
    expect(LEFT).not.toContain("troopBandTop")
    expect(LEFT).not.toContain("left_troop_refill")
    expect(LEFT).not.toContain("left_btn_roster")
    expect(LEFT).not.toContain("MOCK_麾下")
    expect(CITY).not.toContain("troopBandTop")
  })

  test("1280×720 左欄仍寬 276，底欄高度不變", () => {
    const frame = cityFrame(1280, 720)
    expect(frame.compact).toBe(false)
    expect(frame.leftW).toBe(276)
    expect(frame.barH).toBe(160)
    expect(frame.scale).toBe(1)
  })
})

describe("④ 底圖左右帶用同圖模糊補滿", () => {
  test("bleed 層改用延伸底圖（pano）並與 wide 同框，色調不再壓暗", () => {
    expect(CITY).toContain('data-ui-id="v3_world_bleed"')
    expect(CITY).toContain("backgroundImage: `url(${wideArt})`")
    expect(CITY).toContain('backgroundSize: "100% 100%"')
    // 舊版 brightness(0.78) 會令左右帶比核心暗一截，形成紅框所見的割裂硬邊
    expect(CITY).not.toContain("brightness(0.78)")
    expect(CITY).toContain("blur(18px) brightness(0.99)")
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
      expect(f.barH).toBeGreaterThan(0)
      expect(f.leftW).toBeGreaterThanOrEqual(0)
    }
  })
})
