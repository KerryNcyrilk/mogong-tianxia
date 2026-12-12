import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
  BUILD_QUEUE_BASE,
  BUILD_QUEUE_JADE_COST,
  BUILD_QUEUE_MAX,
  JADE_RUSH_PER_TICK,
  JADE_RUSH_TICK_SECONDS,
  JADE_SCOUT_COST,
  TREASURE_GOODS,
  jadeRushCost,
  treasureGoodOf,
} from "../src/config/jadeSink.ts"
import {
  DEFAULT_MONARCH,
  MONARCH_AVATARS,
  MONARCH_KEY,
  MONARCH_NAME_MAX,
  MONARCH_NAME_POOL,
  clampMonarchName,
  isValidMonarchName,
  loadMonarch,
  resolveMonarch,
  rollMonarchName,
  saveMonarch,
} from "../src/config/monarch.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createState, enqueue, tick } from "../src/internal/engine.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster } from "../src/general/engine.ts"
import { TAVERN_PITY, jadeRefresh, offersHaveRedOrAbove, tierOfOffer } from "../src/general/tavernRefresh.ts"

const root = join(__dirname, "..")
const read = (p: string) => readFileSync(join(root, p), "utf8")
const T0 = 1_800_000_000_000

/** 真·新檔：createState 預設各級已達 cap，測試先壓回 Lv.1 才可入隊。 */
function freshState() {
  const state = createState(INTERNAL_CONFIG, T0)
  for (const key of Object.keys(state.levels)) state.levels[key] = 1
  return state
}

/** 記憶體版 Storage，避免依賴 jsdom localStorage。 */
function memStore(): Pick<Storage, "getItem" | "setItem"> & { dump: Record<string, string> } {
  const dump: Record<string, string> = {}
  return {
    dump,
    getItem: (key: string) => (key in dump ? dump[key]! : null),
    setItem: (key: string, value: string) => {
      dump[key] = value
    },
  }
}

describe("WP-39C-A 開局立號（君主名號＋頭像）", () => {
  it("名號清洗：去空白、截 1–8 字，空字串不合法", () => {
    expect(MONARCH_NAME_MAX).toBe(8)
    expect(clampMonarchName("  墨   翟  ")).toBe("墨 翟")
    expect(clampMonarchName("一二三四五六七八九十")).toBe("一二三四五六七八")
    expect(isValidMonarchName("墨")).toBe(true)
    expect(isValidMonarchName("")).toBe(false)
    expect(isValidMonarchName("   ")).toBe(false)
    expect(isValidMonarchName("一二三四五六七八九")).toBe(false)
  })

  it("隨機古名必在池內，且可重現（注入種子）", () => {
    expect(MONARCH_NAME_POOL).toContain(rollMonarchName(0))
    expect(rollMonarchName(0.5)).toBe(rollMonarchName(0.5))
    const all = new Set(Array.from({ length: 40 }, (_, i) => rollMonarchName(i / 40)))
    expect(all.size).toBe(MONARCH_NAME_POOL.length)
  })

  it("4–6 款寫實頭像，全部指向既有專屬立繪 g75_01–06", () => {
    expect(MONARCH_AVATARS.length).toBeGreaterThanOrEqual(4)
    expect(MONARCH_AVATARS.length).toBeLessThanOrEqual(6)
    for (const row of MONARCH_AVATARS) expect(row.avatarId).toMatch(/^g75_0[1-6]$/)
    expect(MONARCH_AVATARS.map((row) => row.avatarId)).toEqual(["g75_01", "g75_02", "g75_03", "g75_04", "g75_05", "g75_06"])
  })

  it("存檔回圈：寫入後讀回同名同頭像，並落在 mogong.monarch.v1", () => {
    const store = memStore()
    const saved = saveMonarch({ name: "禽滑釐", avatarId: "g75_03", system: "strategist" }, store)
    expect(saved.name).toBe("禽滑釐")
    expect(saved.avatarId).toBe("g75_03")
    expect(Object.keys(store.dump)).toEqual([MONARCH_KEY])
    const loaded = loadMonarch(store)
    expect(loaded).toMatchObject({ name: "禽滑釐", avatarId: "g75_03", system: "strategist" })
  })

  it("非法頭像／超長名回退：名截 8 字、未知頭像原樣保留（不冒認主公加成）；壞 JSON 回 null", () => {
    const store = memStore()
    saveMonarch({ name: "一二三四五六七八九十", avatarId: "不存在", system: "commander" }, store)
    const loaded = loadMonarch(store)!
    expect(loaded.name).toBe("一二三四五六七八")
    // WP-63C：未知 avatarId 不再落回第一款（否則壞存檔會白拿第一位主公加成）。
    expect(loaded.avatarId).toBe("不存在")
    expect(MONARCH_AVATARS[0]!.avatarId).not.toBe("不存在")
    store.dump[MONARCH_KEY] = "{壞"
    expect(loadMonarch(store)).toBeNull()
  })

  it("舊存檔相容：無 monarch 記錄時回預設墨翟，不報錯", () => {
    const store = memStore()
    expect(loadMonarch(store)).toBeNull()
    expect(resolveMonarch(true, store)).toMatchObject({ name: DEFAULT_MONARCH.name, avatarId: DEFAULT_MONARCH.avatarId })
    // 已立號則以存檔為準。
    saveMonarch({ name: "田鳩", avatarId: "g75_04", system: "strategist" }, store)
    expect(resolveMonarch(true, store).name).toBe("田鳩")
  })

  it("UI 接線：面板存在、CityScreen 只在真·新檔彈出、左欄顯示自訂名", () => {
    const panel = read("src/ui/city/GameStartPanel.tsx")
    expect(panel).toContain('data-ui-id="game_start_panel"')
    expect(panel).toContain('data-ui-id="game_start_name_input"')
    expect(panel).toContain('data-ui-id="game_start_confirm"')
    expect(panel).toContain('data-ui-id="game_start_skip"')
    const screen = read("src/ui/city/CityScreen.tsx")
    expect(screen).toContain("boot.fresh && !loadMonarch()")
    expect(screen).toContain("saveMonarch(picked)")
    const left = read("src/ui/city/LeftPanel.tsx")
    expect(left).toContain('data-ui-id="monarch_name_view"')
    expect(left).toContain("monarch?.name ?? MOCK_LORD.name")
  })
})

describe("WP-39C-B 玉石四大消耗", () => {
  it("① 速成計價：每 10 分鐘 2 玉，未滿 10 分鐘仍計 2 玉", () => {
    expect(JADE_RUSH_TICK_SECONDS).toBe(600)
    expect(JADE_RUSH_PER_TICK).toBe(2)
    expect(jadeRushCost(0)).toBe(0)
    expect(jadeRushCost(-10)).toBe(0)
    expect(jadeRushCost(1)).toBe(2)
    expect(jadeRushCost(599)).toBe(2)
    expect(jadeRushCost(600)).toBe(2)
    expect(jadeRushCost(601)).toBe(4)
    expect(jadeRushCost(3600)).toBe(12)
  })

  it("③ 雙建造佇列：預設 1 條、100 玉永久增至 2 條", () => {
    expect(BUILD_QUEUE_BASE).toBe(1)
    expect(BUILD_QUEUE_MAX).toBe(2)
    expect(BUILD_QUEUE_JADE_COST).toBe(100)
  })

  it("③ 引擎：buildQueueCap=2 時兩格同時動工；=1 時第二格排隊", () => {
    const base = freshState()
    const single = enqueue(base, INTERNAL_CONFIG, "farm").state
    const second = enqueue(single, INTERNAL_CONFIG, "house").state
    const statuses1 = second.slots.map((slot) => slot.status)
    expect(statuses1.filter((status) => status === "building").length).toBe(1)
    expect(second.slots.filter((slot) => slot.status === "queued" && slot.kind !== "").length).toBe(1)

    const duel = { ...base, buildQueueCap: BUILD_QUEUE_MAX }
    const one = enqueue(duel, INTERNAL_CONFIG, "farm").state
    const two = enqueue(one, INTERNAL_CONFIG, "house").state
    expect(two.slots.filter((slot) => slot.status === "building").length).toBe(2)
  })

  it("③ 引擎：一條路完工後補開排隊工程；cap=2 時兩條同步推進", () => {
    const base = freshState()
    const duel = { ...base, buildQueueCap: 2 }
    const one = enqueue(duel, INTERNAL_CONFIG, "farm").state
    const two = enqueue(one, INTERNAL_CONFIG, "house").state
    const before = two.slots.filter((slot) => slot.status === "building").map((slot) => slot.remaining)
    const after = tick(two, INTERNAL_CONFIG, 60)
    const building = after.slots.filter((slot) => slot.status === "building")
    expect(building.length).toBe(2)
    expect(building[0]!.remaining).toBe(before[0]! - 60)
    expect(building[1]!.remaining).toBe(before[1]! - 60)
  })

  it("③ 舊存檔（無 buildQueueCap）等同 1 條", () => {
    const base = freshState()
    delete (base as { buildQueueCap?: number }).buildQueueCap
    const one = enqueue(base, INTERNAL_CONFIG, "farm").state
    const two = enqueue(one, INTERNAL_CONFIG, "house").state
    expect(two.slots.filter((slot) => slot.status === "building").length).toBe(1)
  })

  it("② 玉石尋訪：必出紅將以上，並照常累計保底", () => {
    const roster = createRoster(GENERAL_CONFIG)
    const res = jadeRefresh(roster, GENERAL_CONFIG, T0, 15)
    expect(offersHaveRedOrAbove(res.state.tavern.offers)).toBe(true)
    expect(res.state.tavern.paid).toBe(1)
    expect(res.state.tavern.pity).toBe(0)
    // 連續 9 刷仍必紅（玉尋訪本身保證），第 10 刷保底旗標觸發。
    let cur = roster
    for (let i = 0; i < TAVERN_PITY; i += 1) {
      const step = jadeRefresh(cur, GENERAL_CONFIG, T0 + i * 1000, 15)
      expect(offersHaveRedOrAbove(step.state.tavern.offers)).toBe(true)
      cur = step.state
    }
    expect(cur.tavern.paid).toBe(TAVERN_PITY)
    expect(tierOfOffer(cur.tavern.offers[0]!)).not.toBeNull()
  })

  it("② 玉尋訪價 30 玉、④ 珍寶三款價 10／15／25 玉", () => {
    expect(JADE_SCOUT_COST).toBe(30)
    expect(TREASURE_GOODS.map((row) => [row.id, row.jade])).toEqual([
      ["item_rush_order", 10],
      ["spirit_pill", 15],
      ["forge_favor", 25],
    ])
    expect(treasureGoodOf("spirit_pill")?.jade).toBe(15)
    expect(treasureGoodOf("不存在")).toBeNull()
  })

  it("UI 接線：玉速成鈕、玉尋訪鈕、增開佇列鈕、珍寶兌換分頁", () => {
    const bottom = read("src/ui/city/BottomBar.tsx")
    expect(bottom).toContain("works_jade_${job.id}")
    expect(bottom).toContain("recruit_jade_${card.id}")
    expect(bottom).toContain('data-ui-id="works_queue_unlock"')

    const tavern = read("src/ui/city/TavernPanel.tsx")
    expect(tavern).toContain('data-ui-id="tavern_jade"')

    const treasury = read("src/ui/city/TreasuryPanel.tsx")
    expect(treasury).toContain('id: "treasure"')
    expect(treasury).toContain("treasure_buy_${good.id}")

    const screen = read("src/ui/city/CityScreen.tsx")
    expect(screen).toContain("jadeRushSlot")
    expect(screen).toContain("jadeRushRecruit")
    expect(screen).toContain("unlockBuildQueue")
    expect(screen).toContain("buyTreasure")
    expect(screen).toContain("jadeRefresh(")
    // 紅線：唔准喺主城 UI 寫 rgba(／opacity。
    expect(screen.includes("rgba(")).toBe(false)
  })

  it("工坊祝福符：強化前檢查存量、扣 1 枚即必成", () => {
    const screen = read("src/ui/city/CityScreen.tsx")
    expect(screen).toContain('good.id === "forge_favor"')
    expect(screen).toContain("const favor = row.forgeFavor ?? 0")
    expect(screen).toContain("forgeFavor: favor > 0 ? favor - 1 : (current.forgeFavor ?? 0)")
  })

  it("回神丹：清空精神力記錄＝全員回滿", () => {
    const screen = read("src/ui/city/CityScreen.tsx")
    expect(screen).toContain('good.id === "spirit_pill"')
    expect(screen).toContain("spirit: {}")
  })
})
