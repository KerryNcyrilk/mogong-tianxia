import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { SEASONS, SEASON_MODIFIERS_ACTIVE, getSeasonModifiers } from "../src/config/seasons.ts"
import { GOD_ALTAR, weatherEffectsActive } from "../src/config/godAltar.ts"

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8")

describe("WP-53B 天氣暫隱／起神壇預留／民心移位／北門駐防延後", () => {
  it("四季數值加成暫時全部回中性（等起神壇）", () => {
    expect(SEASON_MODIFIERS_ACTIVE).toBe(false)
    for (const season of SEASONS) {
      const mods = getSeasonModifiers(season)
      expect(mods.foodProdMult).toBe(1)
      expect(mods.popGrowthMult).toBe(1)
      expect(mods.recruitTimeMult).toBe(1)
      expect(mods.recruitFoodCostMult).toBe(1)
      expect(mods.expeditionSpiritCostMult).toBe(1)
      expect(mods.marketRateMult).toBe(1)
      expect(mods.coinTaxMult).toBe(1)
      expect(mods.siegeDefenseBonus).toBe(0)
    }
  })

  it("起神壇槽位已預留，開局未解鎖，建成前唔播天氣", () => {
    expect(GOD_ALTAR.zoneId).toBe("altar")
    expect(GOD_ALTAR.label).toBe("起神壇")
    expect(GOD_ALTAR.unlockedByDefault).toBe(false)
    expect(weatherEffectsActive(null)).toBe(false)
    expect(weatherEffectsActive({})).toBe(false)
    expect(weatherEffectsActive({ altarBuilt: false })).toBe(false)
    expect(weatherEffectsActive({ altarBuilt: true })).toBe(true)
  })

  it("四季粒子與冬霧受天氣開關管制，季節名稱牌照舊", () => {
    const vfx = src("src/vfx/CityAtmosphereCanvas.tsx")
    expect(vfx).toContain("weather = false")
    expect(vfx).toContain("weather && activeSeason === \"winter\"")
    expect(vfx).toContain("weather ? CITY_SEASON_PARTICLE_COUNT[activeSeason] : 0")
    const city = src("src/ui/city/CityScreen.tsx")
    expect(city).toContain("weather={weatherEffectsActive(internal)}")
    expect(city).toContain("<SeasonBadge")
  })

  it("北門駐防入口要等北門塔 Lv.2；告急事件照樣顯示", () => {
    const city = src("src/ui/city/CityScreen.tsx")
    expect(city).toContain("NORTHGATE_ALERT_GATE_LEVEL")
    expect(city).toContain("if (!gateOpen || gateLv < NORTHGATE_ALERT_GATE_LEVEL) return null")
    // Lv.1 時事件入口亦嚴格關閉
    expect(city).toContain("facilityLevel(internalRef.current.levels, \"gate_n\") < NORTHGATE_ALERT_GATE_LEVEL")
  })

  it("民心由左下武將狀態移到爵位下方，帶書面語說明", () => {
    const left = src("src/ui/city/LeftPanel.tsx")
    expect(left).toContain('data-ui-id="monarch_morale_view"')
    expect(left).toContain("民心影響人口增長速度、資源產出效率與出征／守城初始士氣")
    expect(left).not.toContain("· 民心${morale}")
  })
})
