import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "vitest"
import { balance } from "../src/combat/balance.ts"
import {
  applyCommand,
  autoTurn,
  createBoard,
  formatStrikePreview,
  previewStrike,
  RAGE_MAX,
  type BoardState,
  type BoardUnit,
} from "../src/combat/board.ts"
import { counterMultiplier } from "../src/combat/counter.ts"
import { ultimateSkill } from "../src/combat/rage.ts"
import { bossTelegraph } from "../src/combat/telegraph.ts"
import type { SkillRef, Squad } from "../src/combat/types.ts"
import stages from "../data/stages.json" with { type: "json" }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")

const LOCKED: Record<string, string> = {
  "data/units.json": "195a7e0caefb9ff417bfbe3b1839d20a65ebadd49fc45ad3722da7b63bee19d1",
  // WP-59D [REDLINE-APPROVED]：S1–S10 敵軍重排；WP-63B 再經用戶指定把 s_yecun 的 80 弓兵改為刀兵（總兵力 120 不變）
  "data/stages.json": "e8a19b9585d473a8ca22c864492001f53a834842bd664d076e0cc48b293a5ab6",
  "data/generals.json": "1864b85b5dd529754fd34e03de083d4d8130a0e5b4b6245a833cda248e247248",
  "data/cityLayout.json": "aeb5758e727942b1366ad3ab2ddc9e536471336f81da54c291f22794365dfa5a",
  "data/cityLayoutV3.json": "7007852a6a4ae95f9758a6ce426a96bb5bbd16fa339994b3808a53e670885eb4",
}

function sha256(rel: string): string {
  return createHash("sha256").update(readFileSync(join(ROOT, rel))).digest("hex")
}

function squad(partial: Partial<Squad> & Pick<Squad, "id" | "side" | "type" | "x" | "y">): Squad {
  return {
    id: partial.id,
    side: partial.side,
    type: partial.type,
    atk: partial.atk ?? 40,
    def: partial.def ?? 10,
    count: partial.count ?? 10,
    hp: partial.hp ?? 500,
    maxHp: partial.maxHp ?? partial.hp ?? 500,
    hpPer: partial.hpPer ?? 50,
    range: partial.range ?? 1,
    move: partial.move ?? 3,
    x: partial.x,
    y: partial.y,
    seq: partial.seq ?? 0,
    general: partial.general ?? null,
    crit: partial.crit,
  }
}

function boardOf(units: Squad[], stageId?: string): BoardState {
  return createBoard(units, stageId)
}

describe("Phase 2 傷害預覽", () => {
  test("預估損兵與普攻結算同一條公式，並封頂於現有兵力", () => {
    const state = boardOf([
      squad({ id: "a", side: "attacker", type: "blade", x: 0, y: 0, atk: 80, count: 8 }),
      squad({ id: "d", side: "defender", type: "cavalry", x: 1, y: 0, hp: 40, def: 4 }),
    ])
    const preview = previewStrike(state, "a", "d")
    const result = applyCommand(state, { type: "attack", unitId: "a", targetId: "d" })
    expect(preview).not.toBeNull()
    expect(result.state.log.at(-1)?.damage).toBe(preview?.loss)
    expect(result.state.units.find((unit) => unit.id === "d")?.hp).toBe(40 - (preview?.loss ?? 0))
    expect(preview?.wipe).toBe(true)
    expect(formatStrikePreview(preview!)).toContain("可殲滅！")
    expect(preview?.counter).toBe(counterMultiplier("blade", "cavalry"))
  })

  test("沒有克制就不寫倍率；有克制才寫現庫倍率", () => {
    const plain = boardOf([
      squad({ id: "a", side: "attacker", type: "blade", x: 0, y: 0 }),
      squad({ id: "d", side: "defender", type: "blade", x: 1, y: 0, hp: 900 }),
    ])
    const plainPreview = previewStrike(plain, "a", "d")!
    expect(plainPreview.counter).toBe(1)
    expect(formatStrikePreview(plainPreview)).not.toContain("克制")
    expect(formatStrikePreview(plainPreview)).not.toContain("×")

    const favored = boardOf([
      squad({ id: "a", side: "attacker", type: "halberd", x: 0, y: 0, range: 2 }),
      squad({ id: "d", side: "defender", type: "cavalry", x: 1, y: 0, hp: 900 }),
    ])
    const favoredPreview = previewStrike(favored, "a", "d")!
    expect(favoredPreview.counter).toBe(counterMultiplier("halberd", "cavalry"))
    expect(favoredPreview.counter).toBe(balance.COUNTER_MULT)
    expect(formatStrikePreview(favoredPreview)).toContain(`克制 ×${balance.COUNTER_MULT}`)
    const struck = applyCommand(favored, { type: "attack", unitId: "a", targetId: "d" })
    expect(struck.state.log.at(-1)?.damage).toBe(favoredPreview.loss)
  })

  test("暴擊沿用 critRoll，預覽與戰報一致", () => {
    const state = boardOf([
      squad({ id: "a", side: "attacker", type: "bow", x: 0, y: 0, range: 4, crit: 1 }),
      squad({ id: "d", side: "defender", type: "shield", x: 3, y: 0, hp: 900, def: 30 }),
    ])
    state.units[0]!.charged = true
    const preview = previewStrike(state, "a", "d")!
    expect(preview.crit).toBe(true)
    const result = applyCommand(state, { type: "attack", unitId: "a", targetId: "d" })
    expect(result.state.log.at(-1)?.crit).toBe(true)
    expect(result.state.log.at(-1)?.damage).toBe(preview.loss)
    expect(formatStrikePreview(preview)).toContain("暴擊")
  })

  test("射程外沒有預覽", () => {
    const state = boardOf([
      squad({ id: "a", side: "attacker", type: "blade", x: 0, y: 0, range: 1 }),
      squad({ id: "d", side: "defender", type: "blade", x: 3, y: 0 }),
    ])
    expect(previewStrike(state, "a", "d")).toBeNull()
  })
})

describe("Phase 2 敵將預兆", () => {
  test("只標關卡主將的下一擊，最多 4 格，文案不含單位 id", () => {
    const state = boardOf(
      [
        squad({ id: "a", side: "attacker", type: "blade", x: 10, y: 7, hp: 80 }),
        squad({ id: "boss", side: "defender", type: "beast", x: 11, y: 7, range: 2, hp: 400 }),
      ],
      "s_xianyang",
    )
    expect(state.bossId).toBe("boss")
    const mark = bossTelegraph(state)
    expect(mark?.rounds).toBe(1)
    expect(mark?.cells.length).toBeGreaterThan(0)
    expect(mark?.cells.length).toBeLessThanOrEqual(4)
    expect(mark?.cells).toContainEqual({ x: 10, y: 7 })
    expect(mark?.label).toBe("敵將預兆：本回合可及")
    expect(mark?.label).not.toContain("boss")
    expect(mark?.label).not.toContain("s_xianyang")
  })

  test("沒有主將、或主將被既有疑兵混亂時不預兆", () => {
    const plain = boardOf([
      squad({ id: "a", side: "attacker", type: "blade", x: 0, y: 0 }),
      squad({ id: "d", side: "defender", type: "blade", x: 2, y: 0 }),
    ])
    expect(bossTelegraph(plain)).toBeNull()
    const state = boardOf(
      [
        squad({ id: "a", side: "attacker", type: "blade", x: 10, y: 7 }),
        squad({ id: "boss", side: "defender", type: "beast", x: 11, y: 7, range: 2 }),
      ],
      "s_xianyang",
    )
    const boss = state.units.find((unit) => unit.id === "boss") as BoardUnit
    boss.confused = 2
    expect(bossTelegraph(state)).toBeNull()
  })

  test("還差一步才進射程時，預兆是兩回合內", () => {
    const state = boardOf(
      [
        squad({ id: "a", side: "attacker", type: "blade", x: 11, y: 3, hp: 100 }),
        squad({ id: "boss", side: "defender", type: "blade", x: 11, y: 7, range: 1, move: 3 }),
      ],
      "s_xianyang",
    )
    const mark = bossTelegraph(state)
    expect(mark?.rounds).toBe(2)
    expect(mark?.label).toBe("敵將預兆：兩回合內可及")
    expect(mark?.cells.length).toBeLessThanOrEqual(4)
    expect(mark?.cells.length).toBeGreaterThan(0)
  })
})

describe("Phase 2 手動怒氣技", () => {
  function withSkill(state: BoardState, rage: number, spirit: number, cd = 0): BoardState {
    const skill: SkillRef = {
      id: "sk_huogong",
      name: "火攻焚營",
      kind: "active",
      mp: 40,
      effect: "huogong",
      range: 3,
      cooldown: 3,
      power: 1,
      desc: "3×3 範圍火傷",
    }
    return {
      ...state,
      units: state.units.map((unit) =>
        unit.id === "a"
          ? {
              ...unit,
              rage,
              cd: cd > 0 ? { sk_huogong: cd } : {},
              skills: [skill],
              general: { id: "g", name: "策士", atk: 10, def: 10, int: 40, spirit, spiritMax: 120, skills: [skill] },
            }
          : unit,
      ),
    }
  }

  test("怒氣不改變普攻傷害，託管也不會發出怒氣技", () => {
    const base = boardOf([
      squad({ id: "a", side: "attacker", type: "blade", x: 0, y: 2 }),
      squad({ id: "d", side: "defender", type: "shield", x: 1, y: 2 }),
    ])
    const calm = applyCommand(base, { type: "attack", unitId: "a", targetId: "d" })
    const angry = applyCommand(withSkill(base, 2, 0), { type: "attack", unitId: "a", targetId: "d" })
    expect(calm.ok).toBe(true)
    expect(angry.state.log.at(-1)?.damage).toBe(calm.state.log.at(-1)?.damage)

    const auto = autoTurn(withSkill(base, RAGE_MAX, 120))
    expect(auto.commands.some((command) => command.type === "skill" && command.asUltimate)).toBe(false)
    const again = autoTurn(withSkill(base, RAGE_MAX, 120))
    expect(again.commands).toEqual(auto.commands)
    expect(again.state.units.map((unit) => [unit.id, unit.hp])).toEqual(auto.state.units.map((unit) => [unit.id, unit.hp]))
  })

  test("滿怒可在精神不足、冷卻中施放既有火攻，傷害與正常施放相同", () => {
    const foes = [
      squad({ id: "a", side: "attacker", type: "scholar", x: 1, y: 1, range: 3 }),
      squad({ id: "d1", side: "defender", type: "blade", x: 4, y: 1, hp: 800, def: 8 }),
      squad({ id: "d2", side: "defender", type: "bow", x: 4, y: 2, hp: 800, def: 6 }),
    ]
    const normal = applyCommand(withSkill(boardOf(foes), 0, 120, 0), {
      type: "skill",
      unitId: "a",
      skillId: "sk_huogong",
      targetId: "d1",
    })
    const blocked = applyCommand(withSkill(boardOf(foes), 2, 0, 3), {
      type: "skill",
      unitId: "a",
      skillId: "sk_huogong",
      targetId: "d1",
      asUltimate: true,
    })
    expect(blocked.reason).toBe("no-rage")
    const ultimate = applyCommand(withSkill(boardOf(foes), RAGE_MAX, 0, 3), {
      type: "skill",
      unitId: "a",
      skillId: "sk_huogong",
      targetId: "a",
      asUltimate: true,
      aim: { x: 4, y: 1 },
    })
    expect(ultimate.ok).toBe(true)
    const caster = ultimate.state.units.find((unit) => unit.id === "a")
    expect(caster?.rage).toBe(0)
    expect(caster?.general?.spirit).toBe(0)
    expect(caster?.cd.sk_huogong).toBe(3)
    for (const id of ["d1", "d2"]) {
      const expected = normal.state.units.find((unit) => unit.id === id)?.hp
      expect(ultimate.state.units.find((unit) => unit.id === id)?.hp).toBe(expected)
    }
    expect(ultimateSkill(withSkill(boardOf(foes), RAGE_MAX, 0).units[0]!)?.name).toBe("火攻焚營")
  })

  test("猛將沒有火攻時，怒氣技對到既有陷陣衝鋒，而不是新造直線係數", () => {
    const charge: SkillRef = {
      id: "sk_xianzhen",
      name: "陷陣衝鋒",
      kind: "active",
      mp: 45,
      effect: "xianzhen",
      range: 3,
      cooldown: 3,
      power: 1,
    }
    const opener: SkillRef = { ...charge, id: "sk_fenxun", name: "奮迅強擊", effect: "fenxun", range: 1, mp: 30 }
    const state = boardOf([squad({ id: "a", side: "attacker", type: "blade", x: 0, y: 0 })])
    state.units[0]!.skills = [opener, charge]
    expect(ultimateSkill(state.units[0]!)?.name).toBe("陷陣衝鋒")
  })
})

describe("Phase 2 紅線檔", () => {
  test("鎖定 JSON 的 sha256 與出陣位數量不變", () => {
    for (const [rel, hash] of Object.entries(LOCKED)) {
      expect(sha256(rel), rel).toBe(hash)
    }
    expect(stages.attacker.positions).toHaveLength(3)
  })
})
