import { beforeEach, describe, expect, it } from "vitest"
import { activeUnitId, applyCommand, createBoard, settleSides, type BoardUnit } from "../src/combat/board.ts"
import type { General, Side, Squad, UnitType } from "../src/combat/types.ts"
import { commandCapByUnit, totalCommandCap, CMD_SCALE } from "../src/config/generals2009.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster, makeGeneral, setFormation } from "../src/general/engine.ts"
import { STAGE_FILE, stageById } from "../src/demo/stages.ts"
import { buildSquads } from "../src/demo/squads.ts"
import { attachOverrideStorage, resetOverrides, updateOverrides } from "../src/dev/devOverrides.ts"

const T0 = 1700000000000

function memoryStore(): Pick<Storage, "setItem" | "getItem" | "removeItem"> {
  const map = new Map<string, string>()
  return {
    setItem: (key, value) => void map.set(key, value),
    getItem: (key) => map.get(key) ?? null,
    removeItem: (key) => void map.delete(key),
  }
}

function squad(id: string, side: Side, type: UnitType, x: number, y: number, general: General | null, count = 100): Squad {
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
    general,
  }
}

function general(overrides: Partial<General> = {}): General {
  return {
    id: "g_test",
    name: "測試將",
    atk: 20,
    def: 12,
    int: 18,
    spi: 12,
    spd: 12,
    cmd: 8,
    sys: "strategist",
    tier: "gold",
    tierLabel: "金",
    tierColor: "#d8b24a",
    level: 1,
    spirit: 120,
    spiritMax: 120,
    skills: [
      { id: "sk_huogong", name: "火攻焚營", range: 3, power: 1, cooldown: 3, kind: "active", mp: 40, effect: "huogong" },
      { id: "sk_yibing", name: "疑兵惑敵", range: 3, power: 1, cooldown: 3, kind: "active", mp: 20, effect: "yibing" },
      { id: "sk_fenxun", name: "奮迅強擊", range: 1, power: 1, cooldown: 2, kind: "active", mp: 30, effect: "fenxun" },
      { id: "sk_mouyi", name: "墨家謀略", range: 1, power: 1, cooldown: 0, kind: "passive", mp: 0, effect: "mouyi" },
    ],
    ...overrides,
  }
}

describe("WP-20c 統帥 ×16", () => {
  it("每 4 統 = 240 步／80 騎／80 學／40 獸；Lv.1 統 8 步兵 480、合計 2240", () => {
    expect(CMD_SCALE).toBe(16)
    expect(commandCapByUnit(4)).toEqual({ blade: 240, halberd: 240, bow: 240, shield: 240, cavalry: 80, scholar: 80, beast: 40 })
    expect(commandCapByUnit(8).blade).toBe(480)
    expect(totalCommandCap(8)).toBe(2240)
  })
})

describe("WP-20c 戰場精神力與技能結算", () => {
  it("火攻焚營：扣 40 精神、3×3 範圍真傷、入冷卻與 damageLog", () => {
    const caster = general()
    const board = createBoard([
      squad("mo-0", "attacker", "scholar", 2, 3, caster),
      squad("qin-0", "defender", "blade", 5, 3, null),
      squad("qin-1", "defender", "blade", 5, 4, null),
      squad("qin-2", "defender", "blade", 8, 7, null),
    ])
    const target = board.units.find((unit) => unit.id === "qin-0") as BoardUnit
    const before = { a: target.hp, b: (board.units.find((unit) => unit.id === "qin-1") as BoardUnit).hp }
    const result = applyCommand(board, { type: "skill", unitId: "mo-0", skillId: "sk_huogong", targetId: "qin-0" })
    expect(result.ok).toBe(true)
    const after = result.state.units.find((unit) => unit.id === "mo-0") as BoardUnit
    expect(after.general?.spirit).toBe(120 - 40)
    expect(after.cd.sk_huogong).toBe(3)
    const hit0 = result.state.units.find((unit) => unit.id === "qin-0") as BoardUnit
    const hit1 = result.state.units.find((unit) => unit.id === "qin-1") as BoardUnit
    const far = result.state.units.find((unit) => unit.id === "qin-2") as BoardUnit
    expect(hit0.hp).toBeLessThan(before.a)
    expect(hit1.hp).toBeLessThan(before.b)
    expect(far.hp).toBe(1000)
    const logs = result.state.log.filter((entry) => entry.kind === "skill")
    expect(logs.length).toBe(2)
    expect(logs.every((entry) => (entry.damage ?? 0) > 0)).toBe(true)
  })

  it("精神力不足回 no-mp，唔會扣精神亦唔會入冷卻", () => {
    const board = createBoard([
      squad("mo-0", "attacker", "blade", 2, 3, general({ spirit: 20, sys: "brawler", skills: [
        { id: "sk_yibing", name: "疑兵惑敵", range: 3, power: 1, cooldown: 3, kind: "active", mp: 20, effect: "yibing" },
      { id: "sk_fenxun", name: "奮迅強擊", range: 1, power: 1, cooldown: 2, kind: "active", mp: 30, effect: "fenxun" },
      ] })),
      squad("qin-0", "defender", "blade", 3, 3, null),
    ])
    const result = applyCommand(board, { type: "skill", unitId: "mo-0", skillId: "sk_fenxun", targetId: "qin-0" })
    expect(result.ok).toBe(false)
    expect(result.reason).toBe("no-mp")
    expect(result.state.units.find((unit) => unit.id === "mo-0")?.general?.spirit).toBe(20)
  })

  it("疑兵惑敵令目標混亂，混亂者唔出手；全員混亂時自動轉邊唔卡死", () => {
    // 疑兵惑敵於主將 Lv.3 解鎖，故本案例改傳 Lv.3。
    const board = createBoard([
      squad("mo-0", "attacker", "scholar", 2, 3, general({ level: 3 })),
      squad("qin-0", "defender", "blade", 5, 3, null),
    ])
    const cast = applyCommand(board, { type: "skill", unitId: "mo-0", skillId: "sk_yibing", targetId: "qin-0" })
    expect(cast.ok).toBe(true)
    const confused = cast.state.units.find((unit) => unit.id === "qin-0") as BoardUnit
    expect(confused.confused).toBeGreaterThan(0)
    // 攻方繼續行動直至換邊；守方唯一部隊混亂 → 應自動轉回合而唔會停死。
    let state = cast.state
    for (let step = 0; step < 8 && state.turn <= cast.state.turn; step += 1) {
      const id = activeUnitId(state)
      state = id ? applyCommand(state, { type: "wait", unitId: id }).state : settleSides(state)
    }
    expect(state.turn).toBeGreaterThan(cast.state.turn)
    expect(state.side).toBe("attacker")
    expect(activeUnitId(state)).not.toBeNull()
  })

  it("神速影響出手序：同兵種同速，神速高者先動", () => {
    const board = createBoard([
      squad("mo-fast", "attacker", "blade", 2, 3, general({ id: "g_fast", name: "快", spd: 40 })),
      squad("mo-slow", "attacker", "blade", 4, 3, general({ id: "g_slow", name: "慢", spd: 10 })),
      squad("qin-0", "defender", "blade", 9, 7, null),
    ])
    expect(activeUnitId(board)).toBe("mo-fast")
  })
})

describe("WP-20c 控制台六維注入", () => {
  beforeEach(() => {
    attachOverrideStorage(memoryStore())
    resetOverrides()
  })

  it("?dev=1 注入攻／統／品階／精神，只改出征 copy", () => {
    let roster = createRoster(GENERAL_CONFIG, T0)
    const extra = makeGeneral("g_qinwuyang", GENERAL_CONFIG, T0)
    if (extra) roster = { ...roster, generals: [...roster.generals, extra] }
    roster = setFormation(roster, GENERAL_CONFIG, 0, roster.generals[0]!.id, "blade", 100).state
    updateOverrides({ general: { tier: "darkgold", atk: 99, cmd: 16, spirit: 9999 } })
    const built = buildSquads(roster, GENERAL_CONFIG, stageById("s_yecun")!, STAGE_FILE)
    const unit = built.squads.find((item) => item.id === "mo-0-blade")
    expect(unit?.general?.atk).toBe(99)
    expect(unit?.general?.tier).toBe("darkgold")
    expect(unit?.general?.tierLabel).toBe("暗金")
    expect(unit?.general?.cmd).toBe(16)
    expect(unit?.general?.spirit).toBe(unit?.general?.spiritMax)
    expect(roster.generals[0]!.id).toBe(unit?.general?.id)
  })
})
