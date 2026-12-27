import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { pavilionBuiltLevel } from "../src/config/cityEvents20.ts"
import { FACILITIES } from "../src/config/facilities.ts"
import {
  FEATURE_FACILITY_IDS,
  effectiveFacilityBuiltLevel,
  facilityIdForAction,
  isFacilityUnbuilt,
  resolveFacilityEntryRoute,
  type ProgressionInput,
} from "../src/config/progression.ts"
import { FORMAL_START, applyStartProfile } from "../src/general/startProfile.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster } from "../src/general/engine.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createState } from "../src/internal/engine.ts"
import { UpgradeDialog } from "../src/ui/city/UpgradeDialog.tsx"

const ROOT = resolve(__dirname, "..")
const cityScreenSource = readFileSync(resolve(ROOT, "src/ui/city/CityScreen.tsx"), "utf8")

function progAtGov(govLevel: number, extra: Partial<ProgressionInput> = {}): ProgressionInput {
  return {
    govLevel,
    clearedStages: ["s_yecun", "s_shankou", "s_qinying", "s_4", "s_5"],
    claimedQuests: [],
    siegeClearedWaves: 3,
    prestige: 2500,
    testUnlockAll: false,
    tutorialStep: 10,
    tutorialCompleted: true,
    ...extra,
  }
}

describe("Item 59：全城未建（Lv.0）設施點擊或引導跳轉一律開 openUpgrade(id)，嚴禁直接入內部功能頁", () => {
  it("1) effectiveFacilityBuiltLevel／isFacilityUnbuilt 對亭院（缺鍵／0 級）與其餘 15 棟設施判定嚴格一致", () => {
    const t0 = 1_700_000_000_000
    const formal = applyStartProfile(createRoster(GENERAL_CONFIG, t0), createState(INTERNAL_CONFIG, t0), "formal")
    expect(FORMAL_START.buildings?.pavilion).toBeUndefined()
    expect(pavilionBuiltLevel(formal.internal.levels)).toBe(0)
    expect(effectiveFacilityBuiltLevel(formal.internal.levels, "pavilion")).toBe(0)
    expect(isFacilityUnbuilt(formal.internal.levels, "pavilion")).toBe(true)
    expect(isFacilityUnbuilt({ pavilion: 0 }, "pavilion")).toBe(true)
    expect(isFacilityUnbuilt({ pavilion: 1 }, "pavilion")).toBe(false)

    for (const id of FEATURE_FACILITY_IDS) {
      expect(isFacilityUnbuilt({ [id]: 0 }, id), `${id}=0 應判為未建`).toBe(true)
      expect(isFacilityUnbuilt({ [id]: 1 }, id), `${id}=1 應判為已建`).toBe(false)
    }
  })

  it("2) 全部 10 棟具內部功能介面之設施（pavilion／pond／shrine／market／academy／stable／workshop／tavern／barrack／drill）：未解鎖只出鎖定提示、已解鎖 Lv.0 必開 upgrade、Lv.>=1 才開 feature", () => {
    // 官府 Lv.1（未開測試全開）下，高階建築（market/tavern/workshop/stable/pavilion/academy/pond/shrine）即使 Lv.0 亦必須攔截為 locked
    const lockedGov1 = progAtGov(1)
    for (const id of ["market", "tavern", "workshop", "stable", "pavilion", "academy", "pond", "shrine"] as const) {
      const route = resolveFacilityEntryRoute(id, { [id]: 0 }, lockedGov1)
      expect(route.kind, `${id} 未解鎖時嚴禁開 upgrade 或 feature`).toBe("locked")
      if (route.kind === "locked") {
        expect(route.notice).toContain("🔒")
      }
    }

    // 官府 Lv.8（全階段已解鎖）下，任何設施 Lv.0 一律走 upgrade（包括 pavilion 缺鍵與 pavilion: 0）
    const unlockedAll = progAtGov(8)
    expect(resolveFacilityEntryRoute("pavilion", {}, unlockedAll)).toEqual({
      kind: "upgrade",
      facilityId: "pavilion",
    })
    expect(resolveFacilityEntryRoute("pavilion", { pavilion: 0 }, unlockedAll)).toEqual({
      kind: "upgrade",
      facilityId: "pavilion",
    })

    for (const id of FEATURE_FACILITY_IDS) {
      expect(
        resolveFacilityEntryRoute(id, { [id]: 0 }, unlockedAll),
        `${id} 已解鎖但 Lv.0 時必須走 upgrade`,
      ).toEqual({ kind: "upgrade", facilityId: id })

      expect(
        resolveFacilityEntryRoute(id, { [id]: 1 }, unlockedAll),
        `${id} 已解鎖且 Lv.1 時才走 feature`,
      ).toEqual({ kind: "feature", facilityId: id })
    }

    // 純升級建築（gov／house／farm／forest／mine／quarry）無論 Lv.0 或 Lv.>=1 皆走 upgrade
    for (const id of ["gov", "house", "farm", "forest", "mine", "quarry"] as const) {
      expect(resolveFacilityEntryRoute(id, { [id]: 0 }, unlockedAll)).toEqual({ kind: "upgrade", facilityId: id })
      expect(resolveFacilityEntryRoute(id, { [id]: 2 }, unlockedAll)).toEqual({ kind: "upgrade", facilityId: id })
    }
  })

  it("3) 所有地圖熱區與側欄／捷徑 MOCK_* 訊息皆完整映射至設施 id，無一漏網", () => {
    const cases: readonly [string, string][] = [
      ["MOCK_亭院", "pavilion"],
      ["MOCK_池塘", "pond"],
      ["MOCK_寶塔", "shrine"],
      ["MOCK_市集", "market"],
      ["MOCK_升級:market", "market"],
      ["MOCK_書院", "academy"],
      ["MOCK_墨家書院", "academy"],
      ["MOCK_馬廐", "stable"],
      ["MOCK_工坊", "workshop"],
      ["MOCK_酒館", "tavern"],
      ["MOCK_招賢", "tavern"],
      ["MOCK_徵兵", "barrack"],
      ["MOCK_徵兵營", "barrack"],
      ["MOCK_點兵場", "barrack"],
      ["MOCK_徵兵:blade", "barrack"],
      ["MOCK_列陣", "drill"],
      ["MOCK_點兵校場", "drill"],
      ["MOCK_升級:gov", "gov"],
      ["MOCK_升級:house", "house"],
      ["MOCK_升級:farm", "farm"],
      ["MOCK_資源:forest", "forest"],
      ["MOCK_資源:mine", "mine"],
      ["MOCK_資源:quarry", "quarry"],
    ]

    const unlockedAll = progAtGov(8)
    for (const [msg, expectedId] of cases) {
      const mapped = facilityIdForAction(msg)
      expect(mapped, msg).toBe(expectedId)
      const unbuiltLevels = Object.fromEntries(FACILITIES.map((f) => [f.id, 0]))
      expect(resolveFacilityEntryRoute(mapped!, unbuiltLevels, unlockedAll), `${msg} @ Lv.0`).toEqual({
        kind: "upgrade",
        facilityId: expectedId,
      })
    }
  })

  it("4) Lv.0 設施開啟 UpgradeDialog 均渲染「營建<建築>」與「未建 → Lv.1」營建模式（尤其亭院）", () => {
    const baseState = createState(INTERNAL_CONFIG, 1_700_000_000_000)
    const lv0State = {
      ...baseState,
      resources: { ...baseState.resources, coin: 50000, food: 50000, wood: 50000, stone: 50000, iron: 50000 },
      levels: { ...baseState.levels, gov: 7, pavilion: 0, pond: 0, shrine: 0, market: 0, academy: 0, stable: 0, workshop: 0 },
    }
    const prog = progAtGov(7, { levels: lv0State.levels })

    for (const id of FEATURE_FACILITY_IDS) {
      const building = INTERNAL_CONFIG.buildings.find((b) => b.kind === id)
      expect(building, `INTERNAL_CONFIG.buildings 必含 ${id}`).toBeTruthy()
      const html = renderToStaticMarkup(
        createElement(UpgradeDialog, {
          building: building!,
          internal: lv0State,
          scale: 1,
          progression: prog,
          onConfirm: () => {},
          onClose: () => {},
        }),
      )
      expect(html, id).toContain(`營建${building!.label}`)
      expect(html, id).toContain("未建 → Lv.1")
      expect(html, id).toContain("確認營造")
    }
  })

  it("5) CityScreen 源碼守衛：leftAction、goZone 與跨面板捷徑一律先經鎖定檢查再攔截 isFacilityUnbuilt -> openUpgrade", () => {
    expect(cityScreenSource).toContain("isFacilityUnbuilt(internalRef.current.levels, actionFacility)")
    expect(cityScreenSource).toContain("openUpgrade(actionFacility)")
    expect(cityScreenSource).toContain("isFacilityUnbuilt(internalRef.current.levels, targetId)")
    expect(cityScreenSource).toContain("openUpgrade(targetId)")
    expect(cityScreenSource).toContain('isFacilityUnbuilt(internalRef.current.levels, "workshop")')
    expect(cityScreenSource).toContain('isFacilityUnbuilt(internalRef.current.levels, "drill")')
    expect(cityScreenSource).toContain('isFacilityUnbuilt(internalRef.current.levels, "barrack")')
    expect(cityScreenSource).toContain('isFacilityUnbuilt(internalRef.current.levels, "tavern")')
  })
})
