import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import {
  ARROW_TOWER_MAX_X,
  NORTHGATE_STAGE_PREFIX,
  WALL_BREACH_MAX_X,
  arrowTowerVolleyDamage,
  buildNorthGateSiegeStage,
  isNorthGateSiegeStage,
  normalizeSiegeState,
  playerSiegeTroops,
  siegeDefeatFoodLoss,
  siegeDifficultyTier,
  siegeGateBreachDamage,
  siegeWaveFromStageId,
} from "../src/config/northGateSiege.ts"
import { SIEGE_WAVES, type SiegeWave } from "../src/config/questsAndSiege.ts"
import {
  applyCommand,
  advance,
  clone,
  createBoard,
  outcomeOf,
  resolveArrowTowerVolley,
  resolveWallBreach,
  type SiegeBoardInit,
} from "../src/combat/board.ts"
import { bossTelegraph } from "../src/combat/telegraph.ts"
import type { Side, Squad, UnitType } from "../src/combat/types.ts"

const STATS: Record<string, { atk: number; def: number; range: number; hp: number }> = {
  blade: { atk: 400, def: 260, range: 1, hp: 2000 },
  bow: { atk: 460, def: 180, range: 4, hp: 1600 },
  shield: { atk: 240, def: 480, range: 1, hp: 2400 },
  halberd: { atk: 380, def: 300, range: 1, hp: 1800 },
  cavalry: { atk: 520, def: 300, range: 2, hp: 2200 },
  beast: { atk: 620, def: 420, range: 1, hp: 3200 },
}

function squad(
  id: string,
  side: Side,
  type: UnitType,
  x: number,
  y: number,
  seq = 0,
  hp?: number,
): Squad {
  const stats = STATS[type] ?? STATS.blade!
  const maxHp = stats.hp
  const cur = hp ?? maxHp
  return {
    id,
    side,
    type,
    atk: stats.atk,
    def: stats.def,
    count: 10,
    hp: cur,
    maxHp,
    hpPer: maxHp / 10,
    range: stats.range,
    move: 2,
    x,
    y,
    seq,
    general: null,
  }
}

function init(overrides: Partial<SiegeBoardInit> = {}): SiegeBoardInit {
  return {
    wave: 1,
    waveName: "秦軍斥候",
    tierLabel: "初試守城・適中",
    wallLevel: 3,
    wallMaxHp: 3000,
    wallReduce: 0,
    arrowZoneMaxX: ARROW_TOWER_MAX_X,
    breachMaxX: WALL_BREACH_MAX_X,
    towerDamage: 200,
    ...overrides,
  }
}

const src = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8")

/** 第 6 波（秦軍圍城・高難）：SIEGE_WAVES 只列 5 波，測試自行補一段同等規格的波次資料。 */
const WAVE_6: SiegeWave = { wave: 6, name: "秦軍圍城", power: 3000, reward: {} }
/** 全檔掃描用的「禁用詞」，以字串拼接避免測試檔自身命中。 */
const BANNED_WALL = "滾木" + "礲石"

/* ─────────────────────────── 1. 墨門卷宗抽離與主城獨立入口 ─────────────────────────── */

describe("北門烽火：抽離墨門卷宗與主城獨立入口／獨立彈窗", () => {
  it("SectPanel 已完全移除 siege_block 與「北門烽火」，但保留拖曳／釘住／復位／收合／關閉", () => {
    const panel = src("ui/city/SectPanel.tsx")
    expect(panel).not.toContain("siege_block")
    expect(panel).not.toContain("北門烽火")
    expect(panel).not.toContain("SIEGE_WAVES")
    expect(panel).not.toContain("onAutoDefend")
    expect(panel).not.toContain("onDefendInPerson")
    for (const token of [
      "sect_drag",
      "sect_pin",
      "sect_reset_pos",
      "sect_collapse",
      "sect_close",
      "DEFAULT_SECT_POS",
      "SECT_POS_KEY",
      "data-pinned",
      "if (pos.pinned) return",
    ]) {
      expect(panel).toContain(token)
    }
  })

  it("CityScreen 具備獨立入口、火光紅點與獨立彈窗，親自迎擊經 siegeRun 直入 ExpeditionView", () => {
    const city = src("ui/city/CityScreen.tsx")
    expect(city).toContain('data-ui-id="northgate_siege_entry"')
    expect(city).toContain('data-ui-id="northgate_siege_dot"')
    expect(city).toContain("mg-beacon-alert")
    expect(city).toContain('label="northgate_siege"')
    expect(city).toContain("<NorthGateSiegeModal")
    expect(city).toContain("siegePlan={siegeRun.plan}")
    expect(city).toContain("setSiegeRun({ plan, nonce: Date.now() })")
    expect(city).toContain("buildSiegePlan")
    // 親自迎擊必須開棋盤，而唔係只開出征選關。
    expect(city).not.toMatch(/notify\("親自守城：進出征選關/)
  })

  it("主城 BGM 守衛把 siegeRun 納入條件與依賴，唔會覆蓋 battle／boss_siege", () => {
    const city = src("ui/city/CityScreen.tsx")
    expect(city).toContain("if (stageId === null && siegeRun === null) playBgm(townScene)")
    expect(city).toContain("[townScene, stageId, siegeRun]")
  })

  it("closeModals 收起軍情彈窗；anyModalOpen 與 compact 左欄遮罩都納入 siegeOpen／siegeRun", () => {
    const city = src("ui/city/CityScreen.tsx")
    const closeStart = city.indexOf("function closeModals()")
    const closeEnd = city.indexOf("function openUpgrade(")
    expect(closeStart).toBeGreaterThan(-1)
    expect(closeEnd).toBeGreaterThan(closeStart)
    expect(city.slice(closeStart, closeEnd)).toContain("setSiegeOpen(false)")

    const anyStart = city.indexOf("const anyModalOpen =")
    expect(anyStart).toBeGreaterThan(-1)
    const anyBlock = city.slice(anyStart, anyStart + 400)
    expect(anyBlock).toContain("siegeOpen || siegeRun !== null")

    expect(city).toContain("!siegeOpen && siegeRun === null")
  })

  it("未解鎖與五波已盡分開提示，兩者都附關閉掣", () => {
    const city = src("ui/city/CityScreen.tsx")
    expect(city).toContain("北門烽火未啟：通關兩場戰役後，秦軍將叩北門。")
    expect(city).toContain("五波已盡，北門暫安。")
    const anchor = city.indexOf('label="northgate_siege"')
    expect(anchor).toBeGreaterThan(-1)
    const block = city.slice(anchor, anchor + 1200)
    expect(block).toContain("siegeUnlocked(roster.clearedStages ?? [])")
    expect(block).toContain('data-ui-id="siege_close"')
    expect(block).toContain("onClick={closeSiegeModal}")
  })

  it("軍情彈窗具備編制／兵力對比／戰利品預覽、三顆操作鍵與代守戰力行", () => {
    const modal = src("ui/city/NorthGateSiegeModal.tsx")
    for (const id of ["siege_enemy_comp", "siege_power_compare", "siege_loot_preview", "siege_fight", "siege_auto", "siege_postpone"]) {
      expect(modal).toContain(id)
    }
    expect(modal).toContain("城防代守戰力")
    expect(modal).toContain("敵軍強度")
    expect(modal).toContain("power?: number")
    expect(modal).toContain("typeof power === \"number\"")
    // React key 用 index，避免同波兩隊同兵種（刀兵／騎兵）撞 key。
    expect(modal).toContain("map((row, index) =>")
    expect(modal).toContain("key={`${row.type}-${index}`}")
    expect(modal).not.toContain("row.isBoss ? \"boss\" : \"norm\"")
  })

  it("CityScreen 以 defendPower 傳入代守戰力，且城牆減傷口徑各只出現一次", () => {
    const city = src("ui/city/CityScreen.tsx")
    const powerStart = city.indexOf("power={defendPower(")
    expect(powerStart).toBeGreaterThan(-1)
    const powerBlock = city.slice(powerStart, powerStart + 220)
    expect(powerBlock).toContain("Object.values(roster.troops).reduce((sum, n) => sum + n, 0)")
    expect(powerBlock).toContain('facilityLevel(internal.levels, "gate_n")')
    expect(powerBlock).toContain("siegeWallReduce")
    expect(powerBlock).not.toContain("wallReduction(")

    const levelHit = city.match(/wallReduction\(level\) \+ aggregateTech\(rosterRef\.current\.tech\)\.wallReduce/g) ?? []
    const panelHit = city.match(/wallReduction\(facilityLevel\(internal\.levels, "gate_n"\)\) \+ aggregateTech\(roster\.tech\)\.wallReduce/g) ?? []
    expect(levelHit.length).toBe(1)
    expect(panelHit.length).toBe(1)
  })
})

/* ─────────────────────────── 2. 城牆箭塔射界與每回合自動齊射 ─────────────────────────── */

describe("北門烽火：城牆箭塔射界與每回合自動齊射", () => {
  it("射界常數為城門前 0–3 列；BattleCanvas 標示射界並繪淡金色金帶", () => {
    expect(ARROW_TOWER_MAX_X).toBe(3)
    const canvas = src("ui/BattleCanvas.tsx")
    expect(canvas).toContain('data-arrow-zone={inArrowZone ? "1" : undefined}')
    expect(canvas).toContain("typeof arrowZoneMaxX === \"number\" && arrowZoneMaxX >= 0")
    expect(canvas).toContain("(arrowZoneMaxX + 1) * CELL")
    // 淡金色射界底（e8c868 ≈ 淡金）與金線邊界。
    expect(canvas.toLowerCase()).toContain("0xe8c868")
    expect(canvas.toLowerCase()).toContain("0xc9a227")
    expect(canvas).toContain("北門城牆 · 箭塔射界")
    expect(canvas).toContain('data-wall-breach={inWallBreach ? "1" : undefined}')
  })

  it("優先射最貼門（x 最小）者，射界外（x > 3）不中箭，並寫入戰報", () => {
    const board = createBoard(
      [
        squad("a1", "attacker", "blade", 1, 2),
        squad("far", "defender", "blade", 6, 2, 2, 800),
        squad("mid", "defender", "bow", 3, 2, 1, 900),
        squad("near", "defender", "blade", 1, 4, 0, 400),
      ],
      undefined,
      init({ towerDamage: 200 }),
    )
    const next = resolveArrowTowerVolley(board)
    expect(next.siege?.lastTowerEvent?.targetId).toBe("near")
    expect(next.units.find((unit) => unit.id === "near")!.hp).toBe(200)
    expect(next.units.find((unit) => unit.id === "mid")!.hp).toBe(900)
    expect(next.units.find((unit) => unit.id === "far")!.hp).toBe(800)
    const log = next.log.at(-1)
    expect(log?.unitId).toBe("城牆箭塔")
    expect(log?.skillId).toBe("箭塔齊射")
    expect(log?.side).toBe("attacker")
    expect(log?.damage).toBe(200)
  })

  it("同列優先補刀低血量（hp 最低），再依 y 穩定", () => {
    const board = createBoard(
      [
        squad("a1", "attacker", "blade", 1, 2),
        squad("full", "defender", "blade", 3, 2, 0, 900),
        squad("weak", "defender", "blade", 3, 4, 1, 120),
      ],
      undefined,
      init({ towerDamage: 200 }),
    )
    const next = resolveArrowTowerVolley(board)
    expect(next.units.find((unit) => unit.id === "weak")!.hp).toBe(0)
    expect(next.units.find((unit) => unit.id === "weak")!.count).toBe(0)
    expect(next.units.find((unit) => unit.id === "full")!.hp).toBe(900)
  })

  it("射界內全無敵軍時不出手、不寫戰報", () => {
    const board = createBoard(
      [squad("a1", "attacker", "blade", 1, 2), squad("e1", "defender", "blade", 6, 4)],
      undefined,
      init(),
    )
    const next = resolveArrowTowerVolley(board)
    expect(next.log).toHaveLength(0)
    expect(next.units.find((unit) => unit.id === "e1")!.hp).toBe(next.units.find((unit) => unit.id === "e1")!.maxHp)
  })

  it("威力隨城牆等級嚴格單調成長（Lv.1 < Lv.2 < Lv.5 < Lv.10）", () => {
    const lv1 = arrowTowerVolleyDamage(1)
    const lv2 = arrowTowerVolleyDamage(2)
    const lv5 = arrowTowerVolleyDamage(5)
    const lv10 = arrowTowerVolleyDamage(10)
    expect(lv2).toBeGreaterThan(lv1)
    expect(lv5).toBeGreaterThan(lv2)
    expect(lv10).toBeGreaterThan(lv5)
    const values = [1, 2, 3, 5, 8, 10, 15, 20].map((lv) => arrowTowerVolleyDamage(lv))
    for (let i = 1; i < values.length; i += 1) expect(values[i]!).toBeGreaterThan(values[i - 1]!)
    expect(arrowTowerVolleyDamage(0)).toBe(arrowTowerVolleyDamage(1))
  })

  it("完整一回合（敵我皆待機結束）自動觸發箭塔齊射，擊殺最後敵軍即判勝", () => {
    const board = createBoard(
      [squad("a1", "attacker", "blade", 1, 2), squad("last", "defender", "blade", 2, 4, 0, 150)],
      undefined,
      init({ towerDamage: 200, wallMaxHp: 3000 }),
    )
    // 我方待機 → 轉敵方回合。
    const waited = applyCommand(board, { type: "wait", unitId: "a1" })
    expect(waited.ok).toBe(true)
    expect(waited.state.side).toBe("defender")
    expect(waited.state.log.some((entry) => entry.skillId === "箭塔齊射")).toBe(false)

    // 敵方待機結束回合 → 回合結算自動齊射並收束戰局。
    const closed = applyCommand(waited.state, { type: "wait", unitId: "last" })
    expect(closed.ok).toBe(true)
    expect(closed.state.log.some((entry) => entry.skillId === "箭塔齊射")).toBe(true)
    expect(closed.state.siege?.lastTowerEvent?.killed).toBe(true)
    expect(closed.state.over).toBe("attacker")
    expect(outcomeOf(closed.state)).toBe("attacker")
  })

  it("敵方全員行動完直接 advance 亦自動齊射（非擊殺時保留城防與後續回合）", () => {
    const board = createBoard(
      [squad("a1", "attacker", "blade", 1, 2), squad("tank", "defender", "shield", 2, 4)],
      undefined,
      init({ towerDamage: 200 }),
    )
    const staged = { ...clone(board), side: "defender" as const, acted: board.units.map((unit) => unit.id) }
    const state = advance(staged)
    expect(state.log.some((entry) => entry.skillId === "箭塔齊射")).toBe(true)
    expect(state.siege!.lastTowerEvent!.targetId).toBe("tank")
    expect(state.units.find((unit) => unit.id === "tank")!.hp).toBe(STATS.shield!.hp - 200)
  })
})

/* ─────────────────────────── 3. 城防耐久度條與勝負判定 ─────────────────────────── */

describe("北門烽火：城防耐久度條與勝負判定", () => {
  const gateSquad = { x: 1, atk: 400, count: 10, hp: 2000, maxHp: 2000, type: "blade" as UnitType }

  it("BattleView 具備城防耐久度條與戰報事件橫幅", () => {
    const view = src("ui/BattleView.tsx")
    for (const id of ["siege_wall_bar", "siege_wall_fill", "siege_event_banner"]) {
      expect(view).toContain(`data-ui-id="${id}"`)
    }
    expect(view).toContain("北門城防")
    expect(view).toContain("createBoard(squads, stageId, siege)")
    expect(view).toContain("arrowZoneMaxX={board.siege?.arrowZoneMaxX}")
    expect(view).toContain("wallBreachMaxX={board.siege?.breachMaxX}")
  })

  it("破城傷害：只有貼門列（x ≤ 1）且存活才計，距離與兵種有係數", () => {
    expect(siegeGateBreachDamage({ ...gateSquad, x: 2 })).toBe(0)
    expect(siegeGateBreachDamage({ ...gateSquad, hp: 0 })).toBe(0)
    expect(siegeGateBreachDamage({ ...gateSquad, x: 0 })).toBeGreaterThan(siegeGateBreachDamage(gateSquad))
    expect(siegeGateBreachDamage({ ...gateSquad, type: "beast" })).toBeGreaterThan(siegeGateBreachDamage(gateSquad))
    expect(siegeGateBreachDamage({ ...gateSquad, type: "cavalry" })).toBeGreaterThan(siegeGateBreachDamage(gateSquad))
    expect(siegeGateBreachDamage(gateSquad, 0.6)).toBeLessThan(siegeGateBreachDamage(gateSquad, 0))
    expect(siegeGateBreachDamage(gateSquad)).toBeGreaterThanOrEqual(30)
  })

  it("貼門敵軍（x ≤ 1）回合結束扣城防耐久，wallReduce 越高扣得越少", () => {
    const squads = [squad("a1", "attacker", "blade", 1, 2), squad("e1", "defender", "blade", 1, 4)]
    const raw = createBoard(squads, undefined, init({ wallMaxHp: 4000, wallReduce: 0 }))
    const tanky = createBoard(squads, undefined, init({ wallMaxHp: 4000, wallReduce: 0.4 }))
    const afterRaw = resolveWallBreach(raw)
    const afterTanky = resolveWallBreach(tanky)
    expect(afterRaw.siege!.wallHp).toBeLessThan(4000)
    expect(afterTanky.siege!.wallHp).toBeGreaterThan(afterRaw.siege!.wallHp)
    const log = afterRaw.log.at(-1)!
    expect(log.unitId).toBe("北門城防")
    expect(log.skillId).toBe("城門受創")
    expect(log.side).toBe("defender")

    // 射界外（x = 2 以外）敵軍不破城。
    const outOfReach = resolveWallBreach(
      createBoard([squad("a1", "attacker", "blade", 1, 2), squad("e2", "defender", "blade", 2, 4)], undefined, init({ wallMaxHp: 4000 })),
    )
    expect(outOfReach.siege!.wallHp).toBe(4000)
  })

  it("城防未歸 0 且全殲敵軍 → attacker（勝）", () => {
    const board = createBoard(
      [squad("a1", "attacker", "blade", 1, 2), squad("e1", "defender", "blade", 2, 4, 0, 100)],
      undefined,
      init({ wallMaxHp: 3000, towerDamage: 400 }),
    )
    const won = resolveArrowTowerVolley(board)
    expect(outcomeOf(won)).toBe("attacker")
    expect(won.siege!.wallHp).toBe(3000)
  })

  it("城防歸 0（即使我方仍有滿血存活部隊）→ defender（敗北）", () => {
    const board = createBoard(
      [squad("a1", "attacker", "blade", 1, 2), squad("e1", "defender", "blade", 0, 4)],
      undefined,
      init({ wallMaxHp: 80, wallReduce: 0 }),
    )
    const next = resolveWallBreach(board)
    expect(next.siege!.wallHp).toBe(0)
    const survivors = next.units.filter((unit) => unit.side === "attacker")
    expect(survivors.length).toBe(1)
    expect(survivors[0]!.hp).toBe(survivors[0]!.maxHp)
    expect(outcomeOf(next)).toBe("defender")
    expect(next.over).toBe("defender")
  })

  it("我方全滅 → defender（敗北）", () => {
    const lose = createBoard(
      [squad("a1", "attacker", "blade", 1, 2, 0, 0), squad("e1", "defender", "blade", 7, 4)],
      undefined,
      init(),
    )
    expect(outcomeOf(lose)).toBe("defender")
  })

  it("clone 深拷貝 siege，唔會共享事件物件", () => {
    const board = resolveArrowTowerVolley(
      createBoard(
        [squad("a1", "attacker", "blade", 1, 2), squad("e1", "defender", "blade", 2, 4, 0, 300)],
        undefined,
        init({ towerDamage: 100 }),
      ),
    )
    const copy = clone(board)
    expect(copy.siege).not.toBe(board.siege)
    expect(copy.siege!.lastTowerEvent).not.toBe(board.siege!.lastTowerEvent)
    expect(copy.siege!.lastTowerEvent).toEqual(board.siege!.lastTowerEvent)
  })
})

/* ─────────────────────────── 4. 三段守城難度 ─────────────────────────── */

describe("北門烽火：三段守城難度", () => {
  it("難度表：1 波適中／2–4 波中高難／5 波起高難攻城", () => {
    expect(siegeDifficultyTier(1)).toMatchObject({ tier: 1, ratioMin: 1.0, ratioMax: 1.1, bgm: "battle", hasTelegraphBoss: false })
    expect(siegeDifficultyTier(2)).toMatchObject({ tier: 2, ratioMin: 1.25, ratioMax: 1.4, ratioTarget: 1.28, bgm: "battle", hasTelegraphBoss: true })
    expect(siegeDifficultyTier(3).ratioTarget).toBe(1.34)
    expect(siegeDifficultyTier(4).ratioTarget).toBe(1.39)
    expect(siegeDifficultyTier(5)).toMatchObject({ tier: 3, ratioMin: 1.5, ratioMax: 1.65, ratioTarget: 1.58, bgm: "boss_siege", hasTelegraphBoss: true })
    expect(siegeDifficultyTier(6).ratioTarget).toBe(1.62)
  })

  it("第 1 波（初試守城・適中）：多種兵力基準都嚴格落於 100%–110%，BGM battle", () => {
    for (const baseline of [100, 240, 500]) {
      const plan = buildNorthGateSiegeStage(SIEGE_WAVES[0]!, baseline, 4)
      expect(plan.stage.id).toBe("siege_wave_1")
      expect(plan.tier.label).toContain("初試守城")
      expect(plan.enemyTotal).toBeGreaterThanOrEqual(Math.ceil(baseline * 1.0))
      expect(plan.enemyTotal).toBeLessThanOrEqual(Math.floor(baseline * 1.1))
      expect(plan.ratio).toBeGreaterThanOrEqual(1.0)
      expect(plan.ratio).toBeLessThanOrEqual(1.1)
      expect(plan.bgm).toBe("battle")
      expect(plan.bossCell).toBeNull()
      expect(plan.composition.map((row) => row.type).sort()).toEqual(["blade", "bow"])
      expect(plan.wallMaxHp).toBeGreaterThan(0)
      expect(plan.towerDamage).toBe(arrowTowerVolleyDamage(4))
    }
  })

  it("第 2–4 波（血戰北門・中高難）：125%–140%、刀盾弓混編、開局有敵將與預兆", () => {
    for (const index of [1, 2, 3]) {
      const plan = buildNorthGateSiegeStage(SIEGE_WAVES[index]!, 300, 5)
      expect(plan.tier.label).toContain("血戰北門")
      expect(plan.enemyTotal).toBeGreaterThanOrEqual(Math.ceil(300 * 1.25))
      expect(plan.enemyTotal).toBeLessThanOrEqual(Math.floor(300 * 1.4))
      expect(plan.ratio).toBeGreaterThanOrEqual(1.25)
      expect(plan.ratio).toBeLessThanOrEqual(1.4)
      expect(plan.bgm).toBe("battle")
      expect(plan.tier.hasTelegraphBoss).toBe(true)
      expect(plan.bossCell).not.toBeNull()
      expect(plan.composition.some((row) => row.isBoss)).toBe(true)
      const types = plan.composition.map((row) => row.type)
      for (const type of ["blade", "shield", "bow"] as const) expect(types).toContain(type)
    }
  })

  it("第 2–4 波經 createBoard 開局：bossId 非空，bossTelegraph 能產出敵將預兆", () => {
    for (const index of [1, 2, 3]) {
      const plan = buildNorthGateSiegeStage(SIEGE_WAVES[index]!, 300, 5)
      const board = createBoard(
        [
          squad("a1", "attacker", "blade", 1, 2),
          ...plan.stage.enemy.map((draft, slot) => squad(`enemy-${slot}`, "defender", draft.type, draft.x, draft.y)),
        ],
        plan.stage.id,
        init({
          arrowZoneMaxX: plan.arrowZoneMaxX,
          breachMaxX: plan.breachMaxX,
          towerDamage: plan.towerDamage,
          bossCell: plan.bossCell,
        }),
      )
      expect(board.bossId).toBeTruthy()

      const bossCell = plan.bossCell!
      const bossDraft = plan.stage.enemy.find((draft) => draft.x === bossCell.x && draft.y === bossCell.y)!
      // 敵將貼近我軍時才亮預兆紅格：把敵將複製到出陣位旁驗證。
      const near = createBoard(
        [squad("a1", "attacker", "blade", 2, 4), squad("boss", "defender", bossDraft.type, 3, 4)],
        undefined,
        init({ bossCell: { x: 3, y: 4 } }),
      )
      expect(near.bossId).toBe("boss")
      expect(bossTelegraph(near)).not.toBeNull()
    }
  })

  it("第 5、6 波（秦軍圍城・高難攻城戰）：150%–165%、重步＋騎兵＋攻城強敵、BGM boss_siege", () => {
    const cases: SiegeWave[] = [SIEGE_WAVES[4]!, WAVE_6]
    for (const wave of cases) {
      const plan = buildNorthGateSiegeStage(wave, 400, 8)
      expect(plan.tier.label).toContain("秦軍圍城")
      expect(plan.enemyTotal).toBeGreaterThanOrEqual(Math.ceil(400 * 1.5))
      expect(plan.enemyTotal).toBeLessThanOrEqual(Math.floor(400 * 1.65))
      expect(plan.ratio).toBeGreaterThanOrEqual(1.5)
      expect(plan.ratio).toBeLessThanOrEqual(1.65)
      expect(plan.bgm).toBe("boss_siege")
      expect(plan.tier.hasTelegraphBoss).toBe(true)
      const types = plan.composition.map((row) => row.type)
      for (const type of ["shield", "halberd", "cavalry", "beast"] as const) expect(types).toContain(type)
      const boss = plan.composition.find((row) => row.isBoss)!
      expect(boss.type).toBe("beast")
      expect(boss.count).toBeGreaterThanOrEqual(4)
      expect(plan.bossCell).not.toBeNull()
    }
  })

  it("敵軍座標全部唯一、落在 x 7–11 / y 0–7，且與出陣位不衝突", () => {
    for (const wave of [...SIEGE_WAVES, WAVE_6]) {
      const plan = buildNorthGateSiegeStage(wave, 500, 6)
      const keys = new Set<string>()
      let total = 0
      for (const draft of plan.stage.enemy) {
        expect(draft.x).toBeGreaterThanOrEqual(7)
        expect(draft.x).toBeLessThanOrEqual(11)
        expect(draft.y).toBeGreaterThanOrEqual(0)
        expect(draft.y).toBeLessThanOrEqual(7)
        const key = `${draft.x},${draft.y}`
        expect(keys.has(key)).toBe(false)
        keys.add(key)
        for (const slot of [{ x: 1, y: 2 }, { x: 2, y: 4 }, { x: 1, y: 6 }]) {
          expect(key === `${slot.x},${slot.y}`).toBe(false)
        }
        total += draft.count
      }
      expect(total).toBe(plan.enemyTotal)
      expect(plan.stage.enemy.every((draft) => draft.count > 0)).toBe(true)
    }
  })

  it("敵軍總兵力精準命中比例目標，唔會因四捨五入爆區間", () => {
    for (const troops of [60, 137, 512, 2048]) {
      for (const wave of [...SIEGE_WAVES, WAVE_6]) {
        const plan = buildNorthGateSiegeStage(wave, troops, 5)
        expect(plan.enemyTotal).toBeGreaterThanOrEqual(Math.ceil(plan.playerBaseline * plan.tier.ratioMin))
        expect(plan.enemyTotal).toBeLessThanOrEqual(Math.floor(plan.playerBaseline * plan.tier.ratioMax))
        expect(plan.ratio).toBeCloseTo(plan.enemyTotal / plan.playerBaseline, 10)
      }
    }
  })
})

/* ─────────────────────────── 5. 不滅檔容錯與舊存檔相容 ─────────────────────────── */

describe("北門烽火：不滅檔容錯與舊存檔相容", () => {
  it("固定常數：id 前綴、射界 0–3、貼門列 0–1", () => {
    expect(NORTHGATE_STAGE_PREFIX).toBe("siege_wave_")
    expect(ARROW_TOWER_MAX_X).toBe(3)
    expect(WALL_BREACH_MAX_X).toBe(1)
    expect(isNorthGateSiegeStage("siege_wave_2")).toBe(true)
    expect(isNorthGateSiegeStage("s_yecun")).toBe(false)
    expect(siegeWaveFromStageId("siege_wave_4")).toBe(4)
    expect(siegeWaveFromStageId("siege_wave_x")).toBeNull()
  })

  it("敗北只扣輕量糧草：負數回 0、高糧草封頂 1,200", () => {
    expect(siegeDefeatFoodLoss(1000)).toBe(60)
    expect(siegeDefeatFoodLoss(999_999)).toBe(1200)
    expect(siegeDefeatFoodLoss(-5)).toBe(0)
    expect(siegeDefeatFoodLoss(0)).toBe(0)
  })

  it("ExpeditionView 敗北／撤退有提示，且絕不寫入 clearedStages", () => {
    const view = src("ui/expedition/ExpeditionView.tsx")
    expect(view).toContain('data-ui-id="siege_settle_summary"')
    expect(view).toContain('data-ui-id="siege_defeat_tip"')
    expect(view).toContain("siegePlan")
    expect(view).toContain("siege: { clearedWaves: Math.max(prevSiege.clearedWaves, waveNo), lastAt: now }")
    expect(view).toContain("siegeDefeatFoodLoss")

    const start = view.indexOf("// 北門烽火：守城戰役專屬結算")
    const end = view.indexOf("// WP-21B", start)
    expect(start).toBeGreaterThan(-1)
    expect(end).toBeGreaterThan(start)
    const branch = view.slice(start, end)
    expect(branch).not.toMatch(/clearedStages\s*:/)
    expect(branch).not.toContain("markStageCleared")
    expect(branch).toContain("clearedWaves: Math.max(prevSiege.clearedWaves, waveNo)")
    expect(branch).toContain("siegeDefeatFoodLoss")
  })

  it("normalizeSiegeState 對 undefined／null／NaN／負數安全回退，且保留合法 lastAt: 0", () => {
    const now = 1_700_000_000_000
    expect(normalizeSiegeState(undefined, now)).toEqual({ clearedWaves: 0, lastAt: now })
    expect(normalizeSiegeState(null, now)).toEqual({ clearedWaves: 0, lastAt: now })
    expect(normalizeSiegeState({ clearedWaves: "abc", lastAt: "x" }, now)).toEqual({ clearedWaves: 0, lastAt: now })
    expect(normalizeSiegeState({ clearedWaves: NaN, lastAt: -5 }, now)).toEqual({ clearedWaves: 0, lastAt: now })
    expect(normalizeSiegeState({ clearedWaves: -3, lastAt: 5 }, now)).toEqual({ clearedWaves: 0, lastAt: 5 })
    expect(normalizeSiegeState({ clearedWaves: 4.9, lastAt: 123 }, now)).toEqual({ clearedWaves: 4, lastAt: 123 })
    // lastAt: 0 代表敵情已到期／即刻壓境，必須原樣保留，不可被覆寫成 now。
    expect(normalizeSiegeState({ clearedWaves: 2, lastAt: 0 }, now)).toEqual({ clearedWaves: 2, lastAt: 0 })
    expect(normalizeSiegeState({ lastAt: 0 }, now).lastAt).toBe(0)
  })

  it("playerSiegeTroops：陣勢優先 → 屯兵 → 缺欄位保底 60", () => {
    const formed = {
      formation: [{ generalId: "g1", unit: "blade", count: 120 }, null],
      troops: { blade: 999 },
    } as unknown as Parameters<typeof playerSiegeTroops>[0]
    expect(playerSiegeTroops(formed)).toBe(120)

    const stock = {
      formation: [null, { generalId: "", unit: "blade", count: 0 }],
      troops: { blade: 70, bow: 30 },
    } as unknown as Parameters<typeof playerSiegeTroops>[0]
    expect(playerSiegeTroops(stock)).toBe(100)
    expect(playerSiegeTroops(null)).toBe(60)
    expect(playerSiegeTroops(undefined)).toBe(60)
    expect(playerSiegeTroops({} as unknown as Parameters<typeof playerSiegeTroops>[0])).toBe(60)
    expect(
      playerSiegeTroops({ troops: { blade: "x" } } as unknown as Parameters<typeof playerSiegeTroops>[0]),
    ).toBe(60)
  })
})

/* ─────────────────────────── 6. 精簡版範圍純淨 ─────────────────────────── */

describe("北門烽火：精簡版範圍純淨", () => {
  it("新增與修改檔案皆無滾木礲石、無 S/A/B 城防評級、無 console", () => {
    const files = [
      "config/northGateSiege.ts",
      "combat/board.ts",
      "ui/city/SectPanel.tsx",
      "ui/city/NorthGateSiegeModal.tsx",
      "ui/city/CityScreen.tsx",
      "ui/expedition/ExpeditionView.tsx",
      "ui/BattleView.tsx",
      "ui/BattleCanvas.tsx",
    ]
    for (const file of files) {
      const body = src(file)
      expect(body).not.toContain(BANNED_WALL)
      expect(body).not.toMatch(/rating\s*[=:]\s*"[SAB]"/)
      expect(body).not.toContain("con" + "sole.")
    }
  })

  it("軍情彈窗守 ui-check：零 rgba、零 opacity、只用 STYLE 色票", () => {
    const modal = src("ui/city/NorthGateSiegeModal.tsx")
    expect(modal).not.toContain("rg" + "ba(")
    expect(modal.toLowerCase()).not.toContain("opa" + "city")
    const hexes = modal.match(/#[0-9A-Fa-f]{3,8}/g) ?? []
    expect(hexes).toHaveLength(0)
  })
})
