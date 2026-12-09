import { describe, expect, test } from "vitest"
import { STAGE_FILE, stageById } from "../src/demo/stages.ts"
import { fieldSprites, bossSprites, allSpriteSlots, type FieldId } from "../src/art/manifest.ts"
import { WIN_EXP_PER_ENEMY_BY_STAGE } from "../src/balance/wp13.ts"
import { poolFor, STAGE_TIER_CAP, TIER_ORDER } from "../src/engine/lootTable.ts"
import { GEARS } from "../src/config/equipment30.ts"

const LATE = [
  // WP-53E：敵軍按倍率上調（×1.3／1.2／1.2／1.15／1.1，逐兵種四捨五入），XP＝兵數×每敵經驗。
  { id: "s_linzi", name: "臨淄書院", level: 8, total: 4000, xp: 16000, prestige: 180, cap: "red" },
  { id: "s_chuishui", name: "垂沙水寨", level: 10, total: 7000, xp: 28000, prestige: 240, cap: "gold" },
  { id: "s_queu", name: "閼與奇襲", level: 13, total: 12000, xp: 60000, prestige: 320, cap: "darkgold" },
  { id: "s_julu", name: "巨鹿堅城", level: 16, total: 18000, xp: 90000, prestige: 420, cap: "darkgold" },
  { id: "s_moshou", name: "墨守咸陽", level: 20, total: 28000, xp: 140000, prestige: 650, cap: "darkgold" },
] as const

describe("WP-27A S6–S10 擴充", () => {
  test("十關序、名稱、等級與 TASK 單一致", () => {
    expect(STAGE_FILE.stages).toHaveLength(10)
    for (const item of LATE) {
      const stage = stageById(item.id)
      expect(stage, item.id).not.toBeNull()
      expect(stage!.name).toBe(item.name)
      expect(stage!.level).toBe(item.level)
    }
  })

  test("敵兵總數與 XP 目標（倍率×兵數＝TASK 指定 XP）", () => {
    for (const item of LATE) {
      const total = stageById(item.id)!.enemy.reduce((sum, draft) => sum + draft.count, 0)
      expect(total, item.id).toBe(item.total)
      expect(total * WIN_EXP_PER_ENEMY_BY_STAGE[item.id], item.id).toBe(item.xp)
    }
  })

  test("每關有古風戰前對白（3 句、非空、互不重複）與首通聲望", () => {
    const lines = new Set<string>()
    for (const item of LATE) {
      const stage = stageById(item.id)!
      expect(stage.briefing?.length, item.id).toBe(3)
      for (const line of stage.briefing!) {
        expect(line.length, item.id).toBeGreaterThan(6)
        lines.add(line)
      }
      expect(stage.prestige, item.id).toBe(item.prestige)
    }
    expect(lines.size).toBe(15)
  })

  test("敵格不越界、不重疊、不佔出陣位（1,2／2,4／1,6）", () => {
    for (const item of LATE) {
      const cells = new Set(["1,2", "2,4", "1,6"])
      for (const draft of stageById(item.id)!.enemy) {
        expect(draft.x).toBeGreaterThanOrEqual(0)
        expect(draft.x).toBeLessThan(12)
        expect(draft.y).toBeGreaterThanOrEqual(0)
        expect(draft.y).toBeLessThan(8)
        const key = `${draft.x},${draft.y}`
        expect(cells.has(key), `${item.id} ${key}`).toBe(false)
        cells.add(key)
      }
    }
  })
})

describe("WP-27A 地貌與敵將槽位", () => {
  test("FieldId 覆蓋十關，地貌與 Boss 一一對位、圖檔存在同一 schema", () => {
    const ids: FieldId[] = ["yecun", "shankou", "qinying", "hangu", "xianyang", "linzi", "chuishui", "queu", "julu", "moshou"]
    for (const id of ids) {
      expect(fieldSprites[id], id).toBeTruthy()
      expect(bossSprites[id], id).toBeTruthy()
      expect(fieldSprites[id].src.startsWith("/art/fields/"), id).toBe(true)
      expect(bossSprites[id].src.startsWith("/art/sprites/"), id).toBe(true)
      expect(fieldSprites[id].width).toBe(1536)
      expect(bossSprites[id].height).toBe(1024)
    }
    expect(allSpriteSlots()).toHaveLength(41)
    const keys = allSpriteSlots().map((slot) => slot.key)
    expect(new Set(keys).size).toBe(keys.length)
  })
})

describe("WP-27A 階梯掉寶池", () => {
  test("S6 上限紅、S7 金、S8+ 解鎖暗金", () => {
    expect(STAGE_TIER_CAP.s_linzi).toBe("red")
    expect(STAGE_TIER_CAP.s_chuishui).toBe("gold")
    for (const id of ["s_queu", "s_julu", "s_moshou"]) expect(STAGE_TIER_CAP[id]).toBe("darkgold")
  })

  test("各新關池內階級不超越上限，且池非空", () => {
    for (const item of LATE) {
      const pool = poolFor(item.id)
      expect(pool.length, item.id).toBeGreaterThan(0)
      const capIndex = TIER_ORDER.indexOf(item.cap)
      for (const gear of pool) {
        expect(TIER_ORDER.indexOf(gear.tier), `${item.id} ${gear.eid}`).toBeLessThanOrEqual(capIndex)
      }
    }
  })

  test("S8+ 池含暗金，S6 池不含暗金；舊關走逐件標註不受影響", () => {
    const julu = poolFor("s_julu")
    expect(julu.some((gear) => gear.tier === "darkgold")).toBe(true)
    expect(poolFor("s_linzi").some((gear) => gear.tier === "darkgold")).toBe(false)
    // 舊五關仍以 gear.stages 標註為準（s_yecun 只有白綠）
    const yecun = poolFor("s_yecun")
    expect(yecun.length).toBeGreaterThan(0)
    expect(yecun.every((gear) => gear.stages.includes("s_yecun"))).toBe(true)
    expect(GEARS.some((gear) => gear.stages.includes("s_yecun"))).toBe(true)
  })

  test("古塔層優先於關卡階梯（towerFloor > 0 仍按 towerFrom）", () => {
    const tower = poolFor("s_linzi", 3)
    expect(tower.every((gear) => gear.towerFrom > 0 && gear.towerFrom <= 3)).toBe(true)
  })
})
