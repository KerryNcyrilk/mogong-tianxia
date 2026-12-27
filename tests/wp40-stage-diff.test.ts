import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import {
  TERRAIN,
  STAGE_MODIFIERS,
  intelLines,
  modifierOf,
  terrainAt,
  terrainBlocks,
  victoryLine,
} from "../src/config/stageModifiers.ts"
import { STAGE_FILE } from "../src/demo/stages.ts"
import { applyCommand, createBoard, effectiveMove, effectiveRange, outcomeOf, reachable } from "../src/combat/board.ts"
import type { Side, Squad, UnitType } from "../src/combat/types.ts"

/** WP-40：S1–S10 關卡差異化（地形／詞綴／勝利條件）與掉落預覽。 */

const STATS: Record<string, { atk: number; def: number; hp: number; range: number; move: number }> = {
  blade: { atk: 420, def: 260, hp: 1000, range: 1, move: 2 },
  bow: { atk: 460, def: 180, hp: 800, range: 4, move: 2 },
  cavalry: { atk: 520, def: 300, hp: 1200, range: 2, move: 4 },
  shield: { atk: 240, def: 480, hp: 1400, range: 1, move: 2 },
  scholar: { atk: 500, def: 200, hp: 700, range: 3, move: 2 },
  halberd: { atk: 440, def: 300, hp: 1100, range: 1, move: 2 },
  beast: { atk: 560, def: 340, hp: 1500, range: 1, move: 3 },
}

function squad(id: string, side: Side, type: UnitType, x: number, y: number, count = 30): Squad {
  const stats = STATS[type] ?? STATS.blade!
  return {
    id,
    side,
    type,
    atk: stats.atk,
    def: stats.def,
    count,
    hp: count * (stats.hp / 30),
    maxHp: count * (stats.hp / 30),
    hpPer: stats.hp / 30,
    range: stats.range,
    move: stats.move,
    x,
    y,
    seq: x,
    general: null,
  }
}

describe("WP-40 設定檔完整性", () => {
  it("十關齊備，地形每關 4–8 格且在盤內、不重疊", () => {
    expect(Object.keys(STAGE_MODIFIERS)).toHaveLength(10)
    for (const stage of STAGE_FILE.stages) {
      const mod = modifierOf(stage.id)
      expect(mod, stage.id).not.toBeNull()
      expect(mod!.terrain.length).toBeGreaterThanOrEqual(4)
      expect(mod!.terrain.length).toBeLessThanOrEqual(8)
      const seen = new Set<string>()
      for (const cell of mod!.terrain) {
        expect(cell.x).toBeGreaterThanOrEqual(0)
        expect(cell.x).toBeLessThan(12)
        expect(cell.y).toBeGreaterThanOrEqual(0)
        expect(cell.y).toBeLessThan(8)
        const key = `${cell.x},${cell.y}`
        expect(seen.has(key)).toBe(false)
        seen.add(key)
        expect(TERRAIN[cell.kind]).toBeTruthy()
      }
    }
  })

  it("地形格唔會壓住出陣位或敵軍站位", () => {
    for (const stage of STAGE_FILE.stages) {
      const mod = modifierOf(stage.id)!
      const taken = new Set<string>([
        ...STAGE_FILE.attacker.positions.map((cell) => `${cell.x},${cell.y}`),
        ...stage.enemy.map((cell) => `${cell.x},${cell.y}`),
      ])
      for (const cell of mod.terrain) expect(taken.has(`${cell.x},${cell.y}`), `${stage.id} ${cell.x},${cell.y}`).toBe(false)
    }
  })

  it("斬首主將格必與某支敵軍重合；堅守關卡有回合數", () => {
    for (const stage of STAGE_FILE.stages) {
      const victory = modifierOf(stage.id)!.victory
      if (victory.kind === "decapitate") {
        expect(victory.boss).toBeTruthy()
        const hit = stage.enemy.some((draft) => draft.x === victory.boss!.x && draft.y === victory.boss!.y)
        expect(hit, stage.id).toBe(true)
      }
      if (victory.kind === "hold") expect(victory.rounds).toBeGreaterThan(0)
    }
  })

  it("至少三關非全殲，情報卡四行", () => {
    const special = Object.values(STAGE_MODIFIERS).filter((mod) => mod.victory.kind !== "rout")
    expect(special.length).toBeGreaterThanOrEqual(3)
    const lines = intelLines("s_hangu")
    expect(lines).toHaveLength(4)
    expect(lines[1]).toContain("關隘箭雨")
    expect(victoryLine(modifierOf("s_moshou")!.victory)).toContain("堅守 6 回合")
  })

  it("拒馬／河道判為障礙格，高地判為遠程增益格", () => {
    expect(terrainBlocks("barricade")).toBe(true)
    expect(terrainBlocks("river")).toBe(true)
    expect(terrainBlocks("forest")).toBe(false)
    expect(terrainAt("s_yecun", 5, 2)?.kind).toBe("highground")
    expect(terrainAt("s_yecun", 99, 99)).toBeNull()
  })
})

describe("WP-40 地形與詞綴實戰", () => {
  it("高地弓兵射程 +1：距 5 可攻，離開高地即 out-of-range", () => {
    const onHill = createBoard([squad("a1", "attacker", "bow", 5, 2), squad("d1", "defender", "blade", 10, 2)], "s_yecun")
    expect(effectiveRange(onHill, onHill.units[0]!)).toBe(5)
    onHill.units[0]!.charged = true
    expect(applyCommand(onHill, { type: "attack", unitId: "a1", targetId: "d1" }).ok).toBe(true)

    const flat = createBoard([squad("a1", "attacker", "bow", 5, 3), squad("d1", "defender", "blade", 10, 3)], "s_yecun")
    expect(applyCommand(flat, { type: "attack", unitId: "a1", targetId: "d1" }).reason).toBe("out-of-range")
  })

  it("高地遠程攻擊 +15%：同一擊傷害高過平地", () => {
    const hurt = (x: number, y: number) => {
      // 目標兵力拉高，避免傷害撞到血量上限而比較唔出。
      const board = createBoard([squad("a1", "attacker", "bow", x, y), squad("d1", "defender", "shield", x + 3, y, 400)], "s_yecun")
      board.units[0]!.charged = true
      const before = board.units.find((unit) => unit.id === "d1")!.hp
      const next = applyCommand(board, { type: "attack", unitId: "a1", targetId: "d1" }).state
      return before - next.units.find((unit) => unit.id === "d1")!.hp
    }
    expect(hurt(5, 2)).toBeGreaterThan(hurt(5, 3))
  })

  it("密林受擊 -20%：林內守軍食少啲傷害", () => {
    const hurt = (x: number, y: number) => {
      const board = createBoard([squad("a1", "attacker", "blade", x - 1, y), squad("d1", "defender", "blade", x, y, 400)], "s_yecun")
      const before = board.units.find((unit) => unit.id === "d1")!.hp
      const next = applyCommand(board, { type: "attack", unitId: "a1", targetId: "d1" }).state
      return before - next.units.find((unit) => unit.id === "d1")!.hp
    }
    expect(hurt(4, 5)).toBeLessThan(hurt(7, 5))
  })

  it("拒馬格不可通行", () => {
    const board = createBoard([squad("a1", "attacker", "blade", 2, 6), squad("d1", "defender", "blade", 10, 0)], "s_yecun")
    expect(reachable(board, "a1").has("3,6")).toBe(false)
  })

  it("泥濘水澤：騎兵移動 -1，步弓不受限", () => {
    const plain = createBoard([squad("a1", "attacker", "cavalry", 2, 4), squad("d1", "defender", "blade", 10, 0)])
    const mud = createBoard([squad("a1", "attacker", "cavalry", 2, 4), squad("d1", "defender", "blade", 10, 0)], "s_chuishui")
    expect(effectiveMove(mud, mud.units[0]!)).toBe(effectiveMove(plain, plain.units[0]!) - 1)
    const bladePlain = createBoard([squad("a1", "attacker", "blade", 2, 4), squad("d1", "defender", "blade", 10, 0)])
    const bladeMud = createBoard([squad("a1", "attacker", "blade", 2, 4), squad("d1", "defender", "blade", 10, 0)], "s_chuishui")
    expect(effectiveMove(bladeMud, bladeMud.units[0]!)).toBe(effectiveMove(bladePlain, bladePlain.units[0]!))
  })

  it("火油陣：回合結算時停駐者失 8% 兵力", () => {
    // 野村火油陣在 (6,4)。
    let board = createBoard([squad("a1", "attacker", "blade", 6, 4), squad("d1", "defender", "blade", 8, 4)], "s_yecun")
    const before = board.units.find((unit) => unit.id === "a1")!.hp
    board = applyCommand(board, { type: "wait", unitId: "a1" }).state
    board = applyCommand(board, { type: "wait", unitId: "d1" }).state
    expect(board.turn).toBe(2)
    const after = board.units.find((unit) => unit.id === "a1")!.hp
    expect(before - after).toBe(Math.round(before * 0.08))
  })

  it("狹道伏兵：第 2 回合敵方增援多一支", () => {
    let board = createBoard([squad("a1", "attacker", "blade", 2, 4), squad("d1", "defender", "blade", 8, 4)], "s_queu")
    const size = board.units.length
    board = applyCommand(board, { type: "wait", unitId: "a1" }).state
    board = applyCommand(board, { type: "wait", unitId: "d1" }).state
    expect(board.turn).toBe(2)
    expect(board.units.length).toBe(size + 1)
    expect(board.ambushSpawned).toBe(true)
  })
})

describe("WP-40 勝敗條件", () => {
  it("斬首主將：主將倒下即勝，不理雜兵", () => {
    // WP-60B：S3 秦營已改全殲（原 (8,6) 神獸於編制中並不存在）；斬首改以 S5 咸陽宮王翦親衛（11,7）驗證。
    const board = createBoard(
      [squad("a1", "attacker", "blade", 10, 7, 60), squad("boss", "defender", "beast", 11, 7, 1), squad("d1", "defender", "blade", 0, 0)],
      "s_xianyang",
    )
    expect(board.bossId).toBe("boss")
    const next = applyCommand(board, { type: "attack", unitId: "a1", targetId: "boss" }).state
    expect(next.units.find((unit) => unit.id === "boss")!.hp).toBe(0)
    expect(next.over).toBe("attacker")
  })

  it("堅守 6 回合：過第 6 回合即勝", () => {
    const board = createBoard([squad("a1", "attacker", "shield", 2, 4), squad("d1", "defender", "blade", 10, 0)], "s_moshou")
    expect(outcomeOf({ ...board, turn: 6 })).toBeNull()
    expect(outcomeOf({ ...board, turn: 7 })).toBe("attacker")
  })

  it("破釜沉舟：逾 12 回合判敗", () => {
    const board = createBoard([squad("a1", "attacker", "blade", 2, 4), squad("d1", "defender", "blade", 10, 0)], "s_julu")
    expect(outcomeOf({ ...board, turn: 12 })).toBeNull()
    expect(outcomeOf({ ...board, turn: 13 })).toBe("defender")
  })

  it("王師護盾：親衛未清前主將減傷 30%，清完即全額", () => {
    const build = (killGuards: boolean) => {
      const board = createBoard(
        [
          squad("a1", "attacker", "blade", 10, 5, 80),
          squad("boss", "defender", "beast", 11, 5, 400),
          squad("g1", "defender", "blade", 8, 3, 20),
          squad("g2", "defender", "blade", 9, 6, 20),
        ],
        "s_moshou",
      )
      const units = killGuards ? board.units.map((unit) => (unit.id.startsWith("g") ? { ...unit, hp: 0, count: 0 } : unit)) : board.units
      return { ...board, units }
    }
    const hit = (killGuards: boolean) => {
      const board = build(killGuards)
      const before = board.units.find((unit) => unit.id === "boss")!.hp
      const next = applyCommand(board, { type: "attack", unitId: "a1", targetId: "boss" }).state
      return before - next.units.find((unit) => unit.id === "boss")!.hp
    }
    expect(hit(false)).toBeLessThan(hit(true))
  })

  it("無關卡 id 時行為不變（標準全殲）", () => {
    const board = createBoard([squad("a1", "attacker", "blade", 2, 4), squad("d1", "defender", "blade", 10, 0)])
    expect(board.stageId).toBeUndefined()
    expect(board.bossId).toBeNull()
    expect(outcomeOf(board)).toBeNull()
  })
})

describe("WP-40 選關卡片掉落預覽", () => {
  it("預覽只取實際掉落池前三件、按品階由高到低", async () => {
    const { previewGears, gearTitle } = await import("../src/ui/expedition/StageMap.tsx")
    const gears = previewGears("s_moshou")
    expect(gears.length).toBeGreaterThan(0)
    expect(gears.length).toBeLessThanOrEqual(3)
    expect(gearTitle(gears[0]!)).toContain("掉率檔位")
  })

  it("StageMap 有首通、常駐掉落與勝敗條件字面", () => {
    const src = readFileSync(new URL("../src/ui/expedition/StageMap.tsx", import.meta.url), "utf8")
    expect(src).toContain("stage_loot_")
    expect(src).toContain("stage_first_")
    expect(src).toContain("stage_victory_")
    expect(src).toContain("首通：聲望 +")
    expect(src).toContain("常駐：")
  })

  it("戰場頂部顯示本關勝敗條件", () => {
    const src = readFileSync(new URL("../src/ui/BattleView.tsx", import.meta.url), "utf8")
    expect(src).toContain("battle_objective_victory")
    expect(src).toContain("victoryLine(stageRule.victory)")
  })
})
