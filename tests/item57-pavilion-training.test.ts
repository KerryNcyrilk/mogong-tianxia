import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { TRAIN_COST_PER_HOUR, TRAIN_EXP_PER_HOUR, trainCollect, trainCost, trainStart } from "../src/general/camp.ts"
import { TRAIN_MIN_MS } from "../src/general/drillHints.ts"
import { createRoster, deserialize, makeGeneral, serialize } from "../src/general/engine.ts"
import { DrillPanel } from "../src/ui/city/DrillPanel.tsx"
import { ScenicPanel } from "../src/ui/city/ScenicPanel.tsx"
import { SanguoDrillPanel } from "../src/ui/city/skins/parchment/SanguoDrillPanel.tsx"

const T0 = 1_700_000_000_000

function rosterWithIdleAndTraining() {
  const base = createRoster(GENERAL_CONFIG, T0)
  const extraA = makeGeneral("g_qinwuyang", GENERAL_CONFIG, T0)
  const extraB = makeGeneral("g_mengsheng", GENERAL_CONFIG, T0)
  if (!extraA || !extraB) throw new Error("missing extra generals")
  const withThree = { ...base, generals: [...base.generals, extraA, extraB] }
  const started = trainStart(withThree, extraB.id, 4, T0 - TRAIN_MIN_MS)
  if (!started.ok) throw new Error("trainStart failed")
  return { roster: started.state, idleId: extraA.id, trainingId: extraB.id }
}

describe("Item 57：掛機修煉由點兵校場遷入亭院（三國 1160px 青銅宣紙版＋經典回退）", () => {
  it("亭院預設三國 1160px 面板同時渲染武將掛機修煉（1/4/8h、費用、派遣、倒數、即時領取）與名士奇遇狀態", () => {
    const { roster, idleId, trainingId } = rosterWithIdleAndTraining()
    const html = renderToStaticMarkup(
      createElement(ScenicPanel, {
        kind: "pavilion",
        level: 3,
        cap: 7,
        now: T0,
        dev: false,
        locked: false,
        fishLeft: 1,
        lastFish: "",
        pavilionReadyAtMs: T0 + 3_600_000,
        pendingEvent: null,
        lastPavilion: "",
        towerBest: 0,
        lastTower: "",
        roster,
        config: GENERAL_CONFIG,
        drillLevel: 2,
        wallet: { food: 5000, coin: 5000 },
        sanguoSkin: true,
        scale: 1,
        onFish: () => {},
        onRollPavilion: () => {},
        onForcePavilion: () => {},
        onChoosePavilion: () => {},
        onFightTower: () => {},
        onUpgrade: () => {},
        onResetPond: () => {},
        onTrainStart: () => {},
        onTrainCollect: () => {},
        onClose: () => {},
      }),
    )

    expect(html).toContain('data-skin="sanguo-ink"')
    expect(html).toContain("min(1160px, 94vw)")
    expect(html).toContain('data-ui-id="pavilion_train_box"')
    expect(html).toContain(`data-ui-id="pavilion_hours_${idleId}_1"`)
    expect(html).toContain(`data-ui-id="pavilion_hours_${idleId}_4"`)
    expect(html).toContain(`data-ui-id="pavilion_hours_${idleId}_8"`)
    expect(html).toContain(`data-ui-id="pavilion_cost_${idleId}"`)
    expect(html).toContain(`data-ui-id="pavilion_train_${idleId}"`)
    expect(html).toContain(`data-ui-id="pavilion_collect_${trainingId}"`)
    expect(html).toContain("已可領取")
    expect(html).toContain("主城奇遇：已啟用")
    expect(html).toContain('data-ui-id="pavilion_event"')
    expect((html.match(/>關閉</g) ?? []).length).toBe(1)
  })

  it("亭院 ?skin=classic 回退同樣完整提供 1/4/8h 掛機修煉與即時領取，且池塘／寶塔不混入修煉區塊", () => {
    const { roster, idleId, trainingId } = rosterWithIdleAndTraining()
    const classicHtml = renderToStaticMarkup(
      createElement(ScenicPanel, {
        kind: "pavilion",
        level: 2,
        cap: 5,
        now: T0,
        dev: false,
        locked: false,
        fishLeft: 1,
        lastFish: "",
        pavilionReadyAtMs: 0,
        pendingEvent: null,
        lastPavilion: "",
        towerBest: 0,
        lastTower: "",
        roster,
        config: GENERAL_CONFIG,
        drillLevel: 1,
        wallet: { food: 20, coin: 20 },
        sanguoSkin: false,
        onFish: () => {},
        onRollPavilion: () => {},
        onForcePavilion: () => {},
        onChoosePavilion: () => {},
        onFightTower: () => {},
        onUpgrade: () => {},
        onResetPond: () => {},
        onTrainStart: () => {},
        onTrainCollect: () => {},
        onClose: () => {},
      }),
    )

    expect(classicHtml).not.toContain('data-skin="sanguo-ink"')
    expect(classicHtml).toContain('data-ui-id="pavilion_train_box"')
    expect(classicHtml).toContain(`data-ui-id="pavilion_hours_${idleId}_8"`)
    expect(classicHtml).toContain(`data-ui-id="pavilion_train_${idleId}"`)
    expect(classicHtml).toContain(`data-ui-id="pavilion_collect_${trainingId}"`)

    const pondHtml = renderToStaticMarkup(
      createElement(ScenicPanel, {
        kind: "pond",
        level: 2,
        cap: 5,
        now: T0,
        dev: false,
        locked: false,
        fishLeft: 1,
        lastFish: "",
        pavilionReadyAtMs: 0,
        pendingEvent: null,
        lastPavilion: "",
        towerBest: 0,
        lastTower: "",
        roster,
        sanguoSkin: true,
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
    expect(pondHtml).not.toContain("pavilion_train_box")
  })

  it("點兵校場（SanguoDrillPanel 與經典 DrillPanel）完全移除掛機修煉 UI，專注調兵點將與出戰陣勢策", () => {
    const { roster } = rosterWithIdleAndTraining()
    const props = {
      roster,
      config: GENERAL_CONFIG,
      drillLevel: 3,
      onClose: () => {},
      onActive: () => {},
      onAssign: () => {},
      onRecallUnit: () => {},
      onRecallAll: () => {},
      onFill: () => {},
      onFillUnit: () => {},
      onPref: () => {},
    }

    const sanguoHtml = renderToStaticMarkup(createElement(SanguoDrillPanel, props))
    const classicHtml = renderToStaticMarkup(createElement(DrillPanel, props))

    for (const html of [sanguoHtml, classicHtml]) {
      expect(html).not.toContain("掛機修煉")
      expect(html).not.toContain("派遣修煉")
      expect(html).not.toContain("即時領取")
      expect(html).not.toContain("pavilion_train_")
      expect(html).not.toContain("drill_train_")
      expect(html).not.toContain("drill_collect_")
      expect(html).toContain('data-ui-id="drill_unit_grid"')
      expect(html).toContain('data-ui-id="drill_pref_balance"')
      expect(html).toContain('data-ui-id="drill_pref_detail_balance"')
    }
  })

  it("roster.training／roster.trainPlan 狀態與存檔序列化 100% 向下相容", () => {
    const { roster, trainingId } = rosterWithIdleAndTraining()
    expect(trainCost(4)).toEqual({ food: TRAIN_COST_PER_HOUR.food * 4, coin: TRAIN_COST_PER_HOUR.coin * 4 })
    const raw = serialize(roster)
    const restored = deserialize(raw, GENERAL_CONFIG)
    expect(restored).not.toBeNull()
    expect(restored?.training?.[trainingId]).toBe(T0 - TRAIN_MIN_MS)
    expect(restored?.trainPlan?.[trainingId]).toBe(4)

    const collected = trainCollect(restored!, trainingId, GENERAL_CONFIG, 1, T0 + 3 * TRAIN_MIN_MS, 1)
    expect(collected.ok).toBe(true)
    expect(collected.hours).toBe(4)
    expect(collected.exp).toBe(TRAIN_EXP_PER_HOUR * 4)
    expect(collected.state.training?.[trainingId]).toBeUndefined()
    expect(collected.state.trainPlan?.[trainingId]).toBeUndefined()
  })
})
