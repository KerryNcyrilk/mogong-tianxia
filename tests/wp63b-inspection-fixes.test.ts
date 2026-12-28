/**
 * WP-63B：實機體檢六項修復的專項守衛。
 *
 * 1. 醫館未達解鎖門檻前完全隱藏；達標後為 Lv.0「待興建」；建成 Lv.1 才啟用。
 * 2. 中後期建築「解鎖 → Lv.0 待興建 → Lv.1 才可用」，舊存檔 Lv.1 以上照舊可用。
 * 3. 陣法選定態，以及守禦陣綁定醫館 Lv.1（未建成不可套用）。
 * 4. 引導「開營徵兵」步：Focus 框外控制項一律鎖定，完成後即時恢復。
 * 5. 武將招募與上陣全面取消聲望門檻：零聲望建成酒館 Lv.1 即可用第 2 位武將。
 * 6. 徵兵營只列已解鎖兵種，底部一行下一解鎖預告。
 */
import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import {
  INFIRMARY,
  infirmaryLevelOf,
  infirmaryLockNotice,
  infirmaryUnlocked,
} from "../src/config/infirmary.ts"
import {
  effectiveFacilityBuiltLevel,
  isFacilityUnbuilt,
  resolveFacilityEntryRoute,
  type ProgressionInput,
} from "../src/config/progression.ts"
import {
  GUARD_PREF_LOCK_TEXT,
  applyFormationPref,
  formationPrefLockText,
  formationPrefUnlocked,
} from "../src/general/formationPref.ts"
import {
  TUTORIAL_FOCUS_ALLOWED_UI_IDS,
  TUTORIAL_FOCUS_BADGE,
  TUTORIAL_FOCUS_BLOCK_NOTICE,
  TUTORIAL_FOCUS_TARGET,
  TUTORIAL_RECRUIT_STEP,
  isTutorialFocusAllowed,
  tutorialFocusLockActive,
} from "../src/ui/city/tutorialFocus.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster, recruit } from "../src/general/engine.ts"
import { assignToSlot, lineupLimit } from "../src/general/lineup.ts"
import { hireRoom } from "../src/general/camp.ts"
import {
  GENERAL_SLOT_PRESTIGE,
  generalSlotCapByTavern,
  generalSlotRequirementText,
  nextGeneralSlotTavernText,
} from "../src/config/generalSlots.ts"
import { nextUnitUnlockHint, unlockedUnitIds } from "../src/config/unitUnlock.ts"

const NOW = Date.UTC(2026, 11, 27, 4, 0, 0)
const src = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")

function progression(levels: Record<string, number>, extra: Partial<ProgressionInput> = {}): ProgressionInput {
  return {
    govLevel: levels.gov ?? 1,
    clearedStages: [],
    claimedQuests: [],
    siegeClearedWaves: 0,
    prestige: 0,
    tutorialCompleted: true,
    levels,
    altarLevel: 0,
    ...extra,
  }
}

function rosterOf(generalIds: string[]) {
  let state = createRoster(GENERAL_CONFIG, NOW)
  state.tavern = { ...state.tavern, offers: generalIds }
  for (const id of generalIds) {
    const result = recruit(state, GENERAL_CONFIG, id, { coin: 9_999_999, jade: 9_999_999 }, NOW)
    if (result.ok) state = result.state
  }
  return state
}

describe("WP-63B ① 醫館：未解鎖隱藏 → Lv.0 待興建 → Lv.1 啟用", () => {
  it("徵兵營未達 Lv.3 前，醫館熱區與名牌完全隱藏", () => {
    expect(INFIRMARY.unlockBarrack).toBe(3)
    expect(infirmaryUnlocked(progression({ barrack: 2 }), 2)).toBe(false)
    expect(infirmaryUnlocked(progression({ barrack: 0 }), 0)).toBe(false)
    // 主城底圖只在 visible 為真時渲染醫館熱區，故未解鎖即完全不出現。
    const world = src("src/ui/city/V3WorldLayer.tsx")
    expect(world).toContain("{infirmary?.visible ? (")
    const screen = src("src/ui/city/CityScreen.tsx")
    expect(screen).toContain('visible: infirmaryUnlocked(progression, facilityLevel(internal.levels, "barrack"))')
  })

  it("達標後進入 Lv.0 待興建：顯示「醫館 · 待興建」，點擊只開營建卷宗", () => {
    const unlocked = progression({ barrack: 3 })
    expect(infirmaryUnlocked(unlocked, 3)).toBe(true)
    expect(infirmaryLevelOf({ infirmaryLevel: 0, levels: { infirmary: 0 } })).toBe(0)
    const world = src("src/ui/city/V3WorldLayer.tsx")
    expect(world).toContain("醫館 · 待興建")
    const screen = src("src/ui/city/CityScreen.tsx")
    expect(screen).toContain("if (infirmaryLv <= 0) {")
    expect(screen).toContain("openUpgrade(INFIRMARY.id)")
  })

  it("建成 Lv.1 才正式啟用，並回傳實際等級與床位", () => {
    const built = progression({ barrack: 3 })
    expect(infirmaryUnlocked(built, 3)).toBe(true)
    expect(infirmaryLevelOf({ infirmaryLevel: 1, levels: {} })).toBe(1)
    expect(infirmaryLevelOf({ infirmaryLevel: 0, levels: { infirmary: 4 } })).toBe(4)
    expect(infirmaryLevelOf(null)).toBe(0)
    expect(infirmaryLockNotice(1)).toContain("需徵兵營 Lv.3")
  })
})

describe("WP-63B ② 中後期建築：解鎖 → Lv.0 待興建 → Lv.1 才可用", () => {
  it("官府升到門檻只放出 Lv.0 空地，點擊只開營建而非功能面板", () => {
    const unlockedNotBuilt = progression({ gov: 3, tavern: 0, market: 0 })
    expect(isFacilityUnbuilt({ tavern: 0 }, "tavern")).toBe(true)
    expect(resolveFacilityEntryRoute("tavern", { tavern: 0 }, unlockedNotBuilt)).toEqual({ kind: "upgrade", facilityId: "tavern" })
    expect(resolveFacilityEntryRoute("market", { market: 0 }, progression({ gov: 2 }))).toEqual({ kind: "upgrade", facilityId: "market" })
    expect(resolveFacilityEntryRoute("workshop", { workshop: 0 }, progression({ gov: 3 }))).toEqual({ kind: "upgrade", facilityId: "workshop" })
  })

  it("建成 Lv.1 後才交回專屬功能面板", () => {
    const built = progression({ gov: 3, tavern: 1 })
    expect(effectiveFacilityBuiltLevel({ tavern: 1 }, "tavern")).toBe(1)
    expect(resolveFacilityEntryRoute("tavern", { tavern: 1 }, built)).toEqual({ kind: "feature", facilityId: "tavern" })
    expect(resolveFacilityEntryRoute("tavern", { tavern: 5 }, built)).toEqual({ kind: "feature", facilityId: "tavern" })
  })

  it("官府未達門檻時仍然鎖死，不放出空地", () => {
    expect(resolveFacilityEntryRoute("tavern", { tavern: 0 }, progression({ gov: 2 })).kind).toBe("locked")
    expect(resolveFacilityEntryRoute("workshop", { workshop: 0 }, progression({ gov: 2 })).kind).toBe("locked")
  })

  it("舊存檔（缺鍵或已達 Lv.1 以上）不會被重置為待興建", () => {
    expect(effectiveFacilityBuiltLevel({}, "tavern")).toBe(1)
    expect(isFacilityUnbuilt({ tavern: 1 }, "tavern")).toBe(false)
    expect(isFacilityUnbuilt({ tavern: 7 }, "tavern")).toBe(false)
    expect(resolveFacilityEntryRoute("tavern", {}, progression({ gov: 3, tavern: 1 })).kind).toBe("feature")
    // 主城名牌：未建一律「· 待興建」，已建則照舊顯示等級。
    const world = src("src/ui/city/V3WorldLayer.tsx")
    expect(world).toContain("· 待興建")
  })
})

describe("WP-63B ③ 陣法選定態與守禦陣前置", () => {
  const grid = { cols: 3, rows: 4 }

  it("守禦陣於醫館未建成（Lv.0）時不可套用，並回傳鎖定提示", () => {
    expect(GUARD_PREF_LOCK_TEXT).toBe("需先興建醫館（Lv.1）解鎖")
    expect(formationPrefLockText("guard", 0)).toBe(GUARD_PREF_LOCK_TEXT)
    expect(formationPrefUnlocked("guard", 0)).toBe(false)
    const base = createRoster(GENERAL_CONFIG, NOW)
    const blocked = applyFormationPref(base, "guard", grid, { infirmaryLevel: 0 })
    expect(blocked.blocked).toBe("guard-locked")
    expect(blocked.placed).toBe(0)
    expect(blocked.state).toBe(base)
  })

  it("醫館 Lv.1 建成後可套用守禦陣並回傳選定狀態", () => {
    expect(formationPrefLockText("guard", 1)).toBe("")
    expect(formationPrefUnlocked("guard", 1)).toBe(true)
    const base = createRoster(GENERAL_CONFIG, NOW)
    const applied = applyFormationPref(base, "guard", grid, { infirmaryLevel: 1 })
    expect(applied.blocked).toBe("")
    expect(applied.state.formationPref).toBe("guard")
    // 平衡陣與鋒矢陣不受醫館限制。
    expect(formationPrefUnlocked("balance", 0)).toBe(true)
    expect(formationPrefUnlocked("spear", 0)).toBe(true)
  })

  it("兩套皮膚都帶「已啟用」朱砂印章與暗金選定框", () => {
    for (const path of ["src/ui/city/DrillPanel.tsx", "src/ui/city/skins/parchment/SanguoDrillPanel.tsx"]) {
      const panel = src(path)
      expect(panel).toContain('data-ui-id="drill_pref_sealed"')
      expect(panel).toContain("已啟用")
      expect(panel).toContain("data-selected")
      expect(panel).toContain("data-locked")
      expect(panel).toContain("formationPrefLockText")
    }
  })
})

describe("WP-63B ④ 引導徵兵步：Focus 框外一律鎖定", () => {
  it("只在第 8 步、未完成、未跳過且未徵得刀兵時生效", () => {
    expect(TUTORIAL_RECRUIT_STEP).toBe(8)
    expect(tutorialFocusLockActive({ step: 8, completed: false, skipped: false })).toBe(true)
    expect(tutorialFocusLockActive({ step: 8, completed: false, skipped: false }, { bladeRecruited: true })).toBe(false)
    expect(tutorialFocusLockActive({ step: 8, completed: true })).toBe(false)
    expect(tutorialFocusLockActive({ step: 8, skipped: true })).toBe(false)
    expect(tutorialFocusLockActive({ step: 9 })).toBe(false)
    expect(tutorialFocusLockActive({ step: 8 }, { testUnlockAll: true })).toBe(false)
    expect(tutorialFocusLockActive(null)).toBe(false)
  })

  it("白名單只放焦點目標、刀兵列與引導條自身", () => {
    expect(TUTORIAL_FOCUS_TARGET).toBe("recruit-confirm-blade")
    expect(isTutorialFocusAllowed("recruit-confirm-blade")).toBe(true)
    expect(isTutorialFocusAllowed("recruit-row-blade")).toBe(true)
    expect(isTutorialFocusAllowed("tutorial_skip")).toBe(true)
    expect(isTutorialFocusAllowed("recruit_close")).toBe(false)
    expect(isTutorialFocusAllowed("recruit_upgrade_barrack")).toBe(false)
    expect(isTutorialFocusAllowed("city_north_gate")).toBe(false)
    expect(isTutorialFocusAllowed(null)).toBe(false)
    expect(TUTORIAL_FOCUS_ALLOWED_UI_IDS).toHaveLength(4)
    expect(TUTORIAL_FOCUS_BLOCK_NOTICE).toContain("引導進行中")
    expect(TUTORIAL_FOCUS_BADGE).toContain("當前指引")
  })

  it("主城以捕獲階段攔截點擊，兩套徵兵面板同步鎖掣", () => {
    const screen = src("src/ui/city/CityScreen.tsx")
    expect(screen).toContain("tutorialFocusLockActive(tutorial, { testUnlockAll, bladeRecruited: recruitBladeOrdered })")
    expect(screen).toContain('document.addEventListener("click", block, true)')
    expect(screen).toContain("data-tutorial-lock-exempt")
    const recruit = src("src/ui/expedition/RecruitPanel.tsx")
    expect(recruit).toContain("focusLock")
    expect(recruit).toContain('data-ui-id="recruit_focus_seal"')
    const sanguo = src("src/ui/city/skins/parchment/SanguoRecruitPanel.tsx")
    expect(sanguo).toContain("focusLock")
    expect(sanguo).toContain("data-tutorial-focus")
  })
})

describe("WP-63B ⑤ 取消武將招募與上陣聲望門檻", () => {
  it("零聲望、酒館 Lv.1：可招第 2 將並即時上陣第 2 位", () => {
    expect(lineupLimit(0, undefined, 0)).toBe(1)
    expect(lineupLimit(0, undefined, 1)).toBe(2)
    const state = rosterOf(["g75_02", "g75_03"])
    expect(state.generals).toHaveLength(3)
    const second = state.generals[1]!.id
    const third = state.generals[2]!.id
    const applied = assignToSlot(state, third, 1, 0, undefined, 1)
    expect(applied.ok).toBe(true)
    // 酒館未建成（Lv.0）時第 2 位仍然鎖住。
    expect(assignToSlot(state, third, 1, 0, undefined, 0).reason).toBe("locked-slot")
    // 第 1 位開局即有，不需要任何聲望。
    expect(assignToSlot(state, second, 0, 0, undefined, 0).ok).toBe(true)
  })

  it("第 3／4 位改由酒館 Lv.5／Lv.9 解鎖，完全不看聲望", () => {
    expect(generalSlotCapByTavern(0)).toBe(1)
    expect(generalSlotCapByTavern(1)).toBe(2)
    expect(generalSlotCapByTavern(5)).toBe(3)
    expect(generalSlotCapByTavern(9)).toBe(4)
    expect(lineupLimit(0, undefined, 5)).toBe(3)
    expect(lineupLimit(0, undefined, 9)).toBe(4)
    expect(generalSlotRequirementText(1)).toBe("開局即有")
    expect(generalSlotRequirementText(2)).toBe("需酒館 Lv.1")
    expect(generalSlotRequirementText(3)).toBe("需酒館 Lv.5")
    expect(nextGeneralSlotTavernText(1)).toBe("第 3 將需酒館 Lv.5")
    expect(nextGeneralSlotTavernText(9)).toBe("四將已齊")
  })

  it("僱用名額改以酒館等級計算，聲望資料僅保留不再卡位", () => {
    const state = rosterOf(["g75_02"])
    expect(hireRoom(state, 1, 0, 1).byPrestige).toBe(2)
    expect(hireRoom(state, 1, 0, 0).byPrestige).toBe(1)
    // 聲望階梯常數保留，供日後爵位系統沿用。
    expect(GENERAL_SLOT_PRESTIGE).toEqual([0, 200, 800, 2000])
    const screen = src("src/ui/city/CityScreen.tsx")
    expect(screen).toContain("lineupLimit(prestige, progression, tavernLv)")
    expect(screen).toContain("generalSlotRequirementText")
  })
})

describe("WP-63B ⑥ 徵兵營只列已解鎖兵種＋底部下一解鎖預告", () => {
  const ALL = ["blade", "shield", "bow", "halberd", "cavalry", "scholar", "beast"]

  it("只回傳目前已解鎖兵種，未解鎖者完全不列出", () => {
    expect(unlockedUnitIds(ALL, { barrack: 1 }, progression({ barrack: 1 }))).toEqual(["blade"])
    expect(unlockedUnitIds(ALL, { barrack: 2 }, progression({ barrack: 2 }))).toEqual(["blade", "shield"])
    expect(unlockedUnitIds(ALL, { barrack: 4, stable: 1 }, progression({ barrack: 4, stable: 1 }))).toEqual([
      "blade",
      "shield",
      "bow",
      "halberd",
      "cavalry",
    ])
  })

  it("下一解鎖文案逐級遞進，全解鎖後回 null", () => {
    expect(nextUnitUnlockHint({ barrack: 1 }, progression({ barrack: 1 }))).toBe("下一解鎖：徵兵營升至 Lv.2 開放「盾兵」")
    expect(nextUnitUnlockHint({ barrack: 2 }, progression({ barrack: 2 }))).toBe("下一解鎖：徵兵營升至 Lv.3 開放「弓兵」")
    expect(nextUnitUnlockHint({ barrack: 3 }, progression({ barrack: 3 }))).toBe("下一解鎖：徵兵營升至 Lv.4 開放「戟兵」")
    expect(nextUnitUnlockHint({ barrack: 4 }, progression({ barrack: 4 }))).toBe("下一解鎖：馬廄升至 Lv.1 開放「騎兵」")
    const all = { barrack: 4, stable: 1, academy: 3, altar: 1 }
    expect(nextUnitUnlockHint(all, progression(all, { altarLevel: 1 }))).toBeNull()
  })

  it("兩套徵兵面板都只渲染已解鎖兵種，並保留一行預告", () => {
    for (const path of ["src/ui/expedition/RecruitPanel.tsx", "src/ui/city/skins/parchment/SanguoRecruitPanel.tsx"]) {
      const panel = src(path)
      expect(panel).toContain("unitUnlockState(troupe.id, levels, progression).unlocked")
      expect(panel).toContain("nextUnitUnlockHint")
      expect(panel).toContain('data-ui-id="recruit_next_unlock"')
    }
  })
})
