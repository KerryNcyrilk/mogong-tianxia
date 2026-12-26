import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createState, deserialize, enqueue, serialize, tick } from "../src/internal/engine.ts"
import type { InternalState } from "../src/internal/types.ts"
import { BottomBar } from "../src/ui/city/BottomBar.tsx"
import type { MockQueueSlot } from "../src/ui/city/mock.ts"

describe("營造工程排隊顯示與槽位不覆寫（#121）", () => {
  const makeRichState = (): InternalState => {
    const base = createState(INTERNAL_CONFIG, 1_700_000_000_000)
    return {
      ...base,
      buildQueueCap: 1,
      levels: { ...base.levels, gov: 3, farm: 1, house: 1, forest: 1 },
      resources: {
        ...base.resources,
        coin: 50_000,
        food: 50_000,
        wood: 50_000,
        iron: 50_000,
        stone: 50_000,
        jade: 200,
      },
    }
  }

  it("enqueue()：buildQueueCap=1 時第 2、3 筆依序落入 queued 槽，不覆寫前一筆", () => {
    let s = makeRichState()
    const r1 = enqueue(s, INTERNAL_CONFIG, "farm")
    expect(r1.ok).toBe(true)
    s = r1.state
    const r2 = enqueue(s, INTERNAL_CONFIG, "house")
    expect(r2.ok).toBe(true)
    s = r2.state
    const r3 = enqueue(s, INTERNAL_CONFIG, "forest")
    expect(r3.ok).toBe(true)
    s = r3.state

    expect(s.slots[0].kind).toBe("farm")
    expect(s.slots[0].status).toBe("building")
    expect(typeof s.slots[0].endsAt).toBe("number")

    expect(s.slots[1].kind).toBe("house")
    expect(s.slots[1].status).toBe("queued")
    expect(s.slots[1].endsAt).toBeUndefined()

    expect(s.slots[2].kind).toBe("forest")
    expect(s.slots[2].status).toBe("queued")
    expect(s.slots[2].endsAt).toBeUndefined()
  })

  it("tick() 與 deserialize() 不預扣 queued 剩餘秒，且輪替升為 building 時重設 endsAt", () => {
    let s = makeRichState()
    s = enqueue(s, INTERNAL_CONFIG, "farm").state
    s = enqueue(s, INTERNAL_CONFIG, "house").state
    const queuedTotal = s.slots[1].remaining

    // 模擬重載：queued 槽即使帶有過期 endsAt 也不得被離線扣秒或直接完工
    const withStaleEnds = {
      ...s,
      slots: s.slots.map((slot, idx) => (idx === 1 ? { ...slot, endsAt: Date.now() - 99_000 } : slot)),
    }
    const restored = deserialize(serialize(withStaleEnds), INTERNAL_CONFIG)!
    expect(restored.slots[1].status).toBe("queued")
    expect(restored.slots[1].remaining).toBe(queuedTotal)

    // 先跑 1 秒：farm 扣 1 秒，house 排隊中完全不變
    const after1 = tick(restored, INTERNAL_CONFIG, 1)
    expect(after1.slots[0].status).toBe("building")
    expect(after1.slots[1].status).toBe("queued")
    expect(after1.slots[1].remaining).toBe(queuedTotal)

    // 讓 farm 到期：house 輪替升為 building 並補上新的 endsAt
    const beforePromote = Date.now()
    const promoted = tick(after1, INTERNAL_CONFIG, after1.slots[0].remaining + 5)
    expect(promoted.slots[0].status).toBe("done")
    expect(promoted.slots[1].status).toBe("building")
    expect(promoted.slots[1].remaining).toBe(queuedTotal)
    expect((promoted.slots[1].endsAt ?? 0) >= beforePromote).toBe(true)
  })

  const baseBottomProps = {
    scale: 1,
    chatTab: "world",
    messages: [],
    draft: "",
    queueSlots: [] as MockQueueSlot[],
    recruits: [],
    onChatTab: () => {},
    onDraft: () => {},
    onSend: () => {},
    onAction: () => {},
    onUnlockQueue: () => {},
    queueCap: 1,
    jade: 200,
  }

  it("BottomBar（Sanguo 雙分卷）：1 施工＋1 排隊顯示排隊中 #1、徽章與擴列鈕，無玉速成", () => {
    const jobs: MockQueueSlot[] = [
      { id: "queue_farm", name: "農田", from: 1, level: 2, kind: "farm", total: 60, fraction: 0.4, seconds: 36, status: "building", slotId: "slot_1" },
      { id: "queue_storage", name: "民居", from: 1, level: 2, kind: "house", total: 90, fraction: 0, seconds: 90, status: "queued", slotId: "slot_2" },
    ]
    const html = renderToStaticMarkup(
      createElement(BottomBar, {
        ...baseBottomProps,
        sanguoHud: true,
        jobs,
        onJadeRush: () => {},
      }),
    )
    expect(html).toContain('data-ui-id="works_farm"')
    expect(html).toContain('data-ui-id="works_queued_house"')
    expect(html).toContain("1/1 · 排隊 1")
    expect(html).toContain("排隊中 #1")
    expect(html).toContain("工期 00:01:30")
    expect(html).toContain("1 項施工中 · 1 項排隊中")
    expect(html).toContain('data-ui-id="works_queue_unlock"')
    expect(html).toContain('data-ui-id="works_jade_queue_farm"')
    expect(html).not.toContain('data-ui-id="works_jade_queue_storage"')
  })

  it("BottomBar（Sanguo 雙分卷）：3 筆時顯示可捲動列表與排隊 #2 窺視條", () => {
    const jobs: MockQueueSlot[] = [
      { id: "queue_farm", name: "農田", from: 1, level: 2, kind: "farm", total: 60, fraction: 0.5, seconds: 30, status: "building", slotId: "slot_1" },
      { id: "queue_storage", name: "民居", from: 1, level: 2, kind: "house", total: 90, fraction: 0, seconds: 90, status: "queued", slotId: "slot_2" },
      { id: "queue_wait", name: "伐木場", from: 1, level: 2, kind: "forest", total: 120, fraction: 0, seconds: 120, status: "queued", slotId: "slot_3" },
    ]
    const html = renderToStaticMarkup(
      createElement(BottomBar, { ...baseBottomProps, sanguoHud: true, jobs }),
    )
    expect(html).toContain("1/1 · 排隊 2")
    expect(html).toContain("排隊中 #1")
    expect(html).toContain("排隊中 #2")
    expect(html).toContain('data-ui-id="works_build_scroll_peek"')
    expect(html).toContain("排隊 #2 · 伐木場 1 → 2")
  })

  it("BottomBar（?skin=classic）：同步渲染排隊中標籤與工期", () => {
    const jobs: MockQueueSlot[] = [
      { id: "queue_farm", name: "農田", from: 1, level: 2, kind: "farm", total: 60, fraction: 0.4, seconds: 36, status: "building", slotId: "slot_1" },
      { id: "queue_storage", name: "民居", from: 1, level: 2, kind: "house", total: 90, fraction: 0, seconds: 90, status: "queued", slotId: "slot_2" },
    ]
    const html = renderToStaticMarkup(
      createElement(BottomBar, { ...baseBottomProps, sanguoHud: false, jobs, onJadeRush: () => {} }),
    )
    expect(html).toContain('data-ui-id="works_queued_house"')
    expect(html).toContain("排隊中")
    expect(html).toContain("工期 00:01:30")
    expect(html).not.toContain('data-ui-id="works_jade_queue_storage"')
  })
})
