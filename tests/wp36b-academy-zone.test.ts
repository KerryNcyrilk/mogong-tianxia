import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { ACADEMY_NAME, ACADEMY_ZONE_ID, ZONE_DISPLAY_NAME, isAcademyZone, zoneDisplayName } from "../src/ui/city/zoneName.ts"
import { TECH_TREE, techByGroup, techUnlockLevel, techUnlockedAt } from "../src/config/techTree.ts"
import { FACILITIES } from "../src/config/facilities.ts"
import { QUESTS } from "../src/config/questsAndSiege.ts"

const layout = JSON.parse(readFileSync("data/cityLayoutV3.json", "utf8")) as {
  zones: { id: string; label: string; action?: string }[]
}

describe("WP-36B 書院熱區：指派 stable（馬廐）顯示為墨家書院", () => {
  it("zoneDisplayName 把馬廐／stable 一律映射為墨家書院", () => {
    expect(zoneDisplayName("馬廐")).toBe("墨家書院")
    expect(zoneDisplayName("stable")).toBe("墨家書院")
    expect(zoneDisplayName("校場")).toBe("點兵校場")
    expect(zoneDisplayName("兵營倉庫")).toBe("徵兵營")
    expect(zoneDisplayName("酒館")).toBe("酒館")
  })

  it("isAcademyZone 認得 id／舊 label／顯示名", () => {
    expect(isAcademyZone(ACADEMY_ZONE_ID)).toBe(true)
    expect(isAcademyZone("馬廐")).toBe(true)
    expect(isAcademyZone(ACADEMY_NAME)).toBe(true)
    expect(isAcademyZone("shrine")).toBe(false)
  })

  it("映射表含 stable 條目且顯示名唯一", () => {
    expect(ZONE_DISPLAY_NAME["馬廐"]).toBe(ACADEMY_NAME)
    expect(Object.values(ZONE_DISPLAY_NAME).filter((name) => name === ACADEMY_NAME)).toHaveLength(3)
  })
})

describe("WP-36B 紅線 cityLayoutV3.json 零改動", () => {
  it("維持 16 區、零新增", () => {
    expect(layout.zones).toHaveLength(16)
    expect(new Set(layout.zones.map((zone) => zone.id)).size).toBe(16)
  })

  it("stable 區 label 仍為馬廐、action 仍為 MOCK_馬廐（只改顯示層）", () => {
    const stable = layout.zones.find((zone) => zone.id === "stable")
    expect(stable?.label).toBe("馬廐")
    expect(stable?.action).toBe("MOCK_馬廐")
  })
})

describe("WP-36B 設施註冊：stable 更名墨家書院但曲線不變", () => {
  const stable = FACILITIES.find((item) => item.id === "stable")

  it("顯示名與用途說明已改", () => {
    expect(stable?.label).toBe("墨家書院")
    expect(stable?.note).toContain("墨經科技")
    expect(stable?.note).toContain("書院等級")
  })

  it("成本／工期／上限沿用舊值，unlockGov 下調至 1（開局即有）", () => {
    expect(stable?.maxLevel).toBe(15)
    expect(stable?.seconds).toBe(200)
    expect(stable?.cost).toEqual({ coin: 2600, wood: 500, iron: 100 })
    expect(stable?.unlockGov).toBe(1)
  })
})

describe("WP-36B 科技解鎖門檻＝書院等級", () => {
  it("內政 4 項對應 Lv.1–4、軍事 5 項 Lv.1–5、城防 3 項 Lv.1–3", () => {
    expect(techByGroup("domestic").map(techUnlockLevel)).toEqual([1, 2, 3, 4])
    expect(techByGroup("military").map(techUnlockLevel)).toEqual([1, 2, 3, 4, 5])
    expect(techByGroup("defence").map(techUnlockLevel)).toEqual([1, 2, 3])
    expect(TECH_TREE).toHaveLength(12)
  })

  it("techUnlockedAt 以書院等級比較", () => {
    const all = TECH_TREE
    expect(all.filter((def) => techUnlockedAt(def, 1))).toHaveLength(3)
    expect(all.filter((def) => techUnlockedAt(def, 3))).toHaveLength(9)
    expect(all.filter((def) => techUnlockedAt(def, 5))).toHaveLength(12)
    expect(techUnlockedAt(all[0], 0)).toBe(true)
  })
})

describe("WP-36B 主城入口與面板契約", () => {
  const screen = readFileSync("src/ui/city/CityScreen.tsx", "utf8")
  const panel = readFileSync("src/ui/city/TechPanel.tsx", "utf8")
  const scenic = readFileSync("src/ui/city/ScenicPanel.tsx", "utf8")

  it("CityScreen 點 stable 開 TechPanel，並傳真實書院等級", () => {
    expect(screen).toContain("isAcademyZone(zone)")
    expect(screen).toContain("setTechOpen(true)")
    expect(screen).toContain('facilityLevel(internal.levels, "stable")')
    expect(screen).toContain('openUpgrade("stable")')
    expect(screen).toContain('message === "MOCK_馬廐"')
  })

  it("書院研習在 UI 層再守一次門檻", () => {
    expect(screen).toContain("techUnlockLevel(def)")
    expect(screen).toContain("需書院 Lv.")
  })

  it("TechPanel 有升級書院鈕與需書院 Lv.X 提示", () => {
    expect(panel).toContain("tech_upgrade_academy")
    expect(panel).toContain("升級書院")
    expect(panel).toContain("academyLevel")
    expect(panel).toContain("需書院 Lv.")
    expect(panel).toContain("PanelHeader")
  })

  it("寶塔面板已撤除舊書院入口", () => {
    expect(scenic).not.toContain("shrine_tech_entry")
    expect(scenic).not.toContain("onOpenTech")
  })

  it("Q13 學宮初研「前往」指向 stable", () => {
    expect(QUESTS.find((quest) => quest.id === "Q13")?.zone).toBe("stable")
  })

  it("兩個檔案都冇 console.log 殘留", () => {
    expect(panel.includes("console.log")).toBe(false)
    expect(screen.includes("console.log")).toBe(false)
  })
})
