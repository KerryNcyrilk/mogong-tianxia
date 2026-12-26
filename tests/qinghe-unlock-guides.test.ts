import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import {
  BUILDING_GUIDES,
  UNIT_GUIDES,
  freshBuildingGuides,
  freshUnitGuides,
  nextBuildingGuide,
  nextUnitGuide,
} from "../src/config/tutorialGuides.ts"
import { TutorialGuideCardView } from "../src/vfx/TutorialFocus.tsx"
import {
  BLADE_VS_HALBERD_BONUS,
  CAVALRY_CHARGE_BONUS,
  HALBERD_VS_CAVALRY,
  SHIELD_RANGED_CUT,
  SHIELD_VS_CAVALRY_CHARGE_CUT,
  SHIELD_VS_POLEARM_CUT,
  BEAST_CAP_LOCK,
} from "../src/combat/traits.ts"

const ROOT = resolve(__dirname, "..")
const readSrc = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8")

describe("Item 55：全建築與七兵種「墨青禾」解鎖引導卡對齊", () => {
  it("11 座後期建築齊備（含池塘與醫館），酒館移除舊爵位限制、亭院雙載修煉與奇遇、醫館對齊傷兵守恆", () => {
    expect(Object.keys(BUILDING_GUIDES)).toEqual([
      "market",
      "tavern",
      "workshop",
      "gate_n",
      "stable",
      "pavilion",
      "academy",
      "pond",
      "shrine",
      "altar",
      "infirmary",
    ])

    for (const [key, guide] of Object.entries(BUILDING_GUIDES)) {
      expect(guide.id, key).toBe(key)
      expect(guide.kind, key).toBe("building")
      expect(guide.tag, key).toBe("新建築解鎖")
      expect(guide.unlockSource, key).toBeTruthy()
      expect(guide.qingheVoice.length, key).toBeGreaterThan(8)
      expect(guide.specialties.length, key).toBeGreaterThanOrEqual(2)
      expect(guide.playstyle.length, key).toBeGreaterThan(10)
    }

    const tavernJoined = [
      BUILDING_GUIDES.tavern.body,
      BUILDING_GUIDES.tavern.statsLine ?? "",
      ...BUILDING_GUIDES.tavern.specialties,
    ].join(" ")
    expect(tavernJoined).not.toContain("受爵位上限限制")
    expect(tavernJoined).toContain("名冊不設上限")
    expect(tavernJoined).toContain("第 2 武將出戰位")
    expect(tavernJoined).toContain("紅")
    expect(tavernJoined).toContain("金")
    expect(tavernJoined).toContain("暗金")

    expect(BUILDING_GUIDES.pond.body).toContain("農田糧產")
    expect(BUILDING_GUIDES.pond.body).toContain("垂釣")
    expect(BUILDING_GUIDES.gate_n.body).toContain("出征")
    expect(BUILDING_GUIDES.gate_n.body).toContain("北門守城")
    expect(BUILDING_GUIDES.gate_n.body).toContain("《山河卷》遠征")
    expect(BUILDING_GUIDES.pavilion.body).toContain("隨機奇遇事件")
    expect(BUILDING_GUIDES.pavilion.body).toContain("武將掛機修煉")
    expect(BUILDING_GUIDES.pavilion.specialties.join(" ")).toContain("武將掛機修煉")
    expect(BUILDING_GUIDES.pavilion.specialties.join(" ")).toContain("主城隨機奇遇事件")
    expect(BUILDING_GUIDES.stable.body).toContain("騎兵")
    expect(BUILDING_GUIDES.academy.body).toContain("12 項墨經科技")
    expect(BUILDING_GUIDES.academy.body).toContain("Lv.3")
    expect(BUILDING_GUIDES.academy.body).toContain("學者")
    expect(BUILDING_GUIDES.altar.body).toContain("機關神獸")
    expect(BUILDING_GUIDES.altar.body).toContain("四季")
    expect(BUILDING_GUIDES.infirmary.unlockSource).toBe("徵兵營 Lv.3")
    expect(BUILDING_GUIDES.infirmary.body).toContain("30%")
    expect(BUILDING_GUIDES.infirmary.body).toContain("加速治療")
    expect(BUILDING_GUIDES.infirmary.body).toContain("守禦陣")
    expect(BUILDING_GUIDES.infirmary.specialties.join(" ")).toContain("嚴格守恆")
  })

  it("七兵種嚴格對齊 WP-Balance 數值與實戰玩法（弓兵修正為射程 4，非五格）", () => {
    expect(Object.keys(UNIT_GUIDES)).toEqual([
      "blade",
      "shield",
      "bow",
      "halberd",
      "cavalry",
      "scholar",
      "beast",
    ])

    for (const [key, guide] of Object.entries(UNIT_GUIDES)) {
      expect(guide.kind, key).toBe("unit")
      expect(guide.tag, key).toBe("新兵種解鎖")
      expect(guide.unlockSource, key).toBeTruthy()
      expect(guide.statsLine, key).toBeTruthy()
      expect(guide.qingheVoice.length, key).toBeGreaterThan(8)
      expect(guide.specialties.length, key).toBeGreaterThanOrEqual(2)
      expect(guide.playstyle.length, key).toBeGreaterThan(10)
    }

    expect(UNIT_GUIDES.blade.body).toContain(`+${Math.round(BLADE_VS_HALBERD_BONUS * 100)}%`)
    expect(UNIT_GUIDES.blade.body).toContain("×1.30")

    expect(UNIT_GUIDES.shield.body).toContain(`${Math.round(SHIELD_RANGED_CUT * 100)}%`)
    expect(UNIT_GUIDES.shield.body).toContain(`${Math.round(SHIELD_VS_POLEARM_CUT * 100)}%`)
    expect(UNIT_GUIDES.shield.body).toContain(`${Math.round(SHIELD_VS_CAVALRY_CHARGE_CUT * 100)}%`)

    const bowText = [UNIT_GUIDES.bow.body, UNIT_GUIDES.bow.statsLine ?? "", ...UNIT_GUIDES.bow.specialties].join(" ")
    expect(bowText).not.toContain("五格遠射")
    expect(bowText).toContain("射 4")
    expect(bowText).toContain("拉弓")
    expect(bowText).toContain("高地")
    expect(bowText).toContain("5 格")
    expect(bowText).toContain("+15%")

    expect(UNIT_GUIDES.halberd.body).toContain("不受近戰反擊")
    expect(UNIT_GUIDES.halberd.body).toContain(`+${Math.round(HALBERD_VS_CAVALRY * 100)}%`)

    expect(UNIT_GUIDES.cavalry.body).toContain("移 5")
    expect(UNIT_GUIDES.cavalry.body).toContain("≥2 格")
    expect(UNIT_GUIDES.cavalry.body).toContain(`+${Math.round(CAVALRY_CHARGE_BONUS * 100)}%`)
    expect(UNIT_GUIDES.cavalry.playstyle).toContain("抗衝減 50%")
    expect(UNIT_GUIDES.cavalry.playstyle).toContain("反騎 +50%")

    expect(UNIT_GUIDES.scholar.body).toContain("墨家書院 Lv.3")
    expect(UNIT_GUIDES.scholar.body).toContain("無視敵方物理防禦")
    expect(UNIT_GUIDES.scholar.body).toContain("詠唱")

    expect(UNIT_GUIDES.beast.body).toContain("起神壇 Lv.1")
    expect(UNIT_GUIDES.beast.body).toContain("不受任何兵種克制")
    expect(UNIT_GUIDES.beast.body).toContain(`${BEAST_CAP_LOCK} 尊`)
  })

  it("多項同時解鎖 FIFO 隊列不遺漏（官府 Lv.3 同開酒館／工坊／北門塔，且去重）", () => {
    const gov3 = freshBuildingGuides(["tavern", "workshop", "gate_n", "tavern"], [])
    expect(gov3.map((g) => g.id)).toEqual(["tavern", "workshop", "gate_n"])
    expect(nextBuildingGuide(["tavern", "workshop", "gate_n"], [])?.id).toBe("tavern")

    const partial = freshBuildingGuides(["tavern", "workshop", "gate_n"], ["tavern"])
    expect(partial.map((g) => g.id)).toEqual(["workshop", "gate_n"])
    expect(freshBuildingGuides(["tavern", "workshop", "gate_n"], ["tavern", "workshop", "gate_n"])).toEqual([])

    const unitBatch = freshUnitGuides(["bow", "halberd", "bow"], [])
    expect(unitBatch.map((g) => g.id)).toEqual(["unit_bow", "unit_halberd"])
    expect(nextUnitGuide(["bow", "halberd"], ["unit_bow"])?.id).toBe("unit_halberd")
    expect(freshUnitGuides(["bow", "halberd"], ["unit_bow", "unit_halberd"])).toEqual([])
  })

  it("CityScreen 以單一 guideQueue 渲染唯一一張解說卡（建築與兵種不重疊）", () => {
    const city = readSrc("src/ui/city/CityScreen.tsx")
    expect(city).toContain("const [guideQueue, setGuideQueue] = useState<BuildingGuide[]>([])")
    expect(city).toContain("freshBuildingGuides(fresh, guided)")
    expect(city).toContain("freshUnitGuides(fresh, guided)")
    expect(city).toContain("remainingCount={Math.max(0, guideQueue.length - 1)}")
    const cardMatches = city.match(/<TutorialGuideCard\b/g) ?? []
    expect(cardMatches).toHaveLength(1)
  })

  it("TutorialGuideCardView 正確渲染墨青禾人像、特色條列、實戰玩法、關閉與佇列按鈕（含 classic 回退）", () => {
    const buildingHtml = renderToStaticMarkup(
      createElement(TutorialGuideCardView, {
        guide: BUILDING_GUIDES.tavern,
        remainingCount: 2,
        useSanguoSkin: true,
        onClose: () => {},
      }),
    )
    expect(buildingHtml).toContain('data-ui-id="tutorial_guide_card"')
    expect(buildingHtml).toContain('data-ui-id="tutorial_guide_continue"')
    expect(buildingHtml).toContain('data-ui-id="tutorial_guide_close"')
    expect(buildingHtml).toContain("墨門引導 · 墨青禾")
    expect(buildingHtml).toContain("新建築解鎖")
    expect(buildingHtml).toContain("alt=\"墨青禾\"")
    expect(buildingHtml).toContain("核心特色")
    expect(buildingHtml).toContain("實戰玩法")
    expect(buildingHtml).toContain("知悉（下一則，尚餘 2 則）")
    expect(buildingHtml).toContain("名冊不設上限")
    expect(buildingHtml).toContain("關閉")

    const unitHtml = renderToStaticMarkup(
      createElement(TutorialGuideCardView, {
        guide: UNIT_GUIDES.bow,
        remainingCount: 0,
        useSanguoSkin: false,
        onClose: () => {},
      }),
    )
    expect(unitHtml).toContain('data-skin="classic"')
    expect(unitHtml).toContain("新兵種解鎖")
    expect(unitHtml).toContain("移 2 · 射 4 · 遠距壓制")
    expect(unitHtml).toContain("拉弓")
    expect(unitHtml).toContain(">知悉<")
    expect(unitHtml).not.toContain("五格遠射")

    // 無獨立插畫的書院／神壇走雅緻字印回退
    const academyHtml = renderToStaticMarkup(
      createElement(TutorialGuideCardView, {
        guide: BUILDING_GUIDES.academy,
        onClose: () => {},
      }),
    )
    expect(academyHtml).toContain("書")
    expect(academyHtml).toContain("12 項墨經科技")
  })
})
