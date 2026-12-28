import { readFileSync, readdirSync, statSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { beforeEach, describe, expect, it } from "vitest"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createRoster, deserialize as deserializeRoster, recruit, serialize as serializeRoster } from "../src/general/engine.ts"
import { createState, deserialize as deserializeInternal, serialize as serializeInternal } from "../src/internal/engine.ts"
import { applyStartProfile, seedStartProfile } from "../src/general/startProfile.ts"
import { assignToSlot, lineupIds } from "../src/general/lineup.ts"
import { assignTroops, autoFormation, dismiss, fillGeneral, trainStart } from "../src/general/camp.ts"
import { itemCount } from "../src/general/treasury.ts"
import { GEARS, MOSHOU_GEARS, gearOf } from "../src/config/equipment30.ts"
import { wearGear } from "../src/engine/lootTable.ts"
import { resetVfxFlagsForTest, setVfxFlag } from "../src/config/vfxFlags.ts"
import {
  NORTH_GATE_ALERT_COOLDOWN_MS,
  NORTH_GATE_TROOP_UNITS,
  adjustGarrisonTroop,
  assignGarrisonGeneral,
  avoidNorthGateSiege,
  calcGarrisonPower,
  canTriggerNorthGateAlert,
  garrisonTroopsTotal,
  getNorthGateAlertTier,
  isGeneralInExpeditionSlots,
  northGateCooldownRemainMs,
  northGateDefenseOf,
  realtimeWallMaxHp,
  recallAllGarrisonTroops,
  rollNorthGateAlert,
  setGarrisonTroopCount,
  withdrawGarrisonGeneral,
} from "../src/config/northGateDefense.ts"
import {
  PATROL_EVENTS,
  applyPatrolSettlement,
  pickPatrolEvent,
  resolvePatrolEvent,
} from "../src/config/northGatePatrol.ts"
import {
  MOSHOU_FORGE_HINT,
  MOSHOU_FORGE_RECIPES,
  craftMoshouItem,
} from "../src/config/moshouForge.ts"
import {
  SIEGE_MECHANISMS,
  createRealtimeSiegeState,
  dispatchReinforcement,
  retreatRealtimeSiege,
  settleRealtimeSiege,
  stepRealtimeSiege,
  triggerSiegeMechanism,
} from "../src/combat/realtimeSiege.ts"
import {
  createRealtimeSiegeVfxState,
  emitRealtimeSiegeVfx,
  stepRealtimeSiegeVfx,
} from "../src/vfx/realtimeSiegeVfx.ts"
import type { ProgressionInput } from "../src/config/progression.ts"

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const readSrc = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8")
const T0 = 1_800_000_000_000

const STAGE2_PROG: ProgressionInput = {
  govLevel: 3,
  clearedStages: ["s_yecun"],
  claimedQuests: ["Q01", "Q02", "Q03"],
  siegeClearedWaves: 0,
  levels: { tavern: 1 },
  prestige: 200,
  tutorialStep: 5,
  tutorialCompleted: true,
  testUnlockAll: false,
}

const STAGE1_LOCKED_GATE: ProgressionInput = {
  govLevel: 1,
  clearedStages: [],
  claimedQuests: [],
  siegeClearedWaves: 0,
  prestige: 0,
  tutorialStep: 5,
  tutorialCompleted: true,
  testUnlockAll: false,
}

function ensureStorage(): void {
  const g = globalThis as unknown as { localStorage?: Storage }
  if (g.localStorage) return
  const map = new Map<string, string>()
  g.localStorage = {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => {
      map.delete(k)
    },
    setItem: (k: string, v: string) => {
      map.set(k, v)
    },
  }
}

function rosterWithGenerals(extraIds: string[]) {
  let state = createRoster(GENERAL_CONFIG, T0)
  state = {
    ...state,
    tavern: { ...state.tavern, offers: [...extraIds] },
  }
  for (const id of extraIds) {
    const res = recruit(state, GENERAL_CONFIG, id, { coin: 9_999_999, jade: 9_999_999 }, T0)
    if (!res.ok) throw new Error(`recruit failed: ${id} ${res.reason}`)
    state = res.state
  }
  return state
}

function totalArmy(state: ReturnType<typeof createRoster>): number {
  const barrack = Object.values(state.troops).reduce((s, n) => s + Math.max(0, Math.floor(n ?? 0)), 0)
  const form = (state.formation ?? []).reduce((s, cell) => s + Math.max(0, Math.floor(cell?.count ?? 0)), 0)
  const garrison = garrisonTroopsTotal(state.northGateDefense?.garrisonTroops)
  return barrack + form + garrison
}

describe("WP-49A 北門駐防、嚴格互斥、兵力守恆與動態 4 檔警戒", () => {
  beforeEach(() => {
    ensureStorage()
    localStorage.clear()
    resetVfxFlagsForTest()
  })

  it("1) 駐防武將與左下 4 出征格／編隊／修煉嚴格互斥，可隨時撤回或替換", () => {
    // 官府 Lv.3 開放 3 個出征位；前 3 名佔出征格，第 4 名為閒置將領
    const state = rosterWithGenerals(["g75_01", "g75_02", "g75_03", "g75_04"])
    const gen0 = state.generals[0]!.id
    const gen1 = state.generals[1]!.id
    const genIdleA = state.generals[3]!.id
    const genIdleB = state.generals[4]!.id

    expect(isGeneralInExpeditionSlots(state, gen0, 200, STAGE2_PROG)).toBe(true)
    expect(isGeneralInExpeditionSlots(state, gen1, 200, STAGE2_PROG)).toBe(true)
    expect(isGeneralInExpeditionSlots(state, genIdleA, 200, STAGE2_PROG)).toBe(false)

    // WP-63C：出戰中武將可一鍵「調離並駐守」——自動移出出戰格、殘兵退回、即時指派。
    const dispatched = assignGarrisonGeneral(state, gen0, 200, STAGE2_PROG)
    expect(dispatched.ok).toBe(true)
    expect(dispatched.state.northGateDefense?.garrisonGeneralId).toBe(gen0)
    expect(lineupIds(dispatched.state, 200, STAGE2_PROG)).not.toContain(gen0)
    expect(dispatched.state.lineup?.includes(gen0) ?? false).toBe(false)

    // 修煉中武將不可派駐
    const trained = trainStart(state, genIdleA, 4, T0)
    expect(trained.ok).toBe(true)
    const blockedTrain = assignGarrisonGeneral(trained.state, genIdleA, 200, STAGE2_PROG)
    expect(blockedTrain.ok).toBe(false)
    expect(blockedTrain.reason).toBe("in-training")

    // 閒置武將成功派駐北門
    const assigned = assignGarrisonGeneral(state, genIdleA, 200, STAGE2_PROG)
    expect(assigned.ok).toBe(true)
    expect(assigned.state.northGateDefense?.garrisonGeneralId).toBe(genIdleA)
    expect(lineupIds(assigned.state, 2000)).not.toContain(genIdleA)

    // 駐防中武將不可調入出戰格、不可校場編隊／補兵／派遣修煉
    expect(assignToSlot(assigned.state, genIdleA, 0, 2000, STAGE2_PROG).reason).toBe("garrisoned")
    expect(assignTroops(assigned.state, GENERAL_CONFIG, genIdleA, "blade", 50, 0).reason).toBe("garrisoned")
    expect(fillGeneral(assigned.state, genIdleA, GENERAL_CONFIG).reason).toBe("garrisoned")
    expect(trainStart(assigned.state, genIdleA, 4, T0).reason).toBe("garrisoned")

    // autoFormation 亦不得抓取駐防武將
    const auto = autoFormation(assigned.state, GENERAL_CONFIG)
    expect(auto.state.formation.some((slot) => slot.generalId === genIdleA)).toBe(false)

    // 可替換為另一名閒置武將或撤回
    const swapped = assignGarrisonGeneral(assigned.state, genIdleB, 200, STAGE2_PROG)
    expect(swapped.ok).toBe(true)
    expect(swapped.state.northGateDefense?.garrisonGeneralId).toBe(genIdleB)
    expect(assignToSlot(swapped.state, genIdleA, 0, 2000, STAGE2_PROG).ok).toBe(true)

    const withdrawn = withdrawGarrisonGeneral(swapped.state, false)
    expect(withdrawn.ok).toBe(true)
    expect(withdrawn.state.northGateDefense?.garrisonGeneralId).toBeNull()
  })

  it("2) 7 兵種撥入與撤回嚴格遵守全鏈路兵力守恆（無刷兵、無負數、解僱同步退兵）", () => {
    const base = rosterWithGenerals(["g75_01", "g75_02", "g75_03"])
    // 官府 Lv.3 出征位 3 格：前 3 名在陣，取第 4 名為閒置將領
    const genIdle = base.generals[3]!.id
    const startTotal = totalArmy(base)

    let working = assignGarrisonGeneral(base, genIdle, 200, STAGE2_PROG).state
    expect(totalArmy(working)).toBe(startTotal)

    // 撥入與超額防護
    const over = setGarrisonTroopCount(working, "blade", 999_999)
    expect(over.ok).toBe(false)
    expect(over.reason).toBe("not-enough-troops")
    expect(setGarrisonTroopCount(working, "blade", Number.NaN).ok).toBe(false)

    for (const unit of NORTH_GATE_TROOP_UNITS) {
      const avail = working.troops[unit] ?? 0
      const take = Math.min(avail, unit === "beast" ? 1 : 30)
      if (take <= 0) continue
      const adj = adjustGarrisonTroop(working, unit, take)
      expect(adj.ok).toBe(true)
      working = adj.state
      expect(totalArmy(working)).toBe(startTotal)
      expect(working.troops[unit]).toBe(avail - take)
    }

    // 單兵種減兵退回徵兵營
    const bladeBefore = working.troops.blade ?? 0
    const sub = adjustGarrisonTroop(working, "blade", -12)
    expect(sub.ok).toBe(true)
    working = sub.state
    expect(working.troops.blade).toBe(bladeBefore + 12)
    expect(totalArmy(working)).toBe(startTotal)

    // 解僱駐防武將時，駐軍必全數安全退回徵兵營，總兵力恆等
    const dismissed = dismiss(working, genIdle, GENERAL_CONFIG)
    expect(dismissed.ok).toBe(true)
    expect(dismissed.state.northGateDefense?.garrisonGeneralId).toBeNull()
    expect(garrisonTroopsTotal(dismissed.state.northGateDefense?.garrisonTroops)).toBe(0)
    expect(totalArmy(dismissed.state)).toBe(startTotal)

    // 一鍵全部撤回
    let again = assignGarrisonGeneral(base, genIdle, 200, STAGE2_PROG).state
    again = adjustGarrisonTroop(again, "bow", 40).state
    const recalled = recallAllGarrisonTroops(again)
    expect(recalled.returned).toBe(40)
    expect(totalArmy(recalled.state)).toBe(startTotal)
    expect(garrisonTroopsTotal(recalled.state.northGateDefense?.garrisonTroops)).toBe(0)
  })

  it("3) 4 檔動態風險機率、>=120 分鐘冷卻與自動觸發安全守衛", () => {
    expect(getNorthGateAlertTier(null, { blade: 200 })).toMatchObject({
      label: "空虛告警",
      siegePct: 70,
      patrolPct: 10,
      peacePct: 20,
    })
    expect(getNorthGateAlertTier("g75_01", {})).toMatchObject({
      label: "空虛告警",
      siegePct: 70,
      patrolPct: 10,
      peacePct: 20,
    })
    expect(getNorthGateAlertTier("g75_01", { blade: 49 })).toMatchObject({
      label: "防務薄弱",
      siegePct: 45,
      patrolPct: 40,
      peacePct: 15,
    })
    expect(getNorthGateAlertTier("g75_01", { blade: 50 })).toMatchObject({
      label: "戒備森嚴",
      siegePct: 25,
      patrolPct: 60,
      peacePct: 15,
    })
    expect(getNorthGateAlertTier("g75_01", { blade: 150 })).toMatchObject({
      label: "固若金湯",
      siegePct: 10,
      patrolPct: 75,
      peacePct: 15,
    })

    const fortified = getNorthGateAlertTier("g75_01", { blade: 180 })
    expect(rollNorthGateAlert(fortified, () => 0.05)).toBe("siege")
    expect(rollNorthGateAlert(fortified, () => 0.50)).toBe("patrol")
    expect(rollNorthGateAlert(fortified, () => 0.90)).toBe("peace")

    expect(NORTH_GATE_ALERT_COOLDOWN_MS).toBe(120 * 60 * 1000)
    const justTriggered = { garrisonGeneralId: null, garrisonTroops: {}, defenseMedals: 0, lastAlertAt: T0, pendingAlert: null }
    expect(northGateCooldownRemainMs(justTriggered, T0 + 60_000)).toBe(NORTH_GATE_ALERT_COOLDOWN_MS - 60_000)
    expect(
      canTriggerNorthGateAlert({
        defense: justTriggered,
        progression: STAGE2_PROG,
        nowMs: T0 + NORTH_GATE_ALERT_COOLDOWN_MS - 1,
        anyModalOpen: false,
        tutorialActive: false,
        inBattle: false,
        isFreshStart: false,
      }),
    ).toBe(false)

    // 滿 120 分鐘且北門已解鎖、無阻塞時允許觸發；新檔／引導／未解鎖／彈窗阻塞全部擋下
    const ready = { ...justTriggered, lastAlertAt: T0 - NORTH_GATE_ALERT_COOLDOWN_MS }
    expect(
      canTriggerNorthGateAlert({
        defense: ready,
        progression: STAGE2_PROG,
        nowMs: T0,
        anyModalOpen: false,
        tutorialActive: false,
        inBattle: false,
        isFreshStart: false,
        gateLevel: 2,
      }),
    ).toBe(true)
    // WP-59C：北門塔只 Lv.1 時嚴格不得觸發告急
    expect(
      canTriggerNorthGateAlert({
        defense: ready,
        progression: STAGE2_PROG,
        nowMs: T0,
        anyModalOpen: false,
        tutorialActive: false,
        inBattle: false,
        isFreshStart: false,
        gateLevel: 1,
      }),
    ).toBe(false)
    expect(
      canTriggerNorthGateAlert({
        defense: ready,
        progression: STAGE1_LOCKED_GATE,
        nowMs: T0,
        anyModalOpen: false,
        tutorialActive: false,
        inBattle: false,
        isFreshStart: false,
      }),
    ).toBe(false)
    expect(
      canTriggerNorthGateAlert({
        defense: ready,
        progression: STAGE2_PROG,
        nowMs: T0,
        anyModalOpen: false,
        tutorialActive: true,
        inBattle: false,
        isFreshStart: false,
      }),
    ).toBe(false)
    expect(
      canTriggerNorthGateAlert({
        defense: ready,
        progression: STAGE2_PROG,
        nowMs: T0,
        anyModalOpen: false,
        tutorialActive: false,
        inBattle: false,
        isFreshStart: true,
      }),
    ).toBe(false)

    // 白手興家與 ?dev=1 預設開局皆設定冷卻起始於開局時刻，避免開局首屏彈窗破壞 QA
    const formal = applyStartProfile(createRoster(GENERAL_CONFIG, T0), createState(INTERNAL_CONFIG, T0), "formal")
    expect(formal.roster.northGateDefense?.lastAlertAt).toBe(T0)
    const devSeed = seedStartProfile("dev", GENERAL_CONFIG, INTERNAL_CONFIG)
    expect(devSeed.roster.northGateDefense?.lastAlertAt).toBeGreaterThan(0)
  })

  it("4) 至少 6 件正式書面語繁中巡城攔截事件與純函式結算／守恆輕損", () => {
    expect(PATROL_EVENTS.length).toBeGreaterThanOrEqual(6)
    const cantoneseRegex = /[唔嘅嘢喺咗啲佢咁睇晒]/
    for (const ev of PATROL_EVENTS) {
      expect(ev.title.length).toBeGreaterThan(2)
      expect(ev.flavor.length).toBeGreaterThan(8)
      expect(`${ev.title}${ev.flavor}${ev.reportWin}${ev.reportDraw}`).not.toMatch(cantoneseRegex)
    }

    const picked = pickPatrolEvent(() => 0.25)
    const resolvedWin = resolvePatrolEvent(2000, picked, () => 0.1)
    expect(resolvedWin.success).toBe(true)
    expect(resolvedWin.medalsEarned).toBeGreaterThan(0)

    const baseRoster = rosterWithGenerals(["g75_01", "g75_02"])
    const genIdle = baseRoster.generals[2]!.id
    let r = assignGarrisonGeneral(baseRoster, genIdle, 200, STAGE2_PROG).state
    r = setGarrisonTroopCount(r, "blade", 120).state
    const internal = createState(INTERNAL_CONFIG, T0)
    const settled = applyPatrolSettlement(r, internal, INTERNAL_CONFIG, resolvedWin, T0 + 5000)

    expect(settled.roster.northGateDefense?.defenseMedals).toBe(resolvedWin.medalsEarned)
    expect(settled.roster.defenseMedal).toBe(resolvedWin.medalsEarned)
    expect(settled.roster.northGateDefense?.pendingAlert).toBeNull()
    expect(settled.roster.northGateDefense?.lastAlertAt).toBe(T0 + 5000)
    const remainingGarrison = garrisonTroopsTotal(settled.roster.northGateDefense?.garrisonTroops)
    expect(remainingGarrison + settled.resolution.totalLost).toBe(120)
    expect(calcGarrisonPower(settled.roster, GENERAL_CONFIG, 4, "winter", 0.12)).toBeGreaterThan(
      calcGarrisonPower(settled.roster, GENERAL_CONFIG, 4, "spring", 0),
    )
  })

  it("5) 墨守勳章、工坊【墨守鍛造】實際寫入裝備／背包與舊存檔向下相容", () => {
    expect(GEARS).toHaveLength(30)
    expect(MOSHOU_GEARS.length).toBeGreaterThanOrEqual(3)
    expect(MOSHOU_FORGE_HINT).toContain("【工坊 · 墨守鍛造】")

    const base = createRoster(GENERAL_CONFIG, T0)
    const internal = { ...createState(INTERNAL_CONFIG, T0), resources: { ...createState(INTERNAL_CONFIG, T0).resources, coin: 20_000, iron: 5_000 } }
    const withMedals = {
      ...base,
      defenseMedal: 50,
      northGateDefense: { ...northGateDefenseOf(base), defenseMedals: 50 },
    }

    // 打造專屬裝備 M01 墨守玄鐵甲 -> 真正寫入行囊並可穿戴
    const craftGear = craftMoshouItem(withMedals, internal, INTERNAL_CONFIG, "mf_armor_iron")
    expect(craftGear.ok).toBe(true)
    expect(craftGear.roster.northGateDefense?.defenseMedals).toBe(38)
    expect(craftGear.roster.loot?.items.some((i) => i.eid === "M01")).toBe(true)
    expect(gearOf("M01")?.name).toBe("墨守玄鐵甲")
    const worn = wearGear(craftGear.roster, craftGear.roster.generals[0]!.id, "M01")
    expect(worn.gear?.[craftGear.roster.generals[0]!.id]?.armor).toBe("M01")

    // 兌換消耗品：軍功急築令 & 墨守祝福符
    const craftRush = craftMoshouItem(craftGear.roster, craftGear.internal, INTERNAL_CONFIG, "mf_rush_orders")
    expect(craftRush.ok).toBe(true)
    expect(itemCount(craftRush.roster, "item_rush_order")).toBe(2)

    const craftFavor = craftMoshouItem(craftRush.roster, craftRush.internal, INTERNAL_CONFIG, "mf_forge_favor")
    expect(craftFavor.ok).toBe(true)
    expect(craftFavor.roster.forgeFavor).toBe(1)

    // 勳章不足攔截（零扣資源）
    const noMedal = craftMoshouItem(base, internal, INTERNAL_CONFIG, "mf_shield_feigong")
    expect(noMedal.ok).toBe(false)
    expect(noMedal.reason).toBe("not-enough-medal")
    expect(noMedal.internal.resources.coin).toBe(20_000)

    // 舊存檔無 northGateDefense 欄自動遷移補齊，零拋錯不損既有進度
    const rawRosterJson = JSON.parse(serializeRoster(craftFavor.roster)) as { version: number; state: Record<string, unknown> }
    delete rawRosterJson.state.northGateDefense
    delete rawRosterJson.state.defenseMedal
    const migratedRoster = deserializeRoster(JSON.stringify(rawRosterJson), GENERAL_CONFIG)
    expect(migratedRoster).not.toBeNull()
    expect(migratedRoster?.northGateDefense).toEqual({
      garrisonGeneralId: null,
      garrisonTroops: {},
      defenseMedals: 0,
      lastAlertAt: 0,
      pendingAlert: null,
    })

    const rawInternalJson = JSON.parse(serializeInternal(internal)) as { version: number; state: Record<string, unknown> }
    delete rawInternalJson.state.northGateDefense
    const migratedInternal = deserializeInternal(JSON.stringify(rawInternalJson), INTERNAL_CONFIG)
    expect(migratedInternal?.northGateDefense?.defenseMedals).toBe(0)

    // 確認 MOSHOU_FORGE_RECIPES 與 ForgePanel 存在，且捷徑先經 facilityDenied("workshop") 守衛
    expect(MOSHOU_FORGE_RECIPES.length).toBeGreaterThanOrEqual(6)
    expect(readSrc("src/ui/city/ForgePanel.tsx")).toContain("墨守鍛造")
    const citySrc = readSrc("src/ui/city/CityScreen.tsx")
    expect(citySrc).toContain("onGoMoshouForge={openMoshouForge}")
    expect(citySrc).toContain("northGateDefenseOf(roster).pendingAlert || patrolResolution")
    // 實機巡檢修復：酒館解鎖後不可再被 tavernLevel < TAVERN_LEVEL_REQUIRED 誤鎖尋訪按鈕
    expect(readSrc("src/ui/city/TavernPanel.tsx")).not.toContain("lockedProp || tavernLevel < TAVERN_LEVEL_REQUIRED")
  })
})

describe("WP-49B 即時馳援守城戰（城牆、波次、開閘抽兵、3 技能、殘兵退還與紅線）", () => {
  beforeEach(() => {
    ensureStorage()
    localStorage.clear()
    resetVfxFlagsForTest()
  })

  it("6) 城牆公式（1000 + Lv*350）疊加冬防／奇遇增益與 4 波節奏、3 機關技能冷卻", () => {
    expect(realtimeWallMaxHp(1, "spring", 0)).toBe(1350)
    expect(realtimeWallMaxHp(4, "spring", 0)).toBe(2400)
    // WP-53B：四季加成暫停（等起神壇），冬防加乘暫時唔生效；奇遇增益照舊。
    expect(realtimeWallMaxHp(4, "winter", 0)).toBe(2400)
    expect(realtimeWallMaxHp(4, "winter", 0.12)).toBe(Math.round(2400 * 1.12))

    expect(SIEGE_MECHANISMS.map((m) => [m.id, m.name, m.cooldownSec])).toEqual([
      ["oil", "猛火油罐", 18],
      ["log", "滾木礌石", 15],
      ["rally", "全軍鼓舞", 22],
    ])

    const roster = rosterWithGenerals(["g75_01", "g75_02"])
    let sim = createRealtimeSiegeState({
      waveNumber: 1,
      gateLevel: 4,
      season: "winter",
      eventDefenseBonus: 0.1,
      roster,
      generalConfig: GENERAL_CONFIG,
    })
    expect(sim.wallMaxHp).toBe(realtimeWallMaxHp(4, "winter", 0.1))
    expect(sim.wavesTotal).toBe(4)

    // 觸發三項技能並檢查冷卻鎖定
    const oilRes = triggerSiegeMechanism(sim, "oil")
    expect(oilRes.ok).toBe(true)
    expect(oilRes.state.cooldowns.oil).toBe(18)
    expect(triggerSiegeMechanism(oilRes.state, "oil").reason).toBe("on-cooldown")

    const logRes = triggerSiegeMechanism(oilRes.state, "log")
    expect(logRes.ok).toBe(true)
    expect(logRes.state.cooldowns.log).toBe(15)

    const rallyRes = triggerSiegeMechanism(logRes.state, "rally")
    expect(rallyRes.ok).toBe(true)
    expect(rallyRes.state.cooldowns.rally).toBe(22)
    expect(rallyRes.state.rallyActiveSec).toBe(8)
  })

  it("7) 開閘抽兵真實扣減徵兵營庫存、0 兵禁用、勝利殘存援軍 100% 退還與金湯永固", () => {
    let roster = rosterWithGenerals(["g75_01", "g75_02"])
    const idleId = roster.generals[2]!.id
    roster = assignGarrisonGeneral(roster, idleId, 200, STAGE2_PROG).state
    roster = setGarrisonTroopCount(roster, "blade", 80).state
    const initialBarrackTotal = Object.values(roster.troops).reduce((s, n) => s + (n ?? 0), 0)

    const internal = { ...createState(INTERNAL_CONFIG, T0), levels: { ...createState(INTERNAL_CONFIG, T0).levels, gate_n: 5 } }

    let sim = createRealtimeSiegeState({
      waveNumber: 1,
      gateLevel: 5,
      season: "winter",
      eventDefenseBonus: 0.15,
      roster,
      generalConfig: GENERAL_CONFIG,
    })

    // 0 兵種（將某兵種歸零後嘗試抽調）不可派出
    const zeroSim = { ...sim, barrackTroops: { ...sim.barrackTroops, beast: 0 } }
    expect(dispatchReinforcement(zeroSim, "beast").reason).toBe("no-stock")

    // 連續開閘急調援軍
    const d1 = dispatchReinforcement(sim, "blade")
    expect(d1.ok).toBe(true)
    expect(d1.dispatched).toBeGreaterThan(0)
    expect(d1.state.barrackTroops.blade).toBe((roster.troops.blade ?? 0) - d1.dispatched)
    sim = d1.state

    const d2 = dispatchReinforcement(sim, "cavalry")
    expect(d2.ok).toBe(true)
    sim = d2.state

    const d3 = dispatchReinforcement(sim, "bow")
    expect(d3.ok).toBe(true)
    sim = d3.state

    // 模擬戰鬥推進並定期施放三大機關，直到 4 波結束獲勝
    for (let tick = 0; tick < 950; tick += 1) {
      if (sim.status !== "fighting") break
      if (sim.cooldowns.oil <= 0) sim = triggerSiegeMechanism(sim, "oil").state
      if (sim.cooldowns.log <= 0) sim = triggerSiegeMechanism(sim, "log").state
      if (sim.cooldowns.rally <= 0) sim = triggerSiegeMechanism(sim, "rally").state
      sim = stepRealtimeSiege(sim, 0.1)
    }

    expect(sim.status).toBe("victory")
    expect(sim.elapsedSec).toBeGreaterThanOrEqual(55)
    expect(sim.elapsedSec).toBeLessThanOrEqual(95)

    const settled = settleRealtimeSiege(sim, roster, internal, INTERNAL_CONFIG, T0 + 80_000)
    expect(settled.victory).toBe(true)
    expect(settled.medalsEarned).toBeGreaterThanOrEqual(12)
    expect(settled.wallPct).toBeGreaterThan(80)
    expect(settled.bastionBonus).toBe(true)
    expect(settled.roster.siege?.clearedWaves).toBe(1)
    expect(settled.internal.northGateDefense?.defenseMedals).toBe(settled.roster.northGateDefense?.defenseMedals)

    // 殘存援軍退返後，兵營兵力嚴格守恆：開戰前庫存 − 已抽調 + 殘存退返，絕不憑空複製
    const dispatchedTotal = d1.dispatched + d2.dispatched + d3.dispatched
    const finalBarrackTotal = Object.values(settled.roster.troops).reduce((s, n) => s + (n ?? 0), 0)
    expect(finalBarrackTotal).toBeLessThanOrEqual(initialBarrackTotal)
    expect(finalBarrackTotal).toBe(initialBarrackTotal - dispatchedTotal + settled.returnedTotal)
    expect(settled.returnedTotal).toBeGreaterThanOrEqual(0)
    expect(settled.returnedTotal).toBeLessThanOrEqual(dispatchedTotal)

    // 測試主動撤退與避戰：扣減非負、防 NaN、兵力守恆
    const freshSim = dispatchReinforcement(
      createRealtimeSiegeState({
        waveNumber: 1,
        gateLevel: 3,
        season: "spring",
        eventDefenseBonus: 0,
        roster,
        generalConfig: GENERAL_CONFIG,
      }),
      "blade",
    ).state
    const retreated = retreatRealtimeSiege(freshSim)
    const dirtyInternal = { ...internal, resources: { ...internal.resources, coin: Number.NaN, food: 500 } }
    const retreatSettled = settleRealtimeSiege(retreated, roster, dirtyInternal, INTERNAL_CONFIG, T0 + 1000)
    expect(retreatSettled.victory).toBe(false)
    expect(retreatSettled.roster.troops.blade).toBe(roster.troops.blade)
    expect(retreatSettled.internal.resources.coin).toBe(0)
    expect(retreatSettled.internal.resources.food).toBeGreaterThanOrEqual(0)

    const avoided = avoidNorthGateSiege(roster, dirtyInternal, T0 + 2000)
    expect(avoided.internal.resources.coin).toBe(0)
    expect(avoided.internal.resources.food).toBe(475)
  })

  it("8) VFX 熱開關安全回退與全倉靜態紅線檢核（零 rgba/opacity/console/粵語/礲字）", () => {
    let vfx = createRealtimeSiegeVfxState()
    vfx = emitRealtimeSiegeVfx(vfx, "oil_fire", 0.3, 1)
    expect(vfx.events).toHaveLength(1)

    setVfxFlag("battleProjectileVfx", false)
    setVfxFlag("battleCinemaVfx", false)
    setVfxFlag("battleMotionVfx", false)
    const steppedOff = stepRealtimeSiegeVfx(vfx, 0.1)
    expect(steppedOff.events).toHaveLength(0)
    const noSpawn = emitRealtimeSiegeVfx(steppedOff, "oil_fire", 0.3, 1)
    expect(noSpawn.events).toHaveLength(0)

    // 確認 RealtimeSiegeView 正確切換 BGM 並顯示墨守鍛造提示
    const rtViewSrc = readSrc("src/ui/battle/RealtimeSiegeView.tsx")
    expect(rtViewSrc).toContain('playBgm("boss_siege")')
    expect(rtViewSrc).toContain('playBgm("city")')
    expect(rtViewSrc).toContain("MOSHOU_FORGE_HINT")
    expect(rtViewSrc).not.toContain("console.")
    expect(rtViewSrc).not.toContain("滾木" + "礲石")

    // src/ui/city/** 紅線（零 rgba / opacity / /src/combat/ / console.*）
    const cityFiles: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name)
        if (statSync(full).isDirectory()) walk(full)
        else if (name.endsWith(".ts") || name.endsWith(".tsx")) cityFiles.push(full)
      }
    }
    walk(join(ROOT, "src/ui/city"))
    for (const file of cityFiles) {
      const text = readFileSync(file, "utf8")
      expect(text.includes("rgba("), file).toBe(false)
      expect(text.includes("opacity"), file).toBe(false)
      expect(text.includes("/combat/"), file).toBe(false)
    }

    for (const rel of [
      "src/config/northGateDefense.ts",
      "src/config/northGatePatrol.ts",
      "src/config/moshouForge.ts",
      "src/combat/realtimeSiege.ts",
      "src/vfx/realtimeSiegeVfx.ts",
      "src/ui/city/NorthGateGarrisonPanel.tsx",
      "src/ui/city/NorthGateAlertModal.tsx",
      "src/ui/city/ForgePanel.tsx",
      "src/ui/city/CityScreen.tsx",
      "src/ui/dev/DevConsole.tsx",
    ]) {
      const content = readSrc(rel)
      expect(content.includes("console."), rel).toBe(false)
      expect(content.includes("滾木" + "礲石"), rel).toBe(false)
    }
  })
})
