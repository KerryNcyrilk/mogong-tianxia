import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
  SIEGE_25D_ASSET_SPECS,
  SIEGE_25D_LOSS_CAP_RATIO,
  SIEGE_25D_MAX_ALLIES,
  SIEGE_25D_TRAPS,
} from "../src/config/siege25dTypes.ts"
import {
  computeSiege25dCasualties,
  createSiege25dState,
  deploySiege25dReinforcement,
  orderSiege25dFocus,
  orderSiege25dMacro,
  orderSiege25dMove,
  retreatSiege25d,
  selectSiege25dSquad,
  settleSiege25d,
  siege25dDeconflictLabels,
  startSiege25d,
  stepSiege25d,
  triggerSiege25dTrap,
} from "../src/combat/siege25dEngine.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster, recruit } from "../src/general/engine.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createState } from "../src/internal/engine.ts"
import type { RosterState } from "../src/general/types.ts"

const ROOT = process.cwd()

function mockRoster(garrisonTroops: Record<string, number>, barrackTroops: Record<string, number>): RosterState {
  const base = createRoster(GENERAL_CONFIG, 0)
  const id = "g75_01"
  const seeded = { ...base, tavern: { ...base.tavern, offers: [id] } }
  const res = recruit(seeded, GENERAL_CONFIG, id, { coin: 9_999_999, jade: 9_999_999 }, 0)
  if (!res.ok) throw new Error(`recruit failed: ${res.reason}`)
  const withGen = res.state
  const g0 = withGen.generals[0]!
  return {
    ...withGen,
    formation: [],
    troops: { ...barrackTroops },
    shards: 0,
    defenseMedal: 0,
    northGateDefense: {
      garrisonGeneralId: g0.id,
      garrisonTroops: { ...garrisonTroops },
      defenseMedals: 0,
      lastAlertAt: 0,
      pendingAlert: null,
    },
    siege: { clearedWaves: 0, lastAt: 0 },
  }
}

function mockInternal() {
  return createState(INTERNAL_CONFIG, 0)
}

describe("北門告急 2.5D 輕量 RTS 守城引擎與紅線規範", () => {
  it("1) 開戰自動部署北門駐軍並支援小隊選取／移位／集火／全軍巨集指令", () => {
    const roster = mockRoster(
      { shield: 20, blade: 20, bow: 20 },
      { shield: 40, blade: 48, halberd: 20, bow: 20 },
    )
    let state = createSiege25dState({
      waveNumber: 2,
      gateLevel: 4,
      season: null,
      eventDefenseBonus: 0,
      roster,
      generalConfig: GENERAL_CONFIG,
    })

    expect(state.status).toBe("prep")
    expect(state.garrisonDeployedTotal).toBe(60)
    const allies = state.units.filter((u) => u.side === "ally")
    expect(allies.length).toBe(3)

    const second = allies[1]!
    state = selectSiege25dSquad(state, second.id)
    expect(state.selectedId).toBe(second.id)
    state = orderSiege25dMove(state, 4.2, 3.1)
    expect(state.units.find((u) => u.id === second.id)?.order).toBe("move")

    state = startSiege25d(state)
    expect(state.status).toBe("fighting")
    expect(state.wavesSpawned).toBe(1)
    const enemy = state.units.find((u) => u.side === "enemy")!
    state = orderSiege25dFocus(state, enemy.id)
    expect(state.units.find((u) => u.id === second.id)?.targetId).toBe(enemy.id)

    state = orderSiege25dMacro(state, "attackAll")
    expect(state.units.filter((u) => u.side === "ally").every((u) => u.order === "attackAll")).toBe(true)
    state = orderSiege25dMacro(state, "recallAll")
    expect(state.units.filter((u) => u.side === "ally").every((u) => u.order === "recall")).toBe(true)
  })

  it("2) 三大城防機關冷卻與效果生效", () => {
    const roster = mockRoster({ shield: 24, blade: 24 }, { blade: 48 })
    let state = createSiege25dState({
      waveNumber: 1,
      gateLevel: 3,
      season: null,
      eventDefenseBonus: 0,
      roster,
      generalConfig: GENERAL_CONFIG,
    })
    expect(SIEGE_25D_TRAPS.map((t) => t.name)).toEqual(["猛火油罐", "滾木礌石", "全軍鼓舞"])

    state = startSiege25d(state)
    const oil = triggerSiege25dTrap(state, "oil")
    expect(oil.ok).toBe(true)
    expect(oil.state.cooldowns.oil).toBe(18)
    expect(oil.state.projectiles.some((p) => p.kind === "oilJar")).toBe(true)
    expect(triggerSiege25dTrap(oil.state, "oil").ok).toBe(false)

    const log = triggerSiege25dTrap(oil.state, "log")
    expect(log.ok).toBe(true)
    expect(log.state.rollers.length).toBe(3)
    expect(log.state.cooldowns.log).toBe(15)

    const rally = triggerSiege25dTrap(log.state, "rally")
    expect(rally.ok).toBe(true)
    expect(rally.state.rallySec).toBe(8)
    expect(rally.state.cooldowns.rally).toBe(22)
  })

  it("3) 開閘急調援軍實扣徵兵營庫存且嚴格遵守 6 隊上限與全鏈路兵力守恆", () => {
    const roster = mockRoster(
      { shield: 20, blade: 20, halberd: 20, bow: 20, cavalry: 12 },
      { shield: 36, blade: 48, scholar: 10 },
    )
    let state = startSiege25d(
      createSiege25dState({
        waveNumber: 2,
        gateLevel: 4,
        season: null,
        eventDefenseBonus: 0,
        roster,
        generalConfig: GENERAL_CONFIG,
      }),
    )

    const addScholar = deploySiege25dReinforcement(state, "scholar")
    expect(addScholar.ok).toBe(true)
    expect(addScholar.dispatched).toBe(10)
    expect(addScholar.state.barrackTroops.scholar).toBe(0)
    expect(addScholar.state.units.filter((u) => u.side === "ally").length).toBe(SIEGE_25D_MAX_ALLIES)

    const rejectDiff = deploySiege25dReinforcement(addScholar.state, "shield")
    expect(rejectDiff.ok).toBe(false)
    expect(rejectDiff.state.barrackTroops.shield).toBe(36)

    const settled = settleSiege25d(retreatSiege25d(addScholar.state), roster, mockInternal(), INTERNAL_CONFIG, 123456)
    expect(settled.garrisonTotal + settled.returnedTotal + settled.woundedSavedTotal + settled.permLostTotal).toBe(
      settled.deployedTotal,
    )
    expect(settled.roster.troops.scholar).toBe(10)
  })

  it("4) 單場 30% 永久真損保護上限：全軍陣亡超出 30% 全數轉為傷兵退回徵兵營", () => {
    const roster = mockRoster({ shield: 50, blade: 50 }, { bow: 20 })
    let state = startSiege25d(
      createSiege25dState({
        waveNumber: 3,
        gateLevel: 4,
        season: null,
        eventDefenseBonus: 0,
        roster,
        generalConfig: GENERAL_CONFIG,
      }),
    )
    const re = deploySiege25dReinforcement(state, "bow")
    state = re.state
    expect(state.garrisonDeployedTotal + state.dispatchedTotal).toBe(120)

    state = {
      ...state,
      units: state.units.map((u) => (u.side === "ally" ? { ...u, hp: 0 } : u)),
    }
    const cas = computeSiege25dCasualties(state)
    expect(cas.deployedTotal).toBe(120)
    expect(cas.rawDeadTotal).toBe(120)
    expect(cas.permCap).toBe(Math.floor(120 * SIEGE_25D_LOSS_CAP_RATIO))
    expect(cas.permLostTotal).toBe(36)
    expect(cas.woundedSavedTotal).toBe(84)

    const settled = settleSiege25d(retreatSiege25d(state), roster, mockInternal(), INTERNAL_CONFIG, 999)
    expect(settled.permLostTotal).toBe(36)
    expect(settled.woundedSavedTotal).toBe(84)
    const afterBarrackTotal =
      (settled.roster.troops.shield ?? 0) + (settled.roster.troops.blade ?? 0) + (settled.roster.troops.bow ?? 0)
    expect(afterBarrackTotal).toBe(84)
  })

  it("5) 動態短名牌避讓消除橋頭近戰重疊且模擬可穩定步進", () => {
    const placed = siege25dDeconflictLabels([
      { id: 1, x: 400, y: 200, w: 46, h: 14 },
      { id: 2, x: 405, y: 202, w: 46, h: 14 },
      { id: 3, x: 402, y: 204, w: 46, h: 14 },
    ])
    for (let i = 0; i < placed.length; i += 1) {
      for (let j = i + 1; j < placed.length; j += 1) {
        const a = placed[i]!
        const b = placed[j]!
        const overlap = Math.abs(a.x - b.x) < (a.w + b.w) * 0.5 && Math.abs(a.y - b.y) < (a.h + b.h) * 0.5
        expect(overlap).toBe(false)
      }
    }

    const roster = mockRoster({ shield: 24, bow: 20 }, { blade: 24 })
    let state = startSiege25d(
      createSiege25dState({
        waveNumber: 1,
        gateLevel: 4,
        season: "winter",
        eventDefenseBonus: 0,
        roster,
        generalConfig: GENERAL_CONFIG,
      }),
    )
    for (let i = 0; i < 120; i += 1) state = stepSiege25d(state, 1 / 60)
    expect(state.elapsedSec).toBeGreaterThan(1.5)
    expect(Number.isFinite(state.wallHp)).toBe(true)
  })

  it("6) 美術資產落槽規格齊備且 UI 外殼零違規（零 rgba/opacity/combat/console）", () => {
    expect(SIEGE_25D_ASSET_SPECS.map((s) => s.filename)).toEqual([
      "north-gate-25d-bg.webp",
      "unit-ram-25d.webp",
      "unit-ladder-25d.webp",
      "unit-boss-qin-25d.webp",
      "unit-ally-guard-25d.webp",
    ])
    const modalSrc = readFileSync(join(ROOT, "src/ui/city/NorthGateSiege25dModal.tsx"), "utf8")
    expect(modalSrc).not.toContain("rgba(")
    expect(modalSrc).not.toContain("opacity")
    expect(modalSrc).not.toContain("/combat/")
    expect(modalSrc).not.toContain("console.")
    expect(modalSrc).not.toMatch(/#[0-9A-Fa-f]{3,8}/)

    const assetSrc = readFileSync(join(ROOT, "src/ui/city/skins/siege25d/siege25dAssets.ts"), "utf8")
    expect(assetSrc).not.toContain("rgba(")
    expect(assetSrc).not.toContain("opacity")
    expect(assetSrc).not.toContain("/combat/")
    expect(assetSrc).not.toMatch(/#[0-9A-Fa-f]{3,8}/)
  })
})
