import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { commandCapByUnit, stats2009 } from "../src/config/generals2009.ts"
import { facilityDisplayName } from "../src/config/progression.ts"
import {
  assignTroops,
  autoFormation,
  dismiss,
  fillGeneral,
  fillUnitForGeneral,
  trainStart,
} from "../src/general/camp.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import {
  createRoster,
  deserialize,
  makeGeneral,
  serialize,
  setActive,
  setFormation,
} from "../src/general/engine.ts"
import { forceReadoutOf, lineupOrdersOf, refillLineup } from "../src/general/refill.ts"
import { ScenicPanel } from "../src/ui/city/ScenicPanel.tsx"
import { createInitialWorldMapState, dispatchWorldOrder } from "../src/worldMap/engine.ts"

const ROOT = resolve(__dirname, "..")
const T0 = 1_750_000_000_000

function rosterWithThreeGenerals() {
  const base = createRoster(GENERAL_CONFIG, T0)
  const gA = makeGeneral("g_qinwuyang", GENERAL_CONFIG, T0)
  const gB = makeGeneral("g_mengsheng", GENERAL_CONFIG, T0)
  if (!gA || !gB) throw new Error("missing test generals")
  return {
    roster: {
      ...base,
      generals: [...base.generals, gA, gB],
      troops: { ...base.troops, blade: 5000, shield: 2000, bow: 2000 },
    },
    mainId: base.generals[0]!.id,
    genA: gA.id,
    genB: gB.id,
  }
}

describe("Item 60 全遊戲總檢回歸測試：存檔持久化、跨系統武將鎖、WP-63A 校場統率對齊與未建設施路由", () => {
  it("1) [P0] serialize -> deserialize 完整保留 busyReasons（山河卷 world_march）與 tutorial.unlockedUnits（青禾兵種引導去重）", () => {
    const { roster, genA } = rosterWithThreeGenerals()
    const world = createInitialWorldMapState(T0)
    const dispatched = dispatchWorldOrder(world, roster, {
      nodeId: "node_hangu",
      generalId: genA,
      troops: { blade: 120 },
      now: T0,
    })
    expect(dispatched.ok).toBe(true)
    expect(dispatched.roster.busyReasons?.[genA]).toBe("world_march")

    const withTutorialUnits = {
      ...dispatched.roster,
      tutorial: {
        step: 10 as const,
        completed: true,
        skipped: false,
        claimedSteps: [1, 2, 3],
        guidedBuildings: ["market", "infirmary"],
        unlockedUnits: ["unit_blade", "unit_shield", "unit_bow"],
      },
    }

    const restored = deserialize(serialize(withTutorialUnits), GENERAL_CONFIG)
    expect(restored).not.toBeNull()
    expect(restored?.busyReasons?.[genA]).toBe("world_march")
    expect(restored?.tutorial?.unlockedUnits).toEqual(["unit_blade", "unit_shield", "unit_bow"])
    expect(restored?.tutorial?.guidedBuildings).toEqual(["market", "infirmary"])
  })

  it("2) [P0/P1] 亭院掛機修煉（training）與山河卷遠征（world_march）雙向互斥鎖定，杜絕同將分身與解僱蒸發", () => {
    const { roster, genA, genB } = rosterWithThreeGenerals()

    // genA 派往亭院修煉 → 點兵校場調兵／補滿／設為主將／解僱一律攔截為 in-training
    const trained = trainStart(roster, genA, 4, T0)
    expect(trained.ok).toBe(true)
    expect(assignTroops(trained.state, GENERAL_CONFIG, genA, "blade", 100, -1, undefined, 2)).toMatchObject({
      ok: false,
      reason: "in-training",
    })
    expect(fillGeneral(trained.state, genA, GENERAL_CONFIG, undefined, 2)).toMatchObject({
      ok: false,
      reason: "in-training",
    })
    expect(fillUnitForGeneral(trained.state, GENERAL_CONFIG, genA, "blade", undefined, 2)).toMatchObject({
      ok: false,
      reason: "in-training",
    })
    expect(dismiss(trained.state, genA, GENERAL_CONFIG)).toMatchObject({
      ok: false,
      reason: "in-training",
    })
    const auto = autoFormation(trained.state, GENERAL_CONFIG, undefined, 2)
    expect(auto.state.formation.some((s) => s.generalId === genA)).toBe(false)

    // genB 派往山河卷遠征 → 設為主將／編隊／單兵種補滿／亭院修煉／解僱一律攔截為 world-march
    const world = createInitialWorldMapState(T0)
    const marched = dispatchWorldOrder(world, trained.state, {
      nodeId: "node_hangu",
      generalId: genB,
      troops: { blade: 100 },
      now: T0,
    })
    expect(marched.ok).toBe(true)
    expect(setActive(marched.roster, genB)).toMatchObject({ ok: false, reason: "world-march" })
    expect(setFormation(marched.roster, GENERAL_CONFIG, 1, genB, "blade", 100)).toMatchObject({
      ok: false,
      reason: "world-march",
    })
    expect(fillUnitForGeneral(marched.roster, GENERAL_CONFIG, genB, "blade", undefined, 2)).toMatchObject({
      ok: false,
      reason: "world-march",
    })
    expect(trainStart(marched.roster, genB, 4, T0)).toMatchObject({
      ok: false,
      reason: "world-march",
    })
    expect(dismiss(marched.roster, genB, GENERAL_CONFIG)).toMatchObject({
      ok: false,
      reason: "world-march",
    })

    // 亭院面板對山河卷遠征中武將顯示「遠征山河」，而非誤標「閒置可修」
    const pavHtml = renderToStaticMarkup(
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
        roster: marched.roster,
        config: GENERAL_CONFIG,
        drillLevel: 2,
        wallet: { food: 5000, coin: 5000 },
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
    expect(pavHtml).toContain("遠征山河")
  })

  it("3) [P1] WP-63A forceReadoutOf 與 refillLineup 傳入 drillLevel 時精準對齊點兵校場統率上限曲線（不誤報缺兵、不突破校場上限）", () => {
    const { roster, mainId } = rosterWithThreeGenerals()
    const mainGen = roster.generals.find((g) => g.id === mainId)!
    const drill1Cap = commandCapByUnit(stats2009(mainGen, GENERAL_CONFIG).cmd, 1, 1).blade!
    const drill6Cap = commandCapByUnit(stats2009(mainGen, GENERAL_CONFIG).cmd, 1, 6).blade!
    expect(drill6Cap).toBeGreaterThan(drill1Cap)

    // 在校場 Lv.1 將主將補滿至 drill1Cap
    const filledLv1 = assignTroops(roster, GENERAL_CONFIG, mainId, "blade", drill1Cap, 0, undefined, 1)
    expect(filledLv1.ok).toBe(true)

    const orders = lineupOrdersOf(filledLv1.state)
    const readoutLv1 = forceReadoutOf(filledLv1.state, GENERAL_CONFIG, orders, 1)
    expect(readoutLv1.current).toBe(drill1Cap)
    expect(readoutLv1.full).toBe(drill1Cap)
    expect(readoutLv1.pct).toBe(100)
    expect(readoutLv1.missing).toBe(0)

    // 校場 Lv.1 下按「全軍補滿」不得突破 drill1Cap 超編
    const refilledLv1 = refillLineup(filledLv1.state, GENERAL_CONFIG, orders, undefined, 1)
    expect(refilledLv1.added).toBe(0)
    expect(refilledLv1.state.formation[0]!.count).toBe(drill1Cap)

    // 校場升至 Lv.6 後，應能正確識別缺口並補滿至 drill6Cap
    const refilledLv6 = refillLineup(filledLv1.state, GENERAL_CONFIG, orders, undefined, 6)
    expect(refilledLv6.added).toBe(drill6Cap - drill1Cap)
    expect(refilledLv6.after.current).toBe(drill6Cap)
    expect(refilledLv6.after.pct).toBe(100)
  })

  it("4) [P1] progression 正式名稱含醫館，且 CityScreen 補齊佇列牌神壇跳轉、跨頁未建 Lv.0 守衛與零英文錯誤碼外洩", () => {
    expect(facilityDisplayName("infirmary")).toBe("醫館")
    const citySrc = readFileSync(resolve(ROOT, "src/ui/city/CityScreen.tsx"), "utf8")
    expect(citySrc).toContain("if (row.target === ALTAR.id)")
    expect(citySrc).not.toContain("`派兵失敗：${result.reason}`")
    expect(citySrc).not.toContain("`解僱失敗：${result.reason")
    const expSrc = readFileSync(resolve(ROOT, "src/ui/expedition/ExpeditionView.tsx"), "utf8")
    expect(expSrc).toContain("idx >= 0 && idx < file.stages.length - 1")
  })
})
