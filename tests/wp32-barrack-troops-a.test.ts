import { describe, expect, it } from "vitest"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { assignTroops, fillGeneral, formationBlocker, recallGeneral, recallUnit, troopsOf, troopsTotalOf } from "../src/general/camp.ts"
import { createRoster, deserialize, GRID_CELLS, GRID_COLS, GRID_ROWS, serialize, setFormation } from "../src/general/engine.ts"
import type { RosterState } from "../src/general/types.ts"
import drillSource from "../src/ui/city/DrillPanel.tsx?raw"
import scenicSource from "../src/ui/city/ScenicPanel.tsx?raw"
import { applyFormationPref, FORMATION_PREFS, layoutFor } from "../src/general/formationPref.ts"
import { settleBattle } from "../src/demo/settle.ts"
import { buildSquads } from "../src/demo/squads.ts"
import { createBoard, autoTurn } from "../src/combat/board.ts"
import { stageById, STAGE_FILE } from "../src/demo/stages.ts"
import { createState } from "../src/internal/engine.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"

function withTroops() {
  const roster = createRoster(GENERAL_CONFIG)
  return {
    ...roster,
    troops: { ...roster.troops, blade: 900, bow: 600, spear: 400 },
  }
}

describe("WP-32 方案 A：武將獨立帶兵", () => {
  it("一將可領多兵種多格，麾下讀數逐兵種累加", () => {
    const base = withTroops()
    const id = base.activeId!
    const a = assignTroops(base, GENERAL_CONFIG, id, "blade", 300, 0)
    expect(a.ok).toBe(true)
    const b = assignTroops(a.state, GENERAL_CONFIG, id, "bow", 200, 1)
    expect(b.ok).toBe(true)
    const bag = troopsOf(b.state, id)
    expect(bag.blade).toBe(300)
    expect(bag.bow).toBe(200)
    expect(troopsTotalOf(b.state, id)).toBe(500)
  })

  it("同將同兵種不可佔兩格（unit-busy）", () => {
    const base = withTroops()
    const id = base.activeId!
    const a = assignTroops(base, GENERAL_CONFIG, id, "blade", 300, 0)
    const dup = assignTroops(a.state, GENERAL_CONFIG, id, "blade", 100, 1)
    expect(dup.ok).toBe(false)
    expect(dup.reason).toBe("unit-busy")
  })

  it("兵源只從兵營池扣，唔會憑空變兵", () => {
    const base = withTroops()
    const id = base.activeId!
    const before = base.troops.blade
    const a = assignTroops(base, GENERAL_CONFIG, id, "blade", 300, 0)
    expect(a.state.troops.blade).toBe(before - 300)
    expect(a.state.troops.blade + troopsOf(a.state, id).blade!).toBe(before)
  })

  it("戰後只扣戰損：殘兵留在該將原格，編隊不被清空", () => {
    const roster = setFormation(withTroops(), GENERAL_CONFIG, 0, createRoster(GENERAL_CONFIG).activeId!, "blade", 480).state
    const internal = createState(INTERNAL_CONFIG, 1700000000000)
    const stage = stageById("s_yecun")!
    const built = buildSquads(roster, GENERAL_CONFIG, stage, STAGE_FILE)
    expect(built.ok).toBe(true)
    let board = createBoard(built.squads)
    for (let guard = 0; guard < 60 && !board.over; guard += 1) board = autoTurn(board).state
    const settled = settleBattle({
      board, roster, internal, config: GENERAL_CONFIG, internalConfig: INTERNAL_CONFIG, stage, file: STAGE_FILE, deployed: built.deployed,
    })
    const cell = settled.roster.formation[0]
    expect(cell.generalId).toBe(roster.activeId)
    expect(cell.unit).toBe("blade")
    expect(cell.count).toBe(settled.report.returned)
    expect(cell.count).toBeGreaterThan(0)
    expect(cell.count).toBeLessThanOrEqual(480)
    // 回兵不再灌入兵營池（否則會重複增殖）
    expect(settled.roster.troops.blade).toBe(roster.troops.blade)
  })

  it("全軍覆沒：第一關未通關首敗保護保留 90%（傷兵上限 10%）", () => {
    const roster = setFormation(withTroops(), GENERAL_CONFIG, 0, createRoster(GENERAL_CONFIG).activeId!, "blade", 480).state
    const internal = createState(INTERNAL_CONFIG, 1700000000000)
    const stage = stageById("s_yecun")!
    const built = buildSquads(roster, GENERAL_CONFIG, stage, STAGE_FILE)
    const board = createBoard(built.squads)
    // 手動把我方全滅，模擬敗退
    const wiped = { ...board, over: "defender" as const, units: board.units.map((unit) => (unit.side === "attacker" ? { ...unit, hp: 0 } : unit)) }
    const settled = settleBattle({
      board: wiped, roster, internal, config: GENERAL_CONFIG, internalConfig: INTERNAL_CONFIG, stage, file: STAGE_FILE, deployed: built.deployed,
    })
    expect(settled.report.outcome).toBe("lose")
    // P1 首敗保護：s_yecun 未通關，敗退保留 ≥90%。
    expect(settled.report.returned).toBe(432)
    expect(settled.report.lost).toBe(48)
    expect(settled.roster.formation[0].count).toBe(432)
  })

  it("一鍵補滿按統帥上限撥兵、全部遣返可回池", () => {
    const base = withTroops()
    const id = base.activeId!
    const filled = fillGeneral(base, id, GENERAL_CONFIG)
    expect(filled.ok).toBe(true)
    expect(filled.added).toBeGreaterThan(0)
    const before = { ...filled.state.troops }
    const own = troopsTotalOf(filled.state, id)
    const back = recallGeneral(filled.state, id)
    expect(back.ok).toBe(true)
    expect(back.returned).toBe(own)
    expect(troopsTotalOf(back.state, id)).toBe(0)
    expect(back.state.troops.blade).toBeGreaterThanOrEqual(before.blade ?? 0)
  })

  it("單兵種遣返只退該兵種", () => {
    const base = withTroops()
    const id = base.activeId!
    const a = assignTroops(base, GENERAL_CONFIG, id, "blade", 300, 0)
    const b = assignTroops(a.state, GENERAL_CONFIG, id, "bow", 200, 1)
    const back = recallUnit(b.state, id, "blade")
    expect(back.ok).toBe(true)
    expect(back.returned).toBe(300)
    const bag = troopsOf(back.state, id)
    expect(bag.blade ?? 0).toBe(0)
    expect(bag.bow).toBe(200)
  })

  it("出征檢查訊息指向主戰武將麾下", () => {
    const roster = createRoster(GENERAL_CONFIG)
    expect(formationBlocker(roster, GENERAL_CONFIG)).toContain("主戰武將麾下無兵")
  })
})

describe("WP-32 一鍵陣勢", () => {
  const grid = { cols: GRID_COLS, rows: GRID_ROWS }

  it("平衡陣：只佔左側三列，縱向平均分佈", () => {
    const layout = layoutFor(["a", "b", "c", "d"], "balance", grid)
    expect(layout.every((row) => row.x <= 2 && row.x >= 0)).toBe(true)
    const ys = layout.map((row) => row.y).sort((a, b) => a - b)
    expect(new Set(ys).size).toBe(4)
  })

  it("鋒矢陣：主將最前（x 最大）且貼中線", () => {
    const layout = layoutFor(["main", "b", "c"], "spear", grid)
    const main = layout[0]
    expect(main.id).toBe("main")
    expect(main.x).toBe(2)
    expect(main.y).toBe(Math.floor(GRID_ROWS / 2))
    expect(layout.slice(1).every((row) => row.x < main.x)).toBe(true)
  })

  it("守禦陣：全員退到最左兩列", () => {
    const layout = layoutFor(["a", "b", "c", "d", "e"], "guard", grid)
    expect(layout.every((row) => row.x <= 1)).toBe(true)
  })

  it("套用陣勢寫入 grid 並記下偏好（主將優先排最前）", () => {
    const base = withTroops()
    const id = base.activeId!
    const a = assignTroops(base, GENERAL_CONFIG, id, "blade", 300, 0)
    const applied = applyFormationPref(a.state, "spear", grid)
    expect(applied.placed).toBe(1)
    expect(applied.state.formationPref).toBe("spear")
    expect(applied.state.grid?.length).toBe(GRID_CELLS)
    const index = applied.state.grid!.findIndex((cell) => cell === id)
    expect(index).toBe(Math.floor(GRID_ROWS / 2) * GRID_COLS + 2)
  })

  it("無麾下兵力時只記偏好、不動站位", () => {
    const base = createRoster(GENERAL_CONFIG)
    const applied = applyFormationPref(base, "guard", grid)
    expect(applied.placed).toBe(0)
    expect(applied.state.formationPref).toBe("guard")
  })
})

describe("WP-32 舊存檔遷移", () => {
  it("缺 formationPref → 補 balance；已編隊兵力原樣保留", () => {
    const fresh = createRoster(GENERAL_CONFIG)
    const legacy = {
      version: 1,
      state: {
        schema: 1,
        generals: fresh.generals,
        activeId: fresh.activeId,
        tavern: fresh.tavern,
        troops: { ...fresh.troops, blade: 100 },
        formation: [{ generalId: fresh.activeId, unit: "blade", count: 300 }, ...fresh.formation.slice(1)],
        clock: fresh.clock,
      },
    }
    const migrated = deserialize(JSON.stringify(legacy), GENERAL_CONFIG)
    expect(migrated).not.toBeNull()
    if (!migrated) return
    expect(migrated.formationPref).toBe("balance")
    expect(migrated.formation[0].count).toBe(300)
    expect(troopsTotalOf(migrated, fresh.activeId!)).toBe(300)
  })

  it("非法 formationPref → 回落 balance", () => {
    const fresh = createRoster(GENERAL_CONFIG)
    const bad = { ...fresh, formationPref: "wedge" as unknown as RosterState["formationPref"] }
    const migrated = deserialize(serialize(bad) as unknown as string, GENERAL_CONFIG)
    expect(migrated?.formationPref).toBe("balance")
  })

  it("serialize → deserialize 保留 spear", () => {
    const fresh = { ...createRoster(GENERAL_CONFIG), formationPref: "spear" as const }
    const migrated = deserialize(JSON.stringify({ version: 1, state: fresh }), GENERAL_CONFIG)
    expect(migrated?.formationPref).toBe("spear")
  })
})

describe("WP-32 校場版面定稿（取消預先編排隊伍）", () => {
  it("無「格1／格2／格3」「派兵入格」「一鍵自動編隊」字樣", () => {
    for (const word of ["格1", "格2", "格3", "派兵入格", "一鍵自動編隊"]) {
      expect(drillSource.includes(word)).toBe(false)
    }
    expect(drillSource.includes("drill_cell_")).toBe(false)
  })

  it("每兵種有可拉動滑桿、數量輸入、補兵與全部補兵", () => {
    expect(drillSource).toContain('type="range"')
    expect(drillSource).toContain("drill_slider_")
    expect(drillSource).toContain("drill_input_")
    expect(drillSource).toContain("drill_assign_")
    expect(drillSource).toContain("全部補兵")
    expect(drillSource).toContain("drill_fill")
    expect(drillSource).toContain("遣返")
  })

  it("三套出戰陣勢切換卡齊備", () => {
    expect(drillSource).toContain("出戰陣勢")
    expect(drillSource).toContain("drill_pref_")
    expect(drillSource).toContain("FORMATION_PREFS")
    for (const name of ["平衡陣", "鋒矢陣", "守禦陣"]) expect(FORMATION_PREFS.some((row) => row.name === name)).toBe(true)
  })

  it("掛機修煉已遷入亭院（支 1／4／8 小時與領取），校場不再顯示修煉橫條", () => {
    expect(drillSource).not.toContain("掛機修煉")
    expect(drillSource).not.toContain("drill_train_")
    expect(drillSource).not.toContain("drill_collect_")
    expect(scenicSource).toContain("掛機修煉")
    expect(scenicSource).toContain("TRAIN_OPTIONS")
    expect(scenicSource).toContain("pavilion_train_")
    expect(scenicSource).toContain("pavilion_collect_")
  })
})
