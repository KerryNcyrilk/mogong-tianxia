/**
 * WP-62B：入戰精靈按需載入。
 *
 * 只載場上真正出場的兵種：我方每種 2 張（待機＋攻擊）、敵方每種 1 張，另加當前地貌 1 張。
 * 未傳出場兵種（舊呼叫／測試）維持七兵種全量，避免任何缺圖路徑。
 */
import { describe, expect, it } from "vitest"
import { combatSpriteSlots } from "../src/art/manifest.ts"

const keysOf = (slots: ReturnType<typeof combatSpriteSlots>) => slots.map((slot) => slot.key)

describe("WP-62B 入戰精靈按需載入", () => {
  it("未傳出場兵種時維持全量：我方 7×2、敵方 7、地貌 1，共 22 張", () => {
    const slots = combatSpriteSlots("yecun")
    expect(slots).toHaveLength(22)
    expect(keysOf(slots)).toContain("sprite.ally.blade.idle")
    expect(keysOf(slots)).toContain("sprite.foe.scholar")
    expect(slots.at(-1)?.key).toBe("field.yecun")
  })

  it("只載出場兵種：我方刀兵＋弓兵、敵方弓兵 → 2×2＋1＋地貌 = 6 張", () => {
    const slots = combatSpriteSlots("yecun", { ally: ["blade", "bow"], foe: ["bow"] })
    expect(slots).toHaveLength(6)
    expect(keysOf(slots)).toEqual([
      "sprite.ally.blade.idle",
      "sprite.ally.blade.attack",
      "sprite.ally.bow.idle",
      "sprite.ally.bow.attack",
      "sprite.foe.bow",
      "field.yecun",
    ])
  })

  it("重複兵種只算一次；不同關卡仍只載該張地貌", () => {
    const slots = combatSpriteSlots("hangu", { ally: ["blade", "blade", "blade"], foe: ["shield", "shield"] })
    expect(slots).toHaveLength(2 + 1 + 1)
    expect(slots.at(-1)?.key).toBe("field.hangu")
  })

  it("未知兵種或空陣列退回全量，避免缺圖", () => {
    expect(combatSpriteSlots("yecun", { ally: ["dragon"], foe: [] })).toHaveLength(22)
    expect(combatSpriteSlots("yecun", {})).toHaveLength(22)
  })

  it("單邊兵種亦可載入（我方騎兵對敵方刀兵）", () => {
    const slots = combatSpriteSlots("julu", { ally: ["cavalry"], foe: ["blade"] })
    expect(slots).toHaveLength(4)
    expect(keysOf(slots)).toContain("sprite.ally.cavalry.attack")
    expect(slots.at(-1)?.key).toBe("field.julu")
  })
})
