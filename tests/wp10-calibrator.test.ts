import { beforeEach, describe, expect, it } from "vitest"
import layout from "../data/cityLayoutV3.json"
import {
  badgeAt,
  clearDraft,
  layoutV3Json,
  loadDraft,
  polygonCount,
  readCalibrator,
  resetBadge,
  resetCalibrator,
  saveDraft,
  setBadge,
  setPolygon,
} from "../src/dev/v2b/layoutCalibrator.ts"

/** 內存版 localStorage，用嚟驗 persist 真係寫咗入去。 */
function fakeStorage() {
  const data = new Map<string, string>()
  return {
    data,
    api: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    },
  }
}

describe("WP-10 手繪寫入", () => {
  const store = fakeStorage()

  beforeEach(() => {
    ;(globalThis as unknown as { window: { localStorage: typeof store.api } }).window = { localStorage: store.api }
    store.data.clear()
    resetCalibrator()
    store.data.clear()
  })

  it("四點寫入之後，點數即時變 4，唔再係 0", () => {
    const ok = setPolygon("gov", [
      [1000, 700],
      [1400, 700],
      [1400, 1100],
      [1000, 1100],
    ])
    expect(ok).toBe(true)
    expect(polygonCount("gov")).toBe(4)
    const zone = readCalibrator().zones.find((item) => item.id === "gov")
    expect(zone?.polygon).toEqual([
      [1000, 700],
      [1400, 700],
      [1400, 1100],
      [1000, 1100],
    ])
  })

  it("寫入即刻落 localStorage，刷新都仲喺度", () => {
    setPolygon("gov", [
      [600, 600],
      [900, 600],
      [900, 900],
    ])
    const raw = store.data.get("mogong.calibrator.v1")
    expect(raw).toBeTruthy()
    const saved = JSON.parse(raw ?? "{}") as { zones: { id: string; polygon: [number, number][] }[] }
    const gov = saved.zones.find((item) => item.id === "gov")
    expect(gov?.polygon.length).toBe(3)
    expect(gov?.polygon[0]).toEqual([600, 600])
  })

  it("少過三點拒收，原多邊形唔會被清空", () => {
    const before = polygonCount("gov")
    expect(setPolygon("gov", [[10, 10], [20, 20]])).toBe(false)
    expect(polygonCount("gov")).toBe(before)
  })

  it("草稿逐區存、可讀、寫入成功後自動清", () => {
    saveDraft("gov", [[100, 100], [200, 100], [200, 200]])
    expect(loadDraft("gov")).toHaveLength(3)
    expect(JSON.parse(store.data.get("mogong.calibrator.draft.v1") ?? "{}").gov).toHaveLength(3)
    setPolygon("gov", [[100, 100], [200, 100], [200, 200]])
    expect(loadDraft("gov")).toHaveLength(0)
    saveDraft("market", [[1, 1]])
    clearDraft("market")
    expect(loadDraft("market")).toHaveLength(0)
  })

  it("名牌可拖：setBadge 更新座標、即時讀得到", () => {
    const ok = setBadge("gov", 1500, 900)
    expect(ok).toBe(true)
    const zone = readCalibrator().zones.find((item) => item.id === "gov")
    expect(zone && badgeAt(zone)).toEqual([1500, 900])
    expect(zone?.badgeOffset[0]).toBe(1500 - (zone?.badge[0] ?? 0))
  })

  it("名牌匯出帶新座標，還原名牌回原點", () => {
    setBadge("gov", 1600, 1000)
    const out = JSON.parse(layoutV3Json()) as { zones: { id: string; badge: [number, number] }[] }
    expect(out.zones.length).toBe(16)
    expect(out.zones.find((item) => item.id === "gov")?.badge).toEqual([1600, 1000])
    expect(resetBadge("gov")).toBe(true)
    const back = JSON.parse(layoutV3Json()) as { zones: { id: string; badge: [number, number] }[] }
    const source = layout.zones.find((item: { id: string; badge: number[] }) => item.id === "gov")
    expect(back.zones.find((item) => item.id === "gov")?.badge).toEqual(source?.badge)
  })
})
