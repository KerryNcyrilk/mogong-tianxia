import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import {
  applyCommand,
  autoCommands,
  autoTurn,
  createBoard,
  RAGE_MAX,
  type BoardState,
} from "../src/combat/board.ts"
import { ultimateSkill } from "../src/combat/rage.ts"
import type { General, Side, SkillRef, Squad, UnitType } from "../src/combat/types.ts"
import { SKILLS_2009 } from "../src/config/generals2009.ts"
import { DARKGOLD_SKILLS } from "../src/config/skillsDarkGold.ts"
import {
  getSkillUnlockLevel,
  getUnlockedSkills,
  isSkillUnlocked,
  isUnitSkillUnlocked,
  SKILL_UNLOCK_LEVELS,
  skillLockedNotice,
  skillUnlockLabel,
} from "../src/config/skillUnlock.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { battleGeneral, createRoster, deserialize, expToNext, gainExp } from "../src/general/engine.ts"

const T0 = 1_800_000_000_000
const root = join(__dirname, "..")
const read = (file: string) => readFileSync(join(root, file), "utf8")

const REF: Record<string, SkillRef> = {
  sk_fenxun: { id: "sk_fenxun", name: "奮迅強擊", kind: "active", mp: 30, effect: "fenxun", range: 1, cooldown: 2, power: 1.6 },
  sk_tiebi: { id: "sk_tiebi", name: "鐵壁固守", kind: "active", mp: 25, effect: "tiebi", range: 0, cooldown: 2, power: 1 },
  sk_xianzhen: { id: "sk_xianzhen", name: "陷陣衝鋒", kind: "active", mp: 45, effect: "xianzhen", range: 3, cooldown: 3, power: 1.3 },
  sk_zhanhun: { id: "sk_zhanhun", name: "戰魂光環", kind: "passive", mp: 0, effect: "zhanhun", range: 1, cooldown: 0, power: 1 },
  sk_huogong: { id: "sk_huogong", name: "火攻焚營", kind: "active", mp: 40, effect: "huogong", range: 3, cooldown: 3, power: 1.4 },
  sk_yibing: { id: "sk_yibing", name: "疑兵惑敵", kind: "active", mp: 20, effect: "yibing", range: 3, cooldown: 3, power: 1 },
  sk_lianhuan: { id: "sk_lianhuan", name: "連環妙計", kind: "active", mp: 35, effect: "lianhuan", range: 3, cooldown: 2, power: 0.7 },
  sk_mouyi: { id: "sk_mouyi", name: "墨家謀略", kind: "passive", mp: 0, effect: "mouyi", range: 1, cooldown: 0, power: 1 },
  dg_shashen: { id: "dg_shashen", name: "殺神降臨", kind: "active", mp: 55, effect: "shashen", range: 1, cooldown: 3, power: 2.8 },
}

function general(level: number, skills: SkillRef[], overrides: Partial<General> = {}): General {
  return {
    id: "g_test",
    name: "測試將",
    atk: 30,
    def: 20,
    int: 18,
    spi: 12,
    spd: 12,
    cmd: 8,
    sys: "brawler",
    tier: "gold",
    tierLabel: "金",
    tierColor: "#d8b24a",
    level,
    spirit: 300,
    spiritMax: 300,
    skills,
    ...overrides,
  }
}

function strategist(level: number, skills: SkillRef[]): General {
  return general(level, skills, { id: "g_strat", name: "謀士", sys: "strategist", int: 40 })
}

function squad(id: string, side: Side, type: UnitType, x: number, y: number, unitGeneral: General | null, count = 100): Squad {
  return {
    id,
    side,
    type,
    atk: 20,
    def: 10,
    count,
    hp: count * 10,
    maxHp: count * 10,
    hpPer: 10,
    range: 2,
    move: 3,
    x,
    y,
    seq: 1,
    general: unitGeneral,
  }
}

function brawlerBoard(level: number, skills: SkillRef[]): BoardState {
  return createBoard([
    squad("mo-0", "attacker", "blade", 2, 3, general(level, skills)),
    squad("qin-0", "defender", "blade", 3, 3, null),
    squad("qin-1", "defender", "blade", 6, 3, null),
  ])
}

function unitOf(state: BoardState, id: string): BoardState["units"][number] {
  const found = state.units.find((unit) => unit.id === id)
  if (!found) throw new Error(`missing unit ${id}`)
  return found
}

describe("技能解鎖階梯：集中化設定與工具函式", () => {
  it("猛將／智將／暗金十將門檻表完整", () => {
    expect(SKILL_UNLOCK_LEVELS.sk_fenxun).toBe(1)
    expect(SKILL_UNLOCK_LEVELS.sk_tiebi).toBe(5)
    expect(SKILL_UNLOCK_LEVELS.sk_xianzhen).toBe(10)
    expect(SKILL_UNLOCK_LEVELS.sk_zhanhun).toBe(15)
    expect(SKILL_UNLOCK_LEVELS.sk_huogong).toBe(1)
    expect(SKILL_UNLOCK_LEVELS.sk_yibing).toBe(5)
    expect(SKILL_UNLOCK_LEVELS.sk_lianhuan).toBe(10)
    expect(SKILL_UNLOCK_LEVELS.sk_mouyi).toBe(15)
    const dgIds = DARKGOLD_SKILLS.map((row) => row.skill.id)
    // Item 34：暗金專屬技由 10 招擴充至 13 招（全部統一 Lv.20 解鎖）。
    expect(dgIds).toHaveLength(13)
    for (const id of dgIds) expect(getSkillUnlockLevel(id)).toBe(20)
  })

  it("getSkillUnlockLevel：列明、未列名 dg_、舊技能預設", () => {
    expect(getSkillUnlockLevel("sk_tiebi")).toBe(5)
    expect(getSkillUnlockLevel("dg_huoniu")).toBe(20)
    expect(getSkillUnlockLevel("dg_new_skill_not_listed")).toBe(20)
    expect(getSkillUnlockLevel("sk_huoji")).toBe(1)
    expect(getSkillUnlockLevel("sk_sishou")).toBe(1)
    expect(getSkillUnlockLevel("")).toBe(1)
  })

  it("isSkillUnlocked 邊界：4.9 視為 Lv.4、5.0 起才解鎖", () => {
    expect(isSkillUnlocked("sk_tiebi", 1)).toBe(false)
    expect(isSkillUnlocked("sk_tiebi", 4)).toBe(false)
    expect(isSkillUnlocked("sk_tiebi", 4.9)).toBe(false)
    expect(isSkillUnlocked("sk_tiebi", 5)).toBe(true)
    expect(isSkillUnlocked("sk_tiebi", 5.5)).toBe(true)
    expect(isSkillUnlocked("sk_fenxun", 1)).toBe(true)
    expect(isSkillUnlocked("dg_shashen", 19)).toBe(false)
    expect(isSkillUnlocked("dg_shashen", 20)).toBe(true)
  })

  it("isUnitSkillUnlocked：null／undefined 相容舊 fixture，數字照門檻", () => {
    expect(isUnitSkillUnlocked(null, "sk_xianzhen")).toBe(true)
    expect(isUnitSkillUnlocked(undefined, "dg_shashen")).toBe(true)
    expect(isUnitSkillUnlocked(1, "sk_tiebi")).toBe(false)
    expect(isUnitSkillUnlocked(10, "sk_xianzhen")).toBe(true)
  })

  it("getUnlockedSkills 依等級逐步放行猛將／智將／暗金技", () => {
    const brawler = SKILLS_2009.brawler
    expect(getUnlockedSkills(brawler, 1).map((skill) => skill.id)).toEqual(["sk_fenxun"])
    expect(getUnlockedSkills(brawler, 5).map((skill) => skill.id)).toEqual(["sk_fenxun", "sk_tiebi"])
    expect(getUnlockedSkills(brawler, 10).map((skill) => skill.id)).toEqual(["sk_fenxun", "sk_tiebi", "sk_xianzhen"])
    expect(getUnlockedSkills(brawler, 15).map((skill) => skill.id)).toEqual(["sk_fenxun", "sk_tiebi", "sk_xianzhen", "sk_zhanhun"])
    const strategistSkills = SKILLS_2009.strategist
    expect(getUnlockedSkills(strategistSkills, 1).map((skill) => skill.id)).toEqual(["sk_huogong"])
    expect(getUnlockedSkills(strategistSkills, 5)).toHaveLength(2)
    expect(getUnlockedSkills(strategistSkills, 10)).toHaveLength(3)
    expect(getUnlockedSkills(strategistSkills, 15)).toHaveLength(4)
    const darkgold = DARKGOLD_SKILLS.map((row) => row.skill)
    expect(getUnlockedSkills(darkgold, 19)).toEqual([])
    expect(getUnlockedSkills(darkgold, 20)).toHaveLength(13)
  })

  it("標籤與提示文字", () => {
    expect(skillUnlockLabel("sk_tiebi")).toBe("Lv.5 解鎖")
    expect(skillUnlockLabel("dg_jianai")).toBe("Lv.20 解鎖")
    expect(skillLockedNotice("sk_tiebi")).toBe("需主將 Lv.5 解鎖")
    expect(skillLockedNotice("sk_tiebi", "鐵壁固守")).toBe("鐵壁固守需主將 Lv.5 解鎖")
  })
})

describe("戰鬥邏輯守衛：Lv.1 主將只能放 Lv.1 基礎技", () => {
  it("猛將 Lv.1：奮迅強擊可放，扣精神、入冷卻、佔行動", () => {
    // 多帶一支友軍，令攻方未全員行動，acted 唔會被 advance 清空。
    const board = createBoard([
      squad("mo-0", "attacker", "blade", 2, 3, general(1, [REF.sk_fenxun, REF.sk_tiebi, REF.sk_xianzhen])),
      squad("mo-1", "attacker", "bow", 1, 2, null),
      squad("qin-0", "defender", "blade", 3, 3, null),
      squad("qin-1", "defender", "blade", 6, 3, null),
    ])
    const before = unitOf(board, "mo-0")
    const result = applyCommand(board, { type: "skill", unitId: "mo-0", skillId: "sk_fenxun", targetId: "qin-0" })
    expect(result.ok).toBe(true)
    const after = unitOf(result.state, "mo-0")
    expect(after.general?.spirit).toBe((before.general?.spirit ?? 0) - 30)
    expect(after.cd.sk_fenxun).toBe(2)
    expect(result.state.acted).toContain("mo-0")
    expect(unitOf(result.state, "qin-0").hp).toBeLessThan(unitOf(board, "qin-0").hp)
  })

  it("猛將 Lv.1：鐵壁／陷陣一律 skill-locked，唔扣精神、唔入冷卻、唔佔行動", () => {
    for (const skillId of ["sk_tiebi", "sk_xianzhen"]) {
      const board = brawlerBoard(1, [REF.sk_fenxun, REF.sk_tiebi, REF.sk_xianzhen])
      const selfCast = skillId === "sk_tiebi" ? "mo-0" : "qin-1"
      const result = applyCommand(board, { type: "skill", unitId: "mo-0", skillId, targetId: selfCast })
      expect(result.ok).toBe(false)
      expect(result.reason).toBe("skill-locked")
      expect(result.state).toBe(board)
      const after = unitOf(result.state, "mo-0")
      expect(after.general?.spirit).toBe(300)
      expect(after.cd[skillId]).toBeUndefined()
      expect(result.state.acted).toEqual([])
      expect(unitOf(result.state, "qin-1").hp).toBe(1000)
    }
  })

  it("滿怒 asUltimate 亦不可繞過：陷陣衝鋒 Lv.10 前放不出，怒氣保持", () => {
    const base = brawlerBoard(1, [REF.sk_fenxun, REF.sk_xianzhen])
    const raging: BoardState = { ...base, units: base.units.map((unit) => (unit.id === "mo-0" ? { ...unit, rage: RAGE_MAX } : unit)) }
    const result = applyCommand(raging, {
      type: "skill",
      unitId: "mo-0",
      skillId: "sk_xianzhen",
      targetId: "qin-1",
      asUltimate: true,
    })
    expect(result.ok).toBe(false)
    expect(result.reason).toBe("skill-locked")
    expect(unitOf(result.state, "mo-0").rage).toBe(RAGE_MAX)
    expect(unitOf(result.state, "mo-0").general?.spirit).toBe(300)
    expect(result.state.acted).toEqual([])
  })

  it("智將 Lv.1：火攻可放，疑兵（Lv.5）／連環（Lv.10）被擋", () => {
    const board = createBoard([
      squad("mo-0", "attacker", "scholar", 2, 3, strategist(1, [REF.sk_huogong, REF.sk_yibing, REF.sk_lianhuan])),
      squad("qin-0", "defender", "blade", 4, 3, null),
      squad("qin-1", "defender", "blade", 4, 4, null),
    ])
    const fire = applyCommand(board, { type: "skill", unitId: "mo-0", skillId: "sk_huogong", targetId: "qin-0" })
    expect(fire.ok).toBe(true)
    expect(unitOf(fire.state, "mo-0").general?.spirit).toBe(300 - 40)

    for (const skillId of ["sk_yibing", "sk_lianhuan"]) {
      const blocked = applyCommand(board, { type: "skill", unitId: "mo-0", skillId, targetId: "qin-0" })
      expect(blocked.ok).toBe(false)
      expect(blocked.reason).toBe("skill-locked")
      expect(blocked.state).toBe(board)
    }
  })

  it("暗金專屬技 Lv.20 前不可放，Lv.20 才放得出", () => {
    const low = brawlerBoard(19, [REF.dg_shashen])
    expect(applyCommand(low, { type: "skill", unitId: "mo-0", skillId: "dg_shashen", targetId: "qin-0" }).reason).toBe("skill-locked")
    const high = brawlerBoard(20, [REF.dg_shashen])
    const cast = applyCommand(high, { type: "skill", unitId: "mo-0", skillId: "dg_shashen", targetId: "qin-0" })
    expect(cast.ok).toBe(true)
    expect(unitOf(cast.state, "qin-0").hp).toBeLessThan(1000)
  })
})

describe("託管 AI 絕不施放未解鎖技能", () => {
  it("Lv.1 主將（帶鐵壁／陷陣）只會普攻或移動，零技能命令", () => {
    const board = brawlerBoard(1, [REF.sk_tiebi, REF.sk_xianzhen])
    const commands = autoCommands(board)
    expect(commands.some((command) => command.type === "skill")).toBe(false)
    const turn = autoTurn(board)
    expect(turn.state.log.some((entry) => entry.kind === "skill")).toBe(false)
  })

  it("升至 Lv.5 後託管會用新解鎖的鐵壁固守", () => {
    const board = brawlerBoard(5, [REF.sk_tiebi, REF.sk_xianzhen])
    const commands = autoCommands(board)
    expect(commands.some((command) => command.type === "skill" && command.skillId === "sk_tiebi")).toBe(true)
  })

  it("升至 Lv.10 後託管可用陷陣衝鋒", () => {
    const board = brawlerBoard(10, [REF.sk_xianzhen])
    expect(isUnitSkillUnlocked(10, "sk_xianzhen")).toBe(true)
    const commands = autoCommands(board)
    expect(commands.some((command) => command.type === "skill" && command.skillId === "sk_xianzhen")).toBe(true)
  })
})

describe("怒氣技只挑已解鎖招式", () => {
  it("Lv.1 猛將怒氣技＝奮迅強擊；Lv.10 自動升級為陷陣衝鋒", () => {
    const skills = [REF.sk_xianzhen, REF.sk_fenxun]
    const low = createBoard([squad("mo-0", "attacker", "blade", 2, 3, general(1, skills)), squad("qin-0", "defender", "blade", 6, 3, null)])
    expect(ultimateSkill(unitOf(low, "mo-0"))?.id).toBe("sk_fenxun")
    const high = createBoard([squad("mo-0", "attacker", "blade", 2, 3, general(10, skills)), squad("qin-0", "defender", "blade", 6, 3, null)])
    expect(ultimateSkill(unitOf(high, "mo-0"))?.id).toBe("sk_xianzhen")
  })

  it("全主動技皆鎖定時 ultimateSkill 回 null（不顯示可誤點按鈕）", () => {
    const board = createBoard([
      squad("mo-0", "attacker", "blade", 2, 3, general(1, [REF.sk_tiebi, REF.sk_xianzhen])),
      squad("qin-0", "defender", "blade", 6, 3, null),
    ])
    expect(ultimateSkill(unitOf(board, "mo-0"))).toBeNull()
  })

  it("冇 level 的舊 fixture 維持原本挑選（相容 battle-25d-phase2）", () => {
    const board = createBoard([squad("mo-0", "attacker", "blade", 2, 3, null), squad("qin-0", "defender", "blade", 6, 3, null)])
    const legacy: BoardState = {
      ...board,
      units: board.units.map((unit) => (unit.id === "mo-0" ? { ...unit, skills: [REF.sk_xianzhen, REF.sk_fenxun], general: null } : unit)),
    }
    expect(ultimateSkill(unitOf(legacy, "mo-0"))?.id).toBe("sk_xianzhen")
  })
})

describe("被動光環受解鎖門檻約束", () => {
  it("戰魂光環：Lv.1 不加攻，Lv.15 全軍攻 +8%", () => {
    const low = createBoard([
      squad("mo-0", "attacker", "blade", 1, 1, general(1, [REF.sk_zhanhun])),
      squad("mo-1", "attacker", "bow", 1, 2, null),
      squad("qin-0", "defender", "blade", 5, 1, null),
    ])
    expect(unitOf(low, "mo-0").atk).toBe(20)
    expect(unitOf(low, "mo-1").atk).toBe(20)
    const high = createBoard([
      squad("mo-0", "attacker", "blade", 1, 1, general(15, [REF.sk_zhanhun])),
      squad("mo-1", "attacker", "bow", 1, 2, null),
      squad("qin-0", "defender", "blade", 5, 1, null),
    ])
    expect(unitOf(high, "mo-0").atk).toBe(22)
    expect(unitOf(high, "mo-1").atk).toBe(22)
    expect(unitOf(high, "qin-0").atk).toBe(20)
  })

  it("戰魂光環：Lv.1 不回復精神力，Lv.15 每回合 +2", () => {
    const runToNextTurn = (start: BoardState): BoardState => {
      let state = applyCommand(start, { type: "wait", unitId: "mo-0" }).state
      for (const id of ["qin-0", "qin-1"]) state = applyCommand(state, { type: "wait", unitId: id }).state
      return state
    }

    const low = brawlerBoard(1, [REF.sk_zhanhun])
    const lowState: BoardState = { ...low, units: low.units.map((unit) => (unit.id === "mo-0" ? { ...unit, general: { ...unit.general!, spirit: 100 } } : unit)) }
    expect(unitOf(runToNextTurn(lowState), "mo-0").general?.spirit).toBe(100)

    const high = brawlerBoard(15, [REF.sk_zhanhun])
    const highState: BoardState = { ...high, units: high.units.map((unit) => (unit.id === "mo-0" ? { ...unit, general: { ...unit.general!, spirit: 100 } } : unit)) }
    expect(unitOf(runToNextTurn(highState), "mo-0").general?.spirit).toBe(102)
  })

  it("墨家謀略：Lv.1 精神上限不變、計策加成無；Lv.15 上限 +15%、計策 +10%", () => {
    const low = createBoard([
      squad("mo-0", "attacker", "scholar", 2, 3, strategist(1, [REF.sk_mouyi, REF.sk_huogong])),
      squad("qin-0", "defender", "blade", 5, 3, null),
    ])
    expect(unitOf(low, "mo-0").general?.spiritMax).toBe(300)
    expect(unitOf(low, "mo-0").skillBoost).toBeUndefined()
    const high = createBoard([
      squad("mo-0", "attacker", "scholar", 2, 3, strategist(15, [REF.sk_mouyi, REF.sk_huogong])),
      squad("qin-0", "defender", "blade", 5, 3, null),
    ])
    expect(unitOf(high, "mo-0").general?.spiritMax).toBe(Math.round(300 * 1.15))
    expect(unitOf(high, "mo-0").skillBoost).toBe(1.1)
  })
})

describe("升級即時解鎖與舊存檔相容", () => {
  const expForLevel = (targetLevel: number): number => {
    let total = 0
    for (let lv = 1; lv < targetLevel; lv += 1) total += expToNext(lv, GENERAL_CONFIG)
    return total
  }

  it("gainExp 讓 Lv.1 → Lv.5，battleGeneral 即刻可用鐵壁固守", () => {
    const roster = createRoster(GENERAL_CONFIG, T0)
    const id = roster.generals[0]!.id
    const up = gainExp(roster, id, expForLevel(5), GENERAL_CONFIG)
    const record = up.state.generals.find((item) => item.id === id)!
    expect(record.level).toBe(5)
    const bg = battleGeneral(up.state, id, GENERAL_CONFIG)!
    expect(bg.level).toBe(5)
    expect(bg.skills.find((skill) => skill.id === "sk_tiebi")?.unlockLevel).toBe(5)
    expect(bg.skills.some((skill) => skill.id === "sk_xianzhen")).toBe(true)

    const board = createBoard([
      squad("mo-0", "attacker", "blade", 2, 3, bg),
      squad("qin-0", "defender", "blade", 3, 3, null),
    ])
    const cast = applyCommand(board, { type: "skill", unitId: "mo-0", skillId: "sk_tiebi", targetId: "mo-0" })
    expect(cast.ok).toBe(true)
    expect(unitOf(cast.state, "mo-0").defBuff).toBe(2)
  })

  it("gainExp 到 Lv.10 後可施放陷陣衝鋒", () => {
    const roster = createRoster(GENERAL_CONFIG, T0)
    const id = roster.generals[0]!.id
    const up = gainExp(roster, id, expForLevel(10), GENERAL_CONFIG)
    expect(up.state.generals.find((item) => item.id === id)!.level).toBe(10)
    const bg = battleGeneral(up.state, id, GENERAL_CONFIG)!
    expect(bg.level).toBe(10)
    const board = createBoard([
      squad("mo-0", "attacker", "blade", 2, 3, bg),
      squad("qin-0", "defender", "blade", 4, 3, null),
    ])
    const cast = applyCommand(board, { type: "skill", unitId: "mo-0", skillId: "sk_xianzhen", targetId: "qin-0" })
    expect(cast.ok).toBe(true)
    expect(unitOf(cast.state, "qin-0").hp).toBeLessThan(1000)
  })

  it("舊存檔（無任何解鎖欄位）deserialize 不崩潰，依 record.level 即時判斷", () => {
    const legacy = JSON.stringify({
      version: 1,
      state: {
        generals: [
          {
            id: "g_mozi",
            name: "墨翟",
            archetype: "commander",
            level: 5,
            exp: 0,
            equip: { weapon: null, armor: null, horse: null },
            skills: ["sk_sishou", "sk_bingfa"],
            recruitedAt: T0,
          },
        ],
        formation: [],
        troops: {},
      },
    })
    const loaded = deserialize(legacy, GENERAL_CONFIG)
    expect(loaded).not.toBeNull()
    expect(loaded!.generals[0]!.level).toBe(5)
    // 舊存檔不新增必要欄位（解鎖狀態純由 record.level 即時推導）。
    expect("skillUnlocks" in loaded!).toBe(false)
    const bg = battleGeneral(loaded!, "g_mozi", GENERAL_CONFIG)!
    expect(bg.level).toBe(5)
    expect(bg.skills.find((skill) => skill.id === "sk_tiebi")?.unlockLevel).toBe(5)
    expect(isUnitSkillUnlocked(bg.level, "sk_tiebi")).toBe(true)
    expect(isUnitSkillUnlocked(bg.level, "sk_xianzhen")).toBe(false)
  })
})

describe("UI 鎖定提示與紅線", () => {
  it("戰鬥技能列：鎖頭、等級、disabled、data 屬性與拒絕文案", () => {
    const battle = read("src/ui/BattleView.tsx")
    expect(battle).toContain("🔒")
    expect(battle).toContain("data-skill-locked")
    expect(battle).toContain("data-unlock-level")
    expect(battle).toContain("disabled={locked || cooling || noMp}")
    expect(battle).toContain("此技能尚未解鎖，需提升主將等級。")
    expect(battle).toContain("skillLockedNotice(skill.id, skill.name)")
    expect(battle.includes("console.")).toBe(false)
  })

  it("主城技能面板：已解鎖進度、未解鎖標籤、data 屬性", () => {
    const skillPanel = read("src/ui/city/SkillPanel.tsx")
    expect(skillPanel).toContain("🔒 未解鎖 · 需主將 Lv.")
    expect(skillPanel).toContain("已解鎖")
    expect(skillPanel).toContain("data-skill-unlocked")
    expect(skillPanel).toContain("data-unlock-level")
    expect(skillPanel).toContain("skill_unlock_progress")
    expect(skillPanel.includes("console.")).toBe(false)
  })

  it("名冊技能列同步鎖定狀態（🔒Lv.）", () => {
    const generalPanel = read("src/ui/city/GeneralPanel.tsx")
    expect(generalPanel).toContain("🔒Lv.")
    expect(generalPanel).toContain("data-skill-locked")
    expect(generalPanel).toContain("data-unlock-level")
    expect(generalPanel.includes("console.")).toBe(false)
  })

  it("主城面板零 rgba(／opacity，且不匯入 combat", () => {
    for (const file of ["src/ui/city/SkillPanel.tsx", "src/ui/city/GeneralPanel.tsx"]) {
      const source = read(file)
      expect(source.includes("rgba(")).toBe(false)
      expect(source.includes("opacity")).toBe(false)
      expect(source.includes("/src/combat/") || source.includes("../combat/")).toBe(false)
    }
  })
})
