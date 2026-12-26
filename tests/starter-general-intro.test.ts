import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { portraitOf } from "../src/art/portraits.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster } from "../src/general/engine.ts"
import { applyStartProfile, skipTutorial } from "../src/general/startProfile.ts"
import { createState } from "../src/internal/engine.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import {
  STARTER_GENERAL_INTRO_KEY,
  StarterGeneralIntroModal,
  isDevProfileSearch,
  markStarterGeneralIntroSeen,
  shouldOpenStarterGeneralIntro,
  starterGeneralIntroSeen,
} from "../src/ui/city/StarterGeneralIntroModal.tsx"
import { NEW_GAME_RESET_KEYS, resetNewGameProgress } from "../src/ui/city/newGameReset.ts"
import {
  COMBAT_TUTORIAL_KEY,
  COMBAT_TUTORIAL_LINES,
  combatTutorialButtonMeta,
  resolveCombatTutorialActionStep,
  resolveCombatTutorialPageStep,
} from "../src/ui/combatTutorialState.ts"

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8")

function makeMemoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value)
    },
    removeItem: (key: string) => {
      map.delete(key)
    },
    dump: () => Object.fromEntries(map.entries()),
  }
}

describe("玄甲親衛長請纓登場儀式", () => {
  it("僅於正常新手引導進入第 10 步且武將由 0 → 1 時觸發一次", () => {
    const step10 = { step: 10 as const, completed: false, skipped: false, claimedSteps: [1, 2, 3, 4, 5, 6, 7, 8, 9] }
    expect(
      shouldOpenStarterGeneralIntro(0, 1, {
        tutorial: step10,
        testUnlockAll: false,
        devMode: false,
        alreadyShown: false,
      }),
    ).toBe(true)

    // 已展示過則不再觸發
    expect(
      shouldOpenStarterGeneralIntro(0, 1, {
        tutorial: step10,
        testUnlockAll: false,
        devMode: false,
        alreadyShown: true,
      }),
    ).toBe(false)

    // 第 1–9 步不觸發
    for (let step = 1; step <= 9; step += 1) {
      expect(
        shouldOpenStarterGeneralIntro(0, 1, {
          tutorial: { step: step as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9, completed: false, skipped: false, claimedSteps: [] },
        }),
      ).toBe(false)
    }
  })

  it("?dev=1、測試全開、跳過引導、已完成引導與舊檔已有武將一律不觸發", () => {
    const step10 = { step: 10 as const, completed: false, skipped: false, claimedSteps: [] }
    expect(isDevProfileSearch("?dev=1")).toBe(true)
    expect(isDevProfileSearch("?skin=classic&dev=1")).toBe(true)
    expect(isDevProfileSearch("?skin=classic")).toBe(false)
    expect(isDevProfileSearch("")).toBe(false)

    expect(shouldOpenStarterGeneralIntro(0, 1, { tutorial: step10, devMode: true })).toBe(false)
    expect(shouldOpenStarterGeneralIntro(0, 1, { tutorial: step10, testUnlockAll: true })).toBe(false)
    expect(shouldOpenStarterGeneralIntro(1, 1, { tutorial: step10 })).toBe(false)
    expect(shouldOpenStarterGeneralIntro(1, 2, { tutorial: step10 })).toBe(false)
    expect(shouldOpenStarterGeneralIntro(0, 0, { tutorial: step10 })).toBe(false)
    expect(shouldOpenStarterGeneralIntro(0, 1, { tutorial: null })).toBe(false)
    expect(
      shouldOpenStarterGeneralIntro(0, 1, {
        tutorial: { step: 10, completed: true, skipped: false, claimedSteps: [] },
      }),
    ).toBe(false)

    // 實際 skipTutorial 流程不得被擋，且結果不觸發登場儀式
    const formal = applyStartProfile(createRoster(GENERAL_CONFIG), createState(INTERNAL_CONFIG), "formal")
    expect(formal.roster.generals.length).toBe(0)
    const skipped = skipTutorial(formal.roster, 123456)
    expect(skipped.granted).toBe(true)
    expect(skipped.roster.generals.length).toBe(1)
    expect(
      shouldOpenStarterGeneralIntro(0, skipped.roster.generals.length, {
        tutorial: skipped.roster.tutorial,
      }),
    ).toBe(false)
  })

  it("已展示鍵讀寫正確且納入 newGameReset 清除清單", () => {
    const storage = makeMemoryStorage()
    expect(starterGeneralIntroSeen(storage)).toBe(false)
    markStarterGeneralIntroSeen(storage)
    expect(starterGeneralIntroSeen(storage)).toBe(true)
    expect(NEW_GAME_RESET_KEYS).toContain(STARTER_GENERAL_INTRO_KEY)
    resetNewGameProgress(storage)
    expect(starterGeneralIntroSeen(storage)).toBe(false)
  })

  it("三國版渲染銅框 A、玄甲親衛長頭像、白階猛將徽章、奮迅強擊藥丸、文言台詞與按鈕；classic 版正確回退", () => {
    const sanguoHtml = renderToStaticMarkup(
      createElement(StarterGeneralIntroModal, {
        useSanguoSkin: true,
        onAccept: () => {},
        onClose: () => {},
      }),
    )
    expect(sanguoHtml).toContain('data-ui-id="starter_general_intro"')
    expect(sanguoHtml).toContain('data-skin="sanguo"')
    expect(sanguoHtml).toContain('data-ui-id="starter_general_accept"')
    expect(sanguoHtml).toContain('data-ui-id="starter_general_close"')
    expect(sanguoHtml).toContain("授印納將 · 前往點兵")
    expect(sanguoHtml).toContain("關閉")
    expect(sanguoHtml).toContain("白階猛將 · Lv.1")
    expect(sanguoHtml).toContain("首招主動技：奮迅強擊（Lv.1 已啟）")
    expect(sanguoHtml).toContain("主公，城中百名刀兵已募齊，然軍中尚乏領陣之將。這位乃原守城校尉——玄甲親衛長，特來請纓入陣！")
    expect(sanguoHtml).toContain("末將久駐墨城，見主公興築官署、招募義勇，願率所部刀兵列陣守關，死而後已！")
    expect(sanguoHtml).toContain(portraitOf("g75_75", "brawler", true))
    expect(sanguoHtml).toContain("sgi-avatar-frame")
    expect(sanguoHtml).not.toContain("✕")

    const classicHtml = renderToStaticMarkup(
      createElement(StarterGeneralIntroModal, {
        useSanguoSkin: false,
        onAccept: () => {},
        onClose: () => {},
      }),
    )
    expect(classicHtml).toContain('data-skin="classic"')
    expect(classicHtml).toContain("sgi-classic")
    expect(classicHtml).not.toContain("sgi-avatar-frame")
    expect(classicHtml).toContain(portraitOf("g75_75", "brawler", false))
  })

  it("Modal 源碼遵守 city-check/ui-check（零 rgba/opacity/hex/console.），樣式收斂至 src/starterGeneralIntro.css", () => {
    const modalSrc = read("src/ui/city/StarterGeneralIntroModal.tsx")
    expect(modalSrc).toContain("sanguo-avatar-frame-a.webp")
    expect(modalSrc.includes("rgba(")).toBe(false)
    expect(modalSrc.includes("opacity")).toBe(false)
    expect(modalSrc.includes("console.")).toBe(false)
    expect(modalSrc.match(/#[0-9A-Fa-f]{3,8}/g)).toBeNull()

    const indexCss = read("src/index.css")
    expect(indexCss).toContain('@import "./starterGeneralIntro.css";')

    const citySrc = read("src/ui/city/CityScreen.tsx")
    expect(citySrc).toContain("StarterGeneralIntroModal")
    expect(citySrc).toContain("shouldOpenStarterGeneralIntro")
    expect(citySrc).toContain("setDrillOpen(true)")
    expect(citySrc).toContain("markStarterGeneralIntroSeen()")
    expect(citySrc).toContain('"starter_general_"')

    const e2eSrc = read("scripts/e2e-golden-path.mjs")
    expect(e2eSrc).toContain('starter_general_accept')
  })
})

describe("HeroineCombatTutorial 三頁分頁修復（1/3 → 2/3 → 3/3）", () => {
  it("戰報 log 正確推進 actionStep（0 → 1 → 2 → 3）且支援待機完成第 3 步", () => {
    expect(resolveCombatTutorialActionStep([])).toBe(0)
    expect(resolveCombatTutorialActionStep([{ side: "defender", kind: "move" }])).toBe(0)
    expect(resolveCombatTutorialActionStep([{ side: "attacker", kind: "move" }])).toBe(1)
    expect(resolveCombatTutorialActionStep([{ side: "attacker", kind: "move" }, { side: "attacker", kind: "attack" }])).toBe(2)
    expect(
      resolveCombatTutorialActionStep([
        { side: "attacker", kind: "move" },
        { side: "attacker", kind: "attack" },
        { side: "attacker", kind: "skill" },
      ]),
    ).toBe(3)
    expect(
      resolveCombatTutorialActionStep([
        { side: "attacker", kind: "move" },
        { side: "attacker", kind: "attack" },
        { side: "attacker", kind: "wait" },
      ]),
    ).toBe(3)
  })

  it("pageStep 取 Math.max(actionStep, manualStep) 並夾限於 0..2", () => {
    expect(resolveCombatTutorialPageStep(0, 0)).toBe(0)
    expect(resolveCombatTutorialPageStep(0, 1)).toBe(1)
    expect(resolveCombatTutorialPageStep(0, 2)).toBe(2)
    expect(resolveCombatTutorialPageStep(1, 0)).toBe(1)
    expect(resolveCombatTutorialPageStep(2, 0)).toBe(2)
    expect(resolveCombatTutorialPageStep(3, 0)).toBe(2)
  })

  it("1/3 與 2/3 按鈕僅翻頁不寫入已讀鍵；3/3 才關閉並寫入 COMBAT_TUTORIAL_KEY", () => {
    expect(COMBAT_TUTORIAL_KEY).toBe("mogong.battle.heroineTutorial.v1")
    const page0 = combatTutorialButtonMeta(0)
    expect(page0).toEqual({ label: "下一頁（2／3）", nextManualStep: 1, dismiss: false })
    const page1 = combatTutorialButtonMeta(1)
    expect(page1).toEqual({ label: "下一頁（3／3）", nextManualStep: 2, dismiss: false })
    const page2 = combatTutorialButtonMeta(2)
    expect(page2).toEqual({ label: "知悉，開始作戰", nextManualStep: null, dismiss: true })
  })

  it("第 3 頁文案更新為『按底部右側「待機」』且 BattleView 具備略過鈕與桌面技能欄避讓高度", () => {
    expect(COMBAT_TUTORIAL_LINES[2]).toContain("按底部右側「待機」")
    expect(COMBAT_TUTORIAL_LINES[2]).not.toContain("按右上「待機」")

    const viewSrc = read("src/ui/BattleView.tsx")
    const card = viewSrc.slice(viewSrc.indexOf("function HeroineCombatTutorial"), viewSrc.indexOf("function ManualBoard"))
    expect(card).toContain("manualStep")
    expect(card).toContain("resolveCombatTutorialPageStep(actionStep, manualStep)")
    expect(card).toContain('data-ui-id="heroine_combat_tutorial_next"')
    expect(card).toContain('data-ui-id="heroine_combat_tutorial_close"')
    expect(card).toContain("略過教學")
    expect(card).toContain("persistDismiss()")
    expect(card).toContain("setManualStep(buttonMeta.nextManualStep)")
    expect(card).toContain('bottom: "clamp(96px, 12vh, 128px)"')
    expect(card).not.toContain("按右上「待機」")
  })
})
