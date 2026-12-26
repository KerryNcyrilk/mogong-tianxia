/**
 * 北門出戰補兵與戰場兵數回歸：
 * 空槽復用、既有槽加兵、四階段鎖、新檔名冊持久化、真實兵數與精神標籤。
 */
import { readFileSync, readdirSync, statSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import { aliveTroops, createBoard } from "../src/combat/board.ts"
import type { ProgressionInput } from "../src/config/progression.ts"
import { buildSquads, slotsToDeploy } from "../src/demo/squads.ts"
import { STAGE_FILE } from "../src/demo/stages.ts"
import { SANDBOX_UNITS } from "../src/sandbox/scenario.ts"
import { assignTroops, autoFormation, fillGeneral } from "../src/general/camp.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster, load as loadRoster } from "../src/general/engine.ts"
import { applyStartProfile, applyStartTroops } from "../src/general/startProfile.ts"
import type { RosterState } from "../src/general/types.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createState, load as loadInternal, tick } from "../src/internal/engine.ts"
import { persistPlayState } from "../src/ui/city/persist.ts"

const T0 = 1700000000000
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")
const read = (relative: string) => readFileSync(join(ROOT, relative), "utf8")

const STAGE_1: ProgressionInput = {
  govLevel: 1,
  clearedStages: [],
  claimedQuests: [],
  siegeClearedWaves: 0,
  prestige: 0,
  testUnlockAll: false,
}

function memoryStore(): Pick<Storage, "getItem" | "setItem"> {
  const map = new Map<string, string>()
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
  }
}

function emptySlot() {
  return { generalId: null, unit: null, count: 0 }
}

function troopSum(troops: Record<string, number>): number {
  return Object.values(troops).reduce((sum, value) => sum + Math.floor(value), 0)
}

function withBlade(count: number): RosterState {
  const state = createRoster(GENERAL_CONFIG, T0)
  const id = state.activeId ?? state.generals[0]!.id
  return {
    ...state,
    formation: state.formation.map((slot, index) => (index === 0 ? { generalId: id, unit: "blade", count } : { ...slot, ...emptySlot() })),
  }
}

describe("北門出戰補兵與戰場兵數", () => {
  it("單行補兵落在空槽 0..2，buildSquads 能派出 120 刀兵", () => {
    const base = applyStartTroops(createRoster(GENERAL_CONFIG, T0), { blade: 120 })
    const id = base.activeId ?? base.generals[0]!.id
    expect(base.formation).toHaveLength(3)
    expect(base.formation.every((slot) => !slot.generalId && !slot.unit)).toBe(true)

    const assigned = assignTroops(base, GENERAL_CONFIG, id, "blade", 120, -1)
    expect(assigned.ok).toBe(true)
    expect(assigned.state.formation).toHaveLength(3)
    expect(assigned.state.formation[0]).toMatchObject({ generalId: id, unit: "blade", count: 120 })
    expect(assigned.state.formation[1]?.generalId).toBeNull()
    expect(assigned.state.formation[2]?.generalId).toBeNull()

    const built = buildSquads(assigned.state, GENERAL_CONFIG, STAGE_FILE.stages[0]!, STAGE_FILE)
    expect(built.ok).toBe(true)
    expect(built.reason).not.toBe("empty-formation")
    expect(built.deployed[0]).toMatchObject({ slotIndex: 0, unit: "blade", count: 120 })
    expect(slotsToDeploy(assigned.state.formation, STAGE_FILE.attacker.positions.length)).toHaveLength(1)

    const parked = createRoster(GENERAL_CONFIG, T0)
    parked.formation = [emptySlot(), emptySlot(), emptySlot(), { generalId: id, unit: "blade", count: 120 }]
    const fromTail = buildSquads(parked, GENERAL_CONFIG, STAGE_FILE.stages[0]!, STAGE_FILE)
    expect(fromTail.ok).toBe(true)
    expect(fromTail.reason).not.toBe("empty-formation")
    expect(fromTail.deployed).toHaveLength(1)
    expect(fromTail.deployed[0]?.slotIndex).toBe(3)
    expect(fromTail.deployed[0]?.count).toBe(120)
    expect(fromTail.squads.find((squad) => squad.side === "attacker")).toMatchObject({
      x: STAGE_FILE.attacker.positions[0]!.x,
      y: STAGE_FILE.attacker.positions[0]!.y,
      count: 120,
    })

    const crowded = createRoster(GENERAL_CONFIG, T0)
    crowded.formation = ["blade", "bow", "shield", "halberd"].map((unit) => ({ generalId: id, unit, count: 40 }))
    const partial = buildSquads(crowded, GENERAL_CONFIG, STAGE_FILE.stages[0]!, STAGE_FILE)
    expect(partial.ok).toBe(true)
    expect(partial.deployed).toHaveLength(STAGE_FILE.attacker.positions.length)
    expect(partial.deployed.map((slot) => slot.slotIndex)).toEqual([0, 1, 2])
    expect(slotsToDeploy([emptySlot(), emptySlot(), emptySlot()], 3)).toHaveLength(0)
  })

  it("既有槽加兵把原兵數算回庫存，60 加池 60 補到 120 成功", () => {
    const base = createRoster(GENERAL_CONFIG, T0)
    const id = base.activeId ?? base.generals[0]!.id
    const first = assignTroops(base, GENERAL_CONFIG, id, "blade", 60, 0)
    expect(first.ok).toBe(true)
    const topped = { ...first.state, troops: { ...first.state.troops, blade: 60 } }
    const again = assignTroops(topped, GENERAL_CONFIG, id, "blade", 120, 0)
    expect(again.ok).toBe(true)
    expect(again.reason).not.toBe("not-enough-troops")
    expect(again.state.formation[0]?.count).toBe(120)
    expect(again.state.troops.blade).toBe(0)
  })

  it("校場與全部補兵、自動編隊遵守四階段鎖", () => {
    const base = applyStartTroops(createRoster(GENERAL_CONFIG, T0), { blade: 120, bow: 200, cavalry: 200, beast: 1 })
    const id = base.activeId ?? base.generals[0]!.id

    const bow = assignTroops(base, GENERAL_CONFIG, id, "bow", 60, -1, STAGE_1)
    expect(bow.ok).toBe(false)
    expect(bow.reason).toBe("locked")
    expect(bow.state.formation.every((slot) => !slot.unit)).toBe(true)

    const cavalry = assignTroops(base, GENERAL_CONFIG, id, "cavalry", 40, -1, STAGE_1)
    expect(cavalry.reason).toBe("locked")
    const beast = assignTroops(base, GENERAL_CONFIG, id, "beast", 1, -1, STAGE_1)
    expect(beast.reason).toBe("locked")

    const blade = assignTroops(base, GENERAL_CONFIG, id, "blade", 120, -1, STAGE_1)
    expect(blade.ok).toBe(true)
    expect(blade.state.formation.filter((slot) => slot.unit && slot.unit !== "blade")).toHaveLength(0)

    const filled = fillGeneral(base, id, GENERAL_CONFIG, STAGE_1)
    expect(filled.ok).toBe(true)
    expect(filled.state.formation.some((slot) => slot.unit === "blade" && slot.count > 0)).toBe(true)
    expect(filled.state.formation.some((slot) => slot.unit === "bow" || slot.unit === "cavalry" || slot.unit === "beast")).toBe(false)

    const lockedOnly = applyStartTroops(createRoster(GENERAL_CONFIG, T0), { bow: 200, cavalry: 200, beast: 1 })
    const skipped = fillGeneral(lockedOnly, id, GENERAL_CONFIG, STAGE_1)
    expect(skipped.ok).toBe(false)
    expect(skipped.state.formation.every((slot) => !slot.unit)).toBe(true)

    const auto = autoFormation(base, GENERAL_CONFIG, STAGE_1)
    expect(auto.ok).toBe(true)
    expect(auto.state.formation.filter((slot) => slot.unit).every((slot) => slot.unit === "blade")).toBe(true)
    const autoLocked = autoFormation(lockedOnly, GENERAL_CONFIG, STAGE_1)
    expect(autoLocked.placed).toBe(0)
    expect(autoLocked.state.formation.every((slot) => !slot.unit)).toBe(true)

    const drill = read("src/ui/city/DrillPanel.tsx")
    expect(drill).toContain("unitUnlockInfo")
    expect(drill).toContain("🔒")
    expect(drill).toContain('data-locked={locked ? "true" : "false"}')
    expect(drill).toContain("disabled={locked}")
    expect(drill).toContain("data-ui-id={`drill_lock_${row.id}`}")

    const cityDir = join(ROOT, "src/ui/city")
    const files: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name)
        if (statSync(path).isDirectory()) walk(path)
        else if (name.endsWith(".ts") || name.endsWith(".tsx")) files.push(path)
      }
    }
    walk(cityDir)
    for (const file of files) {
      const text = readFileSync(file, "utf8")
      expect(text.includes("rgba("), file).toBe(false)
      expect(text.includes("opacity"), file).toBe(false)
    }
  })

  it("新檔正式開局存檔後，內政自動存檔再重載仍是白手興家 0 兵（不倒灌 3961）", () => {
    const store = memoryStore()
    const started = applyStartProfile(createRoster(GENERAL_CONFIG, T0), createState(INTERNAL_CONFIG, T0), "formal")
    expect(started.roster.troops.blade).toBe(0)
    expect(troopSum(started.roster.troops)).toBe(0)
    persistPlayState(started.internal, started.roster, store)

    const ticked = tick(started.internal, INTERNAL_CONFIG, 15)
    persistPlayState(ticked, started.roster, store)

    const loaded = loadRoster(GENERAL_CONFIG, store)
    const internal = loadInternal(INTERNAL_CONFIG, store)
    expect(loaded).not.toBeNull()
    expect(internal).not.toBeNull()
    expect(loaded!.troops.blade).toBe(0)
    expect(troopSum(loaded!.troops)).toBe(0)
    for (const unit of ["halberd", "bow", "shield", "cavalry", "scholar", "beast"]) {
      expect(loaded!.troops[unit] ?? 0, unit).toBe(0)
    }

    const dumped = createRoster(GENERAL_CONFIG, T0)
    expect(troopSum(dumped.troops)).toBe(3961)

    const city = read("src/ui/city/CityScreen.tsx")
    expect(city).toContain("persistPlayState(internalRef.current, rosterRef.current)")
    expect(city).toContain("if (!boot.fresh) return")
    expect(city).toMatch(/ticks % 15 === 0\) \{\s*persistPlayState\(next, rosterRef\.current\)/)
  })

  it("戰場腳下與底部顯示真實兵數，不是 hp", () => {
    const stage = STAGE_FILE.stages[0]!
    for (const count of [120, 720] as const) {
      const roster = withBlade(count)
      const built = buildSquads(roster, GENERAL_CONFIG, stage, STAGE_FILE)
      expect(built.ok).toBe(true)
      const unit = createBoard(built.squads).units.find((item) => item.side === "attacker" && item.type === "blade")
      expect(unit).toBeDefined()
      expect(unit!.hpPer).toBe(SANDBOX_UNITS.blade.hpPer)
      expect(unit!.hp).toBe(count * SANDBOX_UNITS.blade.hpPer)
      expect(unit!.count).toBe(count)
      expect(aliveTroops(unit!)).toBe(count)
      expect(aliveTroops(unit!)).not.toBe(unit!.hp)
      expect(aliveTroops({ ...unit!, hp: unit!.hp / 2 })).toBe(count / 2)
      const oldFullCount = Math.max(1, Math.round(unit!.hp / Math.max(1, unit!.maxHp / 10)))
      expect(oldFullCount).toBe(10)
      expect(aliveTroops(unit!)).not.toBe(oldFullCount)
    }
    expect(aliveTroops({ hp: 0, count: 120, hpPer: 10 })).toBe(0)

    const view = read("src/ui/BattleView.tsx")
    const toSquad = view.slice(view.indexOf("function toSquad"), view.indexOf("const REASON_TEXT"))
    expect(toSquad).toContain("aliveTroops")
    expect(toSquad).not.toMatch(/\/\s*10/)
    expect(view).toContain('data-ui-id="battle_action_owner"')
    expect(view).toContain("{formatDamage(aliveTroops(shown))}/{formatDamage(shown.count)} 兵")
    expect(view).not.toMatch(/battle_action_owner[\s\S]{0,220}shown\.hp/)

    const canvas = read("src/ui/BattleCanvas.tsx")
    expect(canvas).toMatch(/text: formatDamage\(squad\.count\)/)
    expect(canvas).not.toMatch(/text: formatDamage\(squad\.hp\)/)
  })

  it("精神數值旁有可見「精神」標籤", () => {
    const view = read("src/ui/BattleView.tsx")
    expect(view).toContain('data-ui-id="battle_spirit_label"')
    expect(view).toMatch(/data-ui-id="battle_spirit_label"[^>]*>精神</)
    expect(view).toContain('data-ui-id="battle_spirit_value"')
    expect(view).toMatch(/data-ui-id="battle_spirit_value"[^>]*>\{spirit\}／\{spiritMax\}</)
    const labelAt = view.indexOf('data-ui-id="battle_spirit_label"')
    const valueAt = view.indexOf('data-ui-id="battle_spirit_value"')
    expect(labelAt).toBeGreaterThan(0)
    expect(valueAt).toBeGreaterThan(labelAt)
    expect(valueAt - labelAt).toBeLessThan(400)
  })
})
