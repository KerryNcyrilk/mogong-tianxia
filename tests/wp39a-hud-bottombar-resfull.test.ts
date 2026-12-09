/**
 * WP-39A：資源滿上限顯示、底欄拉高齊平、暫時隱藏聯盟。
 */
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { cityFrame } from "../src/ui/city/rects.ts"
import { UI_1280 } from "../src/ui/city/tokens.ts"
import { createState, formatResource } from "../src/internal/engine.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { VISIBLE_CHAT_TABS } from "../src/ui/city/mock.ts"

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8")
const screen = read("../src/ui/city/CityScreen.tsx")
const left = read("../src/ui/city/LeftPanel.tsx")
const bottom = read("../src/ui/city/BottomBar.tsx")
const check = read("../scripts/ui-check.mjs")

describe("WP-39A-1 資源滿上限顯示", () => {
  it("滿倉仍保留「現值 / 上限」並加「滿」，不再退化成單一數字", () => {
    const state = createState(INTERNAL_CONFIG, 1700000000000)
    const stone = INTERNAL_CONFIG.resources.find((item) => item.key === "stone")!
    const saturated = {
      ...state,
      resources: { ...state.resources, stone: 999999 },
    }
    const text = formatResource(saturated, INTERNAL_CONFIG, "stone")
    expect(text).toContain("/")
    expect(text.endsWith("滿")).toBe(true)
    // 超上限仍顯示實際庫存，右綴上限與「滿」
    // WP-57A：Lv.1 石窟＋Lv.1 官府倉容 = 12,000（不再是 63,002）。
    expect(text).toBe("999999/12000 滿")
    expect(stone.cap).toBeTruthy()
  })

  it("主城資源列按「現值/上限(+滿)」組合，且進度條滿倉鎖 100% 實金", () => {
    expect(screen).toContain("const full = cap !== null && raw >= cap")
    expect(screen).toContain("${raw.toLocaleString()}/${cap !== null")
    expect(screen).toContain('${full ? " 滿" : ""}')
    expect(left).toContain("_full_tag")
    expect(left).toContain("ratio >= 1 ? STYLE.gold : STYLE.building")
    expect(left).toContain("const shownText = full ? text.replace(")
  })
})

describe("WP-39A-2 底欄拉高至 160 並與左欄齊平", () => {
  it("1280×720 底欄 160 高、主城 560 高", () => {
    const frame = cityFrame(1280, 720)
    expect(frame.barH).toBe(160)
    expect(frame.mapH).toBe(560)
    expect(frame.leftW).toBe(276)
    expect(frame.mapW).toBe(1004)
  })

  it("四段 HUD 節點：底欄三段 y=560 h=160，左欄整高", () => {
    const byId = (id: string) => UI_1280.nodes.find((node) => node.id === id)!
    for (const id of ["area_chat", "area_actions", "area_queue"]) {
      expect(byId(id).y).toBe(560)
      expect(byId(id).h).toBe(160)
    }
    expect(byId("area_left").h).toBe(720)
    expect(UI_1280.safe.h).toBe(560)
  })

  it("ui-check 基線同步到 160／840（1.5 倍）", () => {
    expect(check).toContain("area.h === 160")
    expect(check).toContain("chat.y === 840 && chat.w === 391 * 1.5 && chat.h === 240")
    expect(check).toContain("UI_1920.safe.h === 840")
  })

  it("聊天段改 flex 縱排：頁籤＋訊息列表＋輸入列，隊列自動舒展", () => {
    expect(bottom).toContain('data-ui-id="chat_log"')
    expect(bottom).toContain('data-ui-id="chat_tabs"')
    expect(bottom).toContain("messages.slice(-8)")
    expect(bottom).toContain('data-ui-id="chat_send"')
    expect(bottom).toContain('height: "100%"')
  })
})

describe("WP-39A-3 暫時隱藏聯盟", () => {
  it("左欄聯盟行以 SHOW_ALLIANCE 關閉，資料欄位保留", () => {
    expect(left).toContain("const SHOW_ALLIANCE = false")
    expect(left).toContain("SHOW_ALLIANCE ? (")
    expect(left).toContain("MOCK_LORD.alliance")
  })

  it("底欄只顯示綜合／世界／私聊三頁籤", () => {
    const ids = VISIBLE_CHAT_TABS.map((tab) => tab.id)
    expect(ids).toEqual(["chat_all", "chat_world", "chat_dm"])
    expect(ids.includes("chat_alliance")).toBe(false)
    expect(ids.includes("chat_party")).toBe(false)
  })

  it("窄屏兩排精簡格不再有聯盟／組隊", () => {
    const compact = screen.slice(screen.indexOf("function CompactBar"))
    expect(compact).not.toContain('{ label: "聯盟", message: "MOCK_聯盟" }')
    expect(compact).not.toContain('{ label: "組隊", message: "MOCK_組隊" }')
  })
})
