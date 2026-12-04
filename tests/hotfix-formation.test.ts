import { readFileSync } from "node:fs"
import { describe, expect, test } from "vitest"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { assignTroops, autoFormation, formationBlocker } from "../src/general/camp.ts"
import { createRoster, deserialize, formationSummary, GRID_CELLS, serialize } from "../src/general/engine.ts"
import { buildSquads } from "../src/demo/squads.ts"
import { STAGE_FILE } from "../src/demo/stages.ts"
import type { RosterState } from "../src/general/types.ts"

const STAGE = STAGE_FILE.stages[0]

/** 兵力守恆＝兵營池 ＋ 校場陣中（派兵只係由池搬入陣，唔可以消失）。 */
function withTroops(state: RosterState): number {
  const pool = GENERAL_CONFIG.troops.reduce((sum, row) => sum + (state.troops[row.id] ?? 0), 0)
  const inFormation = state.formation.reduce((sum, cell) => sum + (cell?.count ?? 0), 0)
  return pool + inFormation
}

describe("HOTFIX-FORMATION-EXPEDITION：編隊→出征全鏈路", () => {
  test("全新存檔：一鍵自動編隊 → buildSquads 有我方單位 → 可進 12×8 棋盤", () => {
    const fresh = createRoster(GENERAL_CONFIG)
    const auto = autoFormation(fresh, GENERAL_CONFIG)
    expect(auto.ok).toBe(true)
    expect(auto.placed).toBeGreaterThanOrEqual(1)
    const built = buildSquads(auto.state, GENERAL_CONFIG, STAGE, STAGE_FILE)
    expect(built.ok).toBe(true)
    expect(built.squads.filter((squad) => squad.side === "attacker").length).toBe(auto.placed)
    // 每隊都有武將資料、格位落在 12×8 之內
    for (const squad of built.squads.filter((row) => row.side === "attacker")) {
      expect(squad.general).not.toBeNull()
      expect(squad.x).toBeGreaterThanOrEqual(0)
      expect(squad.x).toBeLessThan(12)
      expect(squad.y).toBeGreaterThanOrEqual(0)
      expect(squad.y).toBeLessThan(8)
    }
  })

  test("一鍵自動編隊唔會蒸發兵力（回池再編，總和守恆）", () => {
    const fresh = createRoster(GENERAL_CONFIG)
    const before = withTroops(fresh)
    const once = autoFormation(fresh, GENERAL_CONFIG)
    expect(withTroops(once.state)).toBe(before)
    const twice = autoFormation(once.state, GENERAL_CONFIG)
    expect(withTroops(twice.state)).toBe(before)
  })

  test("一將可領多兵種多格（WP-32 方案 A），但同一兵種不可重複佔兩格", () => {
    const fresh = createRoster(GENERAL_CONFIG)
    const first = assignTroops(fresh, GENERAL_CONFIG, fresh.activeId!, "blade", 300, 0)
    expect(first.ok).toBe(true)
    const other = assignTroops(first.state, GENERAL_CONFIG, fresh.activeId!, "bow", 200, 1)
    expect(other.ok).toBe(true)
    const dup = assignTroops(other.state, GENERAL_CONFIG, fresh.activeId!, "blade", 100, 2)
    expect(dup.ok).toBe(false)
    expect(dup.reason).toBe("unit-busy")
  })

  test("舊存檔（WP-16 期）缺 grid／spirit／training → 遷移後可編隊可出征", () => {
    const fresh = createRoster(GENERAL_CONFIG)
    const legacy = {
      version: 1,
      state: {
        schema: 1,
        generals: fresh.generals,
        activeId: fresh.activeId,
        tavern: fresh.tavern,
        troops: fresh.troops,
        formation: fresh.formation,
        clock: fresh.clock,
      },
    }
    const migrated = deserialize(JSON.stringify(legacy), GENERAL_CONFIG)
    expect(migrated).not.toBeNull()
    if (!migrated) return
    expect(migrated.grid?.length).toBe(GRID_CELLS)
    expect(migrated.spirit).toEqual({})
    expect(migrated.training).toEqual({})
    const auto = autoFormation(migrated, GENERAL_CONFIG)
    expect(auto.ok).toBe(true)
    expect(buildSquads(auto.state, GENERAL_CONFIG, STAGE, STAGE_FILE).ok).toBe(true)
  })

  test("舊存檔 formation 條目係 null → 唔會令校場面板爆（sanitize 成空格）", () => {
    const fresh = createRoster(GENERAL_CONFIG)
    const legacy = { version: 1, state: { ...fresh, formation: [null, null, null] } }
    const migrated = deserialize(JSON.stringify(legacy), GENERAL_CONFIG)
    expect(migrated).not.toBeNull()
    if (!migrated) return
    for (const cell of migrated.formation) {
      expect(cell).toBeTruthy()
      expect(cell.generalId).toBeNull()
    }
    expect(() => formationSummary(migrated, GENERAL_CONFIG)).not.toThrow()
    expect(formationSummary(migrated, GENERAL_CONFIG)).toHaveLength(GENERAL_CONFIG.formation.slots)
  })

  test("版本不符／無 version 仍要遷移，唔可以整份丟棄（武將一夜消失）", () => {
    const fresh = createRoster(GENERAL_CONFIG)
    for (const version of [undefined, 2, 99]) {
      const legacy = { version, state: { ...fresh } }
      const migrated = deserialize(JSON.stringify(legacy), GENERAL_CONFIG)
      expect(migrated?.generals.length).toBe(fresh.generals.length)
    }
    // 連外殼都無（裸 state）亦要認得
    expect(deserialize(JSON.stringify(fresh), GENERAL_CONFIG)?.generals.length).toBe(fresh.generals.length)
  })

  test("舊存檔 generals 空／全不合法 → 補回至少 1 名可用武將", () => {
    const fresh = createRoster(GENERAL_CONFIG)
    for (const generals of [[], [{ name: "壞資料" }], [null, 0, "x"]]) {
      const legacy = { version: 1, state: { ...fresh, generals, activeId: null } }
      const migrated = deserialize(JSON.stringify(legacy), GENERAL_CONFIG)
      expect(migrated).not.toBeNull()
      if (!migrated) continue
      expect(migrated.generals.length).toBeGreaterThanOrEqual(1)
      expect(migrated.activeId).toBe(migrated.generals[0]?.id)
    }
  })

  test("舊存檔 formation 指向唔存在嘅武將／兵種 → 清成空格，唔會卡死出征", () => {
    const fresh = createRoster(GENERAL_CONFIG)
    const legacy = {
      version: 1,
      state: { ...fresh, formation: [{ generalId: "ghost", unit: "blade", count: 100 }, { generalId: fresh.activeId, unit: "dragon", count: 50 }, { generalId: fresh.activeId, unit: "blade", count: 100 }] },
    }
    const migrated = deserialize(JSON.stringify(legacy), GENERAL_CONFIG)
    expect(migrated).not.toBeNull()
    if (!migrated) return
    expect(migrated.formation[0]).toEqual({ generalId: null, unit: null, count: 0 })
    expect(migrated.formation[1]).toEqual({ generalId: null, unit: null, count: 0 })
    expect(migrated.formation[2]?.generalId).toBe(fresh.activeId)
    expect(buildSquads(migrated, GENERAL_CONFIG, STAGE, STAGE_FILE).ok).toBe(true)
  })

  test("serialize → deserialize 往返唔走樣", () => {
    const fresh = createRoster(GENERAL_CONFIG)
    const round = deserialize(serialize(fresh), GENERAL_CONFIG)
    expect(round?.grid?.length).toBe(GRID_CELLS)
    expect(round?.formation).toHaveLength(GENERAL_CONFIG.formation.slots)
    expect(round?.troops).toEqual(fresh.troops)
  })

  test("formationBlocker 講得出下一步做乜（三種情況）", () => {
    const fresh = createRoster(GENERAL_CONFIG)
    expect(formationBlocker(fresh, GENERAL_CONFIG)).toContain("校場")
    const broke = { ...fresh, troops: Object.fromEntries(GENERAL_CONFIG.troops.map((row) => [row.id, 0])) }
    expect(formationBlocker(broke, GENERAL_CONFIG)).toContain("徵兵")
    const noGeneral = { ...fresh, generals: [], activeId: null }
    expect(formationBlocker(noGeneral, GENERAL_CONFIG)).toContain("酒館")
    const auto = autoFormation(fresh, GENERAL_CONFIG)
    expect(formationBlocker(auto.state, GENERAL_CONFIG)).toBe("")
  })
})

/** 源碼級防再犯：這次真正的「點唔到」元兇係圖層遮罩，唔係狀態。 */
describe("HOTFIX-FORMATION-SYMPTOM：校場點擊鏈路", () => {
  const modal = readFileSync(new URL("../src/ui/city/CityModal.tsx", import.meta.url), "utf8")
  const screen = readFileSync(new URL("../src/ui/city/CityScreen.tsx", import.meta.url), "utf8")
  const drill = readFileSync(new URL("../src/ui/city/DrillPanel.tsx", import.meta.url), "utf8")

  test("彈窗層級要壓過左欄遮罩（z 28）與墨門卷宗（z 60）", () => {
    expect(modal).toContain("zIndex: 70")
    expect(modal).not.toContain("zIndex: 9,")
    // 左欄透明遮罩存在時，任何彈窗開啟都唔可以渲染它
    expect(screen).toContain("leftOpen && !drillOpen && !tavernOpen && !mapOpen")
  })

  test("開彈窗前一定收左欄（遮罩先消失）", () => {
    const closeFn = screen.slice(screen.indexOf("function closeModals()"), screen.indexOf("function openUpgrade"))
    expect(closeFn).toContain("setLeftOpen(false)")
    expect(closeFn).toContain("setDrillOpen(false)")
  })

  test("入校場自動選中主將（pickId → activeId → 首位），三功能齊備", () => {
    expect(drill).toContain("const [pickId, setPickId]")
    expect(drill).toContain("roster.generals.find((item) => item.id === pickId)")
    expect(drill).toContain("item.id === roster.activeId")
    expect(drill).toContain("drill_fill")
    expect(drill).toContain("補兵")
    expect(drill).toContain("全部遣返")
  })

  test("配兵滑桿／遣返／補滿／陣勢都帶 data-ui-id（WP-32 取消 12×8 手動格仔）", () => {
    expect(drill).toContain("drill_slider_")
    expect(drill).toContain("drill_input_")
    expect(drill).toContain("drill_assign_")
    expect(drill).toContain("drill_return_")
    expect(drill).toContain("data-ui-id=\"drill_fill\"")
    expect(drill).toContain("data-ui-id=\"drill_recall_all\"")
    expect(drill).toContain("drill_pref_")
    expect(drill.includes("drill_cell_")).toBe(false)
  })
})

/** 「內政」入口被頂部 HUD 蓋住撳唔到：三路可達都要守住。 */
describe("HOTFIX-LEFT-ENTRY：內政入口必可撳", () => {
  const screen = readFileSync(new URL("../src/ui/city/CityScreen.tsx", import.meta.url), "utf8")

  test("左上角入口層級要壓過一切 HUD（≥60），彈窗開住時讓位", () => {
    expect(screen).toContain("zIndex: 60")
    expect(screen).toContain("!leftOpen && !anyModalOpen")
    expect(screen).toContain("const anyModalOpen =")
  })

  test("抽屜自己帶收起掣，唔靠點空白遮罩", () => {
    expect(screen).toContain("data-ui-id=\"city_left_close\"")
  })

  test("窄屏底欄有常駐「內政」入口（唔受 HUD 遮擋）", () => {
    expect(screen).toContain('{ label: "內政", message: "MOCK_內政" }')
    expect(screen).toContain('if (message === "MOCK_內政") {')
  })
})
