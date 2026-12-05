import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
  CHECKIN_CYCLE,
  CHECKIN_CYCLE_DAYS,
  canCheckin,
  checkinDayOf,
  checkinOf,
  claimCheckin,
  dayKeyOf,
  rewardOfDay,
  yesterdayKeyOf,
} from "../src/general/dailyCheckin.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster } from "../src/general/engine.ts"

const root = join(__dirname, "..")
const read = (p: string) => readFileSync(join(root, p), "utf8")
const DAY = 24 * 60 * 60 * 1000
const base = new Date(2026, 0, 5, 12, 0, 0).getTime()

describe("WP-35A-2-E 純日期每日簽到", () => {
  it("本地日期鍵與昨日鍵", () => {
    expect(dayKeyOf(base)).toBe("2026-01-05")
    expect(yesterdayKeyOf(base)).toBe("2026-01-04")
  })

  it("七日循環表齊全且有獎勵", () => {
    expect(CHECKIN_CYCLE.length).toBe(CHECKIN_CYCLE_DAYS)
    for (let d = 1; d <= 7; d += 1) {
      const reward = rewardOfDay(d)
      expect(reward).not.toBeNull()
      expect(reward!.label.length).toBeGreaterThan(0)
      const total = (reward!.coin ?? 0) + (reward!.food ?? 0) + (reward!.wood ?? 0) + (reward!.iron ?? 0) + (reward!.shards ?? 0) + (reward!.stone ?? 0)
      expect(total).toBeGreaterThan(0)
    }
    expect(rewardOfDay(8)).toBeNull()
  })

  it("首次領取為第 1 日，同日不可重複", () => {
    const roster = createRoster(GENERAL_CONFIG)
    expect(canCheckin(roster, base)).toBe(true)
    expect(checkinDayOf(roster, base)).toBe(1)
    const first = claimCheckin(roster, base)
    expect(first.ok).toBe(true)
    expect(first.day).toBe(1)
    expect(first.state.checkin).toEqual({ last: "2026-01-05", streak: 1 })
    expect(canCheckin(first.state, base)).toBe(false)
    expect(checkinDayOf(first.state, base)).toBe(0)
    const again = claimCheckin(first.state, base)
    expect(again.ok).toBe(false)
    expect(again.state).toBe(first.state)
  })

  it("連續登入逐日推進到第 7 日再回第 1 日", () => {
    let roster = createRoster(GENERAL_CONFIG)
    const days: number[] = []
    for (let i = 0; i < 8; i += 1) {
      const at = base + i * DAY
      const res = claimCheckin(roster, at)
      expect(res.ok).toBe(true)
      days.push(res.day)
      roster = res.state
    }
    expect(days).toEqual([1, 2, 3, 4, 5, 6, 7, 1])
    expect(checkinOf(roster).streak).toBe(8)
  })

  it("斷一天即由第 1 日重算", () => {
    const roster = createRoster(GENERAL_CONFIG)
    const first = claimCheckin(roster, base)
    const gap = first.state
    expect(checkinDayOf(gap, base + 2 * DAY)).toBe(1)
    const res = claimCheckin(gap, base + 2 * DAY)
    expect(res.day).toBe(1)
    expect(checkinOf(res.state).streak).toBe(1)
  })

  it("壞存檔回從未領過", () => {
    expect(checkinOf(null)).toEqual({ last: "", streak: 0 })
    expect(checkinOf({ ...createRoster(GENERAL_CONFIG), checkin: undefined }).last).toBe("")
    const weird = { ...createRoster(GENERAL_CONFIG), checkin: { last: "2026-01-05", streak: -3 } }
    expect(checkinOf(weird).streak).toBe(0)
  })

  it("畫面不再掛每日簽到入口或領取回呼", () => {
    const corner = read("src/ui/city/CornerButtons.tsx")
    expect(corner).not.toContain('data-ui-id="ring_checkin"')
    expect(corner).not.toContain("checkinReady")
    expect(corner).not.toContain("每日簽到")
    const screen = read("src/ui/city/CityScreen.tsx")
    expect(screen).not.toContain("claimCheckin")
    expect(screen).not.toContain("canCheckin")
    expect(screen).not.toContain("每日簽到")
    expect(screen).not.toContain("今日已簽到")
  })

  it("嚴禁在線計時寶箱：簽到模組不讀任何 tick／session 時間累計", () => {
    const mod = read("src/general/dailyCheckin.ts")
    expect(mod).not.toContain("setInterval")
    expect(mod).not.toContain("performance.now")
    expect(mod).toContain("dayKeyOf")
  })
})
