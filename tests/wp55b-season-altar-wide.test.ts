import { describe, expect, it } from "vitest"
import { ALTAR, altarUnlocked } from "../src/config/altar.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { claim, createState, enqueue, seasonYieldOf, tick } from "../src/internal/engine.ts"
import { getSeasonModifiers, syncSeasonBoost } from "../src/config/seasons.ts"

function rich(gov = 6) {
  const base = createState(INTERNAL_CONFIG)
  return {
    ...base,
    levels: { ...base.levels, gov },
    resources: { ...base.resources, coin: 999_999, wood: 99_999, stone: 99_999, iron: 99_999, food: 0, pop: 100 },
  }
}

const P = { govLevel: 6, tutorialCompleted: true }

describe("WP-55B 起神壇", () => {
  it("官府 Lv.6／引導完成才解鎖，未完成引導一律鎖", () => {
    expect(altarUnlocked(P, 6)).toBe(true)
    expect(altarUnlocked({ ...P, govLevel: 5 }, 5)).toBe(false)
    // WP-59A：測試全開一律亮出神壇，不受官府等級限制。
    expect(altarUnlocked({ ...P, govLevel: 1, testUnlockAll: true }, 1)).toBe(true)
    expect(altarUnlocked({ ...P, tutorialCompleted: false }, 9)).toBe(false)
    expect(ALTAR.cost.coin).toBe(6000)
  })

  it("入隊扣資源、落成後 altarBuilt 才 true；WP-57B 起可逐級升至 Lv.5", () => {
    const base = rich(6)
    const queued = enqueue(base, INTERNAL_CONFIG, "altar", P)
    expect(queued.ok).toBe(true)
    const slot = queued.state.slots.find((item) => item.kind === "altar")!
    expect(slot.levelAtStart).toBe(0)
    expect(slot.seconds).toBe(ALTAR.seconds)
    expect(queued.state.resources.coin).toBe(base.resources.coin - 6000)
    expect(queued.state.altarBuilt).toBe(false)

    const done = {
      ...queued.state,
      slots: queued.state.slots.map((item) => (item.id === slot.id ? { ...item, status: "done" as const, remaining: 0 } : item)),
    }
    const claimed = claim(done, slot.id)
    expect(claimed.ok).toBe(true)
    expect(claimed.state.altarBuilt).toBe(true)
    // WP-57B：建成 Lv.1 後仍可升級（Lv.2 造價 9,000 刀幣），升到 Lv.5 才封頂。
    expect(claimed.state.altarLevel).toBe(1)

    const upgrade = enqueue(claimed.state, INTERNAL_CONFIG, "altar", P)
    expect(upgrade.ok).toBe(true)
    expect(upgrade.state.resources.coin).toBe(claimed.state.resources.coin - 9000)

    const maxed = { ...claimed.state, altarLevel: 5 }
    const again = enqueue(maxed, INTERNAL_CONFIG, "altar", P)
    expect(again.ok).toBe(false)
    expect(again.reason).toBe("max-level")
  })

  it("未解鎖時零扣資源、零入隊", () => {
    const base = rich(5)
    const out = enqueue(base, INTERNAL_CONFIG, "altar", { ...P, govLevel: 5 })
    expect(out.ok).toBe(false)
    expect(out.reason).toBe("locked")
    expect(out.state.resources.coin).toBe(base.resources.coin)
  })

  it("季節加成：未建神壇全中性，建成後才回復春季糧 +30%", () => {
    const off = { ...rich(5), altarBuilt: false }
    const on = { ...rich(5), altarBuilt: true }
    const offNext = tick(off, INTERNAL_CONFIG, 3600, undefined, undefined, "spring")
    const onNext = tick(on, INTERNAL_CONFIG, 3600, undefined, undefined, "spring")
    const neutral = tick({ ...on, altarBuilt: true }, INTERNAL_CONFIG, 3600, undefined, undefined, "winter")
    expect(onNext.resources.food / neutral.resources.food).toBeCloseTo(1.3, 3)
    expect(offNext.resources.food / neutral.resources.food).toBeCloseTo(1, 6)
    expect(seasonYieldOf("food", "spring", false)).toBe(1)
    expect(seasonYieldOf("food", "spring", true)).toBeCloseTo(1.3, 6)
  })

  it("getSeasonModifiers 跟隨神壇開關", () => {
    syncSeasonBoost(false)
    expect(getSeasonModifiers("spring").foodProdMult).toBe(1)
    syncSeasonBoost(true)
    expect(getSeasonModifiers("spring").foodProdMult).toBeCloseTo(1.3, 6)
    syncSeasonBoost(false)
  })
})
