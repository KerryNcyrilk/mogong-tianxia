/**
 * 白手興家開局 ＋ 五步墨翟引導 ＋ 8／9 棟建築重分 ＋ 未解鎖硬性守衛。
 *
 * 覆蓋：
 * 1) 全新存檔極精簡資源與動態人口上限（+60／+80）。
 * 2) tick(..., progression) 未解鎖資源設施產率歸 0，解鎖後正常產出。
 * 3) 舊存檔（缺 tutorial 欄）向下相容：視為已完成引導，資源／兵力／建築零截斷。
 * 4) 基礎 8 棟 vs 後期 9 棟三層階梯與雙守衛。
 * 5) 未解鎖建築互動守衛（canOpenFacilityPanel／V3WorldLayer 直接 return／CityScreen 全面攔截）。
 * 6) 五步引導端對端：每步資源充足、賞賜正確、總建造工時 < 180 秒、持久化與跳過生效。
 * 7) testUnlockAll 切換與靜態檢核（零 rgba(／opacity／console.）。
 */
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster, deserialize as deserializeRoster, serialize as serializeRoster, setFormation } from "../src/general/engine.ts"
import { FORMAL_START, DEV_START, STARTER_GENERAL_ID, applyStartProfile, grantStarterGeneral, seedStartProfile, skipTutorial, tutorialForProfile } from "../src/general/startProfile.ts"
import { WAVE2_PLOT_IDS } from "../src/demo/cityPlots.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { claim, createState, enqueue, popCapForState, tick } from "../src/internal/engine.ts"
import {
  BASIC_FACILITIES,
  FACILITIES,
  LATE_FACILITIES,
  popCapacity,
} from "../src/config/facilities.ts"
import {
  BASIC_FACILITY_IDS,
  LATE_FACILITY_IDS,
  buildProgressionInput,
  canOpenFacilityPanel,
  currentStageOf,
  facilityDisplayName,
  facilityIdForAction,
  facilityLockNotice,
  facilityUnlockInfo,
  featureUnlockInfo,
  isTestUnlockAll,
  resetTestUnlockAllForTest,
  setTestUnlockAll,
  stageRequirementStatus,
  subscribeTestUnlockAll,
  type ProgressionInput,
} from "../src/config/progression.ts"
import {
  TUTORIAL_NEXT_GOAL,
  TUTORIAL_STEPS,
  tutorialBuildSpec,
  tutorialGoalMet,
  tutorialRecruitCapSeconds,
  tutorialRewardText,
} from "../src/config/tutorial.ts"
import { recruitTroops } from "../src/demo/recruit.ts"

const T0 = Date.UTC(2026, 11, 5)
const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")

function memStore() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
  }
}

function freshBoot() {
  const boot = applyStartProfile(createRoster(GENERAL_CONFIG, T0), createState(INTERNAL_CONFIG, T0), "formal")
  return boot
}

const TUTORIAL_BASE: ProgressionInput = {
  govLevel: 1,
  clearedStages: [],
  claimedQuests: [],
  siegeClearedWaves: 0,
  prestige: 0,
  tutorialStep: 1,
  tutorialCompleted: false,
  testUnlockAll: false,
}

describe("1. 白手興家開局：極精簡資源與動態人口上限", () => {
  it("全新正式存檔：刀 800／糧 900／木 600／石 300／鐵 200／玉石 0／人口 20，七兵種全 0、八棟基礎建築 Lv.0（空地）", () => {
    expect(FORMAL_START.resources).toEqual({ pop: 20, jade: 0, coin: 800, food: 900, wood: 600, iron: 200, stone: 300 })
    expect(FORMAL_START.troops).toEqual({})
    // WP-76：正式局白手起家，基礎八棟一律由空地（Lv.0）建起；WP-86 wave2 後期七棟同樣 Lv.0。
    const expectedBuildings: Record<string, number> = { gov: 0, house: 0, farm: 0, forest: 0, mine: 0, quarry: 0, barrack: 0, drill: 0 }
    for (const id of WAVE2_PLOT_IDS) expectedBuildings[id] = 0
    expect(FORMAL_START.buildings).toEqual(expectedBuildings)

    const boot = freshBoot()
    expect(boot.internal.resources).toMatchObject({ pop: 20, jade: 0, coin: 800, food: 900, wood: 600, iron: 200, stone: 300 })
    expect(Object.values(boot.roster.troops).every((value) => value === 0)).toBe(true)
    expect(boot.roster.tutorial).toEqual({ step: 1, completed: false, skipped: false, claimedSteps: [] })
    // Item 39（方案 A1）：正式新開局 0 武將（移走開局暗金墨翟），待點兵入伍／跳過引導獲贈玄甲親衛長。
    expect(boot.roster.generals).toHaveLength(0)
    expect(boot.roster.activeId).toBeNull()
    expect(boot.roster.gear).toEqual({})
  })

  it("人口上限公式：官府 +60／級、民居 +80／級，(0,0)=20、(1,0)=80、(1,1)=80、(2,1)=140、(1,2)=160、(2,2)=220、(1,3)=240", () => {
    // WP-76：官府與民居皆未建時只剩城內原有住戶 20 人。
    expect(popCapacity(0, 0)).toBe(20)
    expect(popCapacity(1, 0)).toBe(80)
    expect(popCapacity(1, 1)).toBe(80)
    expect(popCapacity(2, 1)).toBe(140)
    expect(popCapacity(1, 2)).toBe(160)
    expect(popCapacity(2, 2)).toBe(220)
    expect(popCapacity(1, 3)).toBe(240)
    const boot = freshBoot()
    expect(popCapForState(boot.internal, INTERNAL_CONFIG)).toBe(20)
  })
})

describe("2. tick(..., progression)：未解鎖資源設施產率歸 0", () => {
  it("階段一未解鎖礦山／石窟：生鐵與石頭一小時後仍為 0；玉石自然產率恆為 0", () => {
    const boot = freshBoot()
    const locked: ProgressionInput = { ...TUTORIAL_BASE, govLevel: 1, tutorialStep: 1 }
    const after = tick(boot.internal, INTERNAL_CONFIG, 3600, undefined, locked)
    // WP-56A：開局已有少量存量，故驗「鎖定期間不再增長」而非絕對 0。
    expect(after.resources.iron).toBe(boot.internal.resources.iron)
    expect(after.resources.stone).toBe(boot.internal.resources.stone)
    expect(after.resources.jade).toBe(0)
  })

  it("官府 Lv.1、礦山石窟已建至 Lv.1 且第 5 步後正常產出；未建（Lv.0）零產出", () => {
    const boot = freshBoot()
    // WP-76：未建（Lv.0）資源田零產出，就算官府已建也不白送產能。
    const zero: ProgressionInput = { ...TUTORIAL_BASE, govLevel: 1, tutorialStep: 5 }
    const stillZero = tick(boot.internal, INTERNAL_CONFIG, 3600, undefined, zero)
    expect(stillZero.resources.iron).toBe(boot.internal.resources.iron)
    expect(stillZero.resources.stone).toBe(boot.internal.resources.stone)

    const built = { ...boot.internal, levels: { ...boot.internal.levels, gov: 1, mine: 1, quarry: 1 } }
    const unlocked: ProgressionInput = { ...TUTORIAL_BASE, govLevel: 1, tutorialStep: 5 }
    const after = tick(built, INTERNAL_CONFIG, 3600, undefined, unlocked)
    expect(after.resources.iron).toBeGreaterThan(built.resources.iron)
    expect(after.resources.stone).toBeGreaterThan(built.resources.stone)

    // 舊呼叫（不傳 progression）：資源田已建則照常累積。
    const legacy = tick(built, INTERNAL_CONFIG, 3600)
    expect(legacy.resources.iron).toBeGreaterThan(built.resources.iron)
  })

  it("引導第 1 步農田／森林未開：糧木產率為 0；第 2／3 步建起後恢復", () => {
    const boot = freshBoot()
    const step1 = tick(boot.internal, INTERNAL_CONFIG, 3600, undefined, { ...TUTORIAL_BASE, tutorialStep: 1 })
    expect(step1.resources.food).toBe(boot.internal.resources.food)
    expect(step1.resources.wood).toBe(boot.internal.resources.wood)
    // WP-76／WP-85：Lv.0 未建不出糧木；農田第 2 步、林場第 3 步開放。
    const built = { ...boot.internal, levels: { ...boot.internal.levels, gov: 1, farm: 1, forest: 1 } }
    const step3 = tick(built, INTERNAL_CONFIG, 3600, undefined, { ...TUTORIAL_BASE, govLevel: 1, tutorialStep: 3 })
    expect(step3.resources.food).toBeGreaterThan(built.resources.food)
    expect(step3.resources.wood).toBeGreaterThan(built.resources.wood)
  })
})

describe("3. 舊存檔向下相容（缺 tutorial 欄）", () => {
  it("舊名冊存檔缺 tutorial → 自動視為已完成引導，既有資源／兵力／建築零截斷", () => {
    const legacy = createRoster(GENERAL_CONFIG, T0)
    legacy.troops.cavalry = 240
    legacy.troops.blade = 900
    const withoutTutorial = Object.fromEntries(Object.entries(legacy).filter(([key]) => key !== "tutorial"))
    const restored = deserializeRoster(JSON.stringify({ version: 1, state: withoutTutorial }), GENERAL_CONFIG)
    expect(restored).not.toBeNull()
    expect(restored!.tutorial).toEqual({ step: 10, completed: true, skipped: false, claimedSteps: [] })
    expect(restored!.troops.cavalry).toBe(240)
    expect(restored!.troops.blade).toBe(900)
    const input = buildProgressionInput(createState(INTERNAL_CONFIG, T0), restored!, 0, false)
    expect(input.tutorialCompleted).toBe(true)
  })

  it("舊內政存檔高庫存：tick 不扣不截，人口以 Lv.1／Lv.1 = 80 封頂且保留超高存量", () => {
    const legacy = createState(INTERNAL_CONFIG, T0)
    legacy.levels.gov = 1
    legacy.levels.house = 1
    legacy.resources.pop = 4800
    legacy.resources.food = 58000
    const after = tick(legacy, INTERNAL_CONFIG, 3600)
    expect(after.resources.pop).toBe(4800)
    expect(after.resources.food).toBeGreaterThanOrEqual(58000)
  })
})

describe("4. 基礎 8 棟 vs 後期 9 棟：三層階梯與雙守衛", () => {
  it("BASIC_FACILITIES 8 棟、LATE_FACILITIES 9 棟，合計 17 棟且與現有登記表一致", () => {
    expect(BASIC_FACILITY_IDS).toHaveLength(8)
    expect(LATE_FACILITY_IDS).toHaveLength(9)
    expect(BASIC_FACILITIES).toHaveLength(8)
    expect(LATE_FACILITIES).toHaveLength(9)
    expect([...BASIC_FACILITIES, ...LATE_FACILITIES].map((item) => item.id).sort()).toEqual(FACILITIES.map((item) => item.id).sort())
    expect(BASIC_FACILITIES.map((item) => item.id).sort()).toEqual(["barrack", "drill", "farm", "forest", "gov", "house", "mine", "quarry"].sort())
  })

  it("引導進行中逐步點亮（對齊 WP-85 十步）：官府 1、農田 2、林場 3、石窟 4、礦山 5、民居 6、兵營 7、校場 9", () => {
    expect(facilityUnlockInfo("gov", { ...TUTORIAL_BASE, tutorialStep: 1 }).unlocked).toBe(true)
    expect(facilityUnlockInfo("farm", { ...TUTORIAL_BASE, tutorialStep: 1 }).unlocked).toBe(false)
    expect(facilityUnlockInfo("farm", { ...TUTORIAL_BASE, tutorialStep: 2 }).unlocked).toBe(true)
    expect(facilityUnlockInfo("forest", { ...TUTORIAL_BASE, tutorialStep: 2 }).unlocked).toBe(false)
    expect(facilityUnlockInfo("forest", { ...TUTORIAL_BASE, tutorialStep: 3 }).unlocked).toBe(true)
    expect(facilityUnlockInfo("quarry", { ...TUTORIAL_BASE, govLevel: 1, tutorialStep: 3 }).unlocked).toBe(false)
    expect(facilityUnlockInfo("quarry", { ...TUTORIAL_BASE, govLevel: 1, tutorialStep: 4 }).unlocked).toBe(true)
    expect(facilityUnlockInfo("mine", { ...TUTORIAL_BASE, govLevel: 1, tutorialStep: 4 }).unlocked).toBe(false)
    expect(facilityUnlockInfo("mine", { ...TUTORIAL_BASE, govLevel: 1, tutorialStep: 5 }).unlocked).toBe(true)
    expect(facilityUnlockInfo("house", { ...TUTORIAL_BASE, tutorialStep: 5 }).unlocked).toBe(false)
    expect(facilityUnlockInfo("house", { ...TUTORIAL_BASE, tutorialStep: 6 }).unlocked).toBe(true)
    expect(facilityUnlockInfo("barrack", { ...TUTORIAL_BASE, tutorialStep: 6 }).unlocked).toBe(false)
    expect(facilityUnlockInfo("barrack", { ...TUTORIAL_BASE, tutorialStep: 7 }).unlocked).toBe(true)
    expect(facilityUnlockInfo("drill", { ...TUTORIAL_BASE, tutorialStep: 8 }).unlocked).toBe(false)
    expect(facilityUnlockInfo("drill", { ...TUTORIAL_BASE, tutorialStep: 9 }).unlocked).toBe(true)
    // 後期 9 棟在引導進行中一律鎖定
    for (const id of LATE_FACILITY_IDS) {
      expect(facilityUnlockInfo(id, { ...TUTORIAL_BASE, govLevel: 7, tutorialStep: 5 }).unlocked).toBe(false)
    }
    expect(featureUnlockInfo("treasury_premium", { ...TUTORIAL_BASE, govLevel: 7, tutorialStep: 5 }).unlocked).toBe(false)
  })

  it("引導完成後：基礎設施照官府等級、後期 9 棟依官府門檻（酒館推到 Lv.3、書院 Lv.5）", () => {
    const done1: ProgressionInput = { ...TUTORIAL_BASE, govLevel: 1, tutorialCompleted: true, tutorialStep: 5 }
    for (const id of ["gov", "house", "farm", "forest", "barrack", "drill"]) {
      expect(facilityUnlockInfo(id, done1).unlocked).toBe(true)
    }
    // WP-76：官府 Lv.1 即可開礦山／石窟（全城由零建起）。
    expect(facilityUnlockInfo("mine", done1).unlocked).toBe(true)
    const done2: ProgressionInput = { ...done1, govLevel: 2 }
    expect(facilityUnlockInfo("mine", done2).unlocked).toBe(true)

    // WP-59C 節奏：Lv.2 市集｜Lv.3 工坊＋北門塔＋酒館｜Lv.4 馬廄＋亭院｜Lv.5 書院＋池塘＋寶塔
    const lv2: ProgressionInput = { govLevel: 2, clearedStages: [], claimedQuests: [], siegeClearedWaves: 0, prestige: 0 }
    expect(facilityUnlockInfo("market", lv2).unlocked).toBe(true)
    expect(facilityUnlockInfo("tavern", lv2).unlocked).toBe(false)
    expect(facilityUnlockInfo("workshop", lv2).unlocked).toBe(false)
    expect(facilityUnlockInfo("gate_n", lv2).unlocked).toBe(false)

    const lv3: ProgressionInput = { govLevel: 3, clearedStages: ["s_demo_1"], claimedQuests: [], siegeClearedWaves: 0, prestige: 0 }
    for (const id of ["gate_n", "workshop"]) expect(facilityUnlockInfo(id, lv3).unlocked).toBe(true)
    expect(facilityUnlockInfo("stable", lv3).unlocked).toBe(false)

    const lv4: ProgressionInput = { govLevel: 4, clearedStages: [], claimedQuests: [], siegeClearedWaves: 1, prestige: 0 }
    for (const id of ["stable", "pavilion"]) expect(facilityUnlockInfo(id, lv4).unlocked).toBe(true)
    expect(facilityUnlockInfo("academy", lv4).unlocked).toBe(false)

    const lv5: ProgressionInput = { govLevel: 5, clearedStages: [], claimedQuests: [], siegeClearedWaves: 3, prestige: 0 }
    for (const id of ["academy", "pond", "shrine"]) expect(facilityUnlockInfo(id, lv5).unlocked).toBe(true)
    expect(featureUnlockInfo("treasury_premium", lv5).unlocked).toBe(false)

    const stage4: ProgressionInput = { govLevel: 7, clearedStages: [], claimedQuests: [], siegeClearedWaves: 3, prestige: 0 }
    expect(facilityUnlockInfo("shrine", stage4).unlocked).toBe(true)
    expect(featureUnlockInfo("treasury_premium", stage4).unlocked).toBe(true)

    // 後期條件未達：reason 明確含階段名
    const early: ProgressionInput = { govLevel: 1, clearedStages: [], claimedQuests: [], siegeClearedWaves: 0, prestige: 0 }
    expect(stageRequirementStatus(2, early).reason).toContain("階段二")
    expect(facilityLockNotice("market", early)).toContain("🔒 市集未解鎖")
  })

  it("測試全開：17 棟＋高階寶庫＋7 兵種＋4 武將位即時解鎖", () => {
    const all: ProgressionInput = { ...TUTORIAL_BASE, testUnlockAll: true }
    for (const item of FACILITIES) expect(facilityUnlockInfo(item.id, all).unlocked).toBe(true)
    expect(featureUnlockInfo("treasury_premium", all).unlocked).toBe(true)
    expect(currentStageOf(all)).toBe(4)
  })
})

describe("5. 未解鎖建築硬性互動守衛", () => {
  it("canOpenFacilityPanel／facilityLockNotice：未解鎖回 allowed=false 與 🔒 正式繁體通知", () => {
    const step1: ProgressionInput = { ...TUTORIAL_BASE, tutorialStep: 1 }
    expect(canOpenFacilityPanel("gov", step1)).toEqual({ allowed: true, notice: "" })
    expect(canOpenFacilityPanel("house", step1).allowed).toBe(false)
    expect(canOpenFacilityPanel("farm", step1)).toEqual({ allowed: false, notice: "🔒 農田未解鎖：新手引導第 2 步「開墾農田」時開放" })
    expect(canOpenFacilityPanel("barrack", step1).allowed).toBe(false)
    expect(canOpenFacilityPanel("barrack", { ...step1, tutorialStep: 7 }).allowed).toBe(true)
    expect(canOpenFacilityPanel("academy", { ...TUTORIAL_BASE, govLevel: 3, tutorialCompleted: true }).notice).toContain("官府升至 Lv.5")
    expect(canOpenFacilityPanel("workshop", { ...TUTORIAL_BASE, govLevel: 3, tutorialCompleted: true }).allowed).toBe(true)
    expect(facilityDisplayName("barrack")).toBe("徵兵營")
    expect(facilityDisplayName("drill")).toBe("點兵校場")
    expect(facilityDisplayName("treasury_premium")).toBe("高階寶庫")
  })

  it("facilityIdForAction：所有 MOCK_* 入口完整映射至建築 id", () => {
    expect(facilityIdForAction("MOCK_升級:gov")).toBe("gov")
    expect(facilityIdForAction("MOCK_升級:market")).toBe("market")
    expect(facilityIdForAction("MOCK_資源:forest")).toBe("forest")
    expect(facilityIdForAction("MOCK_徵兵營")).toBe("barrack")
    expect(facilityIdForAction("MOCK_徵兵")).toBe("barrack")
    expect(facilityIdForAction("MOCK_點兵校場")).toBe("drill")
    expect(facilityIdForAction("MOCK_列陣")).toBe("drill")
    expect(facilityIdForAction("MOCK_出城")).toBe("gate_n")
    expect(facilityIdForAction("MOCK_招賢")).toBe("tavern")
    expect(facilityIdForAction("MOCK_酒館")).toBe("tavern")
    expect(facilityIdForAction("MOCK_馬廐")).toBe("stable")
    expect(facilityIdForAction("MOCK_工坊")).toBe("workshop")
    expect(facilityIdForAction("MOCK_書院")).toBe("academy")
    expect(facilityIdForAction("MOCK_墨家書院")).toBe("academy")
    expect(facilityIdForAction("MOCK_池塘")).toBe("pond")
    expect(facilityIdForAction("MOCK_亭院")).toBe("pavilion")
    expect(facilityIdForAction("MOCK_寶塔")).toBe("shrine")
    expect(facilityIdForAction("MOCK_市集")).toBe("market")
    expect(facilityIdForAction("MOCK_寶庫")).toBeNull()
    expect(facilityIdForAction("MOCK_裝備")).toBeNull()
  })

  it("V3WorldLayer：點未解鎖熱區只通知並即刻 return，絕不呼叫 onAction", () => {
    const src = read("src/ui/city/V3WorldLayer.tsx")
    expect(src).toContain("onClick={() => {")
    const click = src.slice(src.indexOf("onClick={() => {"), src.indexOf("onClick={() => {") + 400)
    expect(click).toContain("onLockedNotice?.(")
    const returnAt = click.indexOf("return")
    const actionAt = click.indexOf("onAction(zone.action)")
    expect(returnAt).toBeGreaterThanOrEqual(0)
    expect(actionAt).toBeGreaterThan(returnAt)
    expect(src).toContain("tutorialTargets")
    expect(src).toContain("★ 指引")
  })

  it("CityScreen／TreasuryPanel：所有入口先經 canOpenFacilityPanel 守衛，未解鎖只 notify＋ui_denied", () => {
    const screen = read("src/ui/city/CityScreen.tsx")
    expect(screen).toContain("canOpenFacilityPanel")
    expect(screen).toContain("function facilityDenied(")
    expect(screen).toContain('playSfx("ui_denied")')
    expect(screen).toContain('if (tab.id === "wall" && facilityDenied("gate_n")) return')
    expect(screen).toContain('if (facilityDenied("workshop")) return')
    expect(screen).toContain('if (facilityDenied("barrack")) return')
    expect(screen).toContain('if (facilityDenied("drill")) return')
    const treasury = read("src/ui/city/TreasuryPanel.tsx")
    expect(treasury).toContain('row.id === "treasure" && locked')
    expect(treasury).toContain("高階寶庫未解鎖")
  })

  it("解鎖後正常開啟：enqueue 與升級彈窗同一真相（gate_n 出征可開、城牆強化仍鎖）", () => {
    const boot = freshBoot()
    const done: ProgressionInput = { ...TUTORIAL_BASE, tutorialCompleted: true, tutorialStep: 5 }
    // 出征入口條件（引導完成）已滿足；城牆強化仍受 gate_n 階段守衛
    expect(facilityUnlockInfo("gate_n", done).unlocked).toBe(false)
    // 官府升至 Lv.3 並通關第 1 關 → 北門塔強化開放
    const stage2: ProgressionInput = { ...done, govLevel: 3, clearedStages: ["s_demo_1"] }
    expect(facilityUnlockInfo("gate_n", stage2).unlocked).toBe(true)
    // WP-57A：開局資源已調升，gate_n 可正常入隊（不再因資源不足被擋）；階段守衛仍由 facilityUnlockInfo 把關。
    expect(facilityUnlockInfo("market", stage2).unlocked).toBe(true)
    expect(enqueue(boot.internal, INTERNAL_CONFIG, "market", done)).toMatchObject({ ok: false, reason: "locked" })
  })
})

describe("6. 十步墨翟引導端對端模擬（WP-85 再拆營造／操作）", () => {
  it("每步造價／建造工時／賞賜精確，總建造工時 < 180 秒，零卡死", () => {
    let { roster, internal } = freshBoot()
    const elapsed: string[] = []
    let totalSeconds = 0
    const claimed: number[] = []

    const prog = () => buildProgressionInput(internal, roster, 0, false)

    // 建造工時間有微量自然產出（WP-60C 刀幣 1,200/時），故以「不得低於預期、且僅高出容差」驗算（容差 16，遠小於任何一筆賞賜）。
    function expectNear(actual: number, target: number): void {
      expect(actual).toBeGreaterThanOrEqual(target)
      expect(actual).toBeLessThanOrEqual(target + 16)
    }

    function settle(): void {
      const t = roster.tutorial
      if (!t || t.completed) return
      if (t.claimedSteps.includes(t.step)) return
      if (!tutorialGoalMet(t.step, internal.levels, roster)) return
      const def = TUTORIAL_STEPS[t.step - 1]
      for (const key of ["coin", "food", "wood", "iron", "stone"] as const) {
        const amount = def.reward[key] ?? 0
        if (amount > 0) internal = { ...internal, resources: { ...internal.resources, [key]: internal.resources[key] + amount } }
      }
      claimed.push(t.step)
      const nextStep = t.step >= 10 ? 10 : ((t.step + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10)
      roster = {
        ...roster,
        tutorial: t.step >= 10
          ? { step: 10, completed: true, skipped: false, claimedSteps: [...t.claimedSteps, 10] }
          : {
              step: nextStep,
              completed: false,
              skipped: false,
              claimedSteps: [...t.claimedSteps, t.step],
            },
      }
      if (nextStep >= 10 && roster.generals.length === 0) {
        roster = grantStarterGeneral(roster, T0).roster
      }
    }

    function construct(kind: string, expectCost: Record<string, number>, expectSeconds: number): void {
      const result = enqueue(internal, INTERNAL_CONFIG, kind, prog())
      expect(result.ok, `${kind} 應可入隊（${prog().tutorialStep} 步）`).toBe(true)
      internal = result.state
      const slot = internal.slots.find((item) => item.kind === kind && item.status !== "queued")
      expect(slot).toBeTruthy()
      expect(slot!.paid).toEqual(expectCost)
      expect(slot!.seconds).toBe(expectSeconds)
      totalSeconds += slot!.seconds
      internal = tick(internal, INTERNAL_CONFIG, slot!.seconds, undefined, prog())
      const done = internal.slots.find((item) => item.kind === kind && item.status === "done")
      expect(done).toBeTruthy()
      const resultClaim = claim(internal, done!.id)
      expect(resultClaim.ok).toBe(true)
      internal = resultClaim.state
      elapsed.push(`${kind}:${slot!.seconds}s`)
      settle()
    }

    // 起手資源檢查
    expect(internal.resources).toMatchObject({ coin: 800, wood: 600, food: 900 })

    // 第 1 步：由空地營建官府 Lv.1（140 刀／130 木、免石，6 秒）
    construct("gov", { coin: 140, wood: 130 }, 6)
    expect(roster.tutorial?.step).toBe(2)
    expect(internal.levels.gov).toBe(1)
    expectNear(internal.resources.coin, 1260)
    expectNear(internal.resources.wood, 770)

    // 第 2 步：營建農田 Lv.1（60／55，4 秒）
    construct("farm", { coin: 60, wood: 55 }, 4)
    expect(roster.tutorial?.step).toBe(3)
    expectNear(internal.resources.coin, 1500)
    expectNear(internal.resources.wood, 865)

    // 第 3 步：營建林場 Lv.1（60／55，4 秒）
    construct("forest", { coin: 60, wood: 55 }, 4)
    expect(roster.tutorial?.step).toBe(4)
    expectNear(internal.resources.coin, 1740)
    expectNear(internal.resources.wood, 1110)

    // 第 4 步：營建石窟 Lv.1（70／60，5 秒）
    construct("quarry", { coin: 70, wood: 60 }, 5)
    expect(roster.tutorial?.step).toBe(5)
    expectNear(internal.resources.coin, 2020)
    expectNear(internal.resources.stone, 500)

    // 第 5 步：營建礦山 Lv.1（70／60，5 秒）
    construct("mine", { coin: 70, wood: 60 }, 5)
    expect(roster.tutorial?.step).toBe(6)
    expectNear(internal.resources.coin, 2300)
    expectNear(internal.resources.iron, 400)

    // 第 6 步：營建民居 Lv.1（60／55，4 秒）
    construct("house", { coin: 60, wood: 55 }, 4)
    expect(roster.tutorial?.step).toBe(7)
    expect(internal.levels.house).toBe(1)
    // 官府 Lv.1 且民居 Lv.1 時人口上限 80（未建前只得 20）。
    expect(popCapForState(internal, INTERNAL_CONFIG)).toBeGreaterThanOrEqual(80)
    expect(facilityUnlockInfo("barrack", prog()).unlocked).toBe(true)
    // WP-85：第 7 步只開放徵兵營，點兵校場於第 9 步開放。
    expect(facilityUnlockInfo("drill", prog()).unlocked).toBe(false)

    // WP-85 第 7 步：只做營造——由空地營建徵兵營 Lv.1（90／65，6 秒），落成即推進到第 8 步
    construct("barrack", { coin: 90, wood: 65 }, 6)
    expect(roster.tutorial?.step).toBe(8)
    expect(internal.levels.barrack).toBe(1)
    // 第 8 步：徵召 100 刀兵（建造工時壓縮至 3 秒）
    expect(tutorialRecruitCapSeconds(roster.tutorial)).toBe(3)
    const recruited = recruitTroops(roster, internal, GENERAL_CONFIG, INTERNAL_CONFIG, "blade", 100, 1, 150, prog())
    expect(recruited.ok).toBe(true)
    expect(recruited.added).toBe(100)
    roster = recruited.roster
    internal = recruited.internal
    totalSeconds += 3
    expect(roster.troops.blade).toBe(100)
    settle()
    expect(roster.tutorial?.step).toBe(9)
    expect(facilityUnlockInfo("drill", prog()).unlocked).toBe(true)

    // WP-85 第 9 步：只做營造——由空地營建點兵校場 Lv.1（90／65，6 秒），落成即推進到第 10 步並發放玄甲親衛長
    expect(roster.generals).toHaveLength(0)
    construct("drill", { coin: 90, wood: 65 }, 6)
    expect(roster.tutorial?.step).toBe(10)
    expect(internal.levels.drill).toBe(1)
    // Item 39（方案 A1）：進入第 10 步「點兵入伍」自動獲贈入門白將「玄甲親衛長（g75_75）」
    expect(roster.generals).toHaveLength(1)
    expect(roster.generals[0]!.id).toBe(STARTER_GENERAL_ID)
    expect(roster.activeId).toBe(STARTER_GENERAL_ID)
    const generalId = roster.generals[0]!.id
    const formed = setFormation(roster, GENERAL_CONFIG, 0, generalId, "blade", 100)
    expect(formed.ok).toBe(true)
    roster = formed.state
    settle()

    expect(roster.tutorial).toEqual({ step: 10, completed: true, skipped: false, claimedSteps: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] })
    expect(claimed).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(roster.formation.some((slot) => slot.generalId && slot.unit === "blade" && slot.count > 0)).toBe(true)
    expect(totalSeconds).toBeLessThan(180)
    // WP-76／WP-85：八棟都由空地建起（elapsed 只記營造），再加徵兵、編隊兩次操作＝十步。
    expect(elapsed.length).toBe(8)

    // 引導完成後：中期目標可出征（gate 入口條件已滿足）
    const done = buildProgressionInput(internal, roster, 0, false)
    expect(done.tutorialCompleted).toBe(true)
    expect(TUTORIAL_NEXT_GOAL).toContain("中期目標")

    // 持久化：序列化再反序列化仍為已完成，賞賜清單保留
    const restored = deserializeRoster(serializeRoster(roster), GENERAL_CONFIG)
    expect(restored?.tutorial).toEqual({
      step: 10,
      completed: true,
      skipped: false,
      claimedSteps: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      // WP-53D：名冊正規化後一律帶空引導清單。
      guidedBuildings: [],
    })
    expect(restored?.troops.blade).toBe(0)
    expect(restored?.formation[0]?.count).toBe(100)
  })

  it("引導中離線／標準 tick 不影響標準曲線（未傳 progression 完全一致）", () => {
    const boot = freshBoot()
    const a = tick(boot.internal, INTERNAL_CONFIG, 3600)
    const b = tick(boot.internal, INTERNAL_CONFIG, 3600, undefined, undefined)
    expect(a.resources).toEqual(b.resources)
  })

  it("跳過引導：即刻視為完成並贈送玄甲親衛長；未發放賞賜不補發；設施恢復四階段解鎖", () => {
    const boot = freshBoot()
    expect(boot.roster.generals).toHaveLength(0)
    const skippedRes = skipTutorial(
      { ...boot.roster, tutorial: { step: 3, completed: false, skipped: false, claimedSteps: [1, 2] } },
      T0,
    )
    expect(skippedRes.granted).toBe(true)
    const skipped = skippedRes.roster
    expect(skipped.generals).toHaveLength(1)
    expect(skipped.generals[0]!.id).toBe(STARTER_GENERAL_ID)
    expect(skipped.activeId).toBe(STARTER_GENERAL_ID)
    const input = buildProgressionInput(boot.internal, skipped, 0, false)
    expect(input.tutorialCompleted).toBe(true)
    expect(facilityUnlockInfo("barrack", input).unlocked).toBe(true)
    expect(facilityUnlockInfo("market", input).unlocked).toBe(false)
    // WP-76：引導完成後官府 Lv.1 即可開礦山（全城由零建起）。
    expect(facilityUnlockInfo("mine", input).unlocked).toBe(true)
    const restored = deserializeRoster(serializeRoster(skipped), GENERAL_CONFIG)
    expect(restored?.tutorial?.skipped).toBe(true)
    expect(restored?.generals[0]?.id).toBe(STARTER_GENERAL_ID)
  })

  it("tutorialBuildSpec：只在引導中且由空地建至 Lv.1 套特惠，升 Lv.2 或完成後回復標準曲線", () => {
    expect(tutorialBuildSpec("house", 1, { step: 1, completed: false })).toEqual({ cost: { coin: 60, wood: 55 }, seconds: 4 })
    expect(tutorialBuildSpec("gov", 1, { step: 1, completed: false })).toEqual({ cost: { coin: 140, wood: 130 }, seconds: 6 })
    expect(tutorialBuildSpec("house", 2, { step: 1, completed: false })).toBeNull()
    expect(tutorialBuildSpec("house", 1, { step: 1, completed: true })).toBeNull()
    expect(tutorialBuildSpec("farm", 1, { step: 2, completed: true })).toBeNull()
    expect(tutorialRewardText(TUTORIAL_STEPS[9]!.reward)).toContain("聲望 30")
  })
})

describe("7. 測試全開切換與靜態檢核", () => {
  it("testUnlockAll 開／關即時切換，並通知訂閱者；DEV 開局引導已完成", () => {
    resetTestUnlockAllForTest()
    const store = memStore()
    let ticks = 0
    const unsub = subscribeTestUnlockAll(() => {
      ticks += 1
    })
    expect(isTestUnlockAll(store)).toBe(false)
    setTestUnlockAll(true, store)
    expect(isTestUnlockAll(store)).toBe(true)
    expect(ticks).toBe(1)
    setTestUnlockAll(false, store)
    expect(isTestUnlockAll(store)).toBe(false)
    unsub()
    resetTestUnlockAllForTest()

    expect(tutorialForProfile("dev")).toEqual({ step: 10, completed: true, skipped: false, claimedSteps: [] })
    const seeded = seedStartProfile("dev", GENERAL_CONFIG, INTERNAL_CONFIG, memStore())
    expect(seeded.roster.tutorial?.completed).toBe(true)
    expect(seeded.roster.troops.blade).toBe(1200)
    expect(DEV_START.buildings?.gov).toBe(7)
  })

  it("靜態檢核：新增／改動 UI 檔零 rgba(／opacity／console.，紅線資料檔未被觸碰", () => {
    for (const file of [
      "src/ui/city/MoDiTutorialBar.tsx",
      "src/ui/city/V3WorldLayer.tsx",
      "src/ui/city/TreasuryPanel.tsx",
      "src/ui/city/UpgradeDialog.tsx",
      "src/ui/city/LockBar.tsx",
      "src/ui/city/CityScreen.tsx",
    ]) {
      const text = read(file)
      expect(text.includes("rgba("), `${file} 含 rgba(`).toBe(false)
      expect(text.includes("opacity"), `${file} 含 opacity`).toBe(false)
      expect(text.includes("console."), `${file} 含 console.`).toBe(false)
    }
    for (const file of ["src/config/progression.ts", "src/config/tutorial.ts", "src/config/facilities.ts", "src/internal/engine.ts", "src/general/startProfile.ts", "src/general/engine.ts", "src/config/recruitQueue.ts"]) {
      expect(read(file).includes("console."), `${file} 含 console.`).toBe(false)
    }
    // 紅線檔只讀不寫：確認檔案仍在且內容為合法 JSON
    for (const file of ["data/cityLayoutV3.json", "data/units.json", "data/stages.json", "data/generals.json", "data/internal.json"]) {
      const parsed = JSON.parse(read(file)) as unknown
      expect(parsed).toBeTruthy()
    }
  })

  it("引導文案一律正式書面繁體中文（零簡體、零粵語口語）", () => {
    const text = TUTORIAL_STEPS.map((step) => `${step.title}${step.goal}${step.hint}${tutorialRewardText(step.reward)}`).join("")
    for (const banned of ["唔", "喺", "睇", "嘅", "个", "这", "们", "设", "资", "军", "级"]) {
      expect(text.includes(banned), `引導文案含「${banned}」`).toBe(false)
    }
    expect(text).toContain("官府")
    expect(text).toContain("徵兵營")
  })
})
