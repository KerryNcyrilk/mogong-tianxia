import { describe, expect, it } from "vitest"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import {
  createRoster,
  deserialize,
  makeGeneral,
  recruit,
  refreshTavern,
  serialize,
} from "../src/general/engine.ts"
import { stats2009 } from "../src/config/generals2009.ts"
import { pool75ForTavern, general75Of, TIER75_META } from "../src/config/generals75.ts"
import { makeGeneral75, recruited75Count, tavern75Pool } from "../src/general/tavern75.ts"
import {
  STAGE_FIRST_PRESTIGE_BY_ID,
  clearedStagesOf,
  firstClearPrestigeOf,
  isStageCleared,
  markStageCleared,
  mergeLegacyCleared,
  peerageRankOf,
  stagePrestigeGain,
} from "../src/city/prestigeTrack.ts"

const DAY = new Date("2026-11-29T10:00:00+08:00").getTime()

describe("WP-27C 一：75 名武將接入酒館", () => {
  it("名冊候選只出已解鎖檔次，且不含開局墨翟（同 id／同名皆剔除）", () => {
    const roster = createRoster(GENERAL_CONFIG, DAY)
    for (const level of [1, 2, 3, 5, 10, 15]) {
      const pool = tavern75Pool(roster, level)
      expect(pool.length).toBe(pool75ForTavern(level).length - (level >= 10 ? 1 : 0))
      for (const entry of pool) {
        expect(entry.tavernLevel).toBeLessThanOrEqual(level)
        expect(entry.name).not.toBe("墨翟")
        expect(entry.id).not.toBe("g75_01")
      }
    }
    expect(tavern75Pool(roster, 1).length).toBe(30)
    // Item 34：名冊 78 人扣開局墨翟（g75_01）＝ 77 人。
    expect(tavern75Pool(roster, 15).length).toBe(77)
  })

  it("酒館刷新候選全部可招募，75 名 id 見於名冊", () => {
    const roster = createRoster(GENERAL_CONFIG, DAY)
    const state = refreshTavern(roster, GENERAL_CONFIG, DAY, 15)
    expect(state.tavern.offers.length).toBe(GENERAL_CONFIG.tavern.slots)
    expect(state.tavern.offers).not.toContain("g_mozi")
    const named = state.tavern.offers.filter((id) => general75Of(id) !== null)
    expect(named.length).toBeGreaterThan(0)
    for (const id of named) {
      const entry = general75Of(id)!
      expect(TIER75_META[entry.tier].tavernLevel).toBeLessThanOrEqual(15)
    }
  })

  it("招募後即進麾下、個人檔案帶五檔成長倍率，且唔再出現於候選", () => {
    const roster = createRoster(GENERAL_CONFIG, DAY)
    const state = refreshTavern(roster, GENERAL_CONFIG, DAY, 15)
    const namedId = state.tavern.offers.find((id) => general75Of(id) !== null)
    expect(namedId).toBeTruthy()
    const result = recruit(state, GENERAL_CONFIG, namedId!, { coin: 100_000, jade: 50 }, DAY)
    expect(result.ok).toBe(true)
    const record = result.state.generals.find((item) => item.id === namedId)!
    const entry = general75Of(namedId!)!
    expect(record.name).toBe(entry.name)
    expect(record.tier75).toBe(entry.tier)
    expect(record.growth).toBe(entry.growth)
    expect(result.state.tavern.offers).not.toContain(namedId)
    // 同日再刷新：已被 taken 濾走，改制後仍唔會再抽到同一位。
    const again = refreshTavern({ ...result.state, tavern: { day: "", offers: [] } }, GENERAL_CONFIG, DAY, 15)
    expect(again.tavern.offers).not.toContain(namedId)
  })

  it("名冊武將六維按 growth 換算，Lv.1 底座一致、升級後高於白檔", () => {
    const dark = makeGeneral75("g75_02")! // 白起：暗金 1.00（猛將系）
    const white = makeGeneral75("g75_75")! // 玄甲親衛長：白檔 0.50（猛將系）
    expect(dark.id).not.toBe(white.id)
    const d1 = stats2009(dark, GENERAL_CONFIG)
    const w1 = stats2009(white, GENERAL_CONFIG)
    expect(d1.atk).toBe(w1.atk) // Lv.1 只計底座
    expect(d1.tier.id).toBe("darkgold")
    expect(w1.tier.id).toBe("white")
    const dark3 = stats2009({ ...dark, level: 3 }, GENERAL_CONFIG)
    const white3 = stats2009({ ...white, level: 3 }, GENERAL_CONFIG)
    expect(dark3.cmd).toBeGreaterThan(white3.cmd)
    expect(dark3.atk).toBeGreaterThan(white3.atk)
    expect(dark3.tier.id).toBe("darkgold")
    expect(white3.tier.id).toBe("white")
  })

  it("紅線 pool 冇嘅 id 由 75 名冊補上，紅線 g_mozi 行為不變", () => {
    expect(makeGeneral("g_mozi", GENERAL_CONFIG)?.name).toBe("墨翟")
    expect(makeGeneral("g75_02", GENERAL_CONFIG)?.name).toBe("白起")
    expect(makeGeneral("g_not_exist", GENERAL_CONFIG)).toBeNull()
  })

  it("名冊已招募計數（墨翟唔計入名冊）", () => {
    const roster = createRoster(GENERAL_CONFIG, DAY)
    // Item 34：名冊由 75 擴至 78（新增 3 名頂尖暗金女將）。
    expect(recruited75Count(roster)).toEqual({ used: 0, total: 78 })
    const withWhite = { ...roster, generals: [...roster.generals, makeGeneral75("g75_75")!] }
    expect(recruited75Count(withWhite).used).toBe(1)
  })
})

describe("WP-27C 二：S1–S10 首通聲望入帳", () => {
  it("S1–S5 有定檔首通值，S6–S10 讀 stage.prestige", () => {
    expect(Object.keys(STAGE_FIRST_PRESTIGE_BY_ID)).toEqual(["s_yecun", "s_shankou", "s_qinying", "s_hangu", "s_xianyang"])
    expect(firstClearPrestigeOf({ id: "s_yecun" })).toBe(60)
    expect(firstClearPrestigeOf({ id: "s_xianyang" })).toBe(180)
    expect(firstClearPrestigeOf({ id: "s_moshou", prestige: 650 })).toBe(650)
    expect(firstClearPrestigeOf({ id: "s_unknown" })).toBe(60)
  })

  it("首通只領一次：重複通關只加保底 +30", () => {
    const roster = createRoster(GENERAL_CONFIG, DAY)
    const first = markStageCleared(roster, "s_moshou", DAY)
    expect(first.first).toBe(true)
    expect(clearedStagesOf(first.roster)).toEqual(["s_moshou"])
    const second = markStageCleared(first.roster, "s_moshou", DAY + 1)
    expect(second.first).toBe(false)
    expect(second.roster.clearedStages).toEqual(["s_moshou"])
    expect(stagePrestigeGain({ id: "s_moshou", prestige: 650 }, true)).toBe(680)
    expect(stagePrestigeGain({ id: "s_moshou", prestige: 650 }, false)).toBe(30)
    expect(isStageCleared(second.roster, "s_moshou")).toBe(true)
  })

  it("首通聲望推動爵位升級（4700 → 5380：郡守 → 將軍）", () => {
    expect(peerageRankOf(4_700)).toBe(4)
    const after = 4_700 + stagePrestigeGain({ id: "s_moshou", prestige: 650 }, true)
    expect(after).toBe(5_380)
    expect(peerageRankOf(after)).toBe(5)
  })

  it("舊 localStorage 紀錄併入存檔，唔會重複派首通", () => {
    const roster = createRoster(GENERAL_CONFIG, DAY)
    const merged = mergeLegacyCleared(roster, ["s_yecun", "s_shankou", "s_yecun"])
    expect(clearedStagesOf(merged)).toEqual(["s_yecun", "s_shankou"])
    const again = mergeLegacyCleared(merged, ["s_shankou"])
    expect(again).toBe(merged)
    expect(markStageCleared(merged, "s_yecun").first).toBe(false)
    expect(markStageCleared(merged, "s_qinying").first).toBe(true)
  })

  it("舊存檔缺 clearedStages → 安全補空陣列；已有則逐字串保留、非字串丟棄", () => {
    const roster = createRoster(GENERAL_CONFIG, DAY)
    const oldRaw = JSON.stringify({ version: 1, state: { ...roster, clearedStages: undefined } })
    const migrated = deserialize(oldRaw, GENERAL_CONFIG)!
    expect(migrated.clearedStages).toEqual([])
    expect(migrated.generals.map((item) => item.id)).toEqual(roster.generals.map((item) => item.id))

    const withHistory = deserialize(
      JSON.stringify({ version: 1, state: { ...roster, clearedStages: ["s_yecun", 42, null, "s_julu"] } }),
      GENERAL_CONFIG,
    )!
    expect(withHistory.clearedStages).toEqual(["s_yecun", "s_julu"])
  })

  it("舊存檔遷移保住武將、裝備、掉落與等級（不掉檔）", () => {
    const roster = createRoster(GENERAL_CONFIG, DAY)
    const before = {
      ...roster,
      generals: [{ ...roster.generals[0]!, level: 12, exp: 345 }],
      gear: { [roster.generals[0]!.id]: { weapon: "E01", armor: "E09", book: null, mount: null } },
      loot: { items: [{ uid: "u1", eid: "E05" }], pity: 7, counter: 21, seq: 2 },
      clearedStages: undefined as string[] | undefined,
    }
    const migrated = deserialize(serialize(before as typeof roster), GENERAL_CONFIG)!
    expect(migrated.generals[0]?.level).toBe(12)
    expect(migrated.generals[0]?.exp).toBe(345)
    expect(migrated.gear?.[roster.generals[0]!.id]?.weapon).toBe("E01")
    expect(migrated.loot?.items[0]?.eid).toBe("E05")
    expect(migrated.loot?.pity).toBe(7)
    expect(migrated.clearedStages).toEqual([])
  })
})
