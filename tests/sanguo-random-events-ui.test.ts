import { execSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { CITY_EVENTS_20, type CityEventCategory } from "../src/config/cityEvents20.ts"
import { PATROL_EVENTS, resolvePatrolEvent } from "../src/config/northGatePatrol.ts"
import { parseUiSkinQuery, readUiSkinFlags } from "../src/config/uiSkinFlags.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster } from "../src/general/engine.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createState } from "../src/internal/engine.ts"
import classicEventSource from "../src/ui/city/CityEventModal.tsx?raw"
import screenSource from "../src/ui/city/CityScreen.tsx?raw"
import classicNorthGateSource from "../src/ui/city/NorthGateAlertModal.tsx?raw"
import sanguoEventSource from "../src/ui/city/skins/parchment/SanguoCityEventModal.tsx?raw"
import {
  EVENT_CATEGORY_BANNER,
  SanguoCityEventBanner,
  SanguoCityEventModal,
} from "../src/ui/city/skins/parchment/SanguoCityEventModal.tsx"
import sanguoNorthGateSource from "../src/ui/city/skins/parchment/SanguoNorthGateAlertModal.tsx?raw"
import {
  SanguoNorthGateEmergencyModal,
  SanguoNorthGatePatrolModal,
} from "../src/ui/city/skins/parchment/SanguoNorthGateAlertModal.tsx"

const indexCss = readFileSync(new URL("../src/index.css", import.meta.url), "utf8")
const randomEventsCss = readFileSync(new URL("../src/sanguoRandomEvents.css", import.meta.url), "utf8")

function sampleByCategory(category: CityEventCategory) {
  const found = CITY_EVENTS_20.find((ev) => ev.category === category)
  if (!found) throw new Error(`missing event for category ${category}`)
  return found
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("Item 32：隨機事件介面「三國寫實水墨宣紙長卷」UI 美化", () => {
  it("四大類別（raid / merchant / livelihood / mohist）橫幅均映射至獨立水墨橫幅圖檔", () => {
    const categories: CityEventCategory[] = ["raid", "merchant", "livelihood", "mohist"]
    const urls = categories.map((cat) => EVENT_CATEGORY_BANNER[cat])
    expect(new Set(urls).size).toBe(4)
    expect(EVENT_CATEGORY_BANNER.raid).toContain("sanguo-event-raid")
    expect(EVENT_CATEGORY_BANNER.merchant).toContain("sanguo-event-merchant")
    expect(EVENT_CATEGORY_BANNER.livelihood).toContain("sanguo-event-livelihood")
    expect(EVENT_CATEGORY_BANNER.mohist).toContain("sanguo-event-mohist")

    const internal = createState(INTERNAL_CONFIG)
    const roster = createRoster(GENERAL_CONFIG)
    for (const cat of categories) {
      const ev = sampleByCategory(cat)
      const modalHtml = renderToStaticMarkup(
        createElement(SanguoCityEventModal, {
          event: ev,
          season: "spring",
          internal,
          roster,
          scale: 1,
          onChoose: () => {},
          onClose: () => {},
        }),
      )
      expect(modalHtml).toContain(`data-category="${cat}"`)
      expect(modalHtml).toContain(EVENT_CATEGORY_BANNER[cat])
      expect(modalHtml).toContain(`墨城急報 · 卷宗 ${ev.id}`)

      const bannerHtml = renderToStaticMarkup(
        createElement(SanguoCityEventBanner, {
          event: ev,
          season: "spring",
          scale: 1,
          onSkipWait: () => {},
        }),
      )
      expect(bannerHtml).toContain('data-ui-id="city_event_banner"')
      expect(bannerHtml).toContain('data-ui-id="city_event_banner_open"')
      expect(bannerHtml).toContain('data-skin="sanguo-ink"')
      expect(bannerHtml).toContain("展開卷軸")
      expect(bannerHtml).toContain(`城中異聞 · ${ev.title}`)
    }
  })

  it("選項可執行態呈現銅龍金鈕「擇此施行」，資財未足態自動灰顯、轉鐵雲「資財未足」並顯示紅框缺額原因", () => {
    const merchantEv = CITY_EVENTS_20.find((ev) => ev.id === "E08") ?? sampleByCategory("merchant")
    const internal = createState(INTERNAL_CONFIG)
    internal.resources.coin = 350
    internal.resources.food = 100
    const roster = createRoster(GENERAL_CONFIG)

    const html = renderToStaticMarkup(
      createElement(SanguoCityEventModal, {
        event: merchantEv,
        season: "autumn",
        internal,
        roster,
        scale: 1,
        onChoose: () => {},
        onClose: () => {},
      }),
    )

    expect(html).toContain('data-ui-id="city_event_modal"')
    expect(html).toContain('data-skin="sanguo-ink"')
    expect(html).toContain('data-ui-id="city_event_tags"')
    expect(html).toContain('data-ui-id="city_event_scroll"')
    expect(html).toContain('data-ui-id="city_event_flavor"')
    expect(html).toContain('data-ui-id="city_event_close"')
    expect(html).toContain("暫擱")

    // 甲策可執行（300 刀幣 <= 350）：銅龍金鈕「擇此施行」
    expect(html).toContain('data-ui-id="city_event_choice_0"')
    expect(html).toContain("sge-btn-dragon-sm")
    expect(html).toContain("擇此施行")

    // 乙策資財未足（需 800 刀幣＋300 糧食）：卡片灰顯＋鐵雲銀鈕「資財未足」＋高對比紅框缺額原因
    expect(html).toContain("sge-choice-card is-disabled")
    expect(html).toContain('data-ui-id="city_event_choice_1"')
    expect(html).toContain("sge-btn-iron-sm")
    expect(html).toContain("資財未足")
    expect(html).toContain('data-ui-id="city_event_missing_1"')
    expect(html).toContain("不可點選原因：")
  })

  it("北門突發事件雙彈窗（巡城攔截＋北門告急）三國水墨渲染並完整保留既有 data-ui-id 與按鈕", () => {
    const patrolEv = PATROL_EVENTS[0]!
    const preHtml = renderToStaticMarkup(
      createElement(SanguoNorthGatePatrolModal, {
        event: patrolEv,
        garrisonPower: 420,
        resolution: null,
        onEngage: () => {},
        onGoMoshouForge: () => {},
        onClose: () => {},
        scale: 1,
      }),
    )
    expect(preHtml).toContain('data-ui-id="northgate_patrol_modal"')
    expect(preHtml).toContain('data-skin="sanguo-ink"')
    expect(preHtml).toContain('data-ui-id="patrol_header"')
    expect(preHtml).toContain('data-ui-id="patrol_close_head"')
    expect(preHtml).toContain("關閉")
    expect(preHtml).toContain('data-ui-id="patrol_engage"')
    expect(preHtml).toContain('data-ui-id="patrol_moshou_hint"')
    expect(preHtml).toContain('data-ui-id="patrol_goto_moshou_forge"')
    expect(preHtml).toContain("420")
    expect(preHtml).not.toContain('data-ui-id="patrol_resolution"')

    const resolved = resolvePatrolEvent(420, patrolEv, () => 0.05)
    const postHtml = renderToStaticMarkup(
      createElement(SanguoNorthGatePatrolModal, {
        event: patrolEv,
        garrisonPower: 420,
        resolution: resolved,
        onEngage: () => {},
        onGoMoshouForge: () => {},
        onClose: () => {},
        scale: 1,
      }),
    )
    expect(postHtml).toContain('data-ui-id="patrol_resolution"')
    expect(postHtml).toContain('data-ui-id="patrol_done"')
    expect(postHtml).toContain("收下捷報並返回")

    const roster = createRoster(GENERAL_CONFIG)
    const emergencyHtml = renderToStaticMarkup(
      createElement(SanguoNorthGateEmergencyModal, {
        waveNumber: 2,
        gateLevel: 3,
        season: "winter",
        eventDefenseBonus: 0.12,
        roster,
        onFightRealtime: () => {},
        onAvoid: () => {},
        onGoGarrison: () => {},
        onGoMoshouForge: () => {},
        onPostpone: () => {},
        scale: 1,
      }),
    )
    expect(emergencyHtml).toContain('data-ui-id="northgate_emergency_modal"')
    expect(emergencyHtml).toContain('data-skin="sanguo-ink"')
    expect(emergencyHtml).toContain('data-ui-id="emergency_header"')
    expect(emergencyHtml).toContain('data-ui-id="emergency_postpone"')
    expect(emergencyHtml).toContain("稍後再議")
    expect(emergencyHtml).toContain('data-ui-id="emergency_hero_strip"')
    expect(emergencyHtml).toContain("sanguo-event-raid")
    expect(emergencyHtml).toContain('data-ui-id="emergency_fight_realtime"')
    expect(emergencyHtml).toContain('data-ui-id="emergency_avoid"')
    expect(emergencyHtml).toContain('data-ui-id="emergency_goto_garrison"')
    expect(emergencyHtml).toContain('data-ui-id="emergency_goto_moshou_forge"')
    expect(emergencyHtml).toContain('data-ui-id="emergency_moshou_hint"')
    expect(emergencyHtml).toContain("立即開閘馳援")
    expect(emergencyHtml).toContain("避戰堅守")
    expect(emergencyHtml).toContain("調整駐防兵將")
    expect(emergencyHtml).toContain("奇遇城防增益")
  })

  it("CityScreen 接線卡內關閉 hideModalClose 並支援 ?skin=classic 一鍵回退原版元件", () => {
    expect(parseUiSkinQuery("?skin=classic")).toBe(false)
    expect(parseUiSkinQuery("?dev=1&skin=classic")).toBe(false)
    expect(parseUiSkinQuery("?skin=sanguo")).toBe(true)
    expect(parseUiSkinQuery("?dev=1")).toBeNull()

    vi.stubGlobal("window", { location: { search: "?dev=1&skin=classic" } })
    expect(readUiSkinFlags().parchmentUpgradeUi).toBe(false)
    vi.stubGlobal("window", { location: { search: "?dev=1&skin=sanguo" } })
    expect(readUiSkinFlags().parchmentUpgradeUi).toBe(true)

    // CityScreen 路由：三國新元件＋hideModalClose＋經典原版保留
    expect(screenSource).toContain("<SanguoCityEventBanner")
    expect(screenSource).toContain("<CityEventBanner")
    expect(screenSource).toContain("<SanguoCityEventModal")
    expect(screenSource).toContain("<CityEventModal")
    expect(screenSource).toContain("<SanguoNorthGatePatrolModal")
    expect(screenSource).toContain("<NorthGatePatrolModal")
    expect(screenSource).toContain("<SanguoNorthGateEmergencyModal")
    expect(screenSource).toContain("<NorthGateEmergencyModal")
    expect(screenSource).toContain('label="northgate_alert"')
    expect(screenSource).toContain('label="city_event"')
    expect(screenSource).toContain("hideModalClose={uiSkin.parchmentUpgradeUi}")

    // 經典原版完好保留
    expect(classicEventSource).toContain('data-ui-id="city_event_modal"')
    expect(classicNorthGateSource).toContain('data-ui-id="northgate_patrol_modal"')
    expect(classicNorthGateSource).toContain('data-ui-id="northgate_emergency_modal"')

    // CSS 匯入
    expect(indexCss).toContain('@import "./sanguoRandomEvents.css";')
  })

  it("嚴守 ui-check 紅線與 public/art/**、data/*.json 零異動", () => {
    for (const src of [sanguoEventSource, sanguoNorthGateSource]) {
      expect(src).not.toContain("rgba(")
      expect(src).not.toContain("opacity")
      expect(src).not.toMatch(/console\./)
      expect(src).not.toMatch(/#[0-9A-Fa-f]{3,8}/)
      expect(src).not.toContain("HUD.modalFrame")
    }
    expect(randomEventsCss).not.toContain("/art/")
    expect(randomEventsCss).not.toMatch(/margin-(left|right)\s*:\s*-/)
    expect(randomEventsCss).toContain("max-height: var(--mg-frame-max-h, calc(100vh - 48px))")
    expect(randomEventsCss).toContain("overflow-x: hidden")
    expect(randomEventsCss).toContain("@media (max-width: 720px)")

    // 檢查工作區內未異動任何 public/art/** 或 data/*.json
    const statusLines = execSync("git status --porcelain", { encoding: "utf8" })
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
    // 未追蹤的新增檔（如 WP-61B 圖集）不算異動；被追蹤檔的修改才算違線
    // city_plots/ 係 WP-86 空地貼片管線產出資產，允許重建。
    const forbiddenDirty = statusLines
      .filter((line) => !line.startsWith("??"))
      .filter((line) => !/public\/art\/units\/spritesheets\//.test(line))
      .filter((line) => !/public\/art\/city_plots\//.test(line))
      // 2026-12-30 玄漆錯金主鈕改版：兩張共用按鈕底圖刻意更換（primary／disabled），放行
      .filter((line) => !/public\/art\/ui\/hud_btn_(primary|disabled)\.png/.test(line))
      .filter((line) => /\s(public\/art\/|data\/.*\.json)/.test(` ${line}`))
    expect(forbiddenDirty).toEqual([])
  })
})
