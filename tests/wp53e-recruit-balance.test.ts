import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { troopCapFor } from "../src/config/troopCaps.ts"
import { ENEMY_SIZE_MULT, enemySizeMult, scaleEnemyCount } from "../src/config/stageScale.ts"
import { STAGE_FILE } from "../src/demo/stages.ts"
import { recruitTroops } from "../src/demo/recruit.ts"
import { priceForMen } from "../src/dev/devOverrides.ts"
import { createRoster } from "../src/general/engine.ts"
import { createState } from "../src/internal/engine.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"

function zeroTroops() {
  const base = createRoster(GENERAL_CONFIG, 1700000000000)
  const troops: Record<string, number> = {}
  for (const key of Object.keys(base.troops)) troops[key] = 0
  return { ...base, troops }
}

describe("WP-53E 收緊 Lv.1 徵兵上限", () => {
  it("Lv.1 基礎兵 80–120 起，隨等級與人口成長", () => {
    const lv1 = ["blade", "halberd", "bow", "shield"].map((unit) => troopCapFor(GENERAL_CONFIG, unit, 1))
    for (const cap of lv1) {
      expect(cap).toBeGreaterThanOrEqual(80)
      expect(cap).toBeLessThanOrEqual(120)
    }
    expect(troopCapFor(GENERAL_CONFIG, "cavalry", 1)).toBeLessThanOrEqual(120)
    expect(troopCapFor(GENERAL_CONFIG, "scholar", 1)).toBeLessThanOrEqual(120)
    // WP-59D：凸曲線 Lv.1→2 刀兵 +60、騎兵 +33（按 55% 比例）
    expect(troopCapFor(GENERAL_CONFIG, "blade", 2) - troopCapFor(GENERAL_CONFIG, "blade", 1)).toBe(60)
    expect(troopCapFor(GENERAL_CONFIG, "cavalry", 2) - troopCapFor(GENERAL_CONFIG, "cavalry", 1)).toBe(33)
    expect(troopCapFor(GENERAL_CONFIG, "blade", 10)).toBe(5500)
    // 人口加成仍然生效（每 100 人口基礎兵 +50）
    expect(troopCapFor(GENERAL_CONFIG, "blade", 1, 500) - troopCapFor(GENERAL_CONFIG, "blade", 1)).toBe(250)
    // 神獸恆 20
    expect(troopCapFor(GENERAL_CONFIG, "beast", 25)).toBe(20)
  })
})

describe("WP-53E 七兵種多元消耗", () => {
  it("刀兵改吃糧不吃木、戟兵另扣鐵、弓兵重木、盾兵鐵＋石、學者木＋石、神獸另扣玉", () => {
    // P1：前期木荒——刀兵 220 木改為糧（450→700），木材歸零。
    expect(priceForMen("blade", 100).wood).toBe(0)
    expect(priceForMen("blade", 100).food).toBe(700)
    expect(priceForMen("blade", 100).iron).toBe(0)
    expect(priceForMen("halberd", 100).iron).toBe(500)
    expect(priceForMen("bow", 100).wood).toBe(400)
    expect(priceForMen("bow", 100).wood).toBeGreaterThan(priceForMen("blade", 100).wood)
    expect(priceForMen("shield", 100).iron).toBe(280)
    expect(priceForMen("shield", 100).stone).toBe(420)
    expect(priceForMen("cavalry", 100).coin).toBeGreaterThan(priceForMen("blade", 100).coin * 2)
    expect(priceForMen("scholar", 100).wood).toBe(800)
    expect(priceForMen("scholar", 100).stone).toBe(700)
    expect(priceForMen("beast", 100).jade).toBe(10)
  })

  it("任何一項資源不足即整單拒絕，且零扣資源", () => {
    const roster = zeroTroops()
    const state = createState(INTERNAL_CONFIG, 1700000000000)
    const rich = {
      ...state,
      resources: { ...state.resources, coin: 1e6, food: 1e6, iron: 1e6, wood: 1e6, stone: 1e6, jade: 1e6 },
    }
    const ok = recruitTroops(roster, rich, GENERAL_CONFIG, INTERNAL_CONFIG, "blade", 50)
    expect(ok.ok).toBe(true)
    // P1：刀兵改吃糧不吃木，木材一分不動。
    expect(ok.internal.resources.wood).toBe(rich.resources.wood)
    expect(ok.cost?.wood).toBe(0)

    const noFood = { ...rich, resources: { ...rich.resources, food: 0 } }
    const denied = recruitTroops(roster, noFood, GENERAL_CONFIG, INTERNAL_CONFIG, "blade", 50)
    expect(denied.ok).toBe(false)
    expect(denied.reason).toBe("no-resource")
    expect(denied.internal.resources.coin).toBe(noFood.resources.coin)

    const noJade = { ...rich, resources: { ...rich.resources, jade: 0 } }
    const beastDenied = recruitTroops(roster, noJade, GENERAL_CONFIG, INTERNAL_CONFIG, "beast", 20)
    expect(beastDenied.ok).toBe(false)
    expect(beastDenied.reason).toBe("no-resource")
  })
})

describe("WP-53E S1–S10 敵軍規模上調", () => {
  it("S1 總兵力 80（P0 平衡下調），往後逐步遞增", () => {
    const total = (id: string) => STAGE_FILE.stages.find((stage) => stage.id === id)!.enemy.reduce((sum, draft) => sum + draft.count, 0)
    const s1 = total("s_yecun")
    // P0 平衡：S1 由 120（40+80）下調至 80（30+50），低於引導後刀兵上限 100。
    expect(s1).toBe(80)
    const order = ["s_yecun", "s_shankou", "s_qinying", "s_hangu", "s_xianyang", "s_linzi", "s_chuishui", "s_queu", "s_julu", "s_moshou"]
    for (let index = 1; index < order.length; index += 1) {
      expect(total(order[index]), order[index]).toBeGreaterThan(total(order[index - 1]))
    }
  })

  it("WP-59D 授權改檔：JSON 內 S1 總兵力 120", () => {
    const json = JSON.parse(readFileSync(new URL("../data/stages.json", import.meta.url), "utf8")) as {
      stages: { id: string; enemy: { count: number }[] }[]
    }
    const s1 = json.stages.find((stage) => stage.id === "s_yecun")!
    expect(s1.enemy.reduce((sum, draft) => sum + draft.count, 0)).toBe(120)
    expect(enemySizeMult("s_yecun")).toBe(1)
    expect(scaleEnemyCount("s_yecun", 120)).toBe(120)
    expect(Object.keys(ENEMY_SIZE_MULT)).toHaveLength(10)
    // 未列關卡（寶塔自組）不加乘
    expect(enemySizeMult("tower_5")).toBe(1)
    expect(scaleEnemyCount("tower_5", 37)).toBe(37)
  })
})
