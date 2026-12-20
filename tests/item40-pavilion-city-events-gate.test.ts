import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import {
  CITY_EVENT_COOLDOWN_MS,
  CITY_EVENT_MIN_PAVILION_LEVEL,
  canTriggerCityEvent,
  getEligibleCityEvents,
  isPavilionBuiltForCityEvents,
  pavilionBuiltLevel,
} from "../src/config/cityEvents20.ts"
import { NORTHGATE_ALERT_GATE_LEVEL, canTriggerNorthGateAlert } from "../src/config/northGateDefense.ts"
import { SEASONS } from "../src/config/seasons.ts"
import { BUILDING_GUIDES } from "../src/config/tutorialGuides.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster } from "../src/general/engine.ts"
import { DEV_START, FORMAL_START, applyStartProfile } from "../src/general/startProfile.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createState } from "../src/internal/engine.ts"
import { ScenicPanel } from "../src/ui/city/ScenicPanel.tsx"

const ROOT = resolve(__dirname, "..")
const readSrc = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8")

describe("Item 40：主城隨機事件須待「亭院」建成（Lv.>=1）後方可觸發", () => {
  it("1) pavilionBuiltLevel 與 isPavilionBuiltForCityEvents 嚴格將缺鍵／Lv.0／異常值判為未建", () => {
    expect(CITY_EVENT_MIN_PAVILION_LEVEL).toBe(1)
    expect(pavilionBuiltLevel(undefined)).toBe(0)
    expect(pavilionBuiltLevel(null)).toBe(0)
    expect(pavilionBuiltLevel({})).toBe(0)
    expect(pavilionBuiltLevel({ gov: 5 })).toBe(0)
    expect(pavilionBuiltLevel({ pavilion: 0 })).toBe(0)
    expect(pavilionBuiltLevel({ pavilion: -2 })).toBe(0)
    expect(pavilionBuiltLevel({ pavilion: Number.NaN })).toBe(0)
    expect(pavilionBuiltLevel({ pavilion: 1 })).toBe(1)
    expect(pavilionBuiltLevel({ pavilion: 3.9 })).toBe(3)

    expect(isPavilionBuiltForCityEvents(undefined)).toBe(false)
    expect(isPavilionBuiltForCityEvents({})).toBe(false)
    expect(isPavilionBuiltForCityEvents({ pavilion: 0 })).toBe(false)
    expect(isPavilionBuiltForCityEvents(0)).toBe(false)
    expect(isPavilionBuiltForCityEvents({ pavilion: 1 })).toBe(true)
    expect(isPavilionBuiltForCityEvents(1)).toBe(true)
    expect(isPavilionBuiltForCityEvents({ pavilion: 4 })).toBe(true)
  })

  it("2) pavilion < 1 時 canTriggerCityEvent 與 getEligibleCityEvents 一律阻擋；建成 Lv.>=1 後正常開放", () => {
    const t0 = 1_700_000_000_000
    const readyState = { lastTriggeredAt: 0, recentIds: ["E01"], activeBuffs: [] }
    const baseLevels = { gov: 5, house: 4, farm: 4, forest: 4, mine: 4, quarry: 4, barrack: 4, drill: 4, market: 3, tavern: 2 }
    const prog = {
      govLevel: 5,
      clearedStages: ["s_yecun"],
      claimedQuests: [],
      siegeClearedWaves: 1,
      prestige: 1200,
      testUnlockAll: false,
      tutorialStep: 10,
      tutorialCompleted: true,
    }

    // 未建亭院（缺鍵或 0 級）：無論冷卻是否就緒、四季皆不得觸發
    expect(
      canTriggerCityEvent({
        state: readyState,
        levels: baseLevels,
        nowMs: t0,
        anyModalOpen: false,
        tutorialActive: false,
        inBattle: false,
        isFreshStart: false,
      }),
    ).toBe(false)
    expect(
      canTriggerCityEvent({
        state: readyState,
        levels: { ...baseLevels, pavilion: 0 },
        nowMs: t0,
        anyModalOpen: false,
        tutorialActive: false,
        inBattle: false,
        isFreshStart: false,
      }),
    ).toBe(false)
    for (const season of SEASONS) {
      expect(getEligibleCityEvents({ levels: baseLevels, season, progression: prog })).toEqual([])
      expect(getEligibleCityEvents({ levels: { ...baseLevels, pavilion: 0 }, season, progression: prog })).toEqual([])
    }
    // 阻擋過程不污染原狀態
    expect(readyState.recentIds).toEqual(["E01"])
    expect(readyState.lastTriggeredAt).toBe(0)

    // 亭院建成 Lv.1 後，可正常觸發且四季均有合資格事件
    expect(
      canTriggerCityEvent({
        state: readyState,
        levels: { ...baseLevels, pavilion: 1 },
        nowMs: t0,
        anyModalOpen: false,
        tutorialActive: false,
        inBattle: false,
        isFreshStart: false,
      }),
    ).toBe(true)
    for (const season of SEASONS) {
      const eligible = getEligibleCityEvents({
        levels: { ...baseLevels, pavilion: 1 },
        season,
        progression: prog,
      })
      expect(eligible.length).toBeGreaterThan(0)
    }
  })

  it("3) FORMAL_START 必為 pavilion=0 且冷卻滿亦不可觸發；DEV_START 預建亭院供開發測試暢通", () => {
    const t0 = 1_700_000_000_000
    const formal = applyStartProfile(createRoster(GENERAL_CONFIG, t0), createState(INTERNAL_CONFIG, t0), "formal")
    expect(FORMAL_START.buildings?.pavilion).toBeUndefined()
    expect(pavilionBuiltLevel(formal.internal.levels)).toBe(0)
    expect(
      canTriggerCityEvent({
        state: formal.roster.cityEventState,
        levels: formal.internal.levels,
        nowMs: t0 + CITY_EVENT_COOLDOWN_MS + 60_000,
        anyModalOpen: false,
        tutorialActive: false,
        inBattle: false,
        isFreshStart: false,
      }),
    ).toBe(false)
    expect(getEligibleCityEvents({ levels: formal.internal.levels, season: "spring" })).toEqual([])

    const dev = applyStartProfile(createRoster(GENERAL_CONFIG, t0), createState(INTERNAL_CONFIG, t0), "dev")
    expect(DEV_START.buildings?.pavilion).toBeGreaterThanOrEqual(1)
    expect(pavilionBuiltLevel(dev.internal.levels)).toBeGreaterThanOrEqual(1)
    expect(
      canTriggerCityEvent({
        state: dev.roster.cityEventState,
        levels: dev.internal.levels,
        nowMs: t0 + CITY_EVENT_COOLDOWN_MS + 60_000,
        anyModalOpen: false,
        tutorialActive: false,
        inBattle: false,
        isFreshStart: false,
      }),
    ).toBe(true)
    expect(getEligibleCityEvents({ levels: dev.internal.levels, season: "spring" }).length).toBeGreaterThan(0)
  })

  it("4) CityScreen UI 守衛完整封堵未建亭院觸發、排隊與橫幅／彈窗顯示，ScenicPanel 明確說明功能", () => {
    const cityScreen = readSrc("src/ui/city/CityScreen.tsx")
    expect(cityScreen).toContain("isPavilionBuiltForCityEvents(internalRef.current.levels)")
    expect(cityScreen).toContain("const pavilionReadyForEvents = isPavilionBuiltForCityEvents(internal.levels)")
    expect(cityScreen).toContain("levels: internalRef.current.levels")
    expect(cityScreen).toContain("{!inBattle && pavilionReadyForEvents && cityEventFlow && cityEventFlow.phase === \"vfx\" ? (")
    expect(cityScreen).toContain("{pavilionReadyForEvents && cityEventFlow && cityEventFlow.phase === \"modal\" ? (")

    // ScenicPanel 未建（Lv.0）與已建（Lv.1）均明確寫明亭院開啟主城隨機奇遇
    const unbuiltHtml = renderToStaticMarkup(
      createElement(ScenicPanel, {
        kind: "pavilion",
        level: 0,
        cap: 4,
        now: 1000,
        dev: false,
        locked: false,
        fishLeft: 1,
        lastFish: "",
        pavilionReadyAtMs: 0,
        pendingEvent: null,
        lastPavilion: "",
        towerBest: 0,
        lastTower: "",
        onFish: () => {},
        onRollPavilion: () => {},
        onForcePavilion: () => {},
        onChoosePavilion: () => {},
        onFightTower: () => {},
        onUpgrade: () => {},
        onResetPond: () => {},
        onClose: () => {},
      }),
    )
    expect(unbuiltHtml).toContain("名士雅集 · 未建")
    expect(unbuiltHtml).toContain("營建")
    expect(unbuiltHtml).toContain("建成亭院後主城開始觸發隨機奇遇事件")
    expect(BUILDING_GUIDES.pavilion.body).toContain("隨機奇遇事件")
  })

  it("5) 北門突發事件維持獨立 gate_n Lv.2 門檻邊界，不與亭院混用", () => {
    const prog = {
      govLevel: 3,
      clearedStages: ["s_yecun"],
      claimedQuests: [],
      siegeClearedWaves: 0,
      prestige: 500,
      testUnlockAll: false,
      tutorialStep: 10,
      tutorialCompleted: true,
    }
    expect(NORTHGATE_ALERT_GATE_LEVEL).toBe(2)
    expect(
      canTriggerNorthGateAlert({
        defense: { garrisonGeneralId: null, garrisonTroops: {}, defenseMedals: 0, lastAlertAt: 0, pendingAlert: null },
        progression: prog,
        nowMs: 1_700_000_000_000,
        anyModalOpen: false,
        tutorialActive: false,
        inBattle: false,
        isFreshStart: false,
        gateLevel: 1,
      }),
    ).toBe(false)
    expect(
      canTriggerNorthGateAlert({
        defense: { garrisonGeneralId: null, garrisonTroops: {}, defenseMedals: 0, lastAlertAt: 0, pendingAlert: null },
        progression: prog,
        nowMs: 1_700_000_000_000,
        anyModalOpen: false,
        tutorialActive: false,
        inBattle: false,
        isFreshStart: false,
        gateLevel: 2,
      }),
    ).toBe(true)
  })
})
