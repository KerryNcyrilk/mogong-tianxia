import { describe, expect, it } from "vitest"
import panelSource from "../src/ui/expedition/RecruitPanel.tsx?raw"
import recruitSource from "../src/demo/recruit.ts?raw"
import screenSource from "../src/ui/city/CityScreen.tsx?raw"
import { RECRUIT_STEP, heldOf, recruitLimits, recruitPreview, troopCapOf } from "../src/demo/recruit.ts"
import { barrackSpeedMul, troopCapFor } from "../src/config/troopCaps.ts"
import { recruitSeconds } from "../src/config/economy.ts"
import { createRoster } from "../src/general/engine.ts"
import { createState } from "../src/internal/engine.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"

describe("WP-32C 徵兵營精修", () => {
  it("步長改 1，唔再按 100 倍數對齊", () => {
    expect(RECRUIT_STEP).toBe(1)
    expect(recruitSource).not.toContain("recruitStep")
    expect(panelSource).toContain("step={1}")
    expect(panelSource).not.toMatch(/Math\.floor\([^)]*\/ step\) \* step/)
  })

  it("七兵種各自獨立上限：基礎基礎值 400＋Lv×200、精銳 150＋Lv×80、神獸 20", () => {
    // 刀兵開局 1,200 → Lv.1 上限 1,400（留 200 空間），之後每級 +200
    expect(troopCapFor(GENERAL_CONFIG, "blade", 1)).toBe(1400)
    expect(troopCapFor(GENERAL_CONFIG, "blade", 2)).toBe(1600)
    expect(troopCapFor(GENERAL_CONFIG, "blade", 25) - troopCapFor(GENERAL_CONFIG, "blade", 1)).toBe(24 * 200)
    // 學者開局 40（低於規格 150）→ 食規格值，Lv.1 = 150 + 80 = 230
    expect(troopCapFor(GENERAL_CONFIG, "scholar", 1)).toBe(230)
    expect(troopCapFor(GENERAL_CONFIG, "cavalry", 25) - troopCapFor(GENERAL_CONFIG, "cavalry", 1)).toBe(24 * 80)
    // 神獸固定 20，唔隨等級成長
    expect(troopCapFor(GENERAL_CONFIG, "beast", 1)).toBe(20)
    expect(troopCapFor(GENERAL_CONFIG, "beast", 25)).toBe(20)
    // 舊入口 wrapper 導向同一公式
    expect(troopCapOf(GENERAL_CONFIG, "blade", 3)).toBe(troopCapFor(GENERAL_CONFIG, "blade", 3))
  })

  it("上限取「兵種額度 ∩ 預付後人口 ∩ 預付後資金」最小者", () => {
    const roster = createRoster(GENERAL_CONFIG)
    const internal = createState(INTERNAL_CONFIG)
    const limits = recruitLimits(roster, internal, GENERAL_CONFIG, INTERNAL_CONFIG, 3, "blade")
    expect(limits.max).toBeGreaterThan(0)
    expect(limits.max).toBeLessThanOrEqual(limits.unitRoom)
    expect(limits.max).toBeLessThanOrEqual(limits.popRoom)
    expect(limits.max).toBeLessThanOrEqual(limits.resourceRoom)
  })

  it("多兵種即時預扣：其他兵種揀得越多，本兵種可徵上限即刻收窄", () => {
    const roster = createRoster(GENERAL_CONFIG)
    const base = createState(INTERNAL_CONFIG)
    const internal = { ...base, resources: { ...base.resources, coin: 1000, food: 1e6, iron: 1e6 } }
    const free = recruitLimits(roster, internal, GENERAL_CONFIG, INTERNAL_CONFIG, 3, "blade")
    const held = { coin: 900, food: 0, iron: 0, pop: 0 }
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

  it("徵兵營每級縮 3% 工期，封頂 50%", () => {
    const lv1 = recruitSeconds("blade", 1000, 1, 1)
    const lv2 = recruitSeconds("blade", 1000, 1, 2)
    expect(lv2).toBeLessThan(lv1)
    expect(barrackSpeedMul(1)).toBe(1)
    expect(barrackSpeedMul(30)).toBe(0.5)
    expect(barrackSpeedMul(10)).toBeCloseTo(0.73, 5)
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
    expect(panelSource).toContain("heldOf(picks, troupe.id)")
    // 舊「徵兵營總容量」字樣必須絕跡
    expect(panelSource).not.toContain("容量 {total")
    expect(panelSource).not.toContain("barrackCapFor")
  })

  it("主城「徵兵營」入口傳 jobs 與升級回呼，唔會再開舊 BarrackPanel", () => {
    const start = screenSource.indexOf("barrackOpen ? (")
    expect(start).toBeGreaterThan(0)
    const block = screenSource.slice(start, screenSource.indexOf("stageId ? (", start))
    expect(block).toContain("<RecruitPanel")
    expect(block).not.toContain("<BarrackPanel")
    expect(block).toContain("jobs={recruitJobView}")
    expect(block).toContain("onUpgradeBarrack")
    expect(block).toContain("pushRecruitQueue(unit, result.added ?? 0, drill, barrack, Date.now(), popSpeedReduction(pop), result.cost, tutorialRecruitCapSeconds(roster.tutorial) ?? undefined)")
  })

  it("純函數檔零 console、零 rgba", () => {
    expect(recruitSource.includes("console.")).toBe(false)
    expect(recruitSource.includes("rgba(")).toBe(false)
    expect(panelSource.includes("rgba(")).toBe(false)
    expect(panelSource.includes("opacity")).toBe(false)
  })
})
