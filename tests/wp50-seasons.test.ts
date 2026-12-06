import { beforeEach, describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import {
  SEASON_CYCLE_MS,
  SEASON_DURATION_MS,
  SEASON_META,
  SEASONS,
  calcExpeditionSpiritCost,
  formatCountdownHMS,
  getNextSeasonCountdown,
  getSeasonAt,
  getSeasonModifiers,
  SEASON_MODIFIERS_ACTIVE,
  nextSeasonOf,
} from "../src/config/seasons.ts"
import { currentSeason, priceForMen, resetOverrides, seasonOverride, setSeasonOverride } from "../src/dev/devOverrides.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { capOf, createState, seasonYieldOf, tick } from "../src/internal/engine.ts"
import { collectTax, recruitSeconds, taxPerBatch, wallReduction } from "../src/config/economy.ts"
import { pushRecruitQueue, recruitJobSeconds, withRecruitSeason } from "../src/config/recruitQueue.ts"
import { affordableMen, recruitPreview, recruitTroops } from "../src/demo/recruit.ts"
import { effectiveRate, rotateQuotes, tradeReceive } from "../src/config/market.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { autoFormation } from "../src/general/camp.ts"
import { battleGeneral, createRoster } from "../src/general/engine.ts"
import { buildSquads } from "../src/demo/squads.ts"
import { STAGE_FILE } from "../src/demo/stages.ts"
import {
  SIEGE_WALL_REDUCE_CAP,
  buildNorthGateSiegeStage,
  siegeDefenderDamageTakenMult,
  siegeWallDurability,
  siegeWallReductionWithSeason,
} from "../src/config/northGateSiege.ts"
import { SIEGE_WAVES } from "../src/config/questsAndSiege.ts"
import { createBoard } from "../src/combat/board.ts"
import { CITY_SEASON_PARTICLE_COUNT, seasonParticleAt, seasonTintOf, winterMistAt } from "../src/vfx/cityAtmosphere.ts"
import { resetVfxFlagsForTest, setVfxFlag, vfxOn } from "../src/config/vfxFlags.ts"

const ROOT = resolve(__dirname, "..")
const readSrc = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8")

function ensureStorage(): void {
  const globalObj = globalThis as unknown as { localStorage?: Storage }
  if (globalObj.localStorage) return
  const map = new Map<string, string>()
  globalObj.localStorage = {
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

describe("WP-50 城池四季循環與巡檢回歸", () => {
  beforeEach(() => {
    ensureStorage()
    localStorage.clear()
    resetOverrides()
    resetVfxFlagsForTest()
  })

  it("純函式天時輪換：春→夏→秋→冬每 6 小時換一季，24 小時完整輪迴且支援負時間戳", () => {
    expect(SEASONS).toEqual(["spring", "summer", "autumn", "winter"])
    expect(SEASON_DURATION_MS).toBe(6 * 3600 * 1000)
    expect(SEASON_CYCLE_MS).toBe(24 * 3600 * 1000)

    expect(getSeasonAt(0)).toBe("spring")
    expect(getSeasonAt(SEASON_DURATION_MS - 1)).toBe("spring")
    expect(getSeasonAt(SEASON_DURATION_MS)).toBe("summer")
    expect(getSeasonAt(SEASON_DURATION_MS * 2)).toBe("autumn")
    expect(getSeasonAt(SEASON_DURATION_MS * 3)).toBe("winter")
    expect(getSeasonAt(SEASON_CYCLE_MS)).toBe("spring")
    expect(getSeasonAt(-1)).toBe("winter")
    expect(getSeasonAt(Number.NaN)).toBe("spring")

    expect(nextSeasonOf("spring")).toBe("summer")
    expect(nextSeasonOf("winter")).toBe("spring")
    expect(formatCountdownHMS(3_661_000)).toBe("01:01:01")
    expect(formatCountdownHMS(0)).toBe("00:00:00")

    const cd = getNextSeasonCountdown(SEASON_DURATION_MS - 65_000)
    expect(cd.nextSeason).toBe("summer")
    expect(cd.remainingMs).toBe(65_000)
    expect(cd.label).toBe("距夏季還餘 00:01:05")
  })

  it("devOverrideSeason 與 DevOverrides 控制可即時切換／還原天時", () => {
    expect(getSeasonAt(0, "winter")).toBe("winter")
    expect(getSeasonAt(SEASON_DURATION_MS * 2, "spring")).toBe("spring")
    expect(seasonOverride()).toBeNull()

    setSeasonOverride("autumn")
    expect(seasonOverride()).toBe("autumn")
    expect(currentSeason(0)).toBe("autumn")

    const overrideCd = getNextSeasonCountdown(1000, "autumn")
    expect(overrideCd.nextSeason).toBe("winter")

    setSeasonOverride(null)
    expect(seasonOverride()).toBeNull()
    expect(currentSeason(SEASON_DURATION_MS)).toBe("summer")
  })

  it("SEASON_META 與 getSeasonModifiers 數據齊備且使用正式繁中", () => {
    expect(SEASON_META.spring.title).toBe("春季 · 萬物滋長")
    expect(SEASON_META.summer.title).toBe("夏季 · 烈日行軍")
    expect(SEASON_META.autumn.title).toBe("秋季 · 商旅雲集")
    expect(SEASON_META.winter.title).toBe("冬季 · 寒冬固守")

    const mods = {
      spring: getSeasonModifiers("spring"),
      summer: getSeasonModifiers("summer"),
      autumn: getSeasonModifiers("autumn"),
      winter: getSeasonModifiers("winter"),
    }
    if (SEASON_MODIFIERS_ACTIVE) {
      expect(mods.spring.foodProdMult).toBeCloseTo(1.3, 6)
      expect(mods.spring.popGrowthMult).toBeCloseTo(1.2, 6)
      expect(mods.summer.recruitTimeMult).toBeCloseTo(0.85, 6)
      expect(mods.summer.expeditionSpiritCostMult).toBeCloseTo(0.85, 6)
      expect(mods.autumn.marketRateMult).toBeCloseTo(1.2, 6)
      expect(mods.autumn.coinTaxMult).toBeCloseTo(1.15, 6)
      expect(mods.winter.siegeDefenseBonus).toBeCloseTo(0.2, 6)
      expect(mods.winter.recruitFoodCostMult).toBeCloseTo(1.15, 6)
    } else {
      // WP-53B：加成暫停，全部回中性；原倍率表仍完整保留。
      for (const seasonMods of Object.values(mods)) {
        expect(seasonMods).toEqual({
          foodProdMult: 1,
          popGrowthMult: 1,
          recruitTimeMult: 1,
          recruitFoodCostMult: 1,
          expeditionSpiritCostMult: 1,
          marketRateMult: 1,
          coinTaxMult: 1,
          siegeDefenseBonus: 0,
        })
      }
    }

    // 確保回傳拷貝，外部誤改不污染定義
    mods.spring.foodProdMult = 99
    expect(getSeasonModifiers("spring").foodProdMult).toBe(SEASON_MODIFIERS_ACTIVE ? 1.3 : 1)
  })

  // WP-53B：四季加成暫停（等起神壇）；恢復時把 SEASON_MODIFIERS_ACTIVE 扳 true 並移除 skip。
  it.skip("春季：農田產糧 +30% 與民居人口增速 +20%，並向下相容舊超上限存檔", () => {
    expect(seasonYieldOf("food", "spring")).toBeCloseTo(1.3, 6)
    expect(seasonYieldOf("pop", "spring")).toBeCloseTo(1.2, 6)
    expect(seasonYieldOf("coin", "autumn")).toBeCloseTo(1.15, 6)

    const base = createState(INTERNAL_CONFIG)
    const zero: typeof base = {
      ...base,
      resources: { ...base.resources, food: 0, pop: 100, wood: 0, iron: 0, stone: 0, coin: 0 },
    }
    const springNext = tick(zero, INTERNAL_CONFIG, 3600, undefined, undefined, "spring")
    const neutralNext = tick(zero, INTERNAL_CONFIG, 3600, undefined, undefined, "winter")

    expect(springNext.resources.food / neutralNext.resources.food).toBeCloseTo(1.3, 4)
    expect((springNext.resources.pop - 100) / (neutralNext.resources.pop - 100)).toBeCloseTo(1.2, 4)

    // 舊超上限存檔不得截斷倒扣（選帶 cap 之資源測試，例如 wood）
    const woodDef = INTERNAL_CONFIG.resources.find((r) => r.key === "wood")!
    const woodCap = capOf(woodDef)
    const overCap = { ...zero, resources: { ...zero.resources, wood: woodCap + 999 } }
    const kept = tick(overCap, INTERNAL_CONFIG, 600, undefined, undefined, "spring")
    expect(kept.resources.wood).toBe(woodCap + 999)
  })

  // WP-53B：四季加成暫停（等起神壇）；恢復時把 SEASON_MODIFIERS_ACTIVE 扳 true 並移除 skip。
  it.skip("夏季：徵兵工期 -15% 與出征武將精神力消耗 -15%", () => {
    const baseSec = recruitSeconds("blade", 200, 1, 1, "spring")
    const summerSec = recruitSeconds("blade", 200, 1, 1, "summer")
    expect(summerSec).toBe(Math.max(1, Math.round(baseSec * 0.85)))
    expect(recruitJobSeconds("blade", 200, 1, 1, 0, "summer")).toBe(summerSec)

    const job = withRecruitSeason("summer", () => pushRecruitQueue("blade", 200, 1, 1, 1_000_000, 0))
    expect(job.seconds).toBe(summerSec)

    expect(calcExpeditionSpiritCost(40, "spring")).toBe(40)
    expect(calcExpeditionSpiritCost(40, "summer")).toBe(34)
    expect(calcExpeditionSpiritCost(0, "summer")).toBe(0)

    const roster = createRoster(GENERAL_CONFIG)
    const id = roster.generals[0]?.id
    expect(id).toBeTruthy()
    const gSpring = battleGeneral(roster, id!, GENERAL_CONFIG, undefined, "spring")!
    const gSummer = battleGeneral(roster, id!, GENERAL_CONFIG, undefined, "summer")!
    const springActive = gSpring.skills.find((skill) => skill.kind === "active" && skill.mp > 0)
    const summerActive = gSummer.skills.find((skill) => skill.id === springActive?.id)
    expect(springActive).toBeTruthy()
    expect(summerActive!.mp).toBe(calcExpeditionSpiritCost(springActive!.mp, "summer"))

    const auto = autoFormation(roster, GENERAL_CONFIG)
    const builtSummer = buildSquads(auto.state, GENERAL_CONFIG, STAGE_FILE.stages[0]!, STAGE_FILE, undefined, "summer")
    expect(builtSummer.ok).toBe(true)
  })

  // WP-53B：四季加成暫停（等起神壇）；恢復時把 SEASON_MODIFIERS_ACTIVE 扳 true 並移除 skip。
  it.skip("秋季：市集兌換匯率優惠 +20%（100→60、1000→600）與收稅刀幣 +15%", () => {
    const quotes = rotateQuotes(0, 0).map((q) => ({ ...q, factor: 1 }))
    const normalRate = effectiveRate("wood", quotes, 1, "spring")
    const autumnRate = effectiveRate("wood", quotes, 1, "autumn")
    expect(normalRate).toBe(2)
    expect(tradeReceive(100, normalRate)).toBe(50)
    expect(tradeReceive(100, autumnRate)).toBe(60)
    expect(tradeReceive(1000, normalRate)).toBe(500)
    expect(tradeReceive(1000, autumnRate)).toBe(600)

    const baseTax = taxPerBatch(4, "spring")
    const autumnTax = taxPerBatch(4, "autumn")
    expect(autumnTax).toBe(Math.round(baseTax * 1.15))

    const collected = collectTax(4, Date.now() + 4 * 3600 * 1000, "autumn")
    expect(collected.batches).toBeGreaterThanOrEqual(1)
    expect(collected.coin).toBe(collected.batches * autumnTax)
  })

  // WP-53B：四季加成暫停（等起神壇）；恢復時把 SEASON_MODIFIERS_ACTIVE 扳 true 並移除 skip。
  it.skip("冬季：徵兵耗糧 +15%（不扣至負數）、北門城牆耐久與守城全軍減傷 +20%", () => {
    const springPrice = priceForMen("blade", 100, "spring")
    const winterPrice = priceForMen("blade", 100, "winter")
    expect(winterPrice.food).toBe(Math.max(1, Math.round(springPrice.food * 1.15)))
    expect(recruitPreview("blade", 100, "winter").cost.food).toBe(winterPrice.food)

    const roster = createRoster(GENERAL_CONFIG)
    const baseState = createState(INTERNAL_CONFIG)
    const tightState = {
      ...baseState,
      levels: { ...baseState.levels, gov: 5, barrack: 5 },
      resources: { ...baseState.resources, coin: 100_000, food: winterPrice.food, iron: 10_000 },
    }
    expect(affordableMen("blade", tightState.resources, "winter")).toBe(100)
    const res = recruitTroops(roster, tightState, GENERAL_CONFIG, INTERNAL_CONFIG, "blade", 100, 5, 500, undefined, "winter")
    expect(res.ok).toBe(true)
    expect(res.internal.resources.food).toBeGreaterThanOrEqual(0)

    // 餘糧只夠春季 100 兵時，冬季不得扣成負數
    const springOnlyState = {
      ...tightState,
      resources: { ...tightState.resources, food: springPrice.food },
    }
    const winterCap = affordableMen("blade", springOnlyState.resources, "winter")
    expect(winterCap).toBeLessThan(100)
    const resCapped = recruitTroops(roster, springOnlyState, GENERAL_CONFIG, INTERNAL_CONFIG, "blade", winterCap, 5, 500, undefined, "winter")
    expect(resCapped.ok).toBe(true)
    expect(resCapped.internal.resources.food).toBeGreaterThanOrEqual(0)

    // 北門城防與戰場全軍減傷
    const wave = SIEGE_WAVES[0]!
    const planNormal = buildNorthGateSiegeStage(wave, 200, 4, "spring")
    const planWinter = buildNorthGateSiegeStage(wave, 200, 4, "winter")
    expect(planWinter.wallMaxHp).toBe(siegeWallDurability(4, "winter"))
    expect(planWinter.wallMaxHp).toBe(Math.round(planNormal.wallMaxHp * 1.2))
    expect(planWinter.allyDamageReduce).toBeCloseTo(0.2, 6)
    expect(planNormal.allyDamageReduce).toBe(0)

    expect(siegeWallReductionWithSeason(wallReduction(20), "winter")).toBeLessThanOrEqual(SIEGE_WALL_REDUCE_CAP)
    expect(siegeDefenderDamageTakenMult("winter")).toBeCloseTo(0.8, 6)

    const auto = autoFormation(roster, GENERAL_CONFIG)
    const built = buildSquads(auto.state, GENERAL_CONFIG, planWinter.stage, STAGE_FILE, undefined, "winter")
    const boardWinter = createBoard(built.squads, "siege_w1", {
      wave: planWinter.wave.wave,
      waveName: planWinter.wave.name,
      tierLabel: planWinter.tier.label,
      wallLevel: planWinter.wallLevel,
      wallMaxHp: planWinter.wallMaxHp,
      wallReduce: 0.25,
      allyDamageReduce: planWinter.allyDamageReduce,
      arrowZoneMaxX: planWinter.arrowZoneMaxX,
      breachMaxX: planWinter.breachMaxX,
      towerDamage: planWinter.towerDamage,
      bossCell: planWinter.bossCell,
    })
    expect(boardWinter.siege?.allyDamageReduce).toBeCloseTo(0.2, 6)
  })

  it("四季粒子與色溫確定性計算、熱開關關閉時停用", () => {
    expect(CITY_SEASON_PARTICLE_COUNT.winter).toBe(24)
    expect(seasonParticleAt("spring", 0, 12_345, 1000, 600).kind).toBe("petal")
    expect(seasonParticleAt("summer", 0, 12_345, 1000, 600).kind).toBe("mote")
    expect(seasonParticleAt("autumn", 0, 12_345, 1000, 600).kind).toBe("maple")
    expect(seasonParticleAt("winter", 0, 12_345, 1000, 600).kind).toBe("snow")
    expect(seasonTintOf("winter").alpha).toBeGreaterThan(seasonTintOf("spring").alpha)
    expect(winterMistAt(0, 5000, 1000, 600).alpha).toBeGreaterThan(0)

    expect(vfxOn("cityAtmosphereVfx")).toBe(true)
    setVfxFlag("cityAtmosphereVfx", false)
    expect(vfxOn("cityAtmosphereVfx")).toBe(false)
  })

  it("實機巡檢 Bug 修復回歸：寶庫分頁層級、modal 鎖定、MOCK 早退與 toast 穿透、紅線零違規", () => {
    const badgeSrc = readSrc("src/ui/city/SeasonBadge.tsx")
    expect(badgeSrc).not.toMatch(/rgba\s*\(|opacity/i)
    expect(badgeSrc).not.toMatch(/console\./)
    expect(badgeSrc).toContain('data-ui-id="season_badge"')
    expect(badgeSrc).toContain('data-ui-id="season_badge_detail"')
    expect(badgeSrc).toContain('data-ui-id="season_countdown"')

    const seasonsSrc = readSrc("src/config/seasons.ts")
    expect(seasonsSrc).not.toMatch(/console\./)

    const sectSrc = readSrc("src/ui/city/SectPanel.tsx")
    expect(sectSrc).toMatch(/zIndex:\s*45/)

    const treasurySrc = readSrc("src/ui/city/TreasuryPanel.tsx")
    expect(treasurySrc).toContain("zIndex: 2")

    const citySrc = readSrc("src/ui/city/CityScreen.tsx")
    expect(citySrc).toContain("treasuryOpen")
    expect(citySrc).toMatch(/anyModalOpen\s*=[\s\S]*treasuryOpen/)
    expect(citySrc).toMatch(/setTreasuryOpen\(false\)[\s\S]*setForgeOpen\(false\)[\s\S]*setRosterOpen\(false\)[\s\S]*setSkillOpen\(false\)[\s\S]*setEquipOpen\(false\)/)
    expect(citySrc).toMatch(/data-ui-id="toast"[\s\S]*pointerEvents:\s*"none"/)
    expect(citySrc).toMatch(/setEquipOpen\(true\)\s*notify\([^)]*\)\s*return/g)
    expect((citySrc.match(/setSkillOpen\(true\)\s*notify\([^)]*\)\s*return/g) ?? []).length).toBeGreaterThanOrEqual(3)
    expect(citySrc).toContain("<SeasonBadge")

    const devConsoleSrc = readSrc("src/ui/dev/DevConsole.tsx")
    expect(devConsoleSrc).toContain('data-ui-id="dev_season_controls"')
    expect(devConsoleSrc).toContain('data-ui-id={`dev_season_${season}`}')
  })
})
