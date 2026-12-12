// WP-63A：開發版「重開新局」只清本局進度，保留操作偏好。
import { describe, expect, test } from "vitest"
import { PREFERENCE_KEYS, RUN_PURGE_EXTRA_KEYS, purgeRunProgress, type PurgeableStorage } from "../src/dev/restart.ts"

class FakeStore implements PurgeableStorage {
  private readonly map = new Map<string, string>()
  get length(): number {
    return this.map.size
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null
  }
  removeItem(key: string): void {
    this.map.delete(key)
  }
  set(key: string, value = "1"): this {
    this.map.set(key, value)
    return this
  }
  has(key: string): boolean {
    return this.map.has(key)
  }
}

describe("WP-63A 重開新局", () => {
  test("清走本局進度鍵", () => {
    const store = new FakeStore()
      .set("mogong.general.v1")
      .set("mogong.internal.v1")
      .set("mogong.sect.v1")
      .set("mogong.sect.pos.v1")
      .set("mogong.monarch.v1")
      .set("mogong.stages.cleared.v1")
      .set("mogong.battle.coach.v1")
      .set("mogong.siege.seen.v1")
    const removed = purgeRunProgress(store)

    expect(removed).toEqual([
      "mogong.battle.coach.v1",
      "mogong.general.v1",
      "mogong.internal.v1",
      "mogong.monarch.v1",
      "mogong.sect.pos.v1",
      "mogong.sect.v1",
      "mogong.siege.seen.v1",
      "mogong.stages.cleared.v1",
    ])
    for (const key of removed) expect(store.has(key)).toBe(false)
  })

  test("保留操作偏好", () => {
    const store = new FakeStore()
    for (const key of PREFERENCE_KEYS) store.set(key, "on")
    store.set("mogong.general.v1")

    purgeRunProgress(store)
    for (const key of PREFERENCE_KEYS) expect(store.has(key), key).toBe(true)
    expect(store.has("mogong.general.v1")).toBe(false)
  })

  test("開發平衡係數覆蓋一併清走（否則新局仍用調過的數值）", () => {
    const store = new FakeStore().set("mg_dev_overrides_v1").set("mg_board3d_preset_v1")
    const removed = purgeRunProgress(store)
    expect(removed).toEqual([...RUN_PURGE_EXTRA_KEYS].sort())
    expect(store.has("mg_dev_overrides_v1")).toBe(false)
    expect(store.has("mg_board3d_preset_v1")).toBe(true)
  })

  test("不碰非 mogong 前綴的鍵與外掛資料", () => {
    const store = new FakeStore()
      .set("mogong.general.v1")
      .set("other.tool.cache")
      .set("chakra-ui-color-mode", "dark")

    const removed = purgeRunProgress(store)
    expect(removed).toEqual(["mogong.general.v1"])
    expect(store.has("other.tool.cache")).toBe(true)
    expect(store.has("chakra-ui-color-mode")).toBe(true)
  })

  test("空存檔時不會誤刪亦不報錯", () => {
    const store = new FakeStore()
    expect(purgeRunProgress(store)).toEqual([])
  })
})
