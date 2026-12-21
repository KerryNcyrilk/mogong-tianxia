import { describe, expect, it } from "vitest"
import layout from "../data/cityLayoutV3.json"
import {
  FACILITIES,
  GOV_MAX_LEVEL,
  capFor,
  exportFacilitiesConfig,
  facilityLevel,
  govUnlockTable,
  isUnlocked,
  popCapacity,
  productionDelta,
  productionPerHour,
  resetPrestigeForTest,
  addPrestige,
  readPrestige,
  upgradeBlock,
  upgradePrestige,
} from "../src/config/facilities.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createState, enqueue } from "../src/internal/engine.ts"

const ids = FACILITIES.map((item) => item.id)

describe("WP-18 設施登記表", () => {
  it("正好 17 棟，id 唯一，同 cityLayoutV3 的 17 個 zone 一一對應", () => {
    expect(FACILITIES.length).toBe(17)
    expect(new Set(ids).size).toBe(17)
    const zoneIds = (layout as { zones: { id: string }[] }).zones.map((zone) => zone.id)
    expect(zoneIds.length).toBe(17)
    expect([...ids].sort()).toEqual([...zoneIds].sort())
  })

  it("官府 15 級、民居 +80、官府 +60（白手興家版人口曲線）", () => {
    const gov = FACILITIES.find((item) => item.id === "gov")!
    expect(gov.maxLevel).toBe(GOV_MAX_LEVEL)
    expect(gov.popPerLevel).toBe(60)
    expect(FACILITIES.find((item) => item.id === "house")?.popPerLevel).toBe(80)
    // 80 + 14×60 + 24×80 = 2,840
    expect(popCapacity(15, 25)).toBe(80 + 14 * 60 + 24 * 80)
  })

  it("上限公式：資源 min(30, 官府×3)、民居 min(25, 官府×2)、軍備 min(20, floor(×1.5))、特殊 = 官府", () => {
    expect(capFor("farm", 1)).toBe(3)
    expect(capFor("farm", 10)).toBe(30)
    expect(capFor("forest", 15)).toBe(30)
    expect(capFor("house", 1)).toBe(4) // WP-18B：官府×2+2 打底
    expect(capFor("barrack", 12)).toBe(25)
    expect(capFor("house", 15)).toBe(25)
    expect(capFor("drill", 1)).toBe(2) // WP-19：軍備 min(20, floor(×1.5)+1) 打底
    expect(capFor("gate_n", 15)).toBe(20)
    expect(capFor("market", 15)).toBe(15)
    expect(capFor("shrine", 5)).toBe(5)
    expect(capFor("gov", 3)).toBe(GOV_MAX_LEVEL)
  })

  it("四資源產出曲線對得上官方 Lv.1 值與公式", () => {
    // WP-62A：Lv.1 1,500、Lv.2 2,400、Lv.3 3,600；Lv.5 起接回 WP-60C 原表。
    expect(productionPerHour("farm", 1)).toBe(1500)
    expect(productionPerHour("forest", 1)).toBe(1500)
    expect(productionPerHour("mine", 1)).toBe(1500)
    expect(productionPerHour("quarry", 1)).toBe(1500)
    expect(productionPerHour("farm", 2)).toBe(2400)
    expect(productionPerHour("farm", 3)).toBe(3600)
    expect(productionPerHour("farm", 5)).toBe(3600)
    expect(productionPerHour("farm", 7)).toBe(9500)
    expect(productionPerHour("farm", 10)).toBe(30000)
    expect(productionDelta("farm", 10)).toBe(productionPerHour("farm", 10) - productionPerHour("farm", 9))
    expect(productionPerHour("gov", 10)).toBe(0)
  })

  it("官府門檻：基礎 8 棟（Lv.1）→ 市集（Lv.2）→ 工坊北門塔酒館（Lv.3）→ 馬廄亭院（Lv.4）→ 書院池塘寶塔（Lv.5）", () => {
    // WP-76：全城由零建起，八棟基礎設施（含礦山、石窟）在官府 Lv.1 即開放。
    expect(FACILITIES.filter((item) => item.unlockGov <= 1).length).toBe(8)
    expect(isUnlocked("market", 1)).toBe(false)
    expect(isUnlocked("market", 2)).toBe(true)
    expect(isUnlocked("tavern", 1)).toBe(false)
    expect(isUnlocked("tavern", 2)).toBe(false)
    expect(isUnlocked("tavern", 3)).toBe(true)
    // 基礎資源設施：礦山、石窟隨官府 Lv.1 開放。
    expect(isUnlocked("mine", 1)).toBe(true)
    expect(isUnlocked("mine", 2)).toBe(true)
    expect(isUnlocked("quarry", 1)).toBe(true)
    // 官府 3：工坊、北門塔。
    expect(isUnlocked("gate_n", 2)).toBe(false)
    expect(isUnlocked("gate_n", 3)).toBe(true)
    expect(isUnlocked("workshop", 2)).toBe(false)
    expect(isUnlocked("workshop", 3)).toBe(true)
    // 官府 4：馬廐、亭院。
    expect(isUnlocked("stable", 3)).toBe(false)
    expect(isUnlocked("stable", 4)).toBe(true)
    // 官府 5：墨家書院、池塘、寶塔。
    expect(isUnlocked("academy", 4)).toBe(false)
    expect(isUnlocked("academy", 5)).toBe(true)
    expect(isUnlocked("shrine", 4)).toBe(false)
    expect(isUnlocked("shrine", 5)).toBe(true)
  })

  it("官府 Lv.1–15 解鎖總覽每級遞增，上限同步", () => {
    const rows = govUnlockTable()
    expect(rows.length).toBe(15)
    expect(rows[0].newlyUnlocked.sort()).toEqual(["barrack", "drill", "farm", "forest", "gov", "house", "mine", "quarry"].sort())
    // 官府 2：市集（礦山、石窟已在 Lv.1 開放）
    expect(rows[1].newlyUnlocked.sort()).toEqual(["market"].sort())
    // 官府 3：工坊、北門塔、酒館（酒館不再與第 2 武將位同級）
    expect(rows[2].newlyUnlocked.sort()).toEqual(["gate_n", "tavern", "workshop"].sort())
    // 官府 4：馬廄、亭院
    expect(rows[3].newlyUnlocked.sort()).toEqual(["pavilion", "stable"].sort())
    // 官府 5：墨家書院、池塘、寶塔
    expect(rows[4].newlyUnlocked.sort()).toEqual(["academy", "pond", "shrine"].sort())
    expect(rows[5].newlyUnlocked).toEqual([])
    expect(rows[0].caps).toEqual({ resource: 3, population: 4, military: 2, special: 1 })
    expect(rows[14].caps).toEqual({ resource: 30, population: 25, military: 20, special: 15 })
  })

  it("升級檢核：未解鎖／到頂／已滿級三種原因", () => {
    expect(upgradeBlock("market", { gov: 1 })).toBe("需官府 Lv.2")
    expect(upgradeBlock("farm", { gov: 1, farm: 3 })).toBe("已達當前上限 Lv.3（需升官府）")
    expect(upgradeBlock("gov", { gov: 15 })).toBe("已滿級（Lv.15）")
    expect(upgradeBlock("farm", { gov: 5, farm: 1 })).toBe("")
    expect(facilityLevel({}, "pond")).toBe(1)
  })

  it("聲望：每次升級 4×目標級；addPrestige 累加並持久化", () => {
    expect(upgradePrestige(2)).toBe(8)
    expect(upgradePrestige(15)).toBe(60)
    resetPrestigeForTest(1280)
    expect(addPrestige(30)).toBe(1310)
    expect(addPrestige(60)).toBe(1370)
    expect(readPrestige()).toBe(1370)
    resetPrestigeForTest(1280)
  })

  it("匯出 facilities-config.json：17 棟、四段上限公式、產出公式", () => {
    const json = exportFacilitiesConfig() as {
      facilities: { id: string; capAtGov15: number; productLv1: number | null }[]
      caps: Record<string, string>
      production: { formula: string }
    }
    expect(json.facilities.length).toBe(17)
    expect(json.caps.resource).toBe("min(30, 官府×3)")
    expect(json.caps.population).toBe("min(25, 官府×2+2)")
    expect(json.production.formula).toContain("1,500")
    expect(json.facilities.find((item) => item.id === "quarry")?.productLv1).toBe(1500)
    expect(json.facilities.find((item) => item.id === "farm")?.capAtGov15).toBe(30)
  })
})

describe("WP-18 引擎接線", () => {
  it("INTERNAL_CONFIG 補齊全部設施（WP-19 起 6 棟官方 + 11 棟新增 = 17 棟）", () => {
    const kinds = INTERNAL_CONFIG.buildings.map((item) => item.kind)
    expect(INTERNAL_CONFIG.buildings.length).toBe(17)
    expect(kinds).toContain("forest")
    expect(kinds).toContain("mine")
    expect(kinds).toContain("quarry")
    expect(kinds).toContain("gate_n")
    expect(kinds).toContain("shrine")
  })

  it("官府 Lv.1 時市集未解鎖，入隊被擋", () => {
    const state = createState(INTERNAL_CONFIG)
    const result = enqueue(state, INTERNAL_CONFIG, "market")
    expect(result.ok).toBe(false)
    expect(result.reason).toBe("locked")
  })

  it("已達官府聯動上限（農田 Lv.3 @ 官府1）再升被擋", () => {
    const state = createState(INTERNAL_CONFIG)
    state.levels.farm = 3
    const result = enqueue(state, INTERNAL_CONFIG, "farm")
    expect(result.ok).toBe(false)
    expect(result.reason).toBe("max-level")
  })

  it("官府 Lv.5 時農田 Lv.2 可正常入隊（上限 15）", () => {
    const state = createState(INTERNAL_CONFIG)
    state.levels.gov = 5
    state.levels.farm = 2
    state.resources.coin = 50000
    state.resources.wood = 50000
    const result = enqueue(state, INTERNAL_CONFIG, "farm")
    expect(result.ok).toBe(true)
    expect(result.state.slots.some((slot) => slot.kind === "farm")).toBe(true)
  })
})

describe("WP-18 第 16 區石窟", () => {
  const zones = (layout as unknown as { zones: { id: string; polygon: number[][]; badge: number[] }[] }).zones

  function bbox(polygon: number[][]) {
    const xs = polygon.map((point) => point[0])
    const ys = polygon.map((point) => point[1])
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
  }

  it("石窟位於森林與礦山之間，同任何 zone 的包圍盒不相交", () => {
    const quarry = zones.find((zone) => zone.id === "quarry")!
    expect(quarry).toBeTruthy()
    const q = bbox(quarry.polygon)
    const forest = bbox(zones.find((zone) => zone.id === "forest")!.polygon)
    const mine = bbox(zones.find((zone) => zone.id === "mine")!.polygon)
    expect(q.x0).toBeGreaterThan(forest.x1)
    expect(q.x1).toBeLessThan(mine.x0)
    for (const zone of zones) {
      if (zone.id === "quarry") continue
      const b = bbox(zone.polygon)
      const overlap = q.x0 < b.x1 && b.x0 < q.x1 && q.y0 < b.y1 && b.y0 < q.y1
      expect(overlap, `石窟與 ${zone.id} 重疊`).toBe(false)
    }
  })
})
