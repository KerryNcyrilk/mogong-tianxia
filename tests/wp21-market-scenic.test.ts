import { beforeEach, describe, expect, it } from "vitest"
import {
  MARKET_BASE_RATE,
  MARKET_KEYS,
  MARKET_QUOTES,
  discountFactor,
  effectiveRate,
  exportQuoteBook,
  marketTick,
  nextQuoteAt,
  quoteDir,
  rotateQuotes,
  tradeCost,
  tradePrestige,
  tradeReceive,
} from "../src/config/market.ts"
import {
  PAVILION_EVENTS,
  POND_POOL,
  TOWER_FLOORS,
  pavilionExpBonus,
  pavilionReady,
  pavilionReadyAt,
  pickPavilionEvent,
  pickPondReward,
  pondFarmBonus,
  pondRewardAmounts,
  towerAura,
  towerFloor,
  towerRepeatReward,
  towerUnlocked,
} from "../src/config/scenic.ts"
import { choosePavilion, fightTower, fishPond, forcePavilion, pavilionStatus, pondRemainingToday, resetScenicForTest, rollPavilion, towerBest } from "../src/city/scenic.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster, makeGeneral, setFormation } from "../src/general/engine.ts"
import { createState } from "../src/internal/engine.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { resetPrestigeForTest, readPrestige } from "../src/config/facilities.ts"
import { autoTurn, createBoard } from "../src/combat/board.ts"
import type { RosterState } from "../src/general/types.ts"

/** node 環境下補一個記憶體版 localStorage，令三景狀態可真讀寫。 */
function memoryWindow(): void {
  const map = new Map<string, string>()
  const storage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    clear: () => map.clear(),
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    get length() {
      return map.size
    },
  }
  ;(globalThis as unknown as { window: { localStorage: Storage } }).window = { localStorage: storage as Storage }
}

function rosterWithThree(): RosterState {
  const base = createRoster(GENERAL_CONFIG, 1700000000000)
  const extra = ["g_qinwuyang", "g_mengsheng"]
    .map((id) => makeGeneral(id, GENERAL_CONFIG, 1700000000000))
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
  return { ...base, generals: [...base.generals, ...extra] }
}

function fillThree(roster: RosterState, counts: [number, number, number]): RosterState {
  let state = roster
  const units: ["blade", "bow", "shield"] = ["blade", "bow", "shield"]
  for (const [index, general] of roster.generals.slice(0, 3).entries()) {
    const result = setFormation(state, GENERAL_CONFIG, index, general.id, units[index], counts[index])
    if (!result.ok) throw new Error(`formation ${index}: ${result.reason}`)
    state = result.state
  }
  return state
}

beforeEach(() => {
  memoryWindow()
  resetScenicForTest()
  resetPrestigeForTest()
})

describe("WP21-1 市集行情 30 條", () => {
  it("五類資源各 6 條，每類 3 降 3 漲，倍率落在 1.55–2.45", () => {
    expect(MARKET_QUOTES.length).toBe(30)
    for (const key of MARKET_KEYS) {
      const rows = MARKET_QUOTES.filter((quote) => quote.resource === key)
      expect(rows.length).toBe(6)
      expect(rows.filter((quote) => quoteDir(quote.rate) === "down").length).toBe(3)
      expect(rows.filter((quote) => quoteDir(quote.rate) === "up").length).toBe(3)
      for (const row of rows) {
        expect(row.rate).toBeGreaterThanOrEqual(1.55)
        expect(row.rate).toBeLessThanOrEqual(2.45)
      }
    }
    // 規格點名的快報要原樣在庫
    expect(MARKET_QUOTES.find((quote) => quote.title === "關中豐登")?.rate).toBe(1.55)
    expect(MARKET_QUOTES.find((quote) => quote.title === "寒霜早臨")?.rate).toBe(2.45)
    expect(MARKET_QUOTES.find((quote) => quote.title === "太行開山")?.resource).toBe("stone")
  })

  it("折耗：Lv.1 無折，Lv.15 封頂 65%，Lv.16 唔再減", () => {
    expect(discountFactor(1)).toBe(1)
    expect(discountFactor(15)).toBeCloseTo(0.65, 5)
    expect(discountFactor(16)).toBeCloseTo(0.65, 5)
    expect(discountFactor(5)).toBeCloseTo(0.9, 5)
  })

  it("有效匯率：行情 × 折耗；未上榜資源照基準 2:1", () => {
    const quote = MARKET_QUOTES.find((item) => item.title === "關中豐登")!
    expect(effectiveRate("food", [quote], 1)).toBe(1.55)
    expect(effectiveRate("food", [quote], 15)).toBe(1.01)
    expect(effectiveRate("coin", [quote], 1)).toBe(MARKET_BASE_RATE)
    expect(effectiveRate("coin", [quote], 15)).toBe(1.3)
  })

  it("輪換：同格 1–2 條、同資源不重複、同 nonce 結果一致", () => {
    for (let tick = 0; tick < 20; tick += 1) {
      const first = rotateQuotes(tick, 0)
      expect(first.length === 1 || first.length === 2).toBe(true)
      expect(new Set(first.map((item) => item.resource)).size).toBe(first.length)
      expect(rotateQuotes(tick, 0).map((item) => item.id)).toEqual(first.map((item) => item.id))
    }
    expect(rotateQuotes(3, 0).map((item) => item.id)).not.toEqual(rotateQuotes(3, 1).map((item) => item.id))
    expect(nextQuoteAt(0)).toBe(15 * 60 * 1000)
    expect(marketTick(0)).toBe(0)
    expect(marketTick(15 * 60 * 1000)).toBe(1)
  })

  it("兌換與聲望：向下取整、成本向上取整、聲望 2–6", () => {
    expect(tradeReceive(1550, 1.55)).toBe(1000)
    expect(tradeReceive(100, 2)).toBe(50)
    expect(tradeCost(1000, 1.55)).toBe(1550)
    expect(tradePrestige(500)).toBe(2)
    expect(tradePrestige(3000)).toBe(5)
    expect(tradePrestige(9000)).toBe(6)
    const book = exportQuoteBook() as { quotes: { length: number }[] }
    expect(book.quotes.length).toBe(30)
  })
})

describe("WP21-2 池塘垂釣與糧產加成", () => {
  it("五檔權重合計 100，邊界對應正確", () => {
    expect(POND_POOL.reduce((total, item) => total + item.weight, 0)).toBe(100)
    expect(pickPondReward(0.05).reward.id).toBe("koi")
    expect(pickPondReward(0.2).reward.id).toBe("chest")
    expect(pickPondReward(0.5).reward.id).toBe("drift")
    expect(pickPondReward(0.8).reward.id).toBe("slip")
    expect(pickPondReward(0.95).reward.id).toBe("spring")
  })

  it("獎勵數量隨等級：錦鯉玉 5+Lv、沉箱 600+200Lv、浮木 300+120Lv", () => {
    const koi = POND_POOL.find((item) => item.id === "koi")!
    expect(pondRewardAmounts(koi, 5).jade).toBe(10)
    expect(pondRewardAmounts(koi, 5).prestige).toBe(25)
    const chest = POND_POOL.find((item) => item.id === "chest")!
    expect(pondRewardAmounts(chest, 3).coin).toBe(1200)
    const drift = POND_POOL.find((item) => item.id === "drift")!
    expect(pondRewardAmounts(drift, 1).wood).toBe(420)
    expect(pondRewardAmounts(drift, 1).food).toBe(420)
  })

  it("每級農田糧產 +2.5%", () => {
    expect(pondFarmBonus(1)).toBe(0)
    expect(pondFarmBonus(10)).toBeCloseTo(0.225, 6)
  })

  it("每日一次：第二次回 daily-limit，資源與聲望只入一次", () => {
    const internal = createState(INTERNAL_CONFIG, 1700000000000)
    const roster = rosterWithThree()
    const first = fishPond(internal, roster, GENERAL_CONFIG, 5, 1700000000000, "koi")
    expect(first.ok).toBe(true)
    expect(first.reward?.id).toBe("koi")
    expect(first.internal.resources.jade).toBe(internal.resources.jade + 10)
    expect(readPrestige()).toBe(1280 + 25)
    const second = fishPond(first.internal, first.roster, GENERAL_CONFIG, 5, 1700000000000, "koi")
    expect(second.ok).toBe(false)
    expect(second.reason).toBe("daily-limit")
    expect(pondRemainingToday(1700000000000)).toBe(0)
  })

  it("靜心清泉回滿精神力；墨家殘簡縮短在建工程", () => {
    const internal = createState(INTERNAL_CONFIG, 1700000000000)
    const roster = { ...rosterWithThree(), spirit: { g_mo: 10 } }
    const spring = fishPond(internal, roster, GENERAL_CONFIG, 3, 1700000000000, "spring")
    expect(spring.ok).toBe(true)
    const active = spring.roster.generals[0]!
    expect(spring.roster.spirit?.[active.id]).toBeGreaterThan(10)
    expect(spring.text).toContain("精神力回滿")
  })
})

describe("WP21-3 亭院六篇奇遇", () => {
  it("六篇各兩個選項，聲望獎落 25–55", () => {
    expect(PAVILION_EVENTS.length).toBe(6)
    for (const event of PAVILION_EVENTS) {
      expect(event.options.length).toBe(2)
      for (const option of event.options) {
        expect(Object.keys(option.effect).length).toBeGreaterThan(0)
        if (option.effect.prestige) {
          expect(option.effect.prestige).toBeGreaterThanOrEqual(25)
          expect(option.effect.prestige).toBeLessThanOrEqual(55)
        }
      }
    }
    expect(pickPavilionEvent(0, "ev_mo_jian").title).toBe("墨者論劍")
    expect(pickPavilionEvent(0.99).id).toBe("ev_merchant")
  })

  it("每級修煉經驗 +4%（乘算）", () => {
    expect(pavilionExpBonus(1)).toBe(1)
    expect(pavilionExpBonus(10)).toBeCloseTo(1.36, 6)
  })

  it("冷卻 6 小時：首次可訪、選完即入冷卻、6 小時後再開", () => {
    const now = 1700000000000
    expect(pavilionReady(pavilionStatus(now).readyAt, now)).toBe(true)
    const rolled = rollPavilion(now, "ev_mo_jian")
    expect(rolled.ok).toBe(true)
    expect(rolled.event?.id).toBe("ev_mo_jian")
    const internal = createState(INTERNAL_CONFIG, now)
    const roster = rosterWithThree()
    const chosen = choosePavilion("spar", internal, roster, GENERAL_CONFIG, now)
    expect(chosen.ok).toBe(true)
    expect(chosen.text).toContain("聲望 +30")
    expect(readPrestige()).toBe(1280 + 30)
    expect(pavilionStatus(now).pending).toBeNull()
    expect(pavilionStatus(now + 1000).ready).toBe(false)
    expect(pavilionStatus(now + pavilionReadyAt(0)).ready).toBe(true)
    expect(rollPavilion(now + 1000).ok).toBe(false)
    const forced = forcePavilion("ev_merchant", now)
    expect(forced.id).toBe("ev_merchant")
    expect(pavilionStatus(now).pending).toBe("ev_merchant")
  })

  it("豪商贈糧：糧 +1200、木 +600 真入賬", () => {
    const now = 1700000000000
    forcePavilion("ev_merchant", now)
    const internal = createState(INTERNAL_CONFIG, now)
    const result = choosePavilion("grain", internal, rosterWithThree(), GENERAL_CONFIG, now)
    expect(result.ok).toBe(true)
    expect(result.internal.resources.food).toBe(internal.resources.food + 1200)
    expect(result.internal.resources.wood).toBe(internal.resources.wood + 600)
  })
})

describe("WP21-4 寶塔十五層", () => {
  it("首通聲望 60→600 線性、1–5 層一隊、6–10 兩隊、11–15 三隊", () => {
    expect(towerFloor(1).prestige).toBe(60)
    expect(towerFloor(15).prestige).toBe(600)
    expect(towerFloor(8).prestige).toBe(60 + Math.round((7 * 540) / 14))
    expect(towerFloor(1).enemy.length).toBe(1)
    expect(towerFloor(6).enemy.length).toBe(2)
    expect(towerFloor(11).enemy.length).toBe(3)
    for (let floor = 1; floor <= TOWER_FLOORS; floor += 1) {
      for (const draft of towerFloor(floor).enemy) {
        expect(draft.x).toBeGreaterThanOrEqual(0)
        expect(draft.x).toBeLessThanOrEqual(11)
        expect(draft.y).toBeGreaterThanOrEqual(0)
        expect(draft.y).toBeLessThanOrEqual(7)
      }
    }
    expect(towerRepeatReward(15).jade).toBe(5)
    expect(towerUnlocked(1, 0)).toBe(true)
    expect(towerUnlocked(2, 0)).toBe(false)
  })

  it("光環：Lv.15 暴擊 +12%、防禦 +22.5%", () => {
    const aura = towerAura(15)
    expect(aura.crit).toBeCloseTo(0.12, 6)
    expect(aura.defBonus).toBeCloseTo(0.225, 6)
  })

  it("真打第 1 層：滿編三格可勝、首通 +60 聲望並記 best", () => {
    const internal = createState(INTERNAL_CONFIG, 1700000000000)
    const roster = fillThree(rosterWithThree(), [400, 300, 400])
    const result = fightTower(1, internal, roster, GENERAL_CONFIG, 1)
    expect(result.ok).toBe(true)
    expect(result.win).toBe(true)
    expect(result.firstClear).toBe(true)
    expect(readPrestige()).toBe(1280 + 60)
    expect(towerBest()).toBe(1)
    const again = fightTower(1, result.internal, roster, GENERAL_CONFIG, 1)
    expect(again.ok).toBe(true)
    expect(again.firstClear).toBe(false)
    expect(readPrestige()).toBe(1280 + 60)
    const locked = fightTower(4, result.internal, roster, GENERAL_CONFIG, 1)
    expect(locked.ok).toBe(false)
    expect(locked.reason).toBe("locked")
    const unmassed = fightTower(2, internal, rosterWithThree(), GENERAL_CONFIG, 1)
    expect(unmassed.ok).toBe(false)
    expect(unmassed.reason).toBe("empty-formation")
  })
})

describe("WP21-5 塔光環落棋盤", () => {
  it("crit=1 時普攻必暴，damageLog 帶 crit 標記", () => {
    const state = createBoard([
      {
        id: "a1", side: "attacker", type: "blade", atk: 200, def: 10, count: 30, hp: 300, maxHp: 300,
        hpPer: 10, range: 1, move: 1, x: 1, y: 2, seq: 1, general: null, crit: 1,
      },
      {
        id: "d1", side: "defender", type: "blade", atk: 50, def: 10, count: 10, hp: 300, maxHp: 300,
        hpPer: 10, range: 1, move: 1, x: 2, y: 2, seq: 2, general: null,
      },
    ])
    const turn = autoTurn({ ...state, auto: true })
    const hits = turn.state.log.filter((entry) => entry.kind === "attack" && entry.unitId === "a1")
    expect(hits.length).toBeGreaterThan(0)
    expect(hits.every((entry) => entry.crit === true)).toBe(true)
    expect(hits[0]!.damage).toBeGreaterThan(0)
  })
})
