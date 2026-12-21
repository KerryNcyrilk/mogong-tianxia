import { afterEach, describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { ALTAR_INCENSE, offerIncense } from "../src/config/altar.ts"
import { commandCapByUnit, general2009Of, SKILLS_2009, systemOf } from "../src/config/generals2009.ts"
import {
  MARKET_KEYS,
  MARKET_QUOTES,
  MARKET_ROUND_TRIP_FLOOR,
  effectiveRate,
  pairRate,
  tradeReceive,
  type MarketQuote,
} from "../src/config/market.ts"
import { loadMonarchBonus, saveMonarch } from "../src/config/monarch.ts"
import { facilityUnlockInfo } from "../src/config/progression.ts"
import { calcExpeditionSpiritCost, syncAltarAmplitude, syncSeasonBoost } from "../src/config/seasons.ts"
import { TUTORIAL_LAST_STEP, TUTORIAL_STEPS, tutorialGoalMet } from "../src/config/tutorial.ts"
import { createBoard } from "../src/combat/board.ts"
import { settleBattle } from "../src/demo/settle.ts"
import { buildSquads } from "../src/demo/squads.ts"
import { STAGE_FILE, stageById } from "../src/demo/stages.ts"
import { addDrops, lootOf, salvageItem, salvageUnequipped, takeOffGear, wearGear } from "../src/engine/lootTable.ts"
import { GEARS } from "../src/config/equipment30.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import {
  battleGeneral,
  createRoster,
  dayKey,
  deserialize as deserializeRoster,
  makeGeneral,
  refreshTavern,
  serialize as serializeRoster,
  setActive,
  setFormation,
} from "../src/general/engine.ts"
import { freeRefresh, jadeRefresh, paidRefresh } from "../src/general/tavernRefresh.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import {
  addResourceClamped,
  capOf,
  createState,
  resourceCapFor,
} from "../src/internal/engine.ts"
import { NEW_GAME_RESET_KEYS, resetNewGameProgress } from "../src/ui/city/newGameReset.ts"
import { exportSave, importSave } from "../src/ui/city/persist.ts"

const ROOT = join(__dirname, "..")
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8")
const T0 = Date.UTC(2026, 11, 20, 12, 0, 0)

function memStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial))
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  }
}

afterEach(() => {
  syncSeasonBoost(false)
  syncAltarAmplitude(0)
})

describe("swarm audit economy & progression fixes", () => {
  it("1. general/engine deserialize preserves forgeFavor and sanitizes numeric maps/fields", () => {
    const base = createRoster(GENERAL_CONFIG, T0)
    const raw = JSON.stringify({
      version: 1,
      state: {
        ...base,
        clock: -50,
        shards: -7,
        forgeFavor: 3.9,
        tavern: { day: "2026-12-20", offers: ["g75_01"], nextFreeAt: -10, paid: -3, pity: 4.8 },
        spirit: { g_mozi: -10, g_bad: Number.NaN, g_ok: 80.7 },
        training: { g_bad: -5, g_zero: 0, g_ok: T0 },
        trainPlan: { g_bad: -2, g_ok: 4.9 },
        tech: { t1: 2.9, t2: -1 },
        forge: { "E01#1": 5.2, "E02#2": -3 },
        bless: { "E01#1": 40.6, "E02#2": -10 },
        claims: { "0,0": T0, "1,0": -9 },
        siege: { clearedWaves: -2, lastAt: -99 },
      },
    })
    const loaded = deserializeRoster(raw, GENERAL_CONFIG)!
    expect(loaded.forgeFavor).toBe(3)
    expect(loaded.shards).toBe(0)
    expect(loaded.clock).toBe(0)
    expect(loaded.tavern).toEqual({ day: "20261220", offers: ["g75_01"], nextFreeAt: 0, paid: 0, pity: 4 })
    expect(loaded.spirit).toEqual({ g_mozi: 0, g_ok: 80 })
    expect(loaded.training).toEqual({ g_ok: T0 })
    expect(loaded.trainPlan).toEqual({ g_ok: 4 })
    expect(loaded.tech).toEqual({ t1: 2, t2: 0 })
    expect(loaded.forge).toEqual({ "E01#1": 5, "E02#2": 0 })
    expect(loaded.bless).toEqual({ "E01#1": 40, "E02#2": 0 })
    expect(loaded.claims).toEqual({ "0,0": T0 })
    expect(loaded.siege).toEqual({ clearedWaves: 0, lastAt: 0 })

    // Negative / null forgeFavor clamps to 0.
    const negFavor = deserializeRoster(JSON.stringify({ version: 1, state: { ...base, forgeFavor: -4 } }), GENERAL_CONFIG)!
    expect(negFavor.forgeFavor).toBe(0)
    const nullFavor = deserializeRoster(JSON.stringify({ version: 1, state: { ...base, forgeFavor: null } }), GENERAL_CONFIG)!
    expect(nullFavor.forgeFavor).toBe(0)
  })

  it("2. tutorialGoalMet rejects out-of-range steps (>10 / <1 / NaN) and text matches TUTORIAL_BUILD", () => {
    const doneRoster = {
      troops: { blade: 80 },
      formation: [{ generalId: "g_mozi", unit: "blade", count: 80 }],
    } as never
    const allLevels = { gov: 1, farm: 1, forest: 1, quarry: 1, mine: 1, house: 1, barrack: 1, drill: 1 }
    expect(tutorialGoalMet(TUTORIAL_LAST_STEP, allLevels, doneRoster)).toBe(true)
    expect(tutorialGoalMet(11, allLevels, doneRoster)).toBe(false)
    expect(tutorialGoalMet(99, allLevels, doneRoster)).toBe(false)
    expect(tutorialGoalMet(0, allLevels, doneRoster)).toBe(false)
    expect(tutorialGoalMet(Number.NaN, allLevels, doneRoster)).toBe(false)

    // Dialogue/hint cost strings match actual TUTORIAL_BUILD costs.
    expect(TUTORIAL_STEPS[0]!.hint).toContain("刀幣 140、木材 130")
    expect(TUTORIAL_STEPS[1]!.hint).toContain("刀幣 60、木材 55")
    expect(TUTORIAL_STEPS[2]!.hint).toContain("刀幣 60、木材 55")
    expect(TUTORIAL_STEPS[3]!.hint).toContain("刀幣 70、木材 60")
    expect(TUTORIAL_STEPS[4]!.hint).toContain("刀幣 70、木材 60")
    expect(TUTORIAL_STEPS[5]!.hint).toContain("刀幣 60、木材 55")
    expect(TUTORIAL_STEPS[6]!.hint).toContain("刀幣 90、木材 65")
    expect(TUTORIAL_STEPS[8]!.hint).toContain("刀幣 90、木材 65")
    expect(read("src/config/tutorial.ts")).not.toContain("完成八步")
    expect(read("src/config/tutorial.ts")).not.toContain("前往目標")
    expect(read("src/config/tutorial.ts")).not.toContain("刀幣 250、木材 200")
    expect(TUTORIAL_STEPS[7]!.hint).toContain("100")
    expect(TUTORIAL_STEPS[7]!.hint).toContain("徵兵 ×100")
    expect(TUTORIAL_STEPS[7]!.dialogue).toContain("確認徵召")
    expect(TUTORIAL_STEPS[7]!.hint).not.toContain("（80）")
    expect(TUTORIAL_STEPS[9]!.goal).toContain("100 刀兵")
    expect(TUTORIAL_STEPS[9]!.hint).toContain("（100）")
    expect(read("src/general/startProfile.ts")).toContain("糧900")
    expect(read("src/general/startProfile.ts")).toContain("引導完約刀3,660")
  })

  it("3. market enforces >= 1.05 round-trip fee floor under Altar Lv.5 + Autumn + event buff + Lv.15", () => {
    syncSeasonBoost(true)
    syncAltarAmplitude(5)
    const extremeQuotes: MarketQuote[] = [
      MARKET_QUOTES.find((q) => q.id === "q_wood_6")!, // 2.45
      MARKET_QUOTES.find((q) => q.id === "q_food_1")!, // 1.55
    ]
    for (const from of MARKET_KEYS) {
      for (const to of MARKET_KEYS) {
        if (from === to) continue
        const ab = pairRate(from, to, extremeQuotes, 15, "autumn", 1.5)
        const ba = pairRate(to, from, extremeQuotes, 15, "autumn", 1.5)
        expect(ab * ba).toBeGreaterThanOrEqual(MARKET_ROUND_TRIP_FLOOR - 1e-9)
        const mid = tradeReceive(1000, ab)
        const back = tradeReceive(mid, ba)
        expect(back).toBeLessThan(1000)
      }
    }
    // Single-resource effectiveRate also respects the same floor under stacked buffs.
    expect(effectiveRate("food", extremeQuotes, 15, "autumn", 1.5)).toBeGreaterThanOrEqual(
      (1.55 * Math.sqrt(MARKET_ROUND_TRIP_FLOOR)) / 2 - 1e-9,
    )
    // Directional advantage stays visible: expensive wood -> cheap food costs less wood than reverse.
    expect(pairRate("wood", "food", extremeQuotes, 15, "autumn", 1.25)).toBeLessThan(
      pairRate("food", "wood", extremeQuotes, 15, "autumn", 1.25),
    )
  })

  it("4. tavern.day is unified to YYYYMMDD and normalizes legacy YYYY-MM-DD on reload", () => {
    const base = createRoster(GENERAL_CONFIG, T0)
    const expectedDay = dayKey(T0)
    expect(expectedDay).toMatch(/^\d{8}$/)

    const f = freeRefresh(base, GENERAL_CONFIG, T0, 5)!
    expect(f.tavern.day).toBe(expectedDay)
    const p = paidRefresh(base, GENERAL_CONFIG, T0, 5)
    expect(p.state.tavern.day).toBe(expectedDay)
    const j = jadeRefresh(base, GENERAL_CONFIG, T0, 5)
    expect(j.state.tavern.day).toBe(expectedDay)

    // Legacy YYYY-MM-DD save survives deserialize + refreshTavern without wiping offers/pity.
    const legacyDay = `${expectedDay.slice(0, 4)}-${expectedDay.slice(4, 6)}-${expectedDay.slice(6, 8)}`
    const saved = JSON.stringify({
      version: 1,
      state: {
        ...p.state,
        tavern: { ...p.state.tavern, day: legacyDay, pity: 7, paid: 7 },
      },
    })
    const loaded = deserializeRoster(saved, GENERAL_CONFIG)!
    expect(loaded.tavern.day).toBe(expectedDay)
    const afterRefresh = refreshTavern(loaded, GENERAL_CONFIG, T0, 5)
    expect(afterRefresh.tavern.offers).toEqual(p.state.tavern.offers)
    expect(afterRefresh.tavern.pity).toBe(7)
    expect(afterRefresh.tavern.paid).toBe(7)
  })

  it("5. monarch govLevelFromStorage reads wrapped state.levels.gov and flat levels.gov", () => {
    const wrapped = memStorage()
    saveMonarch({ name: "禽滑釐", avatarId: "g75_02", system: "commander" }, wrapped)
    wrapped.setItem("mogong.internal.v1", JSON.stringify({ version: 1, state: { levels: { gov: 16 } } }))
    expect(loadMonarchBonus(wrapped).troopAttackMul).toBeCloseTo(1.08, 5)

    const flat = memStorage()
    saveMonarch({ name: "禽滑釐", avatarId: "g75_02", system: "commander" }, flat)
    flat.setItem("mogong.internal.v1", JSON.stringify({ levels: { gov: 10 } }))
    expect(loadMonarchBonus(flat).troopAttackMul).toBeCloseTo(1.06, 5)
  })

  it("6. calcExpeditionSpiritCost obeys altar-gated getSeasonModifiers", () => {
    syncSeasonBoost(false)
    expect(calcExpeditionSpiritCost(40, "summer")).toBe(40)
    syncSeasonBoost(true)
    syncAltarAmplitude(1)
    expect(calcExpeditionSpiritCost(40, "summer")).toBe(34)
    syncAltarAmplitude(5)
    expect(calcExpeditionSpiritCost(40, "summer")).toBe(Math.round(40 * (1 - 0.15 * 1.6)))
  })

  it("7. generals2009 applies techMul with drillLevel and routes Dark Gold exclusive skills into battle", () => {
    expect(commandCapByUnit(8, 1.15, 1).blade).toBe(Math.floor(120 * 1.15))
    expect(commandCapByUnit(8, 1.2, 5).cavalry).toBe(Math.floor(300 * 1.2))

    const mozi = makeGeneral("g75_01", GENERAL_CONFIG, T0)!
    expect(general2009Of(mozi, GENERAL_CONFIG).skills[0]?.id).toBe("dg_jianai")
    const white = makeGeneral("g75_75", GENERAL_CONFIG, T0)!
    expect(general2009Of(white, GENERAL_CONFIG).skills).toEqual(SKILLS_2009[systemOf(white.archetype)])

    const roster = { ...createRoster(GENERAL_CONFIG, T0), generals: [mozi], activeId: mozi.id }
    const bg = battleGeneral(roster, mozi.id, GENERAL_CONFIG)!
    expect(bg.skills.some((s) => s.id === "dg_jianai")).toBe(true)
  })

  it("8. addResourceClamped & settleBattle respect WP-60C caps while keeping legacy over-cap values", () => {
    const base = createState(INTERNAL_CONFIG, T0)
    const lv1CoinCap = resourceCapFor(base, INTERNAL_CONFIG, "coin")
    expect(capOf(INTERNAL_CONFIG.resources.find((d) => d.key === "coin")!, base)).toBe(lv1CoinCap)

    const nearCap = { ...base, resources: { ...base.resources, coin: lv1CoinCap - 100 } }
    expect(addResourceClamped(nearCap, { coin: 500 }, INTERNAL_CONFIG).resources.coin).toBe(lv1CoinCap)

    const overCap = { ...base, resources: { ...base.resources, coin: lv1CoinCap + 250 } }
    expect(addResourceClamped(overCap, { coin: 500 }, INTERNAL_CONFIG).resources.coin).toBe(lv1CoinCap + 250)

    const rosterBase = createRoster(GENERAL_CONFIG, T0)
    const formed = setFormation(rosterBase, GENERAL_CONFIG, 0, rosterBase.generals[0]!.id, "blade", 400).state
    // WP-62A 只對 S1–S3 首通／重打加發資源禮包（可超倉）；此處改用 S4 驗證一般關卡仍受倉容封頂。
    const stage = stageById("s_hangu")!
    const built = buildSquads(formed, GENERAL_CONFIG, stage, STAGE_FILE)
    const board = { ...createBoard(built.squads), over: "attacker" as const }
    const settled = settleBattle({
      board,
      roster: formed,
      internal: nearCap,
      config: GENERAL_CONFIG,
      internalConfig: INTERNAL_CONFIG,
      stage,
      file: STAGE_FILE,
      deployed: built.deployed,
    })
    expect(settled.report.lootCoin).toBeGreaterThan(100)
    expect(settled.internal.resources.coin).toBe(lv1CoinCap)
  })

  it("9. persist.importSave deserializes & sanitizes malformed/negative/null fields", () => {
    expect(importSave("not-base64")).toBeNull()
    const badShape = btoa(unescape(encodeURIComponent(JSON.stringify({ internal: { schema: 1 }, roster: [] }))))
    expect(importSave(badShape)).toBeNull()

    const internal = createState(INTERNAL_CONFIG, T0)
    const roster = createRoster(GENERAL_CONFIG, T0)
    const code = exportSave(
      {
        ...internal,
        morale: 999,
        clock: -20,
        resources: { ...internal.resources, coin: -50, food: Number.NaN as unknown as number },
      },
      {
        ...roster,
        forgeFavor: -3,
        shards: -9,
      },
    )
    const imported = importSave(code)!
    expect(imported).not.toBeNull()
    expect(imported.internal.resources.coin).toBe(0)
    expect(imported.internal.resources.food).toBe(0)
    expect(imported.internal.morale).toBe(INTERNAL_CONFIG.morale.max)
    expect(imported.internal.clock).toBe(0)
    expect(imported.roster.forgeFavor).toBe(0)
    expect(imported.roster.shards).toBe(0)
  })

  it("10. altar cap guard, progression WP-85 steps, newGameReset, garrison/training guards, loot uid preservation", () => {
    // 10a: offerIncense refuses when already full and deducts 0
    const altarFull = {
      ...createState(INTERNAL_CONFIG, T0),
      altarBuilt: true,
      altarLevel: 4,
      altarIncense: ALTAR_INCENSE.full,
      resources: { ...createState(INTERNAL_CONFIG, T0).resources, food: 5000 },
    }
    const offered = offerIncense(altarFull, "food")
    expect(offered.ok).toBe(false)
    expect(offered.gained).toBe(0)
    expect(offered.state.resources.food).toBe(5000)

    // 10b: progression WP-85 steps & no dead if (gov < 1)
    expect(read("src/config/progression.ts")).not.toContain("if (gov < 1)")
    const stepBase = { govLevel: 1, tutorialCompleted: false, testUnlockAll: false }
    expect(facilityUnlockInfo("forest", { ...stepBase, tutorialStep: 2 }).unlocked).toBe(false)
    expect(facilityUnlockInfo("forest", { ...stepBase, tutorialStep: 3 }).unlocked).toBe(true)
    expect(facilityUnlockInfo("house", { ...stepBase, tutorialStep: 5 }).unlocked).toBe(false)
    expect(facilityUnlockInfo("house", { ...stepBase, tutorialStep: 6 }).unlocked).toBe(true)
    expect(facilityUnlockInfo("barrack", { ...stepBase, tutorialStep: 6 }).unlocked).toBe(false)
    expect(facilityUnlockInfo("barrack", { ...stepBase, tutorialStep: 7 }).unlocked).toBe(true)
    expect(facilityUnlockInfo("drill", { ...stepBase, tutorialStep: 8 }).unlocked).toBe(false)
    expect(facilityUnlockInfo("drill", { ...stepBase, tutorialStep: 9 }).unlocked).toBe(true)

    // 10c: newGameReset clears mg_dev_overrides_v1, monarchBladeBonus, heroineTutorial
    expect(NEW_GAME_RESET_KEYS).toContain("mg_dev_overrides_v1")
    expect(NEW_GAME_RESET_KEYS).toContain("mogong.monarchBladeBonus.v1")
    expect(NEW_GAME_RESET_KEYS).toContain("mogong.battle.heroineTutorial.v1")
    const store = memStorage({
      mg_dev_overrides_v1: '{"dropRateMult":5}',
      "mogong.monarchBladeBonus.v1": "1",
      "mogong.battle.heroineTutorial.v1": "1",
    })
    resetNewGameProgress(store)
    expect(store.getItem("mg_dev_overrides_v1")).toBeNull()
    expect(store.getItem("mogong.monarchBladeBonus.v1")).toBeNull()
    expect(store.getItem("mogong.battle.heroineTutorial.v1")).toBeNull()

    // 10d: setActive / setFormation reject garrisoned & training generals
    const r0 = createRoster(GENERAL_CONFIG, T0)
    const extra = makeGeneral("g75_02", GENERAL_CONFIG, T0)!
    const r2 = {
      ...r0,
      generals: [...r0.generals, extra],
      training: { [extra.id]: T0 },
    }
    expect(setActive(r2, extra.id)).toMatchObject({ ok: false, reason: "in-training" })
    expect(setFormation(r2, GENERAL_CONFIG, 0, extra.id, "blade", 50)).toMatchObject({ ok: false, reason: "in-training" })
    const rGarrison = {
      ...r0,
      generals: [...r0.generals, extra],
      northGateDefense: { ...r0.northGateDefense!, garrisonGeneralId: extra.id },
    }
    expect(setActive(rGarrison, extra.id)).toMatchObject({ ok: false, reason: "garrisoned" })
    expect(setFormation(rGarrison, GENERAL_CONFIG, 0, extra.id, "blade", 50)).toMatchObject({ ok: false, reason: "garrisoned" })

    // 10e: lootTable preserves uid across wearGear / swap / takeOffGear / reload & allows salvaging spare copy
    const weaponA = GEARS.find((g) => g.slot === "weapon" && g.tier === "white")!
    const weaponB = GEARS.find((g) => g.slot === "weapon" && g.eid !== weaponA.eid)!
    let lootState = createRoster(GENERAL_CONFIG, T0)
    const gid = lootState.generals[0]!.id
    lootState = { ...lootState, loot: addDrops(lootOf(lootState), [weaponA.eid, weaponA.eid, weaponB.eid]) }
    const [copy1, copy2] = lootOf(lootState).items
    lootState = { ...lootState, forge: { [copy1!.uid]: 7 }, bless: { [copy1!.uid]: 45 } }

    const wornA = wearGear(lootState, gid, weaponA.eid)
    // Spare copy (same eid, different uid) can be salvaged individually or via bulk salvage.
    const salvaged = salvageItem(wornA, copy2!.uid)
    expect(salvaged.ok).toBe(true)
    const wornA2 = wearGear({ ...lootState }, gid, weaponA.eid)
    expect(salvageUnequipped(wornA2, ["white"]).count).toBeGreaterThanOrEqual(1)
    expect(lootOf(salvageUnequipped(wornA2, ["white"]).state).items.some((i) => i.uid === copy2!.uid)).toBe(false)

    // Persist through save/deserialize, then swap and take off: copy1 uid must stay intact!
    const reloaded = deserializeRoster(serializeRoster(wornA), GENERAL_CONFIG)!
    const swapped = wearGear(reloaded, gid, weaponB.eid)
    expect(lootOf(swapped).items.some((i) => i.uid === copy1!.uid)).toBe(true)
    expect(swapped.forge?.[copy1!.uid]).toBe(7)
    expect(swapped.bless?.[copy1!.uid]).toBe(45)

    const backOn = wearGear(swapped, gid, weaponA.eid)
    const takenOff = takeOffGear(backOn, gid, "weapon")
    expect(lootOf(takenOff).items.some((i) => i.uid === copy1!.uid)).toBe(true)
  })
})
