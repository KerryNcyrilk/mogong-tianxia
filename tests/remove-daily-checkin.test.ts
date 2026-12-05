/**
 * 取消每日簽到：介面不再提供入口；每日領俸祿維持可領；舊 checkin 存檔可載入。
 */
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { claimSalary, peerageOf, resetEconomyForTest } from "../src/config/economy.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster, deserialize, serialize } from "../src/general/engine.ts"

const root = join(__dirname, "..")

function walk(dir: string, output: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path, output)
    else if (name.endsWith(".ts") || name.endsWith(".tsx")) output.push(path)
  }
  return output
}

const UI_BANNED = ["每日簽到", "簽到", "ring_checkin", "checkinReady", "onCheckin", "claimCheckin", "canCheckin", "dailyCheckin"]

describe("取消每日簽到", () => {
  afterEach(() => {
    resetEconomyForTest()
  })

  it("主城 HUD、卷宗與圓鈕不再出現每日簽到入口", () => {
    const hits: string[] = []
    for (const file of walk(join(root, "src/ui"))) {
      const text = readFileSync(file, "utf8")
      for (const token of UI_BANNED) {
        if (text.includes(token)) hits.push(`${file.slice(root.length + 1)} 含 ${token}`)
      }
    }
    expect(hits).toEqual([])
    const screen = readFileSync(join(root, "src/ui/city/CityScreen.tsx"), "utf8")
    const corner = readFileSync(join(root, "src/ui/city/CornerButtons.tsx"), "utf8")
    expect(screen).not.toContain("from \"../../general/dailyCheckin.ts\"")
    expect(corner).toContain('data-ui-id="ring_exit"')
    expect(corner).toContain('data-ui-id="ring_sound"')
  })

  it("每日領俸祿仍可領取，同日不可重領", () => {
    const screen = readFileSync(join(root, "src/ui/city/CityScreen.tsx"), "utf8")
    const left = readFileSync(join(root, "src/ui/city/LeftPanel.tsx"), "utf8")
    const upgrade = readFileSync(join(root, "src/ui/city/UpgradeDialog.tsx"), "utf8")
    expect(left).toContain("領俸祿")
    expect(left).toContain('onAction("MOCK_領俸祿")')
    expect(upgrade).toContain('data-ui-id="gov_claim_salary"')
    expect(upgrade).toContain("領取俸祿")
    expect(upgrade).toContain("今日俸祿")
    expect(screen).toContain("function claimDailySalary")
    expect(screen).toContain("onClaimSalary={claimDailySalary}")
    expect(screen).toContain("今日俸祿已領，明日再來")
    expect(screen).toContain("claimSalary(row.rank)")
    expect(screen).toContain("const salary = claimSalary(rank.rank)")

    resetEconomyForTest()
    const rank = peerageOf(1200)
    expect(rank.name).toBe("亭長")
    expect(claimSalary(rank.rank, "2026-12-05")).toEqual({ ok: true, coin: 550, jade: 3 })
    expect(claimSalary(rank.rank, "2026-12-05")).toEqual({ ok: false, coin: 0, jade: 0 })
    expect(claimSalary(rank.rank, "2026-12-06")).toEqual({ ok: true, coin: 550, jade: 3 })
  })

  it("含舊 checkin 欄位的存檔可相容載入且不報錯", () => {
    const fresh = createRoster(GENERAL_CONFIG)
    const legacy = {
      version: 1,
      state: {
        ...fresh,
        checkin: { last: "2026-02-02", streak: 6, ignored: true },
        retiredPopup: "daily-checkin",
      },
    }
    const rawLegacy = JSON.stringify(legacy)
    expect(() => deserialize(rawLegacy, GENERAL_CONFIG)).not.toThrow()
    const loaded = deserialize(rawLegacy, GENERAL_CONFIG)
    expect(loaded).not.toBeNull()
    if (!loaded) return
    expect(loaded.generals.map((row) => row.id)).toEqual(fresh.generals.map((row) => row.id))
    expect(loaded.activeId).toBe(fresh.activeId)
    expect(loaded.checkin).toEqual({ last: "2026-02-02", streak: 6 })
    expect(() => serialize(loaded)).not.toThrow()
    const round = deserialize(serialize(loaded), GENERAL_CONFIG)
    expect(round?.checkin).toEqual({ last: "2026-02-02", streak: 6 })
    expect(round?.generals.length).toBe(fresh.generals.length)

    const broken: unknown[] = [null, "signed", [], 7, { last: 12, streak: "bad" }, { streak: -4 }, { last: "", streak: 3 }]
    for (const checkin of broken) {
      const raw = JSON.stringify({ version: 1, state: { ...fresh, checkin } })
      expect(() => deserialize(raw, GENERAL_CONFIG)).not.toThrow()
      const row = deserialize(raw, GENERAL_CONFIG)
      expect(row).not.toBeNull()
      expect(row?.generals.length).toBeGreaterThan(0)
    }
  })
})
