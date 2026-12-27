import { describe, expect, it } from "vitest"
import { createRoster } from "../src/general/engine.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { NO_TROOPS_HINT, TRAIN_MIN_MS, hms, hasAnyTroops, trainCountdown, trainLine } from "../src/general/drillHints.ts"
import { readFileSync } from "node:fs"

describe("WP-36B 點兵校場無兵提示", () => {
  it("開局名冊有兵 → 不顯示提示", () => {
    expect(hasAnyTroops(createRoster(GENERAL_CONFIG))).toBe(true)
  })

  it("兵營與編隊清零 → hasAnyTroops=false", () => {
    const roster = createRoster(GENERAL_CONFIG)
    const empty = { ...roster, troops: Object.fromEntries(Object.keys(roster.troops).map((key) => [key, 0])), formation: [] }
    expect(hasAnyTroops(empty)).toBe(false)
  })

  it("提示文案齊全且含「徵兵營」引導", () => {
    expect(NO_TROOPS_HINT).toContain("皆無兵力")
    expect(NO_TROOPS_HINT).toContain("徵兵營")
  })

  it("面板源碼有 drill_no_troops 與前往徵兵營按鈕，修煉倒數遷入亭院", () => {
    const src = readFileSync("src/ui/city/DrillPanel.tsx", "utf8")
    const scenic = readFileSync("src/ui/city/ScenicPanel.tsx", "utf8")
    expect(src).toContain("drill_no_troops")
    expect(src).toContain("drill_goto_recruit")
    expect(src).not.toContain("trainLine")
    expect(scenic).toContain("trainLine")
  })
})

describe("WP-36B 掛機修煉 HH:MM:SS 倒數", () => {
  it("剛派遣：剩 01:00:00", () => {
    const now = Date.UTC(2026, 11, 1, 12)
    const state = trainCountdown(now, now)
    expect(state.remainMs).toBe(TRAIN_MIN_MS)
    expect(state.collectable).toBe(false)
    expect(hms(state.remainMs)).toBe("01:00:00")
  })

  it("過 30 分 30 秒：剩 00:29:30", () => {
    const now = Date.UTC(2026, 11, 1, 12)
    const since = now - (30 * 60 + 30) * 1000
    expect(hms(trainCountdown(since, now).remainMs)).toBe("00:29:30")
  })

  it("滿 1 小時：可領取，文案轉「已可領取」", () => {
    const now = Date.UTC(2026, 11, 1, 12)
    const since = now - TRAIN_MIN_MS
    const state = trainCountdown(since, now)
    expect(state.collectable).toBe(true)
    expect(trainLine(since, now)).toContain("已可領取")
  })

  it("超過 2 小時：仍可領，已修煉顯示 02:00:00", () => {
    const now = Date.UTC(2026, 11, 1, 12)
    const since = now - 2 * TRAIN_MIN_MS
    expect(trainLine(since, now)).toContain("02:00:00")
  })

  it("格式化邊界：0 秒、59 分 59 秒、99 小時", () => {
    expect(hms(0)).toBe("00:00:00")
    expect(hms(3599 * 1000)).toBe("00:59:59")
    expect(hms(99 * 3600 * 1000)).toBe("99:00:00")
  })

  it("未修煉（since 缺失）回不可領", () => {
    const state = trainCountdown(undefined, Date.now())
    expect(state.collectable).toBe(false)
    expect(state.elapsedMs).toBe(0)
  })
})

describe("WP-36B 墨門卷宗防遺失", () => {
  it("卷宗面板有復位掣，主城有 dock 重開掣", () => {
    const sect = readFileSync("src/ui/city/SectPanel.tsx", "utf8")
    const city = readFileSync("src/ui/city/CityScreen.tsx", "utf8")
    expect(sect).toContain("sect_reset_pos")
    expect(sect).toContain("DEFAULT_SECT_POS")
    expect(city).toContain("sect_dock")
    expect(city).toContain('"mogong.sect.v1"')
  })
})
