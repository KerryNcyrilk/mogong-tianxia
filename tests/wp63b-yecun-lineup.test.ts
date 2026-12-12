// WP-63B：野村（第一關）敵方只出前期兵種，避免新手以刀盾對上 80 弓兵。
import { describe, expect, test } from "vitest"
import stagesJson from "../data/stages.json"

interface EnemyUnit {
  type: string
  count: number
}

function findStage(id: string): { id: string; enemy?: EnemyUnit[] } | null {
  const walk = (node: unknown): { id: string; enemy?: EnemyUnit[] } | null => {
    if (Array.isArray(node)) {
      for (const item of node) {
        const hit = walk(item)
        if (hit) return hit
      }
      return null
    }
    if (node && typeof node === "object") {
      const obj = node as Record<string, unknown>
      if (obj.id === id) return obj as unknown as { id: string; enemy?: EnemyUnit[] }
      for (const value of Object.values(obj)) {
        const hit = walk(value)
        if (hit) return hit
      }
    }
    return null
  }
  return walk(stagesJson)
}

describe("WP-63B 野村編成", () => {
  const stage = findStage("s_yecun")

  test("第一關存在且有敵方編成", () => {
    expect(stage).toBeTruthy()
    expect(stage?.enemy?.length).toBeGreaterThan(0)
  })

  test("只出前期兵種（刀兵、盾兵），不再有弓兵", () => {
    const types = new Set((stage?.enemy ?? []).map((unit) => unit.type))
    expect(types.has("bow")).toBe(false)
    for (const type of types) expect(["blade", "shield"]).toContain(type)
  })

  test("總兵力仍為 120，難度不因此縮水", () => {
    const total = (stage?.enemy ?? []).reduce((sum, unit) => sum + unit.count, 0)
    expect(total).toBe(120)
  })
})
