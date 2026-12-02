import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "vitest"
import type { BoardLog } from "../src/combat/board.ts"
import {
  VFX_HEX,
  VFX_TIMING,
  eventFromLog,
  flashAlpha,
  floatAlpha,
  floatY,
  isVfxAlive,
  popScale,
  pruneVfx,
  queueFromLog,
  shakeOffset,
  vfxColor,
  vfxSpan,
  vfxText,
  type VfxEvent,
} from "../src/ui/battle/vfx.ts"

const CELLS: Record<string, { x: number; y: number }> = {
  a1: { x: 1, y: 2 },
  f1: { x: 10, y: 3 },
  a2: { x: 2, y: 4 },
}
const ALLY = new Set(["a1", "a2"])
const options = {
  id: 1,
  bornMs: 1000,
  cellOf: (unitId: string) => CELLS[unitId] ?? null,
  isAlly: (unitId: string) => ALLY.has(unitId),
}

const hitLog: BoardLog = { turn: 1, side: "attacker", unitId: "a1", kind: "attack", targetId: "f1", damage: 1234 }
const critLog: BoardLog = { turn: 1, side: "attacker", unitId: "a1", kind: "attack", targetId: "f1", damage: 4567, crit: true }
const skillLog: BoardLog = { turn: 2, side: "defender", unitId: "f1", kind: "skill", skillId: "s1", targetId: "a1", damage: 210 }
const healLog: BoardLog = { turn: 3, side: "attacker", unitId: "a2", kind: "skill", skillId: "s2", targetId: "a2", heal: 88 }
const moveLog: BoardLog = { turn: 1, side: "attacker", unitId: "a1", kind: "move", to: { x: 3, y: 5 } }

describe("WP-26B 事件隊列：四類事件與文字", () => {
  test("普攻扣血：白字、-1,234、震動 200ms", () => {
    const event = eventFromLog(hitLog, options)
    expect(event).not.toBeNull()
    expect(event!.kind).toBe("hit")
    expect(event!.text).toBe("-1234")
    expect(event!.color).toBe("white")
    expect(event!.shakeMs).toBe(VFX_TIMING.shakeMs)
    expect(event!.shakeAmp).toBe(VFX_TIMING.shakeAmp)
    expect(event!.cell).toEqual(CELLS.f1)
  })

  test("暴擊：金字、帶「會心一擊」印章（WP-41A 改版）、life 與震動皆加長加大", () => {
    const event = eventFromLog(critLog, options)!
    expect(event.kind).toBe("crit")
    expect(event.text).toBe("會心一擊 -4567")
    expect(event.color).toBe("gold")
    expect(event.lifeMs).toBe(VFX_TIMING.critLifeMs)
    expect(event.shakeMs).toBe(VFX_TIMING.critShakeMs)
    expect(event.shakeAmp).toBe(VFX_TIMING.critShakeAmp)
    expect(event.shakeAmp).toBeGreaterThan(VFX_TIMING.shakeAmp)
  })

  test("技能命中帶 flash 150ms；我方受擊轉紅字", () => {
    const event = eventFromLog(skillLog, options)!
    expect(event.kind).toBe("skill")
    expect(event.flashMs).toBe(VFX_TIMING.flashMs)
    expect(event.onAlly).toBe(true)
    expect(event.color).toBe("red")
    expect(vfxColor("skill", false)).toBe("white")
  })

  test("vfxText 直接格式化三種符號", () => {
    expect(vfxText("hit", 123)).toBe("-123")
    expect(vfxText("heal", 88)).toBe("+88")
    expect(vfxText("crit", 4567)).toBe("暴擊 -4567")
  })

  test("治療：綠字 +88，且不吃震動以外的紅字規則", () => {
    const event = eventFromLog(healLog, options)!
    expect(event.kind).toBe("heal")
    expect(event.text).toBe("+88")
    expect(event.color).toBe("green")
    expect(VFX_HEX.green).toBe(0x6e8b4f)
  })

  test("移動／待機／託管切換／撤退不產生事件；目標離場亦丟棄", () => {
    expect(eventFromLog(moveLog, options)).toBeNull()
    expect(eventFromLog({ turn: 1, side: "attacker", unitId: "a1", kind: "wait" }, options)).toBeNull()
    expect(eventFromLog({ turn: 1, side: "attacker", unitId: "-", kind: "auto" }, options)).toBeNull()
    expect(eventFromLog({ turn: 1, side: "attacker", unitId: "-", kind: "retreat" }, options)).toBeNull()
    expect(eventFromLog({ turn: 1, side: "attacker", unitId: "a1", kind: "attack", targetId: "gone", damage: 9 }, options)).toBeNull()
    expect(eventFromLog({ turn: 1, side: "attacker", unitId: "a1", kind: "attack", targetId: "f1", damage: 0 }, options)).toBeNull()
  })
})

describe("WP-26B 增量取隊列與清理", () => {
  test("只取日誌新增部分，id 連續遞增，不含舊條目", () => {
    const log: BoardLog[] = [moveLog, hitLog, critLog, healLog]
    const first = queueFromLog(log, 0, options)
    expect(first.events.map((event) => event.kind)).toEqual(["hit", "crit", "heal"])
    expect(first.events.map((event) => event.id)).toEqual([1, 2, 3])
    expect(first.nextId).toBe(4)
    expect(first.seenLength).toBe(4)

    const second = queueFromLog([...log, { turn: 4, side: "defender", unitId: "f1", kind: "attack", targetId: "a2", damage: 55 }], first.seenLength, {
      ...options,
      id: first.nextId,
    })
    expect(second.events).toHaveLength(1)
    expect(second.events[0]!.id).toBe(4)
    expect(second.seenLength).toBe(5)
  })

  test("seenLength 大於日誌長度時不越界", () => {
    const result = queueFromLog([hitLog], 9, options)
    expect(result.events).toHaveLength(0)
    expect(result.seenLength).toBe(1)
  })

  test("自動清理：普攻 700ms、暴擊 800ms、閃光先退場", () => {
    const hit = eventFromLog(hitLog, options)!
    const crit = eventFromLog(critLog, options)!
    expect(vfxSpan(hit)).toBe(700)
    expect(vfxSpan(crit)).toBe(800)
    expect(isVfxAlive(hit, 1000 + 699)).toBe(true)
    expect(isVfxAlive(hit, 1000 + 700)).toBe(false)
    expect(isVfxAlive(crit, 1000 + 799)).toBe(true)
    expect(isVfxAlive(crit, 1000 + 800)).toBe(false)

    const alive = pruneVfx([hit, crit], 1000 + 705)
    expect(alive).toHaveLength(1)
    expect(alive[0]!.kind).toBe("crit")
    expect(pruneVfx([hit, crit], 1000 + 900)).toHaveLength(0)
  })
})

describe("WP-26B 時間軸曲線", () => {
  const crit = eventFromLog(critLog, options)!

  test("震動：起訖歸零、中段非零且不超過振幅", () => {
    expect(shakeOffset(crit, 1000)).toEqual({ x: 0, y: 0 })
    expect(shakeOffset(crit, 1000 + 240)).toEqual({ x: 0, y: 0 })
    expect(shakeOffset(crit, 1000 + 300)).toEqual({ x: 0, y: 0 })
    const mid = shakeOffset(crit, 1000 + 40)
    expect(Math.abs(mid.x)).toBeGreaterThan(0)
    expect(Math.abs(mid.x)).toBeLessThanOrEqual(VFX_TIMING.critShakeAmp)
    expect(Math.abs(mid.y)).toBeLessThanOrEqual(VFX_TIMING.critShakeAmp * 0.18)
    expect(Math.abs(mid.y)).toBeLessThanOrEqual(VFX_TIMING.critShakeAmp)
  })

  test("閃光：150ms 內由 1 衰減至 0", () => {
    expect(flashAlpha(crit, 1000)).toBe(1)
    expect(flashAlpha(crit, 1000 + 75)).toBeCloseTo(0.5, 2)
    expect(flashAlpha(crit, 1000 + 150)).toBe(0)
  })

  test("飄字：先彈大、向上緩出、後段淡出", () => {
    expect(popScale(crit, 1000)).toBeCloseTo(0.6 * 1.25, 3)
    expect(popScale(crit, 1000 + 120)).toBeCloseTo(1.25, 3)
    const plain = eventFromLog(hitLog, options)!
    expect(popScale(plain, 1000 + 120)).toBeCloseTo(1, 3)

    expect(floatY(crit, 1000)).toBeCloseTo(0, 6)
    expect(floatY(crit, 1000 + 400)).toBeLessThan(-VFX_TIMING.risePx * 0.7)
    expect(floatY(crit, 1000 + 800)).toBeCloseTo(-VFX_TIMING.risePx, 3)

    expect(floatAlpha(crit, 1000 + 100)).toBe(1)
    expect(floatAlpha(crit, 1000 + 600)).toBeCloseTo(0.625, 3)
    expect(floatAlpha(crit, 1000 + 750)).toBeLessThan(0.2)
    expect(floatAlpha(crit, 1000 + 800)).toBe(0)
  })

  test("同一批事件各自獨立計時（不共用 bornMs 誤差）", () => {
    const events: VfxEvent[] = [eventFromLog(hitLog, options)!, eventFromLog(critLog, { ...options, id: 2, bornMs: 1040 })!]
    expect(pruneVfx(events, 1705)).toHaveLength(1)
    expect(pruneVfx(events, 1705)[0]!.bornMs).toBe(1040)
  })
})

describe("WP-26B 接線：手動與託管共用、畫布不吃 console.log", () => {
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")
  const view = readFileSync(join(ROOT, "src/ui/BattleView.tsx"), "utf8")
  const canvas = readFileSync(join(ROOT, "src/ui/BattleCanvas.tsx"), "utf8")

  test("BattleView 由日誌增量派生事件並傳入畫布", () => {
    expect(view).toContain("queueFromLog(board.log, seenLogRef.current")
    expect(view).toContain("vfx={vfx}")
    // 手動與託管都經同一個 board.log → 同一條出路
    expect(view).toContain("setBoard(adjustBoardHit(board, result))")
    expect(view).toContain("stepAutoBoard")
  })

  test("BattleCanvas 有 ticker 消費 shake／flash／飄字，且每幀歸位", () => {
    // P0-TICKER-NULL：ticker 掛載改經 tickerGuard 安全封裝（ticker 可被 destroy 清成 null）。
    expect(canvas).toContain("addTickerSafe(app.ticker, tick)")
    expect(canvas).toContain("removeTickerSafe(app.ticker, tick)")
    expect(canvas).toContain("shakeOffset(event, now)")
    expect(canvas).toContain("flashAlpha(event, now)")
    expect(canvas).toContain("node.position.set(px, baseY + floatY(event, now))")
    expect(canvas).toContain("layer.position.set(")
    expect(canvas).not.toContain("console.log")
  })

  test("三個新／改檔不含 console.log", () => {
    const vfx = readFileSync(join(ROOT, "src/ui/battle/vfx.ts"), "utf8")
    expect(view.includes("console.log")).toBe(false)
    expect(vfx.includes("console.log")).toBe(false)
  })
})
