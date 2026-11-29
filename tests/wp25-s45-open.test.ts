import { existsSync, readFileSync, statSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "vitest"
import { allSpriteSlots, bossSprites, combatSpriteSlots, fieldSprites } from "../src/art/manifest.ts"
import { STAGE_FILE, stageById } from "../src/demo/stages.ts"
import { WIN_EXP_PER_ENEMY_BY_STAGE } from "../src/balance/wp13.ts"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")
const VIEW = readFileSync(join(ROOT, "src/ui/expedition/ExpeditionView.tsx"), "utf8")
const MAP = readFileSync(join(ROOT, "src/ui/expedition/StageMap.tsx"), "utf8")

function assetPath(src: string): string {
  return join(ROOT, "public", src.replace(/^.*\/art\//, "art/").replace(/\?.*$/, ""))
}

describe("WP-25 開 S4／S5（函谷關・咸陽宮）", () => {
  test("關卡合併成 10 關（WP-27A 續開 S6–S10），S4／S5 名實相符、難度遞增", () => {
    expect(STAGE_FILE.stages.map((stage) => stage.id)).toEqual([
      "s_yecun",
      "s_shankou",
      "s_qinying",
      "s_hangu",
      "s_xianyang",
      "s_linzi",
      "s_chuishui",
      "s_queu",
      "s_julu",
      "s_moshou",
    ])
    expect(stageById("s_hangu")?.name).toBe("函谷關")
    expect(stageById("s_xianyang")?.name).toBe("咸陽宮")
    const total = (id: string) => stageById(id)!.enemy.reduce((sum, draft) => sum + draft.count, 0)
    expect(total("s_hangu")).toBeGreaterThan(total("s_qinying"))
    expect(total("s_xianyang")).toBeGreaterThan(total("s_hangu"))
    // WP-27A：S6–S10 兵力嚴格遞增（190／245／250／320／440）
    for (const [previous, next] of [
      ["s_xianyang", "s_linzi"],
      ["s_linzi", "s_chuishui"],
      ["s_chuishui", "s_queu"],
      ["s_queu", "s_julu"],
      ["s_julu", "s_moshou"],
    ] as const) {
      expect(total(next)).toBeGreaterThan(total(previous))
    }
    expect(stageById("s_hangu")?.level).toBe(4)
    expect(stageById("s_xianyang")?.level).toBe(5)
  })

  test("S4／S5 敵格全在盤內、互不重疊、不佔出陣位", () => {
    for (const id of ["s_hangu", "s_xianyang"]) {
      const stage = stageById(id)!
      const occupied = new Set(STAGE_FILE.attacker.positions.map((p) => `${p.x},${p.y}`))
      for (const draft of stage.enemy) {
        expect(draft.x).toBeGreaterThanOrEqual(0)
        expect(draft.x).toBeLessThan(12)
        expect(draft.y).toBeGreaterThanOrEqual(0)
        expect(draft.y).toBeLessThan(8)
        const key = `${draft.x},${draft.y}`
        expect(occupied.has(key), `${id} ${key}`).toBe(false)
        occupied.add(key)
      }
    }
  })

  test("地貌與 Boss 已併入 FieldId（不再係預留），按關卡載入正確地貌", () => {
    for (const [id, label] of [
      ["hangu", "函谷關隘"],
      ["xianyang", "咸陽宮庭"],
    ] as const) {
      const field = fieldSprites[id]
      expect(field.label).toBe(label)
      expect(`${field.width}x${field.height}`).toBe("1536x1024")
      const path = assetPath(field.src)
      expect(existsSync(path)).toBe(true)
      expect(statSync(path).size).toBeGreaterThan(80_000)
      // 進該關戰場時，最後一個載入項就係該張地貌
      expect(combatSpriteSlots(id).at(-1)?.key).toBe(field.key)
    }
    for (const id of ["hangu", "xianyang"] as const) {
      const boss = bossSprites[id]
      expect(`${boss.width}x${boss.height}`).toBe("768x1024")
      expect(boss.format).toBe("webp")
      const path = assetPath(boss.src)
      expect(existsSync(path)).toBe(true)
      expect(statSync(path).size).toBeGreaterThan(20_000)
    }
  })

  test("全量精靈清單 41 檔（地貌 9＋Boss 10）", () => {
    expect(allSpriteSlots()).toHaveLength(41)
  })

  test("獎勵倍率：S4 5／S5 6（比 S1–S3 的 4 高）", () => {
    expect(WIN_EXP_PER_ENEMY_BY_STAGE.s_hangu).toBe(5)
    expect(WIN_EXP_PER_ENEMY_BY_STAGE.s_xianyang).toBe(6)
  })

  test("出征頁對映五關、選關列出全部關卡（不再 slice 3）", () => {
    expect(VIEW).toContain('s_hangu: "hangu"')
    expect(VIEW).toContain('s_xianyang: "xianyang"')
    expect(MAP).toContain("file.stages.map((stage)")
    expect(MAP).not.toContain("slice(0, 3)")
    expect(MAP).not.toContain("三關「立即出戰」")
  })

  test("關卡卡已接 Boss 立繪（stage_boss_<id>，五關全覆蓋）", () => {
    expect(MAP).toContain("bossSprites")
    expect(MAP).toContain("stage_boss_${stage.id}")
    expect(MAP).toContain('alignSelf: "flex-start"')
    for (const id of ["s_yecun", "s_shankou", "s_qinying", "s_hangu", "s_xianyang"]) {
      expect(MAP).toContain(`${id}:`)
    }
  })
})
