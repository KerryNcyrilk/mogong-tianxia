/**
 * WP-36B 覆寫（2026-12-02 00:18 派單）：
 * 墨家書院獨立成主城第 17 區 `academy`，`stable`（馬廐）還原原樣。
 * 依據：`refs/ref_academy_building.jpg` 對位 `city_full_base_v11_2496x1440.jpg`
 * 的多尺度 NCC（s=0.83、offset 36,1041、score 0.838）。
 */
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { ACADEMY_NAME, ACADEMY_ZONE_ID, isAcademyZone, zoneDisplayName } from "../src/ui/city/zoneName.ts"
import { TECH_TREE, techUnlockLevel, techUnlockedAt } from "../src/config/techTree.ts"
import { FACILITIES, capFor, isUnlocked } from "../src/config/facilities.ts"
import { QUESTS } from "../src/config/questsAndSiege.ts"
import { createState, deserialize, serialize } from "../src/internal/engine.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"

const ui = (path: string) => readFileSync(new URL(`../src/ui/${path}`, import.meta.url), "utf8")
const layout = JSON.parse(readFileSync("data/cityLayoutV3.json", "utf8")) as {
  art: { src: string; w: number; h: number }
  zones: { id: string; label: string; action?: string; badge: [number, number]; polygon: [number, number][] }[]
}

function inside(zone: { polygon: [number, number][] }, x: number, y: number): boolean {
  let hit = false
  const pts = zone.polygon
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const [xi, yi] = pts[i]
    const [xj, yj] = pts[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
  }
  return hit
}

describe("WP-36B 第 17 區 academy（墨家書院）", () => {
  it("cityLayoutV3 共 17 區，academy 有 label／action／badge 在區內", () => {
    expect(layout.zones).toHaveLength(17)
    const academy = layout.zones.find((zone) => zone.id === "academy")
    expect(academy).toBeTruthy()
    expect(academy!.label).toBe("墨家書院")
    expect(academy!.action).toBeTruthy()
    expect(academy!.polygon.length).toBeGreaterThanOrEqual(4)
    expect(inside(academy!, academy!.badge[0], academy!.badge[1])).toBe(true)
  })

  it("academy 與所有既有熱區零重疊（8px 採樣）", () => {
    const academy = layout.zones.find((zone) => zone.id === "academy")!
    for (const zone of layout.zones) {
      if (zone.id === "academy") continue
      let shared = 0
      for (let y = 0; y <= layout.art.h; y += 8) {
        for (let x = 0; x <= layout.art.w; x += 8) {
          if (inside(academy, x, y) && inside(zone, x, y)) shared += 1
          if (shared > 1) break
        }
        if (shared > 1) break
      }
      expect(shared, `academy × ${zone.id}`).toBeLessThanOrEqual(1)
    }
  })

  it("stable（馬廐）還原原樣：label／action／多邊形／名牌不變", () => {
    const stable = layout.zones.find((zone) => zone.id === "stable")!
    expect(stable.label).toBe("馬廐")
    expect(stable.action).toBe("MOCK_馬廐")
    expect(stable.badge).toEqual([360, 560])
    expect(stable.polygon).toEqual([[228, 486], [508, 494], [502, 684], [222, 676]])
  })

  it("熱區落在主城中下方紅瓦院落（含雙塔），不超出畫布", () => {
    const academy = layout.zones.find((zone) => zone.id === "academy")!
    const xs = academy.polygon.map((p) => p[0])
    const ys = academy.polygon.map((p) => p[1])
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0)
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...xs)).toBeLessThanOrEqual(layout.art.w)
    expect(Math.max(...ys)).toBeLessThanOrEqual(layout.art.h)
    // 主城中下方：x 50–570、y 1058–1421（對位結果）
    expect(Math.min(...xs)).toBeCloseTo(50, -1)
    expect(Math.max(...ys)).toBeGreaterThan(1380)
  })

  it("底圖零像素改動：art 仍指向 v11 2496×1440", () => {
    expect(layout.art.src).toBe("/art/v3/city_full_base_v11_2496x1440.jpg")
    expect(layout.art.w).toBe(2496)
    expect(layout.art.h).toBe(1440)
  })
})

describe("WP-36B 設施：academy 註冊、stable 回滾", () => {
  it("academy 存在且為特殊類（上限＝官府 Lv，第二階段官府 Lv.3 解鎖）", () => {
    const academy = FACILITIES.find((item) => item.id === "academy")
    expect(academy).toBeTruthy()
    expect(academy!.label).toBe("墨家書院")
    expect(academy!.group).toBe("special")
    expect(academy!.unlockGov).toBe(3)
    expect(capFor("academy", 1)).toBe(1)
    expect(capFor("academy", 7)).toBe(7)
  })

  it("stable 回滾為馬廐、第三階段官府 5 級解鎖", () => {
    const stable = FACILITIES.find((item) => item.id === "stable")!
    expect(stable.label).toBe("馬廐")
    expect(stable.unlockGov).toBe(5)
    expect(isUnlocked("stable", 1)).toBe(false)
    expect(isUnlocked("stable", 5)).toBe(true)
    expect(isUnlocked("academy", 1)).toBe(false)
    expect(isUnlocked("academy", 3)).toBe(true)
  })

  it("舊存檔缺 buildings.academy 時自動補 1 級", () => {
    const fresh = createState(INTERNAL_CONFIG, 1700000000000)
    const legacy = { ...fresh, levels: { ...fresh.levels } }
    delete (legacy.levels as Record<string, number>).academy
    const raw = serialize(legacy)
    const loaded = deserialize(raw, INTERNAL_CONFIG)
    expect(loaded).not.toBe(null)
    expect(loaded!.levels.academy).toBe(1)
  })

  it("已有 academy 等級的存檔原值保留", () => {
    const fresh = createState(INTERNAL_CONFIG, 1700000000000)
    const raw = serialize({ ...fresh, levels: { ...fresh.levels, academy: 4 } })
    expect(deserialize(raw, INTERNAL_CONFIG)!.levels.academy).toBe(4)
  })
})

describe("WP-36B 主城入口與面板契約", () => {
  it("isAcademyZone 只認 academy 與顯示名，唔再認馬廐", () => {
    expect(ACADEMY_ZONE_ID).toBe("academy")
    expect(isAcademyZone("academy")).toBe(true)
    expect(isAcademyZone(ACADEMY_NAME)).toBe(true)
    expect(isAcademyZone("stable")).toBe(false)
    expect(isAcademyZone("馬廐")).toBe(false)
  })

  it("zoneDisplayName 不再把馬廐映射成書院", () => {
    expect(zoneDisplayName("馬廐")).toBe("馬廐")
    expect(zoneDisplayName("校場")).toBe("點兵校場")
    expect(zoneDisplayName("兵營倉庫")).toBe("徵兵營")
    expect(zoneDisplayName("墨家書院")).toBe("墨家書院")
  })

  it("CityScreen：點 academy 開 TechPanel，傳真實書院等級／上限，升級走 academy", () => {
    const city = ui("city/CityScreen.tsx")
    expect(city).toContain('academyLevel={facilityLevel(internal.levels, "academy")}')
    expect(city).toContain('item.id === "academy"')
    expect(city).toContain('openUpgrade("academy")')
    expect(city).toContain("isAcademyZone(zone)")
    expect(city).toContain('message === "MOCK_書院"')
    expect(city).not.toContain('MOCK_馬廐" || message')
    // WP-37B：stable 可作「馬廄」正常讀等級（騎兵馴養），但書院等級／上限絕不可再讀 stable。
    expect(city).not.toContain('academyLevel={facilityLevel(internal.levels, "stable")')
  })

  it("TechPanel：木框山水標題墨家書院 Lv.X＋升級書院／關閉並排", () => {
    const tech = ui("city/TechPanel.tsx")
    expect(tech).toContain('title="墨家書院"')
    expect(tech).toContain("level={level}")
    expect(tech).toContain("升級書院")
    expect(tech).toContain("書院已達上限")
    expect(tech).toContain("tech_close")
  })

  it("Q13（學宮初研）「前往」指向 academy", () => {
    const quest = QUESTS.find((item) => item.id === "Q13")
    expect(quest).toBeTruthy()
    expect(quest!.zone).toBe("academy")
    expect(quest!.goal.kind).toBe("techAny")
  })
})

describe("WP-36B 書院等級 → 科技解鎖門檻", () => {
  it("12 項科技、Lv.1 只開三組首項、Lv.5 全開", () => {
    expect(TECH_TREE.length).toBe(12)
    const lv1 = TECH_TREE.filter((def) => techUnlockedAt(def, 1))
    expect(lv1.length).toBe(3)
    expect(techUnlockLevel(TECH_TREE[0])).toBe(1)
    expect(TECH_TREE.every((def) => techUnlockedAt(def, 5))).toBe(true)
  })
})
