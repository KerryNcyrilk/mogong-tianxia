import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import {
  CITY_EVENTS_20,
  CITY_EVENT_COOLDOWN_MS,
  aggregateCityEventBuffs,
  applyCityEventChoice,
  canAffordCityEventChoice,
  canTriggerCityEvent,
  formatChoiceCost,
  formatChoiceReward,
  getEligibleCityEvents,
  isCityEventCooldownReady,
  normalizeCityEventState,
  pickCityEvent,
  pruneExpiredCityEventBuffs,
  type CityEventVfxCue,
} from "../src/config/cityEvents20.ts"
import { collectTax, recruitSeconds, resetEconomyForTest, taxPerBatch } from "../src/config/economy.ts"
import { FACILITIES } from "../src/config/facilities.ts"
import { effectiveRate, rotateQuotes, tradeReceive } from "../src/config/market.ts"
import {
  SIEGE_WALL_REDUCE_CAP,
  buildNorthGateSiegeStage,
  siegeWallDurability,
  siegeWallReductionWithSeason,
} from "../src/config/northGateSiege.ts"
import { buildProgressionInput, type ProgressionInput } from "../src/config/progression.ts"
import { pushRecruitQueue, recruitJobSeconds, resetRecruitQueueForTest } from "../src/config/recruitQueue.ts"
import { SIEGE_WAVES } from "../src/config/questsAndSiege.ts"
import { SEASONS } from "../src/config/seasons.ts"
import { resetVfxFlagsForTest, setVfxFlag } from "../src/config/vfxFlags.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster, deserialize as deserializeRoster, serialize as serializeRoster } from "../src/general/engine.ts"
import { applyStartProfile, seedStartProfile } from "../src/general/startProfile.ts"
import { itemCount } from "../src/general/treasury.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createState, deserialize as deserializeInternal, serialize as serializeInternal, tick } from "../src/internal/engine.ts"
import { CITY_EVENT_VFX_DURATION_MS, resolveCityEventPresentation, sampleCityEventVfxFrame } from "../src/vfx/cityEventVfx.ts"

const ROOT = resolve(__dirname, "..")
const readSrc = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8")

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

describe("WP-48A / WP-48B 主城 20 件隨機奇遇與現場視覺演出", () => {
  beforeEach(() => {
    ensureStorage()
    localStorage.clear()
    resetVfxFlagsForTest()
    resetRecruitQueueForTest()
    resetEconomyForTest(0)
  })

  it("1) 20 件奇遇結構完整性、真實 zoneId 合法性、5 款視覺暗示與繁體書面語檢核", () => {
    expect(CITY_EVENTS_20).toHaveLength(20)
    const ids = CITY_EVENTS_20.map((item) => item.id)
    expect(new Set(ids).size).toBe(20)
    for (let i = 1; i <= 20; i += 1) {
      expect(ids).toContain(`E${String(i).padStart(2, "0")}`)
    }

    const byCat = {
      raid: CITY_EVENTS_20.filter((e) => e.category === "raid"),
      merchant: CITY_EVENTS_20.filter((e) => e.category === "merchant"),
      livelihood: CITY_EVENTS_20.filter((e) => e.category === "livelihood"),
      mohist: CITY_EVENTS_20.filter((e) => e.category === "mohist"),
    }
    expect(byCat.raid).toHaveLength(5)
    expect(byCat.merchant).toHaveLength(5)
    expect(byCat.livelihood).toHaveLength(5)
    expect(byCat.mohist).toHaveLength(5)

    const validFacilityIds = new Set(FACILITIES.map((f) => f.id))
    const v3Json = JSON.parse(readSrc("data/cityLayoutV3.json")) as { zones: { id: string }[] }
    const v3ZoneIds = new Set(v3Json.zones.map((z) => z.id))

    const cuesUsed = new Set<CityEventVfxCue>()
    const cantoneseRegex = /[唔嘅嘢喺咗啲佢咁睇晒]/
    const simplifiedRegex = /[禀采战门军阵铁粮币风飞开关时间动无书马这们个]/
    const englishTroopRegex = /\b(blade|halberd|bow|shield|cavalry|scholar|beast)\b/i

    for (const ev of CITY_EVENTS_20) {
      expect(ev.title.trim().length).toBeGreaterThanOrEqual(2)
      expect(ev.flavor.trim().length).toBeGreaterThanOrEqual(10)
      cuesUsed.add(ev.vfxCue)

      if (ev.reqBuilding) {
        expect(validFacilityIds.has(ev.reqBuilding.zoneId)).toBe(true)
        expect(v3ZoneIds.has(ev.reqBuilding.zoneId)).toBe(true)
        expect(ev.reqBuilding.minLv).toBeGreaterThanOrEqual(1)
      }

      expect(ev.choices).toHaveLength(2)
      for (const choice of ev.choices) {
        expect(choice.label.trim().length).toBeGreaterThanOrEqual(2)
        expect(choice.desc.trim().length).toBeGreaterThanOrEqual(6)

        const costCount =
          Object.values(choice.cost.resources ?? {}).filter((n) => (n ?? 0) > 0).length +
          Object.values(choice.cost.troops ?? {}).filter((n) => (n ?? 0) > 0).length +
          Object.values(choice.cost.items ?? {}).filter((n) => (n ?? 0) > 0).length
        const rewardCount =
          Object.values(choice.reward.resources ?? {}).filter((n) => (n ?? 0) > 0).length +
          Object.values(choice.reward.troops ?? {}).filter((n) => (n ?? 0) > 0).length +
          Object.values(choice.reward.items ?? {}).filter((n) => (n ?? 0) > 0).length +
          (choice.reward.morale ? 1 : 0) +
          (choice.reward.prestige ? 1 : 0) +
          (choice.reward.buff ? 1 : 0)
        expect(costCount).toBeGreaterThan(0)
        expect(rewardCount).toBeGreaterThan(0)
        expect(formatChoiceCost(choice)).not.toBe("無額外消耗")
        expect(formatChoiceReward(choice).length).toBeGreaterThan(0)

        const text = [ev.title, ev.flavor, choice.label, choice.desc, choice.reward.buff?.label ?? ""].join(" ")
        expect(text).not.toMatch(cantoneseRegex)
        expect(text).not.toMatch(simplifiedRegex)
        expect(text).not.toMatch(englishTroopRegex)
      }
    }

    expect(cuesUsed).toEqual(
      new Set(["siege_beacon", "merchant_gold", "weather_snow", "weather_drought", "mohist_beam"]),
    )
  })

  it("2) getEligibleCityEvents 嚴格過濾亭院建成門檻、建築解鎖、等級門檻與季節", () => {
    // WP-76 + Item 40：未建亭院（缺鍵或 Lv.0）一律不產出任何主城隨機奇遇；
    // 建成亭院（Lv.>=1）後方依建築解鎖、等級門檻與季節篩選。
    const formalLevels = { gov: 1, house: 1, farm: 1, forest: 1, mine: 1, quarry: 1, barrack: 1, drill: 1 }
    const formalWithPavilion = { ...formalLevels, pavilion: 1 }
    const step1Prog: ProgressionInput = {
      govLevel: 1,
      clearedStages: [],
      claimedQuests: [],
      siegeClearedWaves: 0,
      prestige: 0,
      testUnlockAll: false,
      tutorialStep: 1,
      tutorialCompleted: false,
    }
    const postTutorialProg: ProgressionInput = {
      ...step1Prog,
      tutorialStep: 5,
      tutorialCompleted: true,
    }

    // 未建亭院時四季皆不可觸發任何主城隨機事件
    for (const season of SEASONS) {
      expect(getEligibleCityEvents({ levels: formalLevels, season, progression: postTutorialProg })).toEqual([])
      expect(getEligibleCityEvents({ levels: { ...formalLevels, pavilion: 0 }, season, progression: postTutorialProg })).toEqual([])
      const early = getEligibleCityEvents({ levels: formalWithPavilion, season, progression: postTutorialProg })
      expect(early.length).toBeGreaterThanOrEqual(6)
      const step1 = getEligibleCityEvents({ levels: formalWithPavilion, season, progression: step1Prog })
      // WP-85：引導第 1 步僅開放官府（民居延至第 6 步），符合條件的奇遇剩 2 件。
      expect(step1.length).toBeGreaterThanOrEqual(2)
      // 引導第 1 步不可出現未解鎖建築的事件（如 farm / barrack / market / shrine）
      expect(step1.some((e) => e.id === "E02" || e.id === "E08" || e.id === "E11" || e.id === "E20")).toBe(false)
    }

    // 階段二／三／四高階建築與等級過濾
    const stage2Prog: ProgressionInput = {
      govLevel: 3,
      clearedStages: ["s_yecun"],
      claimedQuests: [],
      siegeClearedWaves: 0,
      prestige: 500,
      testUnlockAll: false,
      tutorialStep: 5,
      tutorialCompleted: true,
    }
    // market Lv.1 不符合 E08 (minLv 2) 或 E10 (minLv 3)
    const marketLv1Autumn = getEligibleCityEvents({
      levels: { ...formalWithPavilion, gov: 3, market: 1 },
      season: "autumn",
      progression: stage2Prog,
    })
    expect(marketLv1Autumn.some((e) => e.id === "E08")).toBe(false)
    expect(marketLv1Autumn.some((e) => e.id === "E10")).toBe(false)

    // market Lv.2 在秋季可出 E08，但夏季不可出 E08
    const marketLv2Autumn = getEligibleCityEvents({
      levels: { ...formalWithPavilion, gov: 3, market: 2 },
      season: "autumn",
      progression: stage2Prog,
    })
    const marketLv2Summer = getEligibleCityEvents({
      levels: { ...formalWithPavilion, gov: 3, market: 2 },
      season: "summer",
      progression: stage2Prog,
    })
    expect(marketLv2Autumn.some((e) => e.id === "E08")).toBe(true)
    expect(marketLv2Summer.some((e) => e.id === "E08")).toBe(false)

    // 冬季專屬 E15 僅於冬季且解鎖亭院 Lv.2 才出現
    const stage3Winter = getEligibleCityEvents({
      levels: { ...formalLevels, gov: 5, pavilion: 2 },
      season: "winter",
      progression: { ...stage2Prog, govLevel: 5, siegeClearedWaves: 1 },
    })
    const stage3Spring = getEligibleCityEvents({
      levels: { ...formalLevels, gov: 5, pavilion: 2 },
      season: "spring",
      progression: { ...stage2Prog, govLevel: 5, siegeClearedWaves: 1 },
    })
    expect(stage3Winter.some((e) => e.id === "E15")).toBe(true)
    expect(stage3Spring.some((e) => e.id === "E15")).toBe(false)
  })

  it("3) pickCityEvent 支援近 3 次去重、決定性 RNG 與全命中安全降級", () => {
    const pool = CITY_EVENTS_20.slice(0, 4) // E01, E02, E03, E04
    const picked = pickCityEvent(pool, ["E01", "E02", "E03"], () => 0.5)
    expect(picked?.id).toBe("E04")

    // 僅最近 3 筆生效：4 筆前出現過的 E01 應重新進入候選池
    const poolTwo = [CITY_EVENTS_20[0]!, CITY_EVENTS_20[1]!, CITY_EVENTS_20[2]!, CITY_EVENTS_20[3]!]
    const recycled = pickCityEvent(poolTwo, ["E01", "E02", "E03", "E04"], () => 0)
    expect(recycled?.id).toBe("E01")

    // 所有合資格事件皆在 recentIds（例如池只有 2 件且都在近 3 次內）→ 安全降級不回 null
    const smallPool = CITY_EVENTS_20.slice(0, 2)
    const degraded = pickCityEvent(smallPool, ["E01", "E02"], () => 0.9)
    expect(degraded?.id).toBe("E02")

    expect(pickCityEvent([], ["E01"])).toBeNull()
  })

  it("4) 選項不足灰顯判定、扣減與發放、非負防 NaN 及 activeBuffs 實際接入數值計算", () => {
    const now = 1_700_000_000_000
    const baseInternal = createState(INTERNAL_CONFIG, now)
    const baseRoster = createRoster(GENERAL_CONFIG, now)

    // E03 乙策需 急築令×1 + 刀幣 180
    const e03 = CITY_EVENTS_20.find((e) => e.id === "E03")!
    const poorCheck = canAffordCityEventChoice({ internal: baseInternal, roster: baseRoster }, e03.choices[1])
    expect(poorCheck.ok).toBe(false)
    expect(poorCheck.missing.some((line) => line.includes("急築令"))).toBe(true)

    // 不足時 applyCityEventChoice 必須拒絶且零扣減
    const rejected = applyCityEventChoice({ internal: baseInternal, roster: baseRoster, nowMs: now }, e03, 1)
    expect(rejected.ok).toBe(false)
    expect(rejected.internal.resources.coin).toBe(baseInternal.resources.coin)

    // 防 NaN 與非負保護：即使存檔攜帶 NaN 或 0，結算後亦不可出現 NaN 或負數
    const dirtyInternal = {
      ...baseInternal,
      morale: 98,
      resources: { ...baseInternal.resources, food: 200, coin: Number.NaN },
    }
    const e01 = CITY_EVENTS_20.find((e) => e.id === "E01")!
    const res01 = applyCityEventChoice({ internal: dirtyInternal, roster: baseRoster, nowMs: now }, e01, 0)
    expect(res01.ok).toBe(true)
    expect(res01.internal.resources.food).toBe(140)
    expect(res01.internal.resources.coin).toBe(0)
    expect(res01.internal.morale).toBe(100)
    expect(res01.prestigeDelta).toBe(8)
    expect(res01.roster.cityEventState?.recentIds).toEqual(["E01"])
    expect(res01.roster.cityEventState?.lastTriggeredAt).toBe(now)
    expect(res01.roster.cityEventState?.activeBuffs).toHaveLength(1)

    // 道具發放與扣減（E03 乙策）
    const withRushRoster = { ...baseRoster, inventory: { item_rush_order: 2 } }
    const res03 = applyCityEventChoice({ internal: baseInternal, roster: withRushRoster, nowMs: now }, e03, 1)
    expect(res03.ok).toBe(true)
    expect(itemCount(res03.roster, "item_rush_order")).toBe(1)
    expect(res03.roster.troops.blade).toBe((baseRoster.troops.blade ?? 0) + 60)
    expect(res03.roster.troops.shield).toBe((baseRoster.troops.shield ?? 0) + 20)

    // Buff 1：tick() 產量（E11 春耕勸農 -> foodProdMult +35%）
    const e11 = CITY_EVENTS_20.find((e) => e.id === "E11")!
    const richInternal = { ...baseInternal, resources: { ...baseInternal.resources, food: 1000, coin: 5000, wood: 5000 } }
    const res11 = applyCityEventChoice({ internal: richInternal, roster: baseRoster, nowMs: now }, e11, 1)
    expect(res11.ok).toBe(true)
    const buffModsFood = aggregateCityEventBuffs(res11.roster.cityEventState?.activeBuffs, now + 10_000)
    expect(buffModsFood.foodProdMult).toBeCloseTo(1.35, 6)
    const zeroFood = { ...richInternal, resources: { ...richInternal.resources, food: 0 }, cityEventState: res11.internal.cityEventState }
    // WP-62A：Lv.1 產速 1,500/時，改用 1,800 秒避免觸及 Lv.1 倉容 2,000 封頂影響比值。
    const tickedBase = tick({ ...zeroFood, cityEventState: undefined }, INTERNAL_CONFIG, 1800, undefined, undefined, "winter")
    const tickedBuff = tick(zeroFood, INTERNAL_CONFIG, 1800, undefined, undefined, "winter", buffModsFood)
    expect(tickedBuff.resources.food / tickedBase.resources.food).toBeCloseTo(1.35, 4)

    // Buff 2：徵兵速度（E03 甲策 recruitSpeedMult +15%）
    const res03a = applyCityEventChoice({ internal: richInternal, roster: baseRoster, nowMs: now }, e03, 0)
    const buffModsRecruit = aggregateCityEventBuffs(res03a.roster.cityEventState?.activeBuffs, now + 10_000)
    expect(buffModsRecruit.recruitTimeMult).toBeCloseTo(1 / 1.15, 6)
    const secBase = recruitSeconds("blade", 400, 1, 1, "spring", 1)
    const secBuff = recruitSeconds("blade", 400, 1, 1, "spring", buffModsRecruit.recruitTimeMult)
    expect(secBuff).toBeLessThan(secBase)
    expect(recruitJobSeconds("blade", 400, 1, 1, 0, "spring", buffModsRecruit.recruitTimeMult)).toBeLessThan(
      recruitJobSeconds("blade", 400, 1, 1, 0, "spring", 1),
    )
    const jobBuffed = pushRecruitQueue("blade", 400, 1, 1, now, 0, undefined, undefined, "spring", buffModsRecruit.recruitTimeMult)
    expect(jobBuffed.seconds).toBeLessThan(secBase)

    // Buff 3：稅收刀幣（E07 甲策 coinTaxMult +20%）
    const e07 = CITY_EVENTS_20.find((e) => e.id === "E07")!
    const res07 = applyCityEventChoice({ internal: richInternal, roster: baseRoster, nowMs: now }, e07, 0)
    const buffModsTax = aggregateCityEventBuffs(res07.roster.cityEventState?.activeBuffs, now + 10_000)
    expect(taxPerBatch(4, "spring", buffModsTax.coinTaxMult)).toBe(Math.round(taxPerBatch(4, "spring", 1) * 1.2))
    const taxRes = collectTax(4, 4 * 3600 * 1000, "spring", buffModsTax.coinTaxMult)
    expect(taxRes.coin).toBe(taxRes.batches * taxPerBatch(4, "spring", buffModsTax.coinTaxMult))

    // Buff 4：市集匯率（E08 甲策 marketRateMult +15%）
    const e08 = CITY_EVENTS_20.find((e) => e.id === "E08")!
    const res08 = applyCityEventChoice({ internal: richInternal, roster: baseRoster, nowMs: now }, e08, 0)
    const buffModsMarket = aggregateCityEventBuffs(res08.roster.cityEventState?.activeBuffs, now + 10_000)
    const quotes = rotateQuotes(0, 0).map((q) => ({ ...q, rate: 2 }))
    const normalRate = effectiveRate("wood", quotes, 1, "spring", 1)
    const buffRate = effectiveRate("wood", quotes, 1, "spring", buffModsMarket.marketRateMult)
    expect(tradeReceive(1000, buffRate)).toBeGreaterThan(tradeReceive(1000, normalRate))

    // Buff 5：北門城防（E04 甲策 siegeDefenseBonus +12%）
    const e04 = CITY_EVENTS_20.find((e) => e.id === "E04")!
    const richWithIron = { ...richInternal, resources: { ...richInternal.resources, iron: 500 } }
    const res04 = applyCityEventChoice({ internal: richWithIron, roster: baseRoster, nowMs: now }, e04, 0)
    const buffModsSiege = aggregateCityEventBuffs(res04.roster.cityEventState?.activeBuffs, now + 10_000)
    expect(siegeWallDurability(4, "spring", buffModsSiege.siegeDefenseBonus)).toBeGreaterThan(siegeWallDurability(4, "spring", 0))
    expect(siegeWallReductionWithSeason(0.7, "winter", buffModsSiege.siegeDefenseBonus)).toBeLessThanOrEqual(SIEGE_WALL_REDUCE_CAP)
    const planWithBuff = buildNorthGateSiegeStage(SIEGE_WAVES[0]!, 300, 4, "spring", buffModsSiege.siegeDefenseBonus)
    expect(planWithBuff.allyDamageReduce).toBeCloseTo(0.12, 6)

    // 過期自動失效
    expect(pruneExpiredCityEventBuffs(res04.roster.cityEventState?.activeBuffs, now + 61 * 60_000)).toHaveLength(0)
    expect(aggregateCityEventBuffs(res04.roster.cityEventState?.activeBuffs, now + 61 * 60_000).siegeDefenseBonus).toBe(0)
  })

  it("5) >= 120 分鐘冷卻節奏與亭院建成／進城／新手引導／開局首屏守衛", () => {
    const t0 = 1_700_000_000_000
    expect(isCityEventCooldownReady({ lastTriggeredAt: 0 }, t0)).toBe(true)
    expect(isCityEventCooldownReady({ lastTriggeredAt: t0 }, t0 + CITY_EVENT_COOLDOWN_MS - 1)).toBe(false)
    expect(isCityEventCooldownReady({ lastTriggeredAt: t0 }, t0 + CITY_EVENT_COOLDOWN_MS)).toBe(true)

    const readyState = { lastTriggeredAt: 0, recentIds: [], activeBuffs: [] }
    // 亭院未建成（缺席或 Lv.0）絕不可觸發
    expect(
      canTriggerCityEvent({ state: readyState, nowMs: t0, anyModalOpen: false, tutorialActive: false, inBattle: false, isFreshStart: false }),
    ).toBe(false)
    expect(
      canTriggerCityEvent({ state: readyState, pavilionLevel: 0, nowMs: t0, anyModalOpen: false, tutorialActive: false, inBattle: false, isFreshStart: false }),
    ).toBe(false)
    expect(
      canTriggerCityEvent({ state: readyState, pavilionLevel: 1, nowMs: t0, anyModalOpen: false, tutorialActive: false, inBattle: false, isFreshStart: true }),
    ).toBe(false)
    expect(
      canTriggerCityEvent({ state: readyState, pavilionLevel: 1, nowMs: t0, anyModalOpen: true, tutorialActive: false, inBattle: false, isFreshStart: false }),
    ).toBe(false)
    expect(
      canTriggerCityEvent({ state: readyState, pavilionLevel: 1, nowMs: t0, anyModalOpen: false, tutorialActive: true, inBattle: false, isFreshStart: false }),
    ).toBe(false)
    expect(
      canTriggerCityEvent({ state: readyState, pavilionLevel: 1, nowMs: t0, anyModalOpen: false, tutorialActive: false, inBattle: true, isFreshStart: false }),
    ).toBe(false)
    expect(
      canTriggerCityEvent({ state: readyState, pavilionLevel: 1, nowMs: t0, anyModalOpen: false, tutorialActive: false, inBattle: false, isFreshStart: false }),
    ).toBe(true)

    // 白手興家開局 & dev 開局都把冷卻起算設為當刻，確保開局首屏與 visual-qa 不誤彈窗
    const formal = applyStartProfile(createRoster(GENERAL_CONFIG, t0), createState(INTERNAL_CONFIG, t0), "formal")
    expect(formal.roster.cityEventState?.lastTriggeredAt).toBe(t0)
    expect(isCityEventCooldownReady(formal.roster.cityEventState, t0 + 5_000)).toBe(false)
    const devSeed = seedStartProfile("dev", GENERAL_CONFIG, INTERNAL_CONFIG)
    expect(devSeed.roster.cityEventState?.lastTriggeredAt).toBeGreaterThan(0)
  })

  it("6) 舊存檔缺失 cityEventState 自動遷移補齊，既有資源／兵力／建築零損壞", () => {
    const baseRoster = createRoster(GENERAL_CONFIG, 1_700_000_000_000)
    const rawRosterJson = JSON.parse(serializeRoster(baseRoster)) as { version: number; state: Record<string, unknown> }
    delete rawRosterJson.state.cityEventState
    rawRosterJson.state.shards = 77
    const migratedRoster = deserializeRoster(JSON.stringify(rawRosterJson), GENERAL_CONFIG)
    expect(migratedRoster).not.toBeNull()
    expect(migratedRoster?.cityEventState).toEqual({ lastTriggeredAt: 0, recentIds: [], activeBuffs: [] })
    expect(migratedRoster?.shards).toBe(77)

    const baseInternal = createState(INTERNAL_CONFIG, 1_700_000_000_000)
    const rawInternalJson = JSON.parse(serializeInternal(baseInternal)) as { version: number; state: Record<string, unknown> }
    delete rawInternalJson.state.cityEventState
    rawInternalJson.state.levels = { gov: 6, house: 5, market: 4 }
    const migratedInternal = deserializeInternal(JSON.stringify(rawInternalJson), INTERNAL_CONFIG)
    expect(migratedInternal).not.toBeNull()
    expect(migratedInternal?.cityEventState).toEqual({ lastTriggeredAt: 0, recentIds: [], activeBuffs: [] })
    expect(migratedInternal?.levels.gov).toBe(6)
    expect(migratedInternal?.levels.market).toBe(4)

    // 壞值容錯
    expect(normalizeCityEventState({ lastTriggeredAt: -5, recentIds: ["UNKNOWN", "E01", 123], activeBuffs: [null, {}] })).toEqual({
      lastTriggeredAt: 0,
      recentIds: ["E01"],
      activeBuffs: [],
    })
  })

  it("7) vfxFlags.cityAtmosphereVfx 關閉安全回退與 ui-check / console 靜態紅線", () => {
    expect(resolveCityEventPresentation("mohist_beam", true)).toEqual({
      playVfx: true,
      durationMs: CITY_EVENT_VFX_DURATION_MS,
      cue: "mohist_beam",
    })
    setVfxFlag("cityAtmosphereVfx", false)
    expect(resolveCityEventPresentation("mohist_beam")).toEqual({
      playVfx: false,
      durationMs: 0,
      cue: "mohist_beam",
    })
    const offFrame = sampleCityEventVfxFrame("siege_beacon", 400, 1200, 720)
    expect(offFrame.active).toBe(false)
    expect(offFrame.particles).toHaveLength(0)

    setVfxFlag("cityAtmosphereVfx", true)
    const cues: CityEventVfxCue[] = ["siege_beacon", "merchant_gold", "weather_snow", "weather_drought", "mohist_beam"]
    for (const cue of cues) {
      const frame = sampleCityEventVfxFrame(cue, 600, 1280, 720, true)
      expect(frame.active).toBe(true)
      expect(frame.particles.length).toBeGreaterThan(0)
    }

    const modalSrc = readSrc("src/ui/city/CityEventModal.tsx")
    expect(modalSrc).not.toMatch(/rgba\s*\(|opacity/i)
    expect(modalSrc).toContain('data-ui-id="city_event_banner"')
    expect(modalSrc).toContain('data-ui-id="city_event_modal"')
    expect(modalSrc).toContain('data-ui-id={`city_event_choice_${idx}`}')
    expect(modalSrc).toContain('data-ui-id={`city_event_missing_${idx}`}')

    for (const rel of [
      "src/config/cityEvents20.ts",
      "src/vfx/cityEventVfx.ts",
      "src/vfx/CityEventVfxOverlay.tsx",
      "src/ui/city/CityEventModal.tsx",
      "src/ui/city/CityScreen.tsx",
      "src/ui/dev/DevConsole.tsx",
    ]) {
      expect(readSrc(rel)).not.toMatch(/console\./)
    }

    const prog = buildProgressionInput(
      createState(INTERNAL_CONFIG),
      createRoster(GENERAL_CONFIG),
      1280,
      false,
    )
    expect(prog.govLevel).toBe(1)
  })
})
