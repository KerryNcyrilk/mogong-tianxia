import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { deserialize } from "../src/general/engine.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8")

/**
 * WP-66 新手引導手感：卡只負責講解＋「明白」，動手一律由玩家自己點建築。
 * 這裡守的是四條界線，任何一條被改回去都要即時紅：
 * ① 按鈕叫「明白」，不是「前往目標」；
 * ② 按完卡先退場，才由聚光燈接手；
 * ③ 面板開着時世界層不再畫建築金框；
 * ④ 面板開着時世界層熱區全鎖，且點背景不會把面板關掉。
 */
describe("WP-66 引導卡：明白→聚光燈→玩家自己點建築", () => {
  it("卡片按鈕叫「明白」，唔再出現「前往目標」", () => {
    const bar = src("src/ui/city/MoDiTutorialBar.tsx")
    expect(bar).not.toContain("前往目標")
    expect(bar).toContain('{ctaLabel ?? "明白"}')
    const city = src("src/ui/city/CityScreen.tsx")
    expect(city).toContain('ctaLabel="明白"')
  })

  it("按「明白」只記 ack、不代玩家開面板；卡退場後才出聚光燈", () => {
    const city = src("src/ui/city/CityScreen.tsx")
    expect(city).toContain("WP-66：玩家按過「明白」")
    expect(city).toContain("const tutorialAcked = Boolean(tutorial?.ackSteps?.includes(tutorialStep))")
    // 卡顯示條件必須排除已 ack 的步，否則按完卡仍在、聚光燈永遠出不來。
    expect(city).toContain("!buildInProgress && !tutorialAcked")
    // CTA 綁 ack，不再綁已刪的 goTutorialTarget。
    expect(city).toContain("onGo={ackTutorialStep}")
    expect(city).not.toContain("goTutorialTarget")
    expect(city).toContain("const ackSteps = Array.from(new Set([...(state.ackSteps ?? []), state.step]))")
    // 玩家未按按鈕就直接點開面板，視為已讀，避免面板關掉後卡重彈同一段話。
    expect(city).toContain("if (panelOpenForStep) ackTutorialStep()")
  })

  it("面板開着時世界層金框收起；聚光燈 targetId 接手後亦不與世界層金框重疊", () => {
    const city = src("src/ui/city/CityScreen.tsx")
    // WP-70：施工中亦要收起（聚光燈與世界層「★ 指引」框不可同時催點）。
    expect(city).toContain('tutorialTargets={anyModalOpen || buildInProgress || (tutorialFocus !== null && "targetId" in tutorialFocus) ? [] : tutorialTargets}')
    // 面板內確認鍵金框保留（Kerry 指定），只收世界層建築框。
    // WP-76 起第 1–6 步是「營造」，WP-81 統一改叫「確認營造」。
    expect(city).toContain("? { selector: '[data-ui-id=\"upgrade_confirm\"]', hint: \"確認營造\" }")
  })

  it("面板開着時熱區全鎖（連目標都鎖），點背景不關面板", () => {
    const city = src("src/ui/city/CityScreen.tsx")
    expect(city).toContain("const zones = anyModalOpen ? [] : tutorialTargets.map")
    expect(city).toContain("先按住面板上的掣，別處先別動")
    expect(city).toContain("WP-66：引導第 1–6 步的升級中，點背景不關面板")
    // 引導升段時 backdrop 只提示、不關窗；面板右上「關閉」與 Esc 仍可自願收。
    expect(city).toContain('notify("先按「確認營造」，別處先別動")')
  })

  it("ackSteps 會寫入存檔並在重載後留住（只收 1–8）", () => {
    const raw = JSON.stringify({
      version: 1,
      troops: { blade: 0, halberd: 0, bow: 0, shield: 0, cavalry: 0, scholar: 0, beast: 0 },
      tutorial: { step: 2, completed: false, skipped: false, claimedSteps: [1], ackSteps: [1, 99, 1] },
    })
    const row = deserialize(raw, GENERAL_CONFIG)
    expect(row?.tutorial?.ackSteps).toEqual([1])
  })
})
