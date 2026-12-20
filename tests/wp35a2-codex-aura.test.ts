import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
  CODEX_BONUS_PER_STEP,
  CODEX_GEARS_TOTAL,
  CODEX_GENERALS_TOTAL,
  codexAuraOf,
  codexGearsOf,
  codexGeneralsOf,
  codexSummary,
  ownedGearIds,
} from "../src/config/codexAura.ts"
import { GEARS, tierCounts } from "../src/config/equipment30.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster } from "../src/general/engine.ts"

const root = join(__dirname, "..")
const read = (p: string) => readFileSync(join(root, p), "utf8")

function withNamed(roster: ReturnType<typeof createRoster>, count: number) {
  const extra = Array.from({ length: count }, (_, i) => ({
    id: `g75_${String(i + 2).padStart(2, "0")}`,
    name: `將${i}`,
    archetype: "strategist",
    level: 1,
    exp: 0,
    equip: { weapon: null, armor: null, horse: null },
    skills: [],
    recruitedAt: 0,
    tier75: "white" as const,
    growth: 0.5,
  }))
  return { ...roster, generals: [...roster.generals, ...extra] }
}

describe("WP-35A-2-D 墨家典籍收集光環", () => {
  it("總數與步長：78 將（原 75 ＋ 3 暗金女將）／30 兵，每步 2%", () => {
    expect(CODEX_GENERALS_TOTAL).toBe(78)
    expect(CODEX_GEARS_TOTAL).toBe(30)
    expect(CODEX_BONUS_PER_STEP).toBe(0.02)
    expect(GEARS.length).toBe(CODEX_GEARS_TOTAL)
  })

  it("每集齊 10 名武將 +2% 攻擊", () => {
    const roster = createRoster(GENERAL_CONFIG)
    const base = codexGeneralsOf(roster)
    expect(base.atk).toBe(0)
    const ten = withNamed(roster, 10)
    expect(codexGeneralsOf(ten).steps).toBeGreaterThanOrEqual(1)
    expect(codexGeneralsOf(ten).atk).toBeGreaterThan(0)
    expect(codexGeneralsOf(ten).atk % 0.02).toBeCloseTo(0, 5)
  })

  it("行囊裝備去重計數", () => {
    const roster = createRoster(GENERAL_CONFIG)
    const withLoot = {
      ...roster,
      loot: { items: [{ uid: "a", eid: "E01" }, { uid: "b", eid: "E01" }, { uid: "c", eid: "E04" }], pity: 0, counter: 0, seq: 3 },
    }
    expect(ownedGearIds(withLoot).size).toBe(2)
    expect(codexGearsOf(withLoot).owned).toBe(2)
    expect(codexGearsOf(withLoot).completeTiers.length).toBe(0)
  })

  it("集齊一整個品階才 +2% 防禦", () => {
    const roster = createRoster(GENERAL_CONFIG)
    const counts = tierCounts()
    const whiteIds = GEARS.filter((gear) => gear.tier === "white").map((gear) => gear.eid)
    const full = {
      ...roster,
      loot: { items: whiteIds.map((eid, i) => ({ uid: `u${i}`, eid })), pity: 0, counter: 0, seq: whiteIds.length },
    }
    const gears = codexGearsOf(full)
    expect(gears.completeTiers).toEqual(["white"])
    expect(gears.def).toBeCloseTo(0.02, 5)
    expect(gears.owned).toBe(counts.white)
  })

  it("空／缺存檔回零光環，不拋錯", () => {
    const aura = codexAuraOf(null)
    expect(aura.atkBonus).toBe(0)
    expect(aura.defBonus).toBe(0)
    expect(aura.generals.owned).toBe(0)
    expect(aura.gears.owned).toBe(0)
  })

  it("摘要文案含將／兵數與加成", () => {
    const roster = createRoster(GENERAL_CONFIG)
    const text = codexSummary(codexAuraOf(roster))
    expect(text).toContain("/78")
    expect(text).toContain("/30")
    expect(text).toContain("全軍攻")
  })

  it("接線：出征 aura 併入、兵種 atk 乘光環、武將面板顯示", () => {
    const exp = read("src/ui/expedition/ExpeditionView.tsx")
    expect(exp).toContain("codexAuraOf(entry.roster)")
    expect(exp).toContain("atkBonus: codex.atkBonus")
    expect(exp).toContain("defBonus: tower.defBonus + codex.defBonus")
    const squads = read("src/demo/squads.ts")
    expect(squads).toContain("aura?.atkBonus")
    const panel = read("src/ui/city/GeneralPanel.tsx")
    expect(panel).toContain('data-ui-id="codex_aura"')
    expect(panel).toContain("codexSummary(codex)")
  })
})
