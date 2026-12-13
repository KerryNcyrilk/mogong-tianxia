import { describe, expect, it } from "vitest"
import {
  QUESTS,
  QUEST_COUNT,
  claimableQuests,
  currentQuest,
  defendPower,
  delayCost,
  nextWave,
  questDone,
  resolveAutoDefend,
  siegeCountdown,
  siegePenalty,
  siegeUnlocked,
  SIEGE_INTERVAL_MIN,
  SIEGE_WAVES,
  type QuestContext,
} from "../src/config/questsAndSiege.ts"

const emptyCtx: QuestContext = { govLevel: 1, levels: {}, clearedStages: [], troops: 0, generals: 1, techTotal: 0, forgeMax: 0 }

describe("WP-28C 墨門卷宗", () => {
  it("20 步，Q01→Q18 首尾正確（Q19/Q20 併入第 11/12 步）", () => {
    expect(QUESTS.length).toBe(QUEST_COUNT)
    expect(QUESTS[0].id).toBe("Q01")
    expect(QUESTS[19].id).toBe("Q18")
    expect(QUESTS.every((quest, index) => quest.step === index + 1)).toBe(true)
  })

  it("完成判定逐類生效", () => {
    expect(questDone(QUESTS[0], emptyCtx)).toBe(false)
    expect(questDone(QUESTS[0], { ...emptyCtx, govLevel: 2 })).toBe(true)
    expect(questDone(QUESTS[1], { ...emptyCtx, levels: { farm: 1 } })).toBe(true)
    expect(questDone(QUESTS[5], { ...emptyCtx, clearedStages: ["s_yecun"] })).toBe(true)
    expect(questDone(QUESTS[18], { ...emptyCtx, clearedStages: ["a", "b", "c"] })).toBe(true)
    expect(questDone(QUESTS[19], { ...emptyCtx, forgeMax: 3 })).toBe(true)
  })

  it("currentQuest 取第一個未完成；領取後不再列", () => {
    const ctx: QuestContext = { ...emptyCtx, govLevel: 2, levels: { farm: 1 } }
    expect(currentQuest(ctx)?.id).toBe("Q03")
    expect(claimableQuests([], ctx).map((quest) => quest.id)).toEqual(["Q01", "Q02"])
    expect(claimableQuests(["Q01"], ctx).map((quest) => quest.id)).toEqual(["Q02"])
  })

  it("獎勵含綠裝 E09 與紅裝 E19", () => {
    expect(QUESTS.find((quest) => quest.id === "Q06")?.reward.gear).toBe("E09")
    expect(QUESTS.find((quest) => quest.id === "Q18")?.reward.gear).toBe("E19")
  })
})

describe("WP-28C 北門烽火", () => {
  it("過 2 關才開啟", () => {
    expect(siegeUnlocked(["s_yecun"])).toBe(false)
    expect(siegeUnlocked(["s_yecun", "s_shankou"])).toBe(true)
  })

  it("5 波強度遞增，倒數 90 分鐘", () => {
    expect(SIEGE_WAVES.length).toBe(5)
    expect(SIEGE_WAVES[4].power).toBeGreaterThan(SIEGE_WAVES[3].power)
    expect(siegeCountdown(0, 1000)).toBe(SIEGE_INTERVAL_MIN * 60_000 - 1000)
    expect(siegeCountdown(0, SIEGE_INTERVAL_MIN * 60_000)).toBe(0)
  })

  it("緩兵費官府Lv×400", () => {
    expect(delayCost(1)).toBe(400)
    expect(delayCost(5)).toBe(2000)
  })

  it("自動迎擊：戰力夠則勝", () => {
    const wave1 = SIEGE_WAVES[0]
    expect(resolveAutoDefend(300, wave1)).toBe(true)
    expect(resolveAutoDefend(200, wave1)).toBe(false)
    expect(defendPower(100, 2, 0.05)).toBe(Math.round((160 + 120) * 1.05))
  })

  it("守敗扣 8% 且上限 2,000", () => {
    expect(siegePenalty({ coin: 10000, food: 500, wood: 0, stone: 30000 })).toEqual({ coin: 800, food: 40, wood: 0, stone: 2000 })
  })

  it("nextWave 打完回 null", () => {
    expect(nextWave(0)?.wave).toBe(1)
    expect(nextWave(4)?.wave).toBe(5)
    expect(nextWave(5)).toBeNull()
  })
})
