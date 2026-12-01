import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
  CATEGORY_LABEL,
  CONSUMABLES,
  RUSH_SECONDS,
  consumableOf,
  consumablesOf,
} from "../src/config/itemsConsumable.ts"
import { SHARD_ITEM, ensureInventory, grantItems, inventoryTotal, itemCount, setItemCount, takeItems } from "../src/general/treasury.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster, deserialize, gainExp, serialize } from "../src/general/engine.ts"

const root = join(__dirname, "..")
const read = (p: string) => readFileSync(join(root, p), "utf8")
const now = new Date(2026, 11, 1, 12, 0, 0).getTime()

describe("WP-36A 墨城寶庫（道具庫）", () => {
  it("第一批七款道具齊備、id 唯一、分類合法", () => {
    const ids = CONSUMABLES.map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toEqual([
      "item_rush_order",
      "item_iron_shard",
      "item_box_food",
      "item_box_wood",
      "item_box_iron",
      "item_box_coin",
      "item_exp_book",
    ])
    for (const item of CONSUMABLES) {
      expect(Object.keys(CATEGORY_LABEL)).toContain(item.category)
      expect(item.desc.length).toBeGreaterThan(4)
      expect(item.sprite.src.length).toBeGreaterThan(0)
    }
  })

  it("急築令每枚 15 分鐘；四款資源箱各有入庫量；經驗書有經驗值", () => {
    expect(RUSH_SECONDS).toBe(15 * 60)
    expect(consumableOf("item_rush_order")?.rushSeconds).toBe(RUSH_SECONDS)
    const boxes = CONSUMABLES.filter((item) => item.grant)
    expect(boxes.map((item) => item.id)).toEqual(["item_box_food", "item_box_wood", "item_box_iron", "item_box_coin"])
    for (const box of boxes) expect((box.grant?.amount ?? 0) > 0).toBe(true)
    expect(consumableOf("item_exp_book")?.exp).toBe(800)
  })

  it("分類篩選：加速 1／資源 4／養成 2，全部 7", () => {
    expect(consumablesOf("all").length).toBe(7)
    expect(consumablesOf("speed").map((item) => item.id)).toEqual(["item_rush_order"])
    expect(consumablesOf("resource").length).toBe(4)
    expect(consumablesOf("growth").map((item) => item.id)).toEqual(["item_iron_shard", "item_exp_book"])
  })

  it("開局背包為空、入庫與扣減正常、不足時扣到 0 不負數", () => {
    const roster = createRoster(GENERAL_CONFIG, now)
    expect(roster.inventory).toEqual({})
    const granted = grantItems(roster, "item_box_food", 3)
    expect(itemCount(granted, "item_box_food")).toBe(3)
    const first = takeItems(granted, "item_box_food", 1)
    expect(first.taken).toBe(1)
    expect(itemCount(first.state, "item_box_food")).toBe(2)
    const overflow = takeItems(first.state, "item_box_food", 9)
    expect(overflow.taken).toBe(2)
    expect(itemCount(overflow.state, "item_box_food")).toBe(0)
    expect(overflow.state.inventory?.item_box_food).toBeUndefined()
    expect(takeItems(overflow.state, "item_box_food", 1).taken).toBe(0)
  })

  it("精鐵碎片以 shards 為真相，寶庫讀寫同步", () => {
    const roster = { ...createRoster(GENERAL_CONFIG, now), shards: 12 }
    expect(itemCount(roster, SHARD_ITEM)).toBe(12)
    const next = setItemCount(roster, SHARD_ITEM, 7)
    expect(next.shards).toBe(7)
    expect(next.inventory?.[SHARD_ITEM]).toBeUndefined()
    const taken = takeItems(roster, SHARD_ITEM, 5)
    expect(taken.taken).toBe(5)
    expect(taken.state.shards).toBe(7)
  })

  it("寶庫總件數只計已定義道具", () => {
    let roster = createRoster(GENERAL_CONFIG, now)
    roster = grantItems(roster, "item_rush_order", 2)
    roster = grantItems(roster, "item_exp_book", 1)
    roster = { ...roster, shards: 4 }
    const ids = CONSUMABLES.map((item) => item.id)
    expect(inventoryTotal(roster, ids)).toBe(7)
  })

  it("舊存檔無 inventory 欄仍安全遷移，垃圾值清零", () => {
    const base = createRoster(GENERAL_CONFIG, now)
    const raw = JSON.parse(serialize(base)) as { state: Record<string, unknown> }
    delete raw.state.inventory
    raw.state.shards = 9
    const migrated = deserialize(JSON.stringify(raw), GENERAL_CONFIG)
    expect(migrated).not.toBeNull()
    expect(migrated?.inventory).toEqual({})
    expect(itemCount(migrated!, SHARD_ITEM)).toBe(9)

    const dirtyRaw = { ...raw, state: { ...raw.state, inventory: { item_box_food: -3, item_box_wood: "x", item_box_iron: 4.8 } } }
    const dirty = deserialize(JSON.stringify(dirtyRaw), GENERAL_CONFIG)
    expect(dirty?.inventory).toEqual({ item_box_iron: 4 })
    expect(ensureInventory(dirty!).inventory).toEqual({ item_box_iron: 4 })
  })

  it("存檔往返保留背包", () => {
    const roster = grantItems(createRoster(GENERAL_CONFIG, now), "item_rush_order", 5)
    const reloaded = deserialize(serialize(roster), GENERAL_CONFIG)
    expect(itemCount(reloaded!, "item_rush_order")).toBe(5)
  })

  it("經驗書結算走 gainExp（800 點／本）", () => {
    const roster = grantItems(createRoster(GENERAL_CONFIG, now), "item_exp_book", 2)
    const target = roster.generals[0]?.id
    expect(target).toBeTruthy()
    const before = roster.generals[0]?.exp ?? 0
    const used = takeItems(roster, "item_exp_book", 1)
    const gained = gainExp(used.state, target!, 800, GENERAL_CONFIG)
    const after = gained.state.generals.find((item) => item.id === target)?.exp ?? 0
    expect(after).toBeGreaterThan(before)
    expect(itemCount(gained.state, "item_exp_book")).toBe(1)
  })

  it("寶庫入口與面板接線齊備", () => {
    const screen = read("src/ui/city/CityScreen.tsx")
    expect(screen).toContain('message === "MOCK_寶庫"')
    expect(screen).toContain("setTreasuryOpen(true)")
    expect(screen).toContain("<TreasuryPanel")
    const panel = read("src/ui/city/TreasuryPanel.tsx")
    expect(panel).toContain("treasury_tab_")
    expect(panel).toContain("treasury_use_all")
    expect(panel).toContain("前往工坊鍛造")
  })
})
