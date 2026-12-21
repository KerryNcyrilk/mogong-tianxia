/**
 * WP-55A：刷新後營造／徵兵倒數保留、新局徹底重置、鎖定字串不再出 `[object Object]`。
 */
import { afterEach, describe, expect, it, vi } from "vitest"
import { createState, deserialize, enqueue, save, serialize } from "../src/internal/engine.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { facilityDisplayName, facilityLockNotice, type ProgressionInput } from "../src/config/progression.ts"
import { NEW_GAME_KEEP_KEYS, NEW_GAME_RESET_KEYS, resetNewGameProgress } from "../src/ui/city/newGameReset.ts"

function memoryStorage(initial: Record<string, string> = {}) {
  const bag = new Map(Object.entries(initial))
  return {
    bag,
    getItem: (key: string) => bag.get(key) ?? null,
    setItem: (key: string, value: string) => void bag.set(key, value),
    removeItem: (key: string) => void bag.delete(key),
  }
}

const PROGRESSION: ProgressionInput = {
  govLevel: 1,
  clearedStages: [],
  claimedQuests: [],
  siegeClearedWaves: 0,
  prestige: 1280,
  tutorialStep: 8,
  tutorialCompleted: true,
  testUnlockAll: true,
}

describe("WP-55A 營造佇列以牆鐘接續", () => {
  it("存檔保留 endsAt；重載以剩餘真實秒數接續而非清空", () => {
    const base = createState(INTERNAL_CONFIG, 1_700_000_000_000)
    const withJob = {
      ...base,
      slots: base.slots.map((slot, index) =>
        index === 0
          ? { ...slot, kind: "farm", label: "農田", levelAtStart: 1, seconds: 600, remaining: 600, elapsed: 0, status: "building" as const, paid: {}, endsAt: Date.now() + 600_000 }
          : slot,
      ),
    }
    const raw = serialize(withJob)
    const loaded = deserialize(raw, INTERNAL_CONFIG)
    expect(loaded).not.toBeNull()
    const slot = loaded!.slots[0]!
    expect(slot.kind).toBe("farm")
    expect(slot.status).toBe("building")
    expect(slot.remaining).toBeGreaterThan(590)
    expect(slot.remaining).toBeLessThanOrEqual(600)
    expect(slot.endsAt).toBeGreaterThan(Date.now())
  })

  it("離線期間已到期者，重載即視為完工待領", () => {
    const base = createState(INTERNAL_CONFIG)
    const expired = {
      ...base,
      slots: base.slots.map((slot, index) =>
        index === 0
          ? { ...slot, kind: "farm", label: "農田", levelAtStart: 1, seconds: 60, remaining: 5, status: "building" as const, endsAt: Date.now() - 1_000 }
          : slot,
      ),
    }
    const loaded = deserialize(serialize(expired), INTERNAL_CONFIG)!
    expect(loaded.slots[0]!.status).toBe("done")
    expect(loaded.slots[0]!.remaining).toBe(0)
  })

  it("enqueue 會寫入 endsAt（不是只寫剩餘秒）", () => {
    const state = createState(INTERNAL_CONFIG)
    state.resources.coin = 9_999
    state.resources.wood = 9_999
    state.resources.stone = 9_999
    state.resources.iron = 9_999
    const result = enqueue(state, INTERNAL_CONFIG, "farm", PROGRESSION)
    expect(result.ok).toBe(true)
    const slot = result.state.slots.find((item) => item.kind === "farm")!
    expect(slot.endsAt).toBeGreaterThan(Date.now())
  })

  it("save/load 經記憶體儲存層仍保留佇列", () => {
    const storage = memoryStorage()
    const state = createState(INTERNAL_CONFIG)
    const busy = {
      ...state,
      slots: state.slots.map((slot, index) =>
        index === 0 ? { ...slot, kind: "farm", label: "農田", seconds: 120, remaining: 90, status: "building" as const, endsAt: Date.now() + 90_000 } : slot,
      ),
    }
    save(busy, storage)
    expect(storage.bag.get("mogong.internal.v1")).toContain("endsAt")
    const loaded = deserialize(storage.getItem("mogong.internal.v1"), INTERNAL_CONFIG)!
    expect(loaded.slots[0]!.kind).toBe("farm")
    expect(loaded.slots[0]!.remaining).toBeGreaterThan(80)
  })
})

describe("WP-55A 徵兵佇列落地", () => {
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window
  })

  it("下單即寫入 localStorage，重載模組後仍在且倒數按牆鐘接續", async () => {
    const storage = memoryStorage()
    ;(globalThis as { window?: unknown }).window = { localStorage: storage }
    vi.resetModules()
    const first = await import("../src/config/recruitQueue.ts")
    const job = first.pushRecruitQueue("blade", 100, 1, 1, Date.now() - 5_000, 0, undefined, undefined, null)
    // WP-62A：Lv.1 兵營前期快曲線，100 刀兵單批 15–30 秒。
    expect(job.seconds).toBeGreaterThanOrEqual(15)
    expect(job.seconds).toBeLessThanOrEqual(30)
    const raw = storage.getItem("mogong.recruit.v1")
    expect(raw).toContain("blade")

    vi.resetModules()
    const second = await import("../src/config/recruitQueue.ts")
    const jobs = second.listRecruitQueue()
    expect(jobs).toHaveLength(1)
    expect(jobs[0]!.unit).toBe("blade")
    expect(second.remainingOf(jobs[0]!)).toBeLessThan(job.seconds)
    second.resetRecruitQueue()
    expect(storage.getItem("mogong.recruit.v1")).toBeNull()
  })
})

describe("WP-55A 新局徹底重置", () => {
  it("清掉進度鍵、保留純設定鍵", () => {
    const storage = memoryStorage()
    for (const key of [...NEW_GAME_RESET_KEYS, ...NEW_GAME_KEEP_KEYS]) storage.setItem(key, "1")
    resetNewGameProgress(storage)
    for (const key of NEW_GAME_RESET_KEYS) expect(storage.getItem(key)).toBeNull()
    for (const key of NEW_GAME_KEEP_KEYS) expect(storage.getItem(key)).toBe("1")
  })
})

describe("WP-55A 鎖定提示不再外洩 [object Object]", () => {
  it("物件輸入會取其中文名稱；未知物件退回通用名稱", () => {
    expect(facilityDisplayName({ id: "shrine", label: "寶塔" } as unknown as string)).toBe("寶塔")
    expect(facilityDisplayName({} as unknown as string)).toBe("此設施")
    expect(facilityLockNotice({} as unknown as string, PROGRESSION)).not.toContain("[object Object]")
  })

  it("正常字串仍回正式名稱", () => {
    expect(facilityDisplayName("shrine")).toBe("寶塔")
    expect(facilityDisplayName("gate_n")).toBe("北門塔")
  })
})
