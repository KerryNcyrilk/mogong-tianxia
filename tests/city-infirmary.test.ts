import { readFileSync } from "node:fs"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { ALTAR_HOTSPOT } from "../src/config/altar.ts"
import {
  INFIRMARY,
  INFIRMARY_BED_CAPS,
  INFIRMARY_HOTSPOT,
  INFIRMARY_SPEED_REDUCTION,
  cancelHealJob,
  computeInfirmaryRescue,
  infirmaryBaseHealSeconds,
  infirmaryBedCap,
  infirmaryHealCost,
  infirmaryHealSeconds,
  infirmaryLevelOf,
  infirmaryOccupiedBeds,
  infirmarySpeedReduction,
  infirmaryUnlocked,
  infirmaryWoundedOf,
  rushHealJob,
  settleInfirmaryJobs,
  startHeal,
  startHealAll,
} from "../src/config/infirmary.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { claim, createState, deserialize, enqueue, serialize } from "../src/internal/engine.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster, setFormation } from "../src/general/engine.ts"
import { createBoard } from "../src/combat/board.ts"
import { STAGE_FILE, stageById } from "../src/demo/stages.ts"
import { buildSquads } from "../src/demo/squads.ts"
import { settleBattle } from "../src/demo/settle.ts"
import { InfirmaryPanel } from "../src/ui/city/InfirmaryPanel.tsx"
import type { InternalState } from "../src/internal/types.ts"

const T0 = 1_700_000_000_000

function pointInPoly(px: number, py: number, poly: number[][]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!
    const [xj, yj] = poly[j]!
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi
    if (intersect) inside = !inside
  }
  return inside
}

function makeRichInternal(levels: Record<string, number>, infirmaryLevel = 0): InternalState {
  const base = createState(INTERNAL_CONFIG, T0)
  return {
    ...base,
    levels: { ...base.levels, ...levels },
    resources: { pop: 500, jade: 200, coin: 200000, food: 200000, wood: 50000, stone: 50000, iron: 50000 },
    infirmaryLevel,
    infirmaryWounded: {},
    infirmaryHealJobs: [],
  }
}

function runBattleWithRawLoss(opts: {
  deployedCount: number
  infirmaryLevel: number
  pref: "balance" | "spear" | "guard"
  initialWounded?: Record<string, number>
}) {
  const stage = stageById("s_hangu") ?? STAGE_FILE.stages[3]!
  const baseRoster = createRoster(GENERAL_CONFIG, T0)
  const g0 = baseRoster.generals[0]!
  const poolRoster = {
    ...baseRoster,
    clearedStages: [stage.id],
    generals: [{ ...g0, level: 30, cmd: 1200 }, ...baseRoster.generals.slice(1)],
    troops: { ...baseRoster.troops, blade: Math.max(baseRoster.troops.blade ?? 0, opts.deployedCount + 100) },
  }
  const formed = setFormation(poolRoster, GENERAL_CONFIG, 0, g0.id, "blade", opts.deployedCount)
  const roster = formed.ok
    ? { ...formed.state, formationPref: opts.pref }
    : {
        ...poolRoster,
        formation: [{ generalId: g0.id, unit: "blade", count: opts.deployedCount }, ...poolRoster.formation.slice(1)],
        formationPref: opts.pref,
      }
  const built = buildSquads(roster, GENERAL_CONFIG, stage, STAGE_FILE)
  let board = createBoard(built.squads, stage.id, undefined, opts.pref)
  const attacker = board.units.find((u) => u.side === "attacker")!
  // 造成 100% 折損，精確測試 rawLost === deployedCount 之守恆公式。
  board = {
    ...board,
    units: board.units.map((u) => (u.id === attacker.id ? { ...u, hp: 0 } : u)),
    over: "defender",
  }
  const internal = {
    ...makeRichInternal({ gov: 6, barrack: 3 }, opts.infirmaryLevel),
    infirmaryWounded: opts.initialWounded ?? {},
  }
  const settled = settleBattle({
    board,
    roster,
    internal,
    config: GENERAL_CONFIG,
    internalConfig: INTERNAL_CONFIG,
    stage,
    file: STAGE_FILE,
    deployed: built.deployed,
    formationPref: opts.pref,
    applyFormation: true,
  })
  return { ...settled, deployed: opts.deployedCount }
}

describe("item:56 INFIRMARY_HOTSPOT 零重疊與零紅線驗證", () => {
  it("精準座標與 cityLayoutV3.json 全 17 區及 ALTAR_HOTSPOT 零像素重疊", () => {
    expect(INFIRMARY_HOTSPOT).toEqual({ x: 1820, y: 318, w: 184, h: 120 })
    const layout = JSON.parse(readFileSync("data/cityLayoutV3.json", "utf8")) as {
      zones: { id: string; polygon: number[][] }[]
    }
    expect(layout.zones).toHaveLength(17)

    const { x, y, w, h } = INFIRMARY_HOTSPOT
    const overlapAltar = !(
      x + w <= ALTAR_HOTSPOT.x ||
      x >= ALTAR_HOTSPOT.x + ALTAR_HOTSPOT.w ||
      y + h <= ALTAR_HOTSPOT.y ||
      y >= ALTAR_HOTSPOT.y + ALTAR_HOTSPOT.h
    )
    expect(overlapAltar).toBe(false)

    // 2px 網格取樣驗證全 17 區多邊形無任何交疊點
    for (const z of layout.zones) {
      for (let py = y; py < y + h; py += 2) {
        for (let px = x; px < x + w; px += 2) {
          expect(pointInPoly(px, py, z.polygon), `${z.id} overlap at (${px},${py})`).toBe(false)
        }
      }
    }
  })
})

describe("item:56 解鎖條件與營造流程（徵兵營 Lv.3 解鎖）", () => {
  it("徵兵營未滿 Lv.3 時鎖定拒絕；達 Lv.3 後可 enqueue 並獨立升至 Lv.1", () => {
    const locked = makeRichInternal({ gov: 5, barrack: 2 }, 0)
    expect(infirmaryUnlocked(undefined, 2)).toBe(false)
    expect(enqueue(locked, INTERNAL_CONFIG, INFIRMARY.id).ok).toBe(false)
    expect(enqueue(locked, INTERNAL_CONFIG, INFIRMARY.id).reason).toBe("locked")
    expect(infirmaryUnlocked({ govLevel: 1, tutorialCompleted: false, testUnlockAll: true }, 1)).toBe(true)

    const ready = makeRichInternal({ gov: 5, barrack: 3 }, 0)
    expect(infirmaryUnlocked(undefined, 3)).toBe(true)
    const built = enqueue(ready, INTERNAL_CONFIG, INFIRMARY.id)
    expect(built.ok).toBe(true)
    const slot = built.state.slots.find((s) => s.kind === INFIRMARY.id)!
    expect(slot.levelAtStart).toBe(0)
    const claimed = claim({ ...built.state, slots: built.state.slots.map((s) => (s.id === slot.id ? { ...s, status: "done" as const, remaining: 0 } : s)) }, slot.id)
    expect(claimed.ok).toBe(true)
    expect(infirmaryLevelOf(claimed.state)).toBe(1)
    expect(claimed.state.levels.infirmary).toBeUndefined()
  })
})

describe("item:56 戰後傷兵搶救與「守禦陣」嚴格兵力守恆", () => {
  it("五種組合（無/有醫館 × 平衡/守禦陣 × 滿床溢出）100% 守恆零刷兵", () => {
    // 1. 無醫館＋平衡陣：0 / 0 / 1000
    const c1 = runBattleWithRawLoss({ deployedCount: 1000, infirmaryLevel: 0, pref: "balance" })
    expect(c1.report.woundedReturned ?? 0).toBe(0)
    expect(c1.report.hospitalized ?? 0).toBe(0)
    expect(c1.report.lost).toBe(1000)
    expect(c1.report.returned + (c1.report.woundedReturned ?? 0) + (c1.report.hospitalized ?? 0) + c1.report.lost).toBe(1000)

    // 2. 無醫館＋守禦陣：400 / 0 / 600
    const c2 = runBattleWithRawLoss({ deployedCount: 1000, infirmaryLevel: 0, pref: "guard" })
    expect(c2.report.woundedReturned).toBe(400)
    expect(c2.report.hospitalized ?? 0).toBe(0)
    expect(c2.report.lost).toBe(600)
    expect(c2.report.returned + (c2.report.woundedReturned ?? 0) + (c2.report.hospitalized ?? 0) + c2.report.lost).toBe(1000)

    // 3. 醫館 Lv.3（600 床）＋平衡陣：0 / 300 / 700
    const c3 = runBattleWithRawLoss({ deployedCount: 1000, infirmaryLevel: 3, pref: "balance" })
    expect(c3.report.woundedReturned ?? 0).toBe(0)
    expect(c3.report.hospitalized).toBe(300)
    expect(c3.report.lost).toBe(700)
    expect(infirmaryWoundedOf(c3.internal).blade).toBe(300)

    // 4. 醫館 Lv.3（600 床）＋守禦陣：先返 400、餘 600 再救 30%＝180、永久陣亡 420（合計救回 580）
    const c4 = runBattleWithRawLoss({ deployedCount: 1000, infirmaryLevel: 3, pref: "guard" })
    expect(c4.report.woundedReturned).toBe(400)
    expect(c4.report.hospitalized).toBe(180)
    expect(c4.report.lost).toBe(420)
    expect(c4.report.infirmaryOverflow ?? 0).toBe(0)
    expect(infirmaryWoundedOf(c4.internal).blade).toBe(180)
    expect(c4.report.returned + (c4.report.woundedReturned ?? 0) + (c4.report.hospitalized ?? 0) + c4.report.lost).toBe(1000)

    // 5. 醫館 Lv.3（已佔 480 床、僅剩 120 空床）＋守禦陣：返 400、入床 120、溢出 60 轉永久陣亡（480）
    const c5 = runBattleWithRawLoss({
      deployedCount: 1000,
      infirmaryLevel: 3,
      pref: "guard",
      initialWounded: { shield: 480 },
    })
    expect(c5.report.woundedReturned).toBe(400)
    expect(c5.report.hospitalized).toBe(120)
    expect(c5.report.infirmaryOverflow).toBe(60)
    expect(c5.report.lost).toBe(480)
    expect(infirmaryOccupiedBeds(c5.internal)).toBe(600)
    expect(computeInfirmaryRescue(600, 3, 600)).toBe(0)
    expect(c5.report.returned + (c5.report.woundedReturned ?? 0) + (c5.report.hospitalized ?? 0) + c5.report.lost).toBe(1000)
  })
})

describe("item:56 治療數值、佇列生命週期、玉石速成與存檔相容", () => {
  it("Lv.1→Lv.15 病床與加速曲線及 35% 糧幣治療費精準對齊 Phase 1 預覽", () => {
    expect(INFIRMARY_BED_CAPS).toHaveLength(15)
    expect(INFIRMARY_SPEED_REDUCTION).toHaveLength(15)
    expect(infirmaryBedCap(1)).toBe(300)
    expect(infirmaryBedCap(3)).toBe(600)
    expect(infirmaryBedCap(15)).toBe(4500)
    expect(infirmarySpeedReduction(1)).toBe(0.2)
    expect(infirmarySpeedReduction(3)).toBe(0.35)
    expect(infirmarySpeedReduction(15)).toBe(0.65)

    // 與 Phase 1 效果圖 4 兵種（刀62 / 盾48 / 弓54 / 騎22 = 186 人）逐筆對賬
    expect(infirmaryHealCost("blade", 62)).toEqual({ coin: 152, food: 152 })
    expect(infirmaryHealCost("shield", 48)).toEqual({ coin: 185, food: 101 })
    expect(infirmaryHealCost("bow", 54)).toEqual({ coin: 151, food: 76 })
    expect(infirmaryHealCost("cavalry", 22)).toEqual({ coin: 185, food: 108 })
    expect(infirmaryHealSeconds("blade", 62, 3)).toBe(60)
    expect(infirmaryBaseHealSeconds("blade", 62)).toBe(93)
    expect(infirmaryHealSeconds("shield", 48, 3)).toBe(62)
    expect(infirmaryHealSeconds("bow", 54, 3)).toBe(53)
    expect(infirmaryHealSeconds("cavalry", 22, 3)).toBe(43)
  })

  it("一鍵全治 → FIFO 完工順延 → 取消退 50% → 玉石速成 → 存讀檔往返不丟資料", () => {
    const init: InternalState = {
      ...makeRichInternal({ gov: 5, barrack: 3 }, 3),
      infirmaryWounded: { blade: 62, shield: 48 },
    }
    const coinBefore = init.resources.coin
    const foodBefore = init.resources.food
    const ironBefore = init.resources.iron
    const stoneBefore = init.resources.stone

    // 一鍵全治只扣糧幣，零扣鐵石木玉
    const all = startHealAll(init, T0)
    expect(all.ok).toBe(true)
    expect(all.totalMen).toBe(110)
    expect(all.cost).toEqual({ coin: 337, food: 253 })
    expect(all.state.resources.coin).toBe(coinBefore - 337)
    expect(all.state.resources.food).toBe(foodBefore - 253)
    expect(all.state.resources.iron).toBe(ironBefore)
    expect(all.state.resources.stone).toBe(stoneBefore)
    expect(all.state.infirmaryHealJobs).toHaveLength(2)
    expect(all.state.infirmaryHealJobs![0]!.status).toBe("healing")
    expect(all.state.infirmaryHealJobs![1]!.status).toBe("queued")

    // 取消第 2 筆排隊任務：傷兵退回床位，退還 50% 糧幣
    const cancelled = cancelHealJob(all.state, all.state.infirmaryHealJobs![1]!.id, T0 + 10_000)
    expect(cancelled.ok).toBe(true)
    expect(infirmaryWoundedOf(cancelled.state).shield).toBe(48)
    expect(cancelled.refunded).toEqual({ coin: 92, food: 50 })

    // 牆鐘往返存讀檔
    const roundTrip = deserialize(serialize(cancelled.state), INTERNAL_CONFIG)
    expect(roundTrip).not.toBeNull()
    expect(infirmaryLevelOf(roundTrip)).toBe(3)
    expect(infirmaryWoundedOf(roundTrip).shield).toBe(48)
    expect(roundTrip!.infirmaryHealJobs).toHaveLength(1)

    // 推進時間讓第 1 筆完工歸還兵營
    const settled = settleInfirmaryJobs(roundTrip!, { blade: 10 }, T0 + 61_000)
    expect(settled.changed).toBe(true)
    expect(settled.troops.blade).toBe(72)
    expect(settled.completed).toEqual([{ unit: "blade", men: 62 }])

    // 玉石速成
    const single = startHeal(settled.internal, "shield", 48, T0 + 62_000)
    expect(single.ok).toBe(true)
    const rushed = rushHealJob(single.state, settled.troops, single.job!.id, T0 + 62_000)
    expect(rushed.ok).toBe(true)
    expect(rushed.jadeSpent).toBe(2)
    expect(rushed.internal.resources.jade).toBe(init.resources.jade - 2)
    expect(rushed.troops.shield).toBe(48)
  })
})

describe("item:56 InfirmaryPanel 雙皮膚渲染（三國 1160px ＋ classic 回退）", () => {
  it("渲染墨城醫館三國水墨介面與 classic 回退皆無錯誤且文案齊全", () => {
    const state: InternalState = {
      ...makeRichInternal({ gov: 5, barrack: 3 }, 3),
      infirmaryWounded: { blade: 62, shield: 48, bow: 54, cavalry: 22 },
    }
    const noop = () => {}
    const sanguoHtml = renderToStaticMarkup(
      createElement(InfirmaryPanel, {
        internal: state,
        sanguoSkin: true,
        onHeal: noop,
        onHealAll: noop,
        onCancelJob: noop,
        onRushJob: noop,
        onUpgrade: noop,
        onClose: noop,
      }),
    )
    expect(sanguoHtml).toContain("data-skin=\"sanguo-ink\"")
    expect(sanguoHtml).toContain("墨城醫館")
    expect(sanguoHtml).toContain("⬆ 升級醫館")
    expect(sanguoHtml).toContain("關閉")
    expect(sanguoHtml).toContain("一鍵全治（186）")
    expect(sanguoHtml).toContain("186 / 600")
    expect(sanguoHtml).toContain("673")
    expect(sanguoHtml).toContain("437")

    const classicHtml = renderToStaticMarkup(
      createElement(InfirmaryPanel, {
        internal: state,
        sanguoSkin: false,
        onHeal: noop,
        onHealAll: noop,
        onCancelJob: noop,
        onRushJob: noop,
        onUpgrade: noop,
        onClose: noop,
      }),
    )
    expect(classicHtml).toContain("data-skin=\"classic\"")
    expect(classicHtml).toContain("墨城醫館 Lv.3")
    expect(classicHtml).toContain("一鍵全治（186）")
  })
})
