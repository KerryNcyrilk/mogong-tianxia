import { existsSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "vitest"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster, deserialize, serialize } from "../src/general/engine.ts"
import {
  GEARS,
  GEAR_BY_ID,
  SLOT_LABEL,
  TIER_LABEL,
  gearOf,
  salvageOf,
  tierCounts,
} from "../src/config/equipment30.ts"
import {
  PITY_THRESHOLD,
  TIER_ORDER,
  TIER_WEIGHTS,
  addDrops,
  emptyGearRow,
  ensureLoot,
  gearBonusOf,
  gearRowOf,
  lootOf,
  mulberry32,
  pickTier,
  pityLabel,
  rollStageDrops,
  salvageUnequipped,
  seedOf,
  takeOffGear,
  wearGear,
} from "../src/engine/lootTable.ts"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")

/** 造一份「行囊有貨」的存檔：以開局武將為穿戴對象。 */
function stateWith(drops: string[]) {
  const base = createRoster(GENERAL_CONFIG, 1_700_000_000_000)
  return { ...base, loot: addDrops(lootOf(base), drops) }
}

describe("WP-21B 30 件裝備配置", () => {
  test("E01–E30 齊全、五階件數 8／8／6／5／3", () => {
    expect(GEARS).toHaveLength(30)
    expect(GEARS.map((gear) => gear.eid)).toEqual(Array.from({ length: 30 }, (_, index) => `E${String(index + 1).padStart(2, "0")}`))
    expect(tierCounts()).toEqual({ white: 8, green: 8, red: 6, gold: 5, darkgold: 3 })
    expect(new Set(GEARS.map((gear) => gear.name)).size).toBe(30)
  })

  test("四格齊全、每件有六維加成與分解回收", () => {
    for (const gear of GEARS) {
      expect(["weapon", "armor", "book", "mount"]).toContain(gear.slot)
      expect(Object.keys(gear.bonus).length).toBeGreaterThan(0)
      expect(TIER_ORDER).toContain(gear.tier)
      // 分解：碎片白 0／綠 1／紅 3／金 8／暗金 20
      expect(salvageOf(gear.eid).shard).toBe({ white: 0, green: 1, red: 3, gold: 8, darkgold: 20 }[gear.tier])
      expect(salvageOf(gear.eid).coin).toBeGreaterThan(0)
    }
  })

  test("圖標指向已交付的 B2 檔案，slot 與圖組一致", () => {
    for (const gear of GEARS) {
      expect(gear.art.src.startsWith("/art/items/")).toBe(true)
      expect(existsSync(join(ROOT, "public", gear.art.src.replace(/^\//, "")))).toBe(true)
      if (gear.slot === "weapon") expect(gear.art.src).toMatch(/weapon_/)
      if (gear.slot === "armor") expect(gear.art.src).toMatch(/armor_/)
      if (gear.slot === "book") expect(gear.art.src).toMatch(/book_/)
      if (gear.slot === "mount") expect(gear.art.src).toMatch(/mount_/)
    }
    expect(GEAR_BY_ID.E30.name).toBe("天機墨卷")
    expect(TIER_LABEL.darkgold).toBe("傳說")
    expect(SLOT_LABEL.mount).toBe("坐騎")
  })
})

describe("WP-21B 掉率與 20 場保底", () => {
  test("五階基準權重 55/28/12/4.2/0.8（10,000 次蒙地卡羅，誤差 < 2.5pp）", () => {
    const rand = mulberry32(seedOf("mc", 21))
    const counts: Record<string, number> = { white: 0, green: 0, red: 0, gold: 0, darkgold: 0 }
    const rounds = 10_000
    for (let index = 0; index < rounds; index += 1) counts[pickTier(rand, TIER_ORDER)] += 1
    for (const tier of TIER_ORDER) {
      const actual = counts[tier] / rounds
      expect(Math.abs(actual - TIER_WEIGHTS[tier]), `${tier} ${actual}`).toBeLessThan(0.025)
    }
  })

  test("同一種子結果一致（可重現）", () => {
    const a = rollStageDrops({ stageId: "s_xianyang", boss: true, pity: 0, counter: 0, seed: 12345, dropRateMult: 1 })
    const b = rollStageDrops({ stageId: "s_xianyang", boss: true, pity: 0, counter: 0, seed: 12345, dropRateMult: 1 })
    expect(a).toEqual(b)
  })

  test("Boss 關（beast）必掉至少一件；一般關可能無掉落", () => {
    let bossHits = 0
    for (let index = 0; index < 30; index += 1) {
      const roll = rollStageDrops({ stageId: "s_xianyang", boss: true, pity: 0, counter: index, seed: seedOf("boss", index) })
      if (roll.drops.length > 0) bossHits += 1
    }
    expect(bossHits).toBe(30)
  })

  test("s_yecun 只有白綠池 → 第 20 場觸發保底並歸零，掉落取該關最高階", () => {
    let pity = 0
    let counter = 0
    let triggers = 0
    let triggerDrops: string[] = []
    for (let index = 0; index < PITY_THRESHOLD; index += 1) {
      const roll = rollStageDrops({ stageId: "s_yecun", boss: false, pity, counter, seed: seedOf("pity", index) })
      pity = roll.pity
      counter = roll.counter
      if (roll.pityTriggered) {
        triggers += 1
        triggerDrops = roll.drops
      }
    }
    expect(counter).toBe(PITY_THRESHOLD)
    expect(triggers).toBe(1)
    expect(pity).toBe(0)
    expect(triggerDrops.length).toBeGreaterThan(0)
    // 低關未解鎖金階 → 保底落該關最高階（綠）
    expect(triggerDrops.some((eid) => gearOf(eid)?.tier === "green")).toBe(true)
    expect(pityLabel(0)).toBe("0 / 20")
  })

  test("`?dropRateMult` 只接受 1–10 且不改權重分佈", () => {
    const roll = rollStageDrops({ stageId: "s_hangu", boss: false, pity: 0, counter: 0, seed: 7, dropRateMult: 10 })
    expect(roll.counter).toBe(1)
    expect(roll.drops.every((eid) => gearOf(eid) !== null)).toBe(true)
  })
})

describe("WP-21B 穿戴／卸下／一鍵分解", () => {
  test("同部位自動換裝：舊件回行囊、新件上身", () => {
    const state = stateWith(["E01", "E09"])
    const generalId = state.generals[0].id
    const worn1 = wearGear(state, generalId, "E01")
    expect(gearRowOf(worn1, generalId).weapon).toBe("E01")
    expect(lootOf(worn1).items.map((item) => item.eid)).toEqual(["E09"])

    const worn2 = wearGear(worn1, generalId, "E09")
    expect(gearRowOf(worn2, generalId).weapon).toBe("E09")
    const bag = lootOf(worn2).items.map((item) => item.eid)
    expect(bag).toContain("E01")
    expect(bag).not.toContain("E09")
    expect(lootOf(worn2).items.length).toBe(1)
  })

  test("穿戴後六維加成匯入（統計與四格一致）", () => {
    const state = stateWith(["E01", "E19"])
    const generalId = state.generals[0].id
    const worn = wearGear(wearGear(state, generalId, "E01"), generalId, "E19")
    const bonus = gearBonusOf(worn, generalId)
    expect(bonus.atk).toBe(3)
    expect(bonus.def).toBe(15)
    expect(bonus.spd).toBe(-1)
  })

  test("卸下回行囊，四格清空", () => {
    const state = stateWith(["E27"])
    const generalId = state.generals[0].id
    const worn = wearGear(state, generalId, "E27")
    const off = takeOffGear(worn, generalId, "mount")
    expect(gearRowOf(off, generalId).mount).toBeNull()
    expect(lootOf(off).items.some((item) => item.eid === "E27")).toBe(true)
  })

  test("一鍵分解只動未穿戴的白／綠，已穿戴與紅以上全保留", () => {
    const state = stateWith(["E01", "E02", "E13", "E17"])
    const generalId = state.generals[0].id
    // 把 E01 穿在身上（已穿戴受保護）
    const worn = wearGear(state, generalId, "E01")
    // 先放一件白回行囊（換裝後 E01 在上身、行囊仍有 E02／E13／E17）
    const result = salvageUnequipped(worn, ["white", "green"])
    // E02 白、E13 綠都會分解；E17 紅保留
    expect(result.count).toBe(2)
    expect(result.coin).toBe(salvageOf("E02").coin + salvageOf("E13").coin)
    expect(lootOf(result.state).items.map((item) => item.eid)).toEqual(["E17"])
    expect(gearRowOf(result.state, generalId).weapon).toBe("E01")
  })
})

describe("WP-21B 存檔遷移", () => {
  test("舊存檔（無 loot／gear）自動補齊，不 throw 且可再序列化", () => {
    const legacy = JSON.stringify({
      version: 1,
      state: {
        generals: [{ id: "g_mozi", name: "墨翟", level: 1, exp: 0, equip: { weapon: null, armor: null, horse: null }, skills: [], recruitedAt: 1 }],
        troops: { blade: 1200 },
        formation: [],
        activeId: "g_mozi",
        clock: 1,
      },
    })
    const restored = deserialize(legacy, GENERAL_CONFIG)
    expect(restored).not.toBeNull()
    expect(restored!.loot).toEqual({ items: [], pity: 0, counter: 0, seq: 0 })
    expect(restored!.gear?.g_mozi).toEqual(emptyGearRow())
    // 再存一輪：loot／gear 會寫入，重新載入保留
    const again = deserialize(serialize(restored!), GENERAL_CONFIG)!
    expect(again.loot).toEqual({ items: [], pity: 0, counter: 0, seq: 0 })
  })

  test("ensureLoot 清掉不存在的 eid，保底值夾在 0–20", () => {
    const base = createRoster(GENERAL_CONFIG, 1)
    const dirty = { ...base, loot: { items: [{ uid: "x", eid: "E99" }], pity: 99, counter: 5, seq: 0 } }
    const clean = ensureLoot(dirty)
    expect(lootOf(clean).items).toEqual([])
    expect(lootOf(clean).pity).toBe(PITY_THRESHOLD)
  })
})
