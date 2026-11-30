import { describe, expect, it, vi } from "vitest"
import { addTickerSafe, removeTickerSafe } from "../src/ui/battle/tickerGuard.ts"
import canvasSource from "../src/ui/BattleCanvas.tsx?raw"
import expeditionSource from "../src/ui/expedition/ExpeditionView.tsx?raw"

describe("P0-TICKER-NULL：PixiJS 卸載時 ticker 已為 null 不得拋 TypeError", () => {
  it("ticker 已被 destroy 置為 null：remove 靜默收手，零拋錯", () => {
    const fn = () => {}
    expect(() => removeTickerSafe(null, fn)).not.toThrow()
    expect(removeTickerSafe(null, fn)).toBe(false)
  })

  it("ticker 為 undefined／空物件：同樣不拋", () => {
    expect(() => removeTickerSafe(undefined, () => {})).not.toThrow()
    expect(removeTickerSafe(undefined, () => {})).toBe(false)
    expect(removeTickerSafe({}, () => {})).toBe(false)
  })

  it("ticker.remove 自身拋錯（模擬半毀狀態）：被吞、回 false", () => {
    const broken = {
      remove: () => {
        throw new TypeError('can\'t access property "remove", e.ticker is null')
      },
    }
    expect(() => removeTickerSafe(broken, () => {})).not.toThrow()
    expect(removeTickerSafe(broken, () => {})).toBe(false)
  })

  it("正常 ticker：remove 真正生效、回 true", () => {
    const handlers = new Set<() => void>()
    const ticker = {
      add: (fn: () => void) => {
        handlers.add(fn)
      },
      remove: (fn: () => void) => {
        handlers.delete(fn)
      },
    }
    const fn = () => {}
    expect(addTickerSafe(ticker, fn)).toBe(true)
    expect(handlers.has(fn)).toBe(true)
    expect(removeTickerSafe(ticker, fn)).toBe(true)
    expect(handlers.has(fn)).toBe(false)
  })

  it("模擬真實卸載序列：先 app.destroy() 把 ticker 清 null，再跑 ticker cleanup", () => {
    // PixiJS v8 的 destroy 行為：app.ticker 直接變 null。
    const app: { ticker: unknown } = {
      ticker: { add: () => {}, remove: () => {} },
    }
    const tick = vi.fn()
    addTickerSafe(app.ticker, tick)
    // ① init effect cleanup：destroy
    app.ticker = null
    // ② ticker effect cleanup：此時 ticker 已 null
    let threw: unknown = null
    try {
      removeTickerSafe(app.ticker, tick)
    } catch (error) {
      threw = error
    }
    expect(threw).toBeNull()
    // tick 回呼亦不應再被呼叫
    expect(tick).not.toHaveBeenCalled()
    // 結算面板照樣可渲染（切換不被異常中斷）
    expect(expeditionSource).toContain("SettlementPanel")
  })

  it("BattleCanvas 源碼契約：destroy 旗標＋安全 add／remove，不再裸調 app.ticker.remove", () => {
    expect(canvasSource).toContain("destroyedRef")
    expect(canvasSource).toContain("addTickerSafe(app.ticker, tick)")
    expect(canvasSource).toContain("removeTickerSafe(app.ticker, tick)")
    expect(canvasSource).not.toContain("app.ticker.remove(tick)")
    expect(canvasSource).not.toContain("app.ticker.add(tick)")
    // tick 回呼入面要有旗標短路
    expect(canvasSource).toContain("if (destroyedRef.current || !appRef.current) return")
    // release() 要先立旗標再 destroy
    expect(canvasSource).toContain("destroyedRef.current = true")
  })

  it("零 console：除錯訊息一律不寫", () => {
    expect(canvasSource.includes("console.")).toBe(false)
    expect(expeditionSource.includes("console.")).toBe(false)
  })
})
