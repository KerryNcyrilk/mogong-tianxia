import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { applyCommand, createBoard, previewStrike } from "../src/combat/board.ts"
import type { Side, Squad, UnitType } from "../src/combat/types.ts"
import { formatDamage } from "../src/sandbox/format.ts"

const STATS: Record<UnitType, { atk: number; def: number; range: number; hp: number }> = {
  blade: { atk: 420, def: 260, range: 1, hp: 1000 },
  halberd: { atk: 380, def: 320, range: 2, hp: 1100 },
  bow: { atk: 460, def: 180, range: 5, hp: 800 },
  shield: { atk: 240, def: 480, range: 1, hp: 1400 },
  cavalry: { atk: 520, def: 300, range: 1, hp: 1200 },
  scholar: { atk: 500, def: 200, range: 3, hp: 700 },
  beast: { atk: 600, def: 300, range: 1, hp: 1600 },
}

function squad(id: string, side: Side, type: UnitType, x: number): Squad {
  const stats = STATS[type]
  return {
    id,
    side,
    type,
    atk: stats.atk,
    def: stats.def,
    count: 1,
    hp: stats.hp,
    maxHp: stats.hp,
    hpPer: stats.hp,
    range: stats.range,
    move: 2,
    x,
    y: 0,
    seq: side === "attacker" ? 0 : 1,
    general: null,
  }
}

function highDefenceMirror(state: ReturnType<typeof createBoard>): ReturnType<typeof createBoard> {
  return {
    ...state,
    units: state.units.map((unit) => ({ ...unit, def: 999_999 })),
  }
}

describe("戰鬥輸入與整數修正", () => {
  it("合法普攻在防禦極高時仍打出破甲傷害，預覽與實際同源", () => {
    const initial = highDefenceMirror(
      createBoard([squad("mo", "attacker", "shield", 0), squad("qin", "defender", "shield", 1)]),
    )
    // 盾兵 atk 240，同兵種無克制；def 999,999 時 240 × 20/(20+999999) ≈ 0.005 → 保底 1。
    expect(previewStrike(initial, "mo", "qin")?.loss).toBe(1)

    const forward = applyCommand(initial, { type: "attack", unitId: "mo", targetId: "qin" })
    expect(forward.ok).toBe(true)
    expect(forward.state.log.at(-1)?.damage).toBe(1)
    expect(forward.state.units.find((unit) => unit.id === "qin")?.hp).toBe(1399)

    const enemyTurn = { ...initial, side: "defender" as const }
    const back = applyCommand(enemyTurn, { type: "attack", unitId: "qin", targetId: "mo" })
    expect(back.ok).toBe(true)
    expect(back.state.log.at(-1)?.damage).toBe(1)
    expect(back.state.units.find((unit) => unit.id === "mo")?.hp).toBe(1399)
  })

  it("血量、傷害與兵力的顯示一律取整，不再出現小數點", () => {
    expect(formatDamage(120)).toBe("120")
    expect(formatDamage(120.49)).toBe("120")
    expect(formatDamage(120.5)).toBe("121")
    expect(formatDamage(0.75)).toBe("1")
  })

  it("技能沒有合法目標時不扣精神、不入冷卻、不佔行動", () => {
    const caster = squad("mo", "attacker", "scholar", 0)
    caster.general = {
      id: "g",
      name: "測試武將",
      atk: 0,
      def: 0,
      level: 20,
      spirit: 100,
      spiritMax: 100,
      skills: [{ id: "sk_fenxun", name: "奮迅強擊", range: 3, power: 1.6, cooldown: 2, mp: 30 }],
    }
    const state = createBoard([caster, squad("qin", "defender", "blade", 1)])
    const result = applyCommand(state, { type: "skill", unitId: "mo", skillId: "sk_fenxun", targetId: "missing" })
    expect(result.ok).toBe(false)
    expect(result.reason).toBe("blocked")
    expect(result.state).toBe(state)
    expect(state.units[0]?.general?.spirit).toBe(100)
    expect(state.units[0]?.cd.sk_fenxun).toBeUndefined()
    expect(state.acted).toEqual([])
  })

  it("UI 在技能選目標時攔截空格誤移動，並允許再按技能取消", () => {
    const source = readFileSync(new URL("../src/ui/BattleView.tsx", import.meta.url), "utf8")
    expect(source).toContain("if (skillMode) {")
    expect(source).toContain("空格不是移動指令")
    expect(source).toContain("if (skillMode === skill.id)")
    expect(source).toContain("if (cast) setSkillMode(null)")
    expect(source).toMatch(/setUltimateMode\(false\)\s+setAttackHint\(false\)/)
  })
})
