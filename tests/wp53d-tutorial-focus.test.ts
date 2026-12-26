import { describe, expect, it } from "vitest"
import { BUILDING_GUIDES, TUTORIAL_CARDS, cardForStep, nextBuildingGuide } from "../src/config/tutorialGuides.ts"
import { deserialize } from "../src/general/engine.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"

describe("WP-53D 引導解說卡", () => {
  it("三張書面語解說卡齊備且各有正文", () => {
    expect(TUTORIAL_CARDS.map((card) => card.id)).toEqual(["dossier", "hud", "zones"])
    for (const card of TUTORIAL_CARDS) {
      expect(card.title.length).toBeGreaterThan(1)
      expect(card.lines.length).toBeGreaterThan(0)
    }
  })

  it("只在公開卷宗、主城介面、建築職能三步出卡", () => {
    expect(cardForStep(1)?.id).toBe("dossier")
    expect(cardForStep(2)?.id).toBe("hud")
    expect(cardForStep(6)?.id).toBe("zones")
    for (const step of [3, 4, 5, 7, 8]) expect(cardForStep(step)).toBeNull()
  })

  it("建築職能卡覆蓋後期十一座（含池塘與醫館），每張有 title、body 與結構化欄位", () => {
    expect(Object.keys(BUILDING_GUIDES)).toEqual([
      "market", "tavern", "workshop", "gate_n", "stable", "pavilion", "academy", "pond", "shrine", "altar", "infirmary",
    ])
    for (const guide of Object.values(BUILDING_GUIDES)) {
      expect(guide.body.length).toBeGreaterThan(6)
      expect(guide.kind).toBe("building")
      expect(guide.tag).toBe("新建築解鎖")
      expect(guide.specialties.length).toBeGreaterThan(0)
      expect(guide.playstyle.length).toBeGreaterThan(6)
    }
  })

  it("後期解鎖引導去重：每座只回一次，且跳過未解鎖", () => {
    expect(nextBuildingGuide(["market", "gate_n"], [])?.id).toBe("market")
    expect(nextBuildingGuide(["market", "gate_n"], ["market"])?.id).toBe("gate_n")
    expect(nextBuildingGuide(["market", "gate_n"], ["market", "gate_n"])).toBeNull()
    expect(nextBuildingGuide([], ["market"])).toBeNull()
    expect(nextBuildingGuide(["house", "farm"], [])).toBeNull()
  })

  it("名冊存檔保留 guidedBuildings 並清掉重複與空值", () => {
    const row = deserialize(JSON.stringify({
      formation: [],
      tutorial: { step: 8, completed: true, skipped: false, claimedSteps: [1], guidedBuildings: ["tavern", "tavern", "", 3] },
    }), GENERAL_CONFIG)
    expect(row?.tutorial?.guidedBuildings).toEqual(["tavern"])
  })
})
