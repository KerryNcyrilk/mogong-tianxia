import { describe, expect, it } from "vitest"
import battleViewSource from "../src/ui/BattleView.tsx?raw"
import canvasSource from "../src/ui/BattleCanvas.tsx?raw"
import worldLayerSource from "../src/ui/city/V3WorldLayer.tsx?raw"
import { zoneDisplayName } from "../src/ui/city/zoneName.ts"
import { VFX_TIMING, isVfxAlive, moveEvent, trailAlpha, vfxSpan } from "../src/ui/battle/vfx.ts"

const NOW = 1_000

describe("P0b-1 自動結算唔再卡死", () => {
  it("結算 effect 只依賴 board.over，timer 存 ref（唔怕父層換 onFinish 引用）", () => {
    expect(battleViewSource).toMatch(/const settleTimerRef = useRef<number \| null>\(null\)/)
    // WP-82：非 over 時解除結算鎖，over 時仍只結算一次。
    expect(battleViewSource).toMatch(/if \(!board\.over\) \{\s*settledRef\.current = false/)
    expect(battleViewSource).toMatch(/\}, \[board\.over\]\)/)
    expect(battleViewSource).toMatch(/settleTimerRef\.current = window\.setTimeout/)
    expect(battleViewSource).not.toMatch(/\}, \[board, onFinish\]\)/)
  })

  it("舊式「cleanup 清 timer」已移除（避免 settledRef 中斷後永不重試）", () => {
    expect(battleViewSource).not.toMatch(/const timer = setTimeout\(\(\) => finishRef\.current\?\.\(board\)/)
  })
})

describe("P0b-2 撤退直接排結算（唔會卡空盤／白屏）", () => {
  it("撤退按鈕取 retreat(board)、標記已結算、460ms 後直接 finish", () => {
    expect(battleViewSource).toMatch(/const withdrawn = retreat\(board\)/)
    expect(battleViewSource).toMatch(/settledRef\.current = true\s*\n\s*setBoard\(withdrawn\)/)
    expect(battleViewSource).toMatch(/finishRef\.current\?\.\(withdrawn\)/)
  })
})

describe("P0b-3 主城名牌顯示名", () => {
  it("校場 → 點兵校場、兵營倉庫 → 徵兵營，其餘照原文（紅線 json 零改）", () => {
    expect(zoneDisplayName("校場")).toBe("點兵校場")
    expect(zoneDisplayName("兵營倉庫")).toBe("徵兵營")
    expect(zoneDisplayName("官府")).toBe("官府")
    expect(zoneDisplayName("酒館")).toBe("酒館")
  })

  it("世界層名牌出口（chip）已套映射", () => {
    expect(worldLayerSource).toMatch(/zoneDisplayName\(zone\.label\)/)
    expect(worldLayerSource).not.toMatch(/\$\{zone\.label\} Lv\./)
  })
})

describe("P0b-4 移動路徑效果", () => {
  it("moveEvent：起點→終點、650ms、唔搖唔閃", () => {
    const event = moveEvent({ x: 1, y: 2 }, { x: 4, y: 2 }, 7, NOW)
    expect(event.kind).toBe("move")
    expect(event.from).toEqual({ x: 1, y: 2 })
    expect(event.cell).toEqual({ x: 4, y: 2 })
    expect(event.lifeMs).toBe(VFX_TIMING.trailMs)
    expect(vfxSpan(event)).toBe(VFX_TIMING.trailMs)
    expect(isVfxAlive(event, NOW + 600)).toBe(true)
    expect(isVfxAlive(event, NOW + 700)).toBe(false)
  })

  it("trailAlpha：前 60% 亮 0.9，之後淡出到 0", () => {
    const event = moveEvent({ x: 0, y: 0 }, { x: 2, y: 0 }, 1, 0)
    expect(trailAlpha(event, 0)).toBe(0.9)
    expect(trailAlpha(event, 300)).toBeCloseTo(0.9, 5)
    expect(trailAlpha(event, VFX_TIMING.trailMs)).toBe(0)
  })

  it("畫布有曼哈頓折線＋起終點光環；手動與託管都出軌跡", () => {
    expect(canvasSource).toMatch(/event\.kind !== "move"/)
    expect(canvasSource).toMatch(/trailAlpha/)
    expect(canvasSource).toMatch(/lineTo\(ex, sy\)\.lineTo\(ex, ey\)/)
    expect(battleViewSource).toMatch(/boardTrail\(\{ x: from\.x, y: from\.y \}, command\.to\)/)
    expect(battleViewSource).toMatch(/entry\.kind !== "move" \|\| !entry\.to/)
  })
})
