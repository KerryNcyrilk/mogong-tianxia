import { describe, expect, it } from "vitest"
import { boardDamage } from "../src/combat/damage.ts"
import { applyCommand, createBoard, type BoardUnit } from "../src/combat/board.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster } from "../src/general/engine.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createState, enqueue } from "../src/internal/engine.ts"
import { priceRecruit } from "../src/dev/devOverrides.ts"
import { BEAST_CAP, DRILL_EXP_PER_HOUR, RECRUIT_PRICE, START_COIN, WIN_EXP_PER_ENEMY_BY_STAGE, buildCostForLevel } from "../src/balance/wp13.ts"
import { recruitTroops, troopCapOf } from "../src/demo/recruit.ts"
import { STAGE_FILE } from "../src/demo/stages.ts"

function unit(partial: Partial<BoardUnit> & { type: BoardUnit["type"]; atk: number; def: number; count: number }): BoardUnit {
  return {
    id: partial.id ?? `u-${partial.type}`,
    side: partial.side ?? "attacker",
    type: partial.type,
    atk: partial.atk,
    def: partial.def,
    count: partial.count,
    spd: 50,
    hp: partial.hp ?? partial.count * 10,
    maxHp: partial.maxHp ?? partial.count * 10,
    range: partial.range ?? 1,
    move: partial.move ?? 2,
    x: partial.x ?? 0,
    y: partial.y ?? 0,
    index: 0,
    generalAtk: partial.generalAtk ?? 0,
    generalDef: partial.generalDef ?? 0,
    skills: partial.skills ?? [],
    cd: {},
    hpPer: partial.hpPer ?? 10,
  }
}

describe("WP-13 平衡層", () => {
  it("起始刀幣降到 12000，平衡層與真源一致", () => {
    expect(INTERNAL_CONFIG.start.coin).toBe(START_COIN)
    expect(createState(INTERNAL_CONFIG, 1).resources.coin).toBe(12000)
  })

  it("七兵造價差異化：神獸最貴、學者最平、盾騎食生鐵", () => {
    // WP-53E：價目整體拉高並改多元資源，神獸最貴、學者價位中上（改食木石）。
    expect(RECRUIT_PRICE.beast.coin).toBe(1600)
    expect(RECRUIT_PRICE.scholar.coin).toBe(700)
    expect(RECRUIT_PRICE.shield.iron).toBe(45)
    expect(RECRUIT_PRICE.cavalry.iron).toBe(85)
    expect(priceRecruit("beast", 1)).toEqual({ coin: 1600, food: 460, pop: 1, iron: 90, wood: 0, stone: 0, jade: 10 })
    expect(priceRecruit("scholar", 1).coin).toBe(700)
    expect(priceRecruit("cavalry", 1).iron).toBe(85)
  })

  it("神獸上限 20，其餘為七兵種獨立上限", () => {
    expect(troopCapOf(GENERAL_CONFIG, "beast", 1)).toBe(BEAST_CAP)
    expect(BEAST_CAP).toBe(20)
    expect(troopCapOf(GENERAL_CONFIG, "blade", 1)).toBeGreaterThan(BEAST_CAP)
  })

  it("神獸買唔爆：priced 徵兵撞 20 上限即拒絕", () => {
    const roster = createRoster(GENERAL_CONFIG, 1)
    const internal = { ...createState(INTERNAL_CONFIG, 1), resources: { ...createState(INTERNAL_CONFIG, 1).resources, coin: 1e6, food: 1e6 } }
    const first = recruitTroops(roster, internal, GENERAL_CONFIG, INTERNAL_CONFIG, "beast", 100)
    expect(first.ok).toBe(true)
    expect(first.added).toBe(BEAST_CAP - 1)
    expect(first.roster.troops.beast).toBe(BEAST_CAP)
    const over = recruitTroops(first.roster, internal, GENERAL_CONFIG, INTERNAL_CONFIG, "beast", 100)
    expect(over.ok).toBe(false)
    expect(over.reason).toBe("pop-cap")
  })

  it("建築第 3 級起加價並加生鐵出口", () => {
    // WP-56A：其他建築 Lv.2–5 刀幣折扣，Lv.3 起仍按舊平滑倍率加價。
    expect(buildCostForLevel({ coin: 8000, wood: 900, stone: 600 }, 2)).toEqual({ coin: 5600, wood: 900, stone: 600, iron: 280 })
    const lv3 = buildCostForLevel({ coin: 8000, wood: 900, stone: 600 }, 3)
    expect(lv3.coin).toBe(9600)
    expect(lv3.wood).toBe(1350)
    expect(lv3.iron).toBe(480)
    // 官府走專屬前期曲線（WP-56A：1→2 1,500、2→3 3,000、3→4 5,500、4→5 9,000）。
    expect(buildCostForLevel({ coin: 8000, wood: 900, stone: 600 }, 2, "gov").coin).toBe(1500)
    expect(buildCostForLevel({ coin: 8000, wood: 900, stone: 600 }, 3, "gov").coin).toBe(3000)
    expect(buildCostForLevel({ coin: 8000, wood: 900, stone: 600 }, 4, "gov").coin).toBe(5500)
    expect(buildCostForLevel({ coin: 8000, wood: 900, stone: 600 }, 5, "gov").coin).toBe(9000)
    expect(buildCostForLevel({ coin: 8000, wood: 900, stone: 600 }, 6, "gov").coin).toBe(13000)

    const rich = { ...createState(INTERNAL_CONFIG, 1) }
    rich.resources = { ...rich.resources, coin: 1e6, wood: 1e6, stone: 1e6, iron: 1e6 }
    const atLevel2 = { ...rich, levels: { ...rich.levels, gov: 2 } }
    const up3 = enqueue(atLevel2, INTERNAL_CONFIG, "gov")
    expect(up3.ok).toBe(true)
    expect(up3.state.resources.coin).toBe(1e6 - 3000)
    expect(up3.state.resources.wood).toBe(1e6 - 1350)
    expect(up3.state.resources.iron).toBe(1e6 - 150)
  })

  it("棋盤普攻乘人數同武將光環：弓剋盾，刀被盾壓但不再免疫", () => {
    const bow = unit({ type: "bow", atk: 11, def: 6, count: 600, generalAtk: 12 })
    const shield = unit({ type: "shield", side: "defender", atk: 6, def: 14, count: 300 })
    const blade = unit({ type: "blade", atk: 10, def: 8, count: 600, generalAtk: 18 })
    const bowHit = boardDamage({ id: bow.type, atk: bow.atk, def: bow.def, spd: 50, range: 3, hp: 1, side: "attacker" }, { id: shield.type, atk: shield.atk, def: shield.def, spd: 50, range: 1, hp: 1, side: "defender" }, { count: bow.count, attackerAtk: 12 })
    const bladeHit = boardDamage({ id: blade.type, atk: blade.atk, def: blade.def, spd: 50, range: 1, hp: 1, side: "attacker" }, { id: shield.type, atk: shield.atk, def: shield.def, spd: 50, range: 1, hp: 1, side: "defender" }, { count: blade.count, attackerAtk: 18 })
    expect(bowHit).toBeGreaterThan(0)
    // 刀被盾克：傷害遠低於弓，但仍保留 30% 破甲，唔會出現「永遠扣 1」。
    expect(bladeHit).toBeGreaterThan(0)
    expect(bladeHit).toBeLessThan(bowHit)
  })

  it("技能傷害跟新公式（取整後 ×power），並寫 damageLog", () => {
    const board = createBoard([
      { id: "a", side: "attacker", type: "bow", atk: 11, def: 6, count: 600, hp: 6000, maxHp: 6000, hpPer: 10, range: 3, move: 2, x: 0, y: 0, seq: 1, general: { id: "g", name: "禽滑釐", atk: 12, def: 12, skills: [{ id: "sk_huoji", name: "火計", range: 3, power: 1.4, cooldown: 2 }] } },
      { id: "d", side: "defender", type: "shield", atk: 6, def: 14, count: 300, hp: 4800, maxHp: 4800, hpPer: 16, range: 1, move: 1, x: 2, y: 0, seq: 2, general: null },
    ] as never)
    const result = applyCommand(board, { type: "skill", unitId: "a", skillId: "sk_huoji", targetId: "d" })
    expect(result.ok).toBe(true)
    const entry = result.state.log.find((row) => row.kind === "skill")
    expect(entry?.damage).toBeGreaterThan(0)
    expect(result.state.units.find((row) => row.id === "a")?.cd.sk_huoji).toBe(1)
  })

  it("S1–S3 勝場經驗調到 4/敵，三關合計過 1 升 2（WP-25 開的五關另計）", () => {
    expect(WIN_EXP_PER_ENEMY_BY_STAGE.s_yecun).toBe(4)
    expect(WIN_EXP_PER_ENEMY_BY_STAGE.s_shankou).toBe(4)
    expect(WIN_EXP_PER_ENEMY_BY_STAGE.s_qinying).toBe(4)
    const s1to3 = STAGE_FILE.stages.filter((stage) => ["s_yecun", "s_shankou", "s_qinying"].includes(stage.id))
    const total = s1to3.reduce((sum, stage) => sum + stage.enemy.reduce((n, draft) => n + draft.count, 0) * 4, 0)
    expect(total).toBeGreaterThan(100)
    // WP-59D：S1–S3 總兵力 120／280／520，合計 920 兵 → 3,680 經驗。
    expect(total).toBe(3680)
  })

  it("校場經驗改成每小時 +12", () => {
    expect(DRILL_EXP_PER_HOUR).toBe(12)
  })
})
