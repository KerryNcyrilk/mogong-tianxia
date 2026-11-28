import { describe, expect, it } from "vitest"
import { storageHealthy } from "../src/dev/v2b/layoutCalibrator.ts"

/** WP-11：寫入之後要知 localStorage 真係存得入，唔可以靜靜失敗。 */
describe("WP-11 storageHealthy", () => {
  it("正常 localStorage 回 true", () => {
    const data = new Map<string, string>()
    ;(globalThis as unknown as { window: { localStorage: unknown } }).window = {
      localStorage: {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => void data.set(key, value),
        removeItem: (key: string) => void data.delete(key),
      },
    }
    expect(storageHealthy()).toBe(true)
  })

  it("配額滿／私隱模式（setItem 拋錯）回 false，唔會炸", () => {
    ;(globalThis as unknown as { window: { localStorage: unknown } }).window = {
      localStorage: {
        getItem: () => null,
        setItem: () => {
          throw new Error("QuotaExceededError")
        },
        removeItem: () => undefined,
      },
    }
    expect(storageHealthy()).toBe(false)
  })
})
