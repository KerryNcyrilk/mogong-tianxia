import { describe, expect, it } from "vitest"
import panelSource from "../src/ui/expedition/RecruitPanel.tsx?raw"
import recruitSource from "../src/demo/recruit.ts?raw"
import screenSource from "../src/ui/city/CityScreen.tsx?raw"
import { RECRUIT_STEP, applyOrderedPick, heldBeforeOrder, heldOf, recruitLimits, recruitPreview, troopCapOf } from "../src/demo/recruit.ts"
import { barrackSpeedMul, troopCapFor } from "../src/config/troopCaps.ts"
import { recruitSeconds } from "../src/config/economy.ts"
import { createRoster } from "../src/general/engine.ts"
import { createState } from "../src/internal/engine.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"

/** WP-53E：新局（formal）七兵歸零；舊測試預設名冊自帶開局兵，故在此手動清零。 */
function zeroTroops<T extends { troops: Record<string, number> }>(state: T): T {
  const troops: Record<string, number> = {}
  for (const key of Object.keys(state.troops)) troops[key] = 0
  return { ...state, troops }
}

describe("WP-32C 徵兵營精修", () => {
  it("步長改 1，唔再按 100 倍數對齊", () => {
    expect(RECRUIT_STEP).toBe(1)
    expect(recruitSource).not.toContain("recruitStep")
    expect(panelSource).toContain("step={1}")
    expect(panelSource).not.toMatch(/Math\.floor\([^)]*\/ step\) \* step/)
  })

  it("七兵種各自獨立上限：WP-59D 凸曲線 Lv.1 100→Lv.10 5,500，按兵種比例", () => {
    expect(troopCapFor(GENERAL_CONFIG, "blade", 1)).toBe(100)
    expect(troopCapFor(GENERAL_CONFIG, "blade", 2)).toBe(160)
    expect(troopCapFor(GENERAL_CONFIG, "blade", 10)).toBe(5500)
    expect(troopCapFor(GENERAL_CONFIG, "blade", 3)).toBeGreaterThan(troopCapFor(GENERAL_CONFIG, "blade", 2))
    // 盾 ≈85%、戟 ≈80%、騎 ≈55%、學者 ≈45%
    expect(troopCapFor(GENERAL_CONFIG, "shield", 1)).toBe(85)
    expect(troopCapFor(GENERAL_CONFIG, "halberd", 1)).toBe(80)
    expect(troopCapFor(GENERAL_CONFIG, "cavalry", 1)).toBe(55)
    expect(troopCapFor(GENERAL_CONFIG, "scholar", 1)).toBe(45)
    // 神獸固定 20，唔隨等級成長
    expect(troopCapFor(GENERAL_CONFIG, "beast", 1)).toBe(20)
    expect(troopCapFor(GENERAL_CONFIG, "beast", 25)).toBe(20)
    // 舊入口 wrapper 導向同一公式
    expect(troopCapOf(GENERAL_CONFIG, "blade", 3)).toBe(troopCapFor(GENERAL_CONFIG, "blade", 3))
  })

  it("上限取「兵種額度 ∩ 預付後人口 ∩ 預付後資金」最小者", () => {
    const roster = zeroTroops(createRoster(GENERAL_CONFIG))
    const internal = createState(INTERNAL_CONFIG)
    const limits = recruitLimits(roster, internal, GENERAL_CONFIG, INTERNAL_CONFIG, 3, "blade")
    expect(limits.max).toBeGreaterThan(0)
    expect(limits.max).toBeLessThanOrEqual(limits.unitRoom)
    expect(limits.max).toBeLessThanOrEqual(limits.popRoom)
    expect(limits.max).toBeLessThanOrEqual(limits.resourceRoom)
  })

  it("多兵種即時預扣：其他兵種揀得越多，本兵種可徵上限即刻收窄", () => {
    const roster = zeroTroops(createRoster(GENERAL_CONFIG))
    const base = createState(INTERNAL_CONFIG)
    const internal = { ...base, resources: { ...base.resources, coin: 1000, food: 1e6, iron: 1e6 } }
    const free = recruitLimits(roster, internal, GENERAL_CONFIG, INTERNAL_CONFIG, 3, "blade")
    const held = { coin: 900, food: 0, iron: 0, wood: 0, stone: 0, jade: 0, pop: 0 }
    const narrowed = recruitLimits(roster, internal, GENERAL_CONFIG, INTERNAL_CONFIG, 3, "blade", held)
    expect(narrowed.max).toBeLessThan(free.max)
    expect(narrowed.resourceRoom).toBeLessThan(free.resourceRoom)
  })

  it("預扣加總：唔計自身兵種，逐項成本累加", () => {
    const bag = heldOf({ blade: 100, shield: 50, beast: 0 }, "blade")
    const shield = recruitPreview("shield", 50).cost
    expect(bag.coin).toBe(shield.coin)
    expect(bag.iron).toBe(shield.iron)
    expect(bag.pop).toBeCloseTo(shield.pop)
  })

  it("徵兵營每級縮 5% 建造工時，封頂 65%", () => {
    const lv1 = recruitSeconds("blade", 100, 1, 1)
    const lv2 = recruitSeconds("blade", 100, 1, 2)
    expect(lv2).toBeLessThan(lv1)
    expect(barrackSpeedMul(1)).toBe(1)
    expect(barrackSpeedMul(30)).toBe(0.35)
    expect(barrackSpeedMul(10)).toBeCloseTo(0.55, 5)
  })

  it("有序鎖定預扣：先拉動的兵種鎖住資源，後面兵種絕不擠壓或帶動前面滑桿", () => {
    const roster = zeroTroops(createRoster(GENERAL_CONFIG))
    const base = createState(INTERNAL_CONFIG)
    const internal = {
      ...base,
      resources: { ...base.resources, coin: 1200, food: 1e6, iron: 1e6, wood: 1e6, stone: 1e6, jade: 1e6 },
    }
    const maxFor = (unit: string, held: ReturnType<typeof heldOf>) =>
      recruitLimits(roster, internal, GENERAL_CONFIG, INTERNAL_CONFIG, 3, unit, held).max

    // 1. 先拉刀兵至 60（鎖序 1）
    const s1 = applyOrderedPick({}, [], "blade", 60, maxFor)
    expect(s1.picks.blade).toBe(60)
    expect(s1.pickOrder).toEqual(["blade"])
    const bladeMaxBefore = maxFor("blade", heldBeforeOrder(s1.picks, s1.pickOrder, "blade"))

    // 2. 再拉盾兵至 30（鎖序 2）：刀兵的 limits.max 與 picks.blade 必須紋絲不動
    const bladeCost = recruitPreview("blade", 60).cost
    const expectedShieldMax = recruitLimits(roster, internal, GENERAL_CONFIG, INTERNAL_CONFIG, 3, "shield", {
      coin: bladeCost.coin,
      food: bladeCost.food,
      iron: bladeCost.iron,
      wood: bladeCost.wood,
      stone: bladeCost.stone,
      jade: bladeCost.jade,
      pop: bladeCost.pop,
    }).max
    const s2 = applyOrderedPick(s1.picks, s1.pickOrder, "shield", 30, maxFor)
    expect(s2.picks.blade).toBe(60)
    expect(s2.pickOrder).toEqual(["blade", "shield"])
    expect(maxFor("blade", heldBeforeOrder(s2.picks, s2.pickOrder, "blade"))).toBe(bladeMaxBefore)
    expect(maxFor("shield", heldBeforeOrder(s2.picks, s2.pickOrder, "shield"))).toBe(expectedShieldMax)

    // 3. 最後拉弓兵：同時扣除刀兵＋盾兵成本，刀兵與盾兵皆不動
    const s3 = applyOrderedPick(s2.picks, s2.pickOrder, "bow", 999, maxFor)
    const heldForBow = heldBeforeOrder(s3.picks, s3.pickOrder, "bow")
    const shieldCost = recruitPreview("shield", s2.picks.shield!).cost
    expect(heldForBow.coin).toBe(bladeCost.coin + shieldCost.coin)
    expect(s3.picks.blade).toBe(60)
    expect(s3.picks.shield).toBe(s2.picks.shield)

    // 4. 確認／清零刀兵後釋放鎖定，盾兵與弓兵可用上限擴大
    const s4 = applyOrderedPick(s3.picks, s3.pickOrder, "blade", 0, maxFor)
    expect(s4.pickOrder.includes("blade")).toBe(false)
    expect(maxFor("shield", heldBeforeOrder(s4.picks, s4.pickOrder, "shield"))).toBeGreaterThan(expectedShieldMax)
  })

  it("面板：單行倒數＋進度條＋只鎖該兵種＋升級鈕＋七兵種上限概覽", () => {
    // WP-36B：取消獨立計時卡，改為「正在徵兵的那一行滑桿整列變倒數條」。
    expect(panelSource).not.toContain("recruit_timer_card")
    expect(panelSource).toContain("runningByUnit")
    expect(panelSource).toContain("recruit-progress-${troupe.id}")
    expect(panelSource).toContain("recruit-timer-${troupe.id}")
    expect(panelSource).toContain("recruit_upgrade_barrack")
    expect(panelSource).toContain("const rowLocked = Boolean(job)")
    expect(panelSource).toContain("disabled={rowLocked")
    expect(panelSource).toContain("troopCapsOf(")
    expect(panelSource).toContain("recruit_basket")
    expect(panelSource).toContain('type="range"')
    expect(panelSource).toContain("heldBeforeOrder(picks, pickOrder, troupe.id")
    expect(panelSource).toContain("applyOrderedPick(")
    // 舊「徵兵營總容量」字樣必須絕跡
    expect(panelSource).not.toContain("容量 {total")
    expect(panelSource).not.toContain("barrackCapFor")
  })

  it("主城「徵兵營」入口傳 jobs 與升級回呼，唔會再開舊 BarrackPanel", () => {
    const start = screenSource.indexOf("barrackOpen ? (")
    expect(start).toBeGreaterThan(0)
    // P1 戰鬥流程重排後，`stageId ? (` 分支已提前，改用 modal 收尾界定區塊。
    const block = screenSource.slice(start, screenSource.indexOf("</CityModal>", start))
    expect(block).toContain("<RecruitPanel")
    expect(block).not.toContain("<BarrackPanel")
    expect(block).toContain("jobs={recruitJobView}")
    expect(block).toContain("onUpgradeBarrack")
    // 徵兵入隊改由共用回呼（modal 外）執行，故在全檔驗簽名仍在。
    expect(screenSource).toContain("pushRecruitQueue(unit, result.added ?? 0, drill, barrack, Date.now(), popSpeedReduction(pop), result.cost, tutorialRecruitCapSeconds(roster.tutorial) ?? undefined)")
  })

  it("純函數檔零 console、零 rgba", () => {
    expect(recruitSource.includes("console.")).toBe(false)
    expect(recruitSource.includes("rgba(")).toBe(false)
    expect(panelSource.includes("rgba(")).toBe(false)
    expect(panelSource.includes("opacity")).toBe(false)
  })
})
