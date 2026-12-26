import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { BottomBar } from "../src/ui/city/BottomBar.tsx"
import { ScenicPanel } from "../src/ui/city/ScenicPanel.tsx"
import { SeasonBadge } from "../src/ui/city/SeasonBadge.tsx"
import { TreasuryPanel } from "../src/ui/city/TreasuryPanel.tsx"
import { MOCK_QUEUE } from "../src/ui/city/mock.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster } from "../src/general/engine.ts"

const ROOT = resolve(__dirname, "..")
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8")

describe("Swarm audit city-ui fixes regression suite", () => {
  it("1. 全部一鍵全收／一鍵收取已移除（Sanguo 與 ?skin=classic 均無入口）", () => {
    const citySrc = read("src/ui/city/CityScreen.tsx")
    const bottomSrc = read("src/ui/city/BottomBar.tsx")
    expect(citySrc).not.toContain("production_panel")
    expect(citySrc).not.toContain("production_collect")
    expect(citySrc).not.toContain("collectEverything")
    expect(citySrc).not.toContain("general/collectAll.ts")
    expect(citySrc).not.toContain("onCollectAll")
    expect(bottomSrc).not.toContain("works_collect_all")
    expect(bottomSrc).not.toContain("onCollectAll")

    for (const sanguoHud of [true, false]) {
      const html = renderToStaticMarkup(
        createElement(BottomBar, {
          scale: 1,
          chatTab: "chat_all",
          messages: ["msg"],
          draft: "",
          queueSlots: MOCK_QUEUE,
          onChatTab: () => {},
          onDraft: () => {},
          onSend: () => {},
          onAction: () => {},
          sanguoHud,
        }),
      )
      expect(html).not.toContain("works_collect_all")
      expect(html).not.toContain("一鍵全收")
      expect(html).not.toContain("一鍵收取")
    }
  })

  it("2. WP-85 新手引導追趕迴圈有界於 TUTORIAL_LAST_STEP(10)，步驟門檻對齊 8/10", () => {
    const citySrc = read("src/ui/city/CityScreen.tsx")
    expect(citySrc).toContain("if (state.step === 8 && barrackOpen) return")
    expect(citySrc).toContain("if (state.step === 10 && drillOpen) return")
    expect(citySrc).toContain("if (candidate > TUTORIAL_LAST_STEP)")
    expect(citySrc).toContain("step: 10 as const, completed: true")
    expect(citySrc).toContain("第 10 步「")
    expect(citySrc).not.toContain("step: 8 as const, completed: true")
    expect(citySrc).not.toContain("if (state.step === 7 && barrackOpen) return")
  })

  it("3. 酒館招募與設宴使用最新 refs 並扣除 result.cost", () => {
    const citySrc = read("src/ui/city/CityScreen.tsx")
    const recruitIdx = citySrc.indexOf("onRecruit: (id: string) => {")
    const dismissIdx = citySrc.indexOf("onDismiss: (id: string) => {")
    const feastIdx = citySrc.indexOf("onFeast: (id: string) => {")
    const tavernEndIdx = citySrc.indexOf("return (\n            <CityModal label=\"tavern\"", feastIdx)
    const recruitBlock = citySrc.slice(recruitIdx, dismissIdx)
    const feastBlock = citySrc.slice(feastIdx, tavernEndIdx)
    expect(recruitBlock).toContain("rosterRef.current")
    expect(recruitBlock).toContain("internalRef.current")
    expect(recruitBlock).toContain("result.cost")
    expect(recruitBlock).toContain("applySettlement(")
    expect(feastBlock).toContain("rosterRef.current")
    expect(feastBlock).toContain("internalRef.current")
    expect(feastBlock).toContain("result.cost")
    expect(feastBlock).toContain("applySettlement(")
  })

  it("4. 徵兵收兵／取消／玉石速成皆傳入 pop 並於移隊前檢查上限", () => {
    const citySrc = read("src/ui/city/CityScreen.tsx")
    expect(citySrc).not.toContain("const ready = takeReadyRecruits()")
    const popCalls = citySrc.match(/troopCapOf\([\s\S]*?\.resources\.pop,?\s*\)/g) ?? []
    expect(popCalls.length).toBeGreaterThanOrEqual(3)
    expect(citySrc).toContain("function addClampedResource(")
    expect(citySrc).toContain("resourceCapFor(state, INTERNAL_CONFIG, key)")
    expect(citySrc).toContain("if (room <= 0)")
    expect(citySrc).toContain("兵種上限已滿：${job.unit} 暫不可速成（未扣玉）")
  })

  it("5. 急築令同步 endsAt；資源箱與市集兌換走 resourceCapFor 封頂且滿倉拒耗", () => {
    const citySrc = read("src/ui/city/CityScreen.tsx")
    expect(citySrc).toContain("endsAt: nextEndsAt")
    expect(citySrc).toContain("const cap = resourceCapFor(curInternal, INTERNAL_CONFIG, grant.resource)")
    expect(citySrc).toContain("倉容已滿，暫不可開啟")
    expect(citySrc).toContain("const toCap = resourceCapFor(curInternal, INTERNAL_CONFIG, to)")
    expect(citySrc).toContain("目標資源倉容已滿，請先消耗後再兌換")
  })

  it("6. 北門／關卡 onRetry 同步 rosterRef，關卡重試 setTimeout 存於 ref 並於卸載／關閉清理", () => {
    const citySrc = read("src/ui/city/CityScreen.tsx")
    expect(citySrc).toContain("const stageRetryTimerRef = useRef<number | null>(null)")
    expect(citySrc).toContain("rosterRef.current = freshRoster")
    expect(citySrc).toContain("stageRetryTimerRef.current = window.setTimeout(")
    expect(citySrc).toContain("window.clearTimeout(stageRetryTimerRef.current)")
  })

  it("7. BottomBar 聊天送出移除重複 onClick，且超過 8 則仍高亮最新一則", () => {
    const bottomSrc = read("src/ui/city/BottomBar.tsx")
    expect(bottomSrc).not.toMatch(/type="submit"[\s\S]{0,160}onClick=\{onSend\}/)
    expect(bottomSrc).toContain("index === visible.length - 1 && messages.length > 0")
    expect(bottomSrc).not.toContain("index === messages.length - 1 && messages.length > 0")

    const msgs = Array.from({ length: 12 }, (_, i) => `訊息_${i + 1}`)
    for (const sanguoHud of [true, false]) {
      const html = renderToStaticMarkup(
        createElement(BottomBar, {
          scale: 1,
          chatTab: "chat_all",
          messages: msgs,
          draft: "",
          queueSlots: MOCK_QUEUE,
          onChatTab: () => {},
          onDraft: () => {},
          onSend: () => {},
          onAction: () => {},
          sanguoHud,
        }),
      )
      expect(html).toContain("訊息_12")
      expect(html).not.toContain("訊息_1<")
      if (sanguoHud) {
        expect(html).toContain('class="sg-chat-line is-hl"')
      } else {
        expect(html).toContain("color:#C8A96B")
      }
    }
  })

  it("8. 內建關閉按鈕之彈窗一律傳 hideModalClose，亭院去重複關閉且鎖定禁用升級", () => {
    const citySrc = read("src/ui/city/CityScreen.tsx")
    for (const label of [
      "roster",
      "skill",
      "equip",
      "general",
      "treasury",
      "stable",
      "scenic",
      "altar",
      "tech",
      "forge",
    ]) {
      expect(citySrc).toMatch(new RegExp(`<CityModal label="${label}"[^>]*hideModalClose`))
    }
    expect(citySrc).toContain('upgradeBuilding.kind === "gate_n"')

    const pavilionHtml = renderToStaticMarkup(
      createElement(ScenicPanel, {
        kind: "pavilion",
        level: 1,
        cap: 5,
        now: 1000,
        dev: false,
        locked: true,
        lockReason: "未解鎖",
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
    expect((pavilionHtml.match(/>關閉</g) ?? []).length).toBe(1)
    expect(pavilionHtml).toContain('data-ui-id="pavilion_upgrade"')
    expect(pavilionHtml).toContain("disabled")
    expect(pavilionHtml).toContain('data-ui-id="pavilion_close"')
  })

  it("9. MochengChuliCutscene 統一單一 capture click 推進並排除跳過鈕", () => {
    const src = read("src/ui/city/MochengChuliCutscene.tsx")
    expect(src).toContain('window.addEventListener("click", onCaptureClick, true)')
    expect(src).toContain('if (target.closest(\'[data-ui-id="mocheng_prologue_skip"]\')) return')
    expect(src).not.toContain('window.addEventListener("mousedown"')
    expect(src).not.toContain("onClick={advance}")
  })

  it("10. 390×844 窄屏樣式與 SectPanel 寬度限制／指標監聽清理", () => {
    const css = read("src/sanguoHud.css")
    const sectSrc = read("src/ui/city/SectPanel.tsx")
    expect(css).toContain("@media (max-width: 480px)")
    expect(css).toContain(".sg-season-wrap")
    expect(css).toContain(".sg-tower-grid")
    expect(css).toContain(".sg-treasury-detail")
    expect(sectSrc).toContain('maxWidth: "calc(100vw - 16px)"')
    expect(sectSrc).toContain("pointercancel")
    expect(sectSrc).toContain("cleanupDragRef")

    const seasonHtml = renderToStaticMarkup(
      createElement(SeasonBadge, { season: "spring", nowMs: 1000, scale: 0.6, compact: true, altarBuilt: false }),
    )
    expect(seasonHtml).toContain("sg-season-wrap")

    const treasuryHtml = renderToStaticMarkup(
      createElement(TreasuryPanel, {
        roster: createRoster(GENERAL_CONFIG, 1000),
        onUse: () => {},
        onClose: () => {},
        onGo: () => {},
      }),
    )
    expect(treasuryHtml).toContain("sg-treasury-detail")
  })

  it("11. LordIntroBurnOverlay 透過 asset() 解析影片並避開缺失 burn_whoosh.ogg 404", () => {
    const overlaySrc = read("src/ui/city/LordIntroBurnOverlay.tsx")
    expect(overlaySrc).toContain('import { asset } from "../../lib/asset.ts"')
    expect(overlaySrc).toContain("asset(videoSrc")
    expect(overlaySrc).not.toContain("new Audio(LORD_INTRO.audioSrc)")
    expect(overlaySrc).toContain("playBurnWhooshFallback")
  })

  it("12. App.tsx 與 CityScreen.tsx 已對重型視圖做 React.lazy 拆分", () => {
    const appSrc = read("src/App.tsx")
    const citySrc = read("src/ui/city/CityScreen.tsx")
    expect(appSrc).toContain("lazy(() =>")
    expect(appSrc).toContain('import("./ui/BattleView.tsx")')
    expect(appSrc).toContain('import("./ui/dev/DevConsole.tsx")')
    expect(appSrc).toContain("consoleRequested")
    expect(appSrc).toContain("hotkeyAction")
    expect(citySrc).toContain('import("../battle/RealtimeSiegeView.tsx")')
    expect(citySrc).toContain('import("./MochengChuliCutscene.tsx")')
  })

  it("13. P2 清理：tick updater 無副作用、newGame 清狀態、教學白名單與 DevSandbox timer 清理", () => {
    const citySrc = read("src/ui/city/CityScreen.tsx")
    const sandboxSrc = read("src/ui/dev/DevSandbox.tsx")
    expect(citySrc).toContain('"gov_claim_salary"')
    expect(citySrc).toContain('"house_collect_tax"')
    expect(citySrc).toContain('"test_unlock_all_toggle"')
    expect(citySrc).toContain("setHeldEvents([])")
    expect(citySrc).toContain("setCityEventFlow(null)")
    expect(citySrc).toContain("setOffline(null)")
    expect(citySrc).toMatch(/const current = internalRef\.current\r?\n\s+const seconds = scaledTickSeconds/)
    expect(sandboxSrc).toContain("return () => window.clearInterval(timer)")
    expect(sandboxSrc).toContain("}, [playing, speed, ring])")
  })

  it("14. Tutorial round 2：序章放行、Sanguo 徵兵禁用取消、墨翟 +10 不被截斷、進度文案與互斥", () => {
    const citySrc = read("src/ui/city/CityScreen.tsx")
    const sanguoRecruitSrc = read("src/ui/city/skins/parchment/SanguoRecruitPanel.tsx")
    const barSrc = read("src/ui/city/MoDiTutorialBar.tsx")
    const expeditionSrc = read("src/ui/expedition/ExpeditionView.tsx")

    // P0 #1: prologue in anyModalOpen, short-circuit block listener, and ALLOW_PREFIX
    expect(citySrc).toContain("startOpen || prologue !== null || scenicKind !== null")
    expect(citySrc).toContain("if (!tutorialActive || inBattle || prologue !== null) return")
    expect(citySrc).toContain('"mocheng_prologue"')

    // P0 #2: SanguoRecruitPanel disables cancel during Step 8
    expect(sanguoRecruitSrc).toContain("disabled={!onCancelJob || dimCancel}")
    expect(sanguoRecruitSrc).toContain('title={dimCancel ? "引導期間不可取消徵兵" : undefined}')

    // P0 #3: Mo Di +10 bonus persisted via existing key and granted bypassing base cap
    expect(citySrc).toContain("`pending:${job.id}:${bonusMen}`")
    expect(citySrc).toContain("have + add + bonus")
    expect(citySrc).not.toContain("pushRecruitQueue(unit, (result.added ?? 0) + bonusMen")

    // P1 #4: explicit steps 7/8/9/10 and dynamic monarch name
    expect(citySrc).toContain('if (step === 7) return `進度：徵兵營 ${goal("barrack")}`')
    expect(citySrc).toContain("if (step === 8) return `進度：已徵刀兵 ${bladeInArmy}／100（於徵兵營移至滿額徵召）`")
    expect(citySrc).toContain('if (step === 9) return `進度：點兵校場 ${goal("drill")}`')
    expect(citySrc).toContain("${leaderName}麾下")

    // P1 #5: 100 / 徵兵 ×100 與引導對話直取 TUTORIAL_STEPS 定稿
    expect(citySrc).toContain('hints: ["移至滿額", "確認徵召"]')
    expect(citySrc).toContain('tutorialDef?.dialogue ?? ""')

    // P1 #7/#8/#9/#10
    expect(citySrc).toContain("outboundOpen && !offline && !defeatGuideOpen")
    expect(citySrc).toContain("outboundArmed && !offline && !defeatGuideOpen")
    expect(citySrc).toContain("offline && !tutorialActive && !startOpen && !outboundOpen && !epilogueOpen && !defeatGuideOpen")
    expect(citySrc).toContain('localStorage.removeItem("mogong.sect.v1")')
    expect(citySrc).not.toContain("completed: true, skipped: true")
    expect(citySrc).toContain('"city_left_toggle"')
    expect(citySrc).toContain('"city_left_drawer"')
    expect(citySrc).toContain('"city_left_close"')
    expect(citySrc).toContain("compact={vw <= 480}")

    // P2 #11/#12: stale copy & unitGuide persist on dismiss
    expect(barSrc).toContain("十步引導已畢，八處基業皆立")
    expect(citySrc).toContain("十步引導已畢，八處基業皆立")
    expect(citySrc).not.toContain("八件事都做完了")
    expect(citySrc).toContain('notify("先按「確認營造」，別處先別動")')
    expect(citySrc).toContain("function dismissActiveGuide()")
    expect(citySrc).toContain("onClose={dismissActiveGuide}")
    expect(citySrc).toContain("unlockedUnits: Array.from(new Set(")
    expect(citySrc).toContain("guidedBuildings: Array.from(new Set(")

    // Bundle split (#28): ExpeditionView lazy-loads BattleView
    expect(expeditionSrc).toContain('import("../BattleView.tsx")')
    expect(expeditionSrc).toContain("<Suspense")
  })

  it("15. 所有 hideModalClose 面板內建關閉鈕皆符合 [data-ui-id$=\"_close\"] 或 aria-label=\"關閉\"", () => {
    const pondHtml = renderToStaticMarkup(
      createElement(ScenicPanel, {
        kind: "pond",
        level: 1,
        cap: 5,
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
    expect(pondHtml).toContain('data-ui-id="pond_close"')
    expect(pondHtml).toContain('aria-label="關閉"')

    expect(read("src/ui/city/ScenicPanel.tsx")).toContain('data-ui-id={`${kind}_close`}')
    expect(read("src/ui/city/ScenicPanel.tsx")).toContain('data-ui-id="pavilion_close"')
    expect(read("src/ui/city/RosterPanel.tsx")).toContain('data-ui-id="roster_close"')
    expect(read("src/ui/city/GeneralPanel.tsx")).toContain('data-ui-id="general_close"')
    expect(read("src/ui/city/SkillPanel.tsx")).toContain('data-ui-id="skill_close"')
    expect(read("src/ui/city/EquipPanel.tsx")).toContain('data-ui-id="equip_close"')
    expect(read("src/ui/city/TreasuryPanel.tsx")).toContain('data-ui-id="treasury_close"')
    expect(read("src/ui/city/StablePanel.tsx")).toContain('data-ui-id="stable_close"')
    expect(read("src/ui/city/AltarPanel.tsx")).toContain('data-ui-id="altar_panel_close"')
    expect(read("src/ui/city/TechPanel.tsx")).toContain('data-ui-id="tech_close"')
    expect(read("src/ui/city/ForgePanel.tsx")).toContain('data-ui-id="forge_close"')
    expect(read("src/ui/city/skins/parchment/ParchmentUpgradeFrame.tsx")).toContain("data-ui-id={`${uiId}_close`}")
  })
})
