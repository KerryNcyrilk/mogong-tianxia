/**
 * WP-20 2009 武將層：品階、六維、統帥帶兵、酒館機率、爵位僱用上限、雙系技能表。
 */
import { describe, expect, it } from "vitest"
import {
  BASE_STATS,
  DARKGOLD_GROWTH,
  SKILLS_2009,
  TIERS,
  commandCapByUnit,
  hireCapByRank,
  skillsFor,
  stats2009,
  systemOf,
  tavernOdds,
  tierOf,
  totalCommandCap,
} from "../src/config/generals2009.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import type { GeneralRecord } from "../src/general/types.ts"

function record(id: string, archetype = "brawler", level = 1): GeneralRecord {
  return { id, name: id, archetype, level, exp: 0, equip: { weapon: null, armor: null, horse: null }, skills: [], recruitedAt: 0 }
}

describe("WP-20 generals2009", () => {
  it("品階四檔，同 id 穩定", () => {
    expect(TIERS.map((tier) => tier.label)).toEqual(["白", "紅", "金", "暗金"])
    const tier = tierOf(record("g_any"))
    expect(tierOf(record("g_any")).label).toBe(tier.label)
  })

  it("暗金成長對齊原作：猛將 攻11／防5／智5／精5／速10／統4", () => {
    expect(DARKGOLD_GROWTH.brawler).toEqual({ atk: 11, def: 5, int: 5, spi: 5, spd: 10, cmd: 4 })
    expect(DARKGOLD_GROWTH.strategist).toEqual({ atk: 5, def: 5, int: 11, spi: 5, spd: 10, cmd: 4 })
  })

  it("六維 = 底座 + 品階倍率 × 系別成長 × (Lv−1)", () => {
    const dark = TIERS[3]
    const brawler = { ...record("g_dark_probe"), id: "g_dark_probe" }
    const six = stats2009({ ...brawler, level: 1 }, GENERAL_CONFIG)
    expect(six.atk).toBe(BASE_STATS.atk)
    expect(six.cmd).toBe(BASE_STATS.cmd)
    // 升 1 級按該將品階倍率加成長
    const up = stats2009({ ...brawler, level: 2 }, GENERAL_CONFIG)
    const ratio = tierOf(brawler).ratio
    expect(up.atk - six.atk).toBe(Math.round(DARKGOLD_GROWTH.brawler.atk * ratio))
    expect(dark.ratio).toBe(1)
  })

  it("系別映射：智將／儒將歸智系，其餘歸猛系", () => {
    expect(systemOf("strategist")).toBe("strategist")
    expect(systemOf("scholar")).toBe("strategist")
    expect(systemOf("brawler")).toBe("brawler")
    expect(systemOf("commander")).toBe("brawler")
  })

  it("統帥帶兵（WP-20c 選項 C ×16）：每 4 統 = 240 步／80 騎／80 學／40 獸", () => {
    expect(commandCapByUnit(4)).toEqual({ blade: 240, halberd: 240, bow: 240, shield: 240, cavalry: 80, scholar: 80, beast: 40 })
    expect(commandCapByUnit(8).blade).toBe(480)
    expect(commandCapByUnit(8).beast).toBe(80)
    expect(totalCommandCap(4)).toBe(240 * 4 + 80 + 80)
    expect(commandCapByUnit(0).blade).toBe(0)
  })

  it("爵位僱用上限：平民 1 → 始皇帝 4", () => {
    expect(hireCapByRank(0)).toBe(1)
    expect(hireCapByRank(2)).toBe(2)
    expect(hireCapByRank(8)).toBe(4)
  })

  it("酒館機率：等級越高，金／暗金越易出，四檔合計 100", () => {
    const lv1 = tavernOdds(1)
    const lv15 = tavernOdds(15)
    expect(lv15.gold).toBeGreaterThan(lv1.gold)
    expect(lv15.darkgold).toBeGreaterThan(lv1.darkgold)
    for (const row of [lv1, lv15]) {
      const sum = row.white + row.red + row.gold + row.darkgold
      expect(Math.abs(sum - 100)).toBeLessThanOrEqual(0.2)
    }
  })

  it("雙系各 4 技：猛將 3 主動＋1 被動、智將相同，精神力成本遞增", () => {
    expect(SKILLS_2009.brawler.map((skill) => skill.name)).toEqual(["奮迅強擊", "鐵壁固守", "陷陣衝鋒", "戰魂光環"])
    expect(SKILLS_2009.strategist.map((skill) => skill.name)).toEqual(["火攻焚營", "疑兵惑敵", "連環妙計", "墨家謀略"])
    for (const system of ["brawler", "strategist"] as const) {
      const passives = SKILLS_2009[system].filter((skill) => skill.kind === "passive")
      expect(passives).toHaveLength(1)
      expect(passives[0].mp).toBe(0)
    }
    expect(skillsFor(record("g2", "strategist")).map((skill) => skill.name)).toContain("火攻焚營")
  })
})
