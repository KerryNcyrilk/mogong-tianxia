import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { NEUTRAL_TECH_YIELD, createState, tick, techYieldOf } from "../src/internal/engine.ts"
import { aggregateTech } from "../src/config/techTree.ts"
import { commandCapByUnit, skillsFor, totalCommandCap, type Skill2009 } from "../src/config/generals2009.ts"
import { DARKGOLD_SKILLS, darkGoldSkillOf } from "../src/config/skillsDarkGold.ts"
import { applyCommand, createBoard } from "../src/combat/board.ts"
import { autoStepMs, foeStepMs } from "../src/combat/pacing.ts"
import type { General, SkillRef, Squad } from "../src/combat/types.ts"

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8")
const battleSource = read("../src/ui/BattleView.tsx")
const drillSource = read("../src/ui/city/DrillPanel.tsx")
const upgradeSource = read("../src/ui/city/UpgradeDialog.tsx")

/** Skill2009 → 棋盤 SkillRef（range／power／cooldown 補 0 值，保持型別對齊）。 */
function refOf(skill: Skill2009): SkillRef {
  return {
    id: skill.id,
    name: skill.name,
    range: skill.range ?? 0,
    power: skill.power ?? 0,
    cooldown: skill.cooldown ?? 1,
    kind: skill.kind,
    mp: skill.mp,
    effect: skill.effect,
    desc: skill.desc,
  }
}

function squad(partial: Partial<Squad> & { id: string; side: "attacker" | "defender"; x: number; y: number }): Squad {
  return {
    type: "blade",
    atk: 100,
    def: 40,
    count: 100,
    hp: 1000,
    maxHp: 1000,
    hpPer: 10,
    range: 1,
    move: 2,
    seq: 1,
    general: null,
    ...partial,
  }
}

describe("WP-34 科技真接線：資源時產", () => {
  it("科技乘數只作用對應資源", () => {
    expect(techYieldOf("food", { ...NEUTRAL_TECH_YIELD, farm: 1.3 })).toBe(1.3)
    expect(techYieldOf("wood", { ...NEUTRAL_TECH_YIELD, farm: 1.3 })).toBe(1)
    expect(techYieldOf("iron", { ...NEUTRAL_TECH_YIELD, mine: 1.3 })).toBe(1.3)
    expect(techYieldOf("stone", { ...NEUTRAL_TECH_YIELD, mine: 1.3 })).toBe(1.3)
    expect(techYieldOf("coin", { ...NEUTRAL_TECH_YIELD, tax: 1.2 })).toBe(1.2)
    expect(techYieldOf("jade", { farm: 2, forest: 2, mine: 2, tax: 2 })).toBe(1)
  })

  it("升科技後同一小時產出變多（糧／木／鐵／石／刀幣）", () => {
    const base = createState(INTERNAL_CONFIG)
    // WP-57A：倉容改為 Lv.1 = 12,000，起點需低於上限才量得到增量。
    base.resources.food = 0
    base.resources.wood = 0
    base.resources.iron = 0
    base.resources.stone = 0
    const tech = aggregateTech({ irrigate: 5, timber: 5, bellows: 5, levy: 5 })
    const plain = tick(base, INTERNAL_CONFIG, 3600)
    const boosted = tick(base, INTERNAL_CONFIG, 3600, tech)
    for (const key of ["food", "wood", "iron", "stone", "coin"] as const) {
      expect(boosted.resources[key], key).toBeGreaterThan(plain.resources[key])
    }
  })

  it("無科技時與舊行為一致（中性參數不改變結果）", () => {
    const base = createState(INTERNAL_CONFIG)
    const a = tick(base, INTERNAL_CONFIG, 600)
    const b = tick(base, INTERNAL_CONFIG, 600, NEUTRAL_TECH_YIELD)
    expect(b.resources).toEqual(a.resources)
  })
})

describe("WP-34 科技真接線：統帥與兵種", () => {
  it("兵法統御按級放大帶兵上限", () => {
    const plain = commandCapByUnit(80, 1)
    const boosted = commandCapByUnit(80, 1.15)
    expect(boosted.blade).toBeGreaterThan(plain.blade)
    expect(totalCommandCap(80, 1.15)).toBeGreaterThan(totalCommandCap(80))
    expect(aggregateTech({ command: 5 }).command).toBeCloseTo(1.15, 6)
  })

  it("校場與官府詳情標示科技加成", () => {
    expect(drillSource).toMatch(/科技 \+/)
    expect(upgradeSource).toMatch(/upgrade_tech/)
    expect(upgradeSource).toMatch(/水利屯田/)
    expect(upgradeSource).toMatch(/兵法統御/)
  })
})

describe("WP-34 ＋ Item 34 十三名暗金專屬技", () => {
  it("十三將各有一招，id 與名稱對齊名冊", () => {
    // Item 34 新增越女·阿青／婦好／鍾離春專屬技，暗金專屬技 10 → 13。
    expect(DARKGOLD_SKILLS).toHaveLength(13)
    const names = DARKGOLD_SKILLS.map((row) => row.generalName)
    expect(names).toEqual([
      "墨翟", "白起", "李牧", "王翦", "廉頗", "孫臏", "吳起", "樂毅", "龐涓", "田單",
      "越女·阿青", "婦好", "鍾離春",
    ])
    expect(darkGoldSkillOf({ id: "g75_01" })?.name).toBe("兼愛非攻")
    expect(darkGoldSkillOf({ name: "田單" })?.name).toBe("火牛破陣")
    expect(darkGoldSkillOf({ id: "g75_76" })?.name).toBe("越女劍訣")
    expect(darkGoldSkillOf({ id: "g75_77" })?.name).toBe("玄銅破陣")
    expect(darkGoldSkillOf({ id: "g75_78" })?.name).toBe("無鹽鐵壁")
    expect(darkGoldSkillOf({ id: "g_qinwuyang" })).toBeNull()
  })

  it("skillsFor 先出專屬技，其餘武將仍用系別通用技", () => {
    const mo = skillsFor({ id: "g75_01", name: "墨翟", archetype: "scholar" } as never)
    expect(mo[0]?.id).toBe("dg_jianai")
    expect(mo.length).toBeGreaterThan(1)
    const common = skillsFor({ id: "g_qinwuyang", name: "秦無陽", archetype: "warrior" } as never)
    expect(common.every((skill) => !skill.id.startsWith("dg_"))).toBe(true)
  })

  it("墨翟「兼愛非攻」真回血並寫入 BoardLog.heal（綠字來源）", () => {
    const skill: Skill2009 = DARKGOLD_SKILLS[0]!.skill
    const general: General = { id: "g75_01", name: "墨翟", atk: 90, def: 50, spirit: 300, skills: [refOf(skill)] }
    const board = createBoard([
      squad({ id: "mo-0-blade", side: "attacker", x: 1, y: 1, hp: 600, general }),
      squad({ id: "mo-1-bow", side: "attacker", x: 1, y: 2, hp: 400, type: "bow" }),
      squad({ id: "qin-blade-86", side: "defender", x: 6, y: 1 }),
    ])
    const result = applyCommand(board, { type: "skill", unitId: "mo-0-blade", skillId: "dg_jianai", targetId: "mo-0-blade" })
    expect(result.ok).toBe(true)
    const heals = result.state.log.filter((entry) => typeof entry.heal === "number" && entry.heal > 0)
    expect(heals.length).toBeGreaterThanOrEqual(2)
    expect(result.state.units.find((unit) => unit.id === "mo-0-blade")!.hp).toBe(850)
    expect(result.state.units.find((unit) => unit.id === "mo-1-bow")!.hp).toBe(650)
    expect(result.state.units.find((unit) => unit.id === "mo-0-blade")!.defBuff).toBe(2)
  })

  it("白起「殺神降臨」打出必暴重擊", () => {
    const skill = DARKGOLD_SKILLS[1]!.skill
    const general: General = { id: "g75_02", name: "白起", atk: 120, def: 40, spirit: 300, skills: [refOf(skill)] }
    const board = createBoard([
      squad({ id: "mo-0-blade", side: "attacker", x: 1, y: 1, general }),
      squad({ id: "qin-blade-21", side: "defender", x: 2, y: 1 }),
    ])
    const result = applyCommand(board, { type: "skill", unitId: "mo-0-blade", skillId: "dg_shashen", targetId: "qin-blade-21" })
    expect(result.ok).toBe(true)
    const hit = result.state.log.find((entry) => entry.skillId === "dg_shashen")
    expect(hit?.crit).toBe(true)
    expect(hit?.damage ?? 0).toBeGreaterThan(0)
  })

  it("其餘招式的效果代號全部落在棋盤可結算範圍", () => {
    const known = new Set(["fenxun", "tiebi", "xianzhen", "huogong", "yibing", "lianhuan", "jianai", "shashen"])
    for (const row of DARKGOLD_SKILLS) {
      expect(known.has(row.skill.effect ?? ""), row.generalName).toBe(true)
      expect(row.skill.mp).toBeGreaterThan(0)
      expect(row.skill.cooldown).toBeGreaterThan(0)
    }
  })
})

describe("WP-34 戰場倍速與即場靜音", () => {
  it("工具列有 battle_speed_toggle 與 battle_audio_toggle", () => {
    expect(battleSource).toMatch(/battle_speed_toggle/)
    expect(battleSource).toMatch(/battle_audio_toggle/)
    expect(battleSource).toMatch(/label=\{`\$\{speed\}×`\}/)
  })

  it("倍速同步縮短託管與敵軍回合節奏（WP-37A 放慢：1× 1100／950，2× 550／480）", () => {
    expect(battleSource).toMatch(/autoStepMs\(speed\)/)
    expect(battleSource).toMatch(/foeStepMs\(speed\)/)
    expect(autoStepMs(1)).toBe(1100)
    expect(autoStepMs(2)).toBe(550)
    expect(foeStepMs(1)).toBe(950)
    expect(foeStepMs(2)).toBe(480)
    expect(battleSource).toMatch(/\[board\.auto, board\.over, speed\]/)
    expect(battleSource).toMatch(/\[foeTurn, speed\]/)
  })

  it("靜音與 mogong.audio.v1 同步（setAudioMuted + subscribeAudio）", () => {
    expect(battleSource).toMatch(/setAudioMuted/)
    expect(battleSource).toMatch(/subscribeAudio/)
    expect(battleSource).toMatch(/getAudioSettings\(\)\.muted/)
  })

  it("零 console、零紅線檔引用", () => {
    for (const source of [battleSource, drillSource, upgradeSource]) {
      expect(source).not.toMatch(/console\./)
      expect(source).not.toMatch(/data\/(units|stages|generals|cityLayoutV3)\.json/)
    }
  })
})
