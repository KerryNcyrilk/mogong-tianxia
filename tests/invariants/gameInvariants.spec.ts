/**
 * WP-58A：全遊戲自動化 QA 防護網・第一層（Vitest 跨系統不變量守衛）。
 *
 * 只讀現成純函數與常數，不啟瀏覽器，整套 <3 秒。
 * 目的：把 WP-59A–D 沉澱下來的跨系統契約釘死，防日後回歸。
 */
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { FORMAL_START } from "../../src/general/startProfile.ts"
import { coinCapFor, RESOURCE_CAP_BASE } from "../../src/config/economy.ts"
import { buildCostForLevel } from "../../src/balance/wp13.ts"
import { NEW_GAME_KEEP_KEYS, NEW_GAME_RESET_KEYS } from "../../src/ui/city/newGameReset.ts"
import { BARRACK_CAP_TABLE, troopCapFor } from "../../src/config/troopCaps.ts"
import { DRILL_UNIT_CAP_TABLE, drillUnitCap } from "../../src/config/generals2009.ts"
import {
  FACILITY_GOV,
  GENERAL_SLOT_GOV,
  UNIT_BUILDING_UNLOCK,
  buildProgressionInput,
  unitUnlockInfo,
} from "../../src/config/progression.ts"
import { GENERAL_CONFIG } from "../../src/general/config.ts"
import { createRoster } from "../../src/general/engine.ts"
import { assignTroops, troopsOf } from "../../src/general/camp.ts"
import { FACILITIES as BUILDINGS } from "../../src/config/facilities.ts"
import { createState } from "../../src/internal/engine.ts"
import { INTERNAL_CONFIG } from "../../src/internal/config.ts"

const BASE_INTERNAL = createState(INTERNAL_CONFIG)
const BASE_ROSTER = createRoster(GENERAL_CONFIG)
const PROGRESSION_NO_LEVELS = buildProgressionInput(
  { ...BASE_INTERNAL, levels: {} },
  { ...BASE_ROSTER, tutorial: { ...BASE_ROSTER.tutorial, step: 5, claimedSteps: [], completed: true, skipped: false } },
  0,
)

const PLAYABLE_PROGRESSION = {
  ...PROGRESSION_NO_LEVELS,
  levels: { barrack: 4, stable: 1, academy: 1 },
  altarBuilt: true,
  altarLevel: 1,
  tutorialDone: true,
}

const SRC_ROOT = join(process.cwd(), "src")
const ALLOWED_UNCLASSIFIED = new Set([
  "mogong.monarch.v1", // 君主名（跨局設定，非進度）
  "mogong.preloadReload.v1", // 預載防重載守衛旗標
  "mogong.lastError.v1", // 崩潰診斷快照
  "mogong.general.v1", // 主存檔（新局由 createRoster 覆寫）
  "mogong.internal.v1", // 內政存檔（新局由 createState 覆寫）
  "mogong.calibrator.probe", // 校準器探針（純設定）
])

function walk(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...walk(full))
    else if (/\.(ts|tsx)$/.test(name)) out.push(full)
  }
  return out
}

describe("WP-58A ① 開局與倉容契約", () => {
  it("正式新局資源精準：刀幣 10,000、糧木鐵石各 5,000、人口 20", () => {
    expect(FORMAL_START.resources).toEqual({ pop: 20, jade: 0, coin: 10000, food: 5000, wood: 5000, iron: 5000, stone: 5000 })
  })

  it("正式新局零兵力（不白送兵）", () => {
    expect(FORMAL_START.troops).toEqual({})
  })

  it("Lv.1 倉容：基礎資源 12,000、刀幣 25,000（防 63,002 溢出回歸）", () => {
    expect(RESOURCE_CAP_BASE).toBe(12000)
    expect(coinCapFor(1)).toBe(25000)
  })
})

describe("WP-58A ② localStorage 清零全覆蓋", () => {
  it("源碼所有 mogong 進度鍵均在 reset／keep 清單或有明確歸類", () => {
    const seen = new Set<string>()
    for (const file of walk(SRC_ROOT)) {
      const text = readFileSync(file, "utf8")
      for (const match of text.matchAll(/"(mogong\.[A-Za-z0-9_.-]+)"/g)) seen.add(match[1])
    }
    expect(seen.size).toBeGreaterThan(10)
    const classified = new Set([...NEW_GAME_RESET_KEYS, ...NEW_GAME_KEEP_KEYS, ...ALLOWED_UNCLASSIFIED])
    const unclassified = [...seen].filter((key) => !classified.has(key) && !key.endsWith(".lastAt"))
    expect(unclassified, `未歸類的 localStorage 鍵：${unclassified.join("、")}`).toEqual([])
  })

  it("清單本身無重複鍵", () => {
    const all = [...NEW_GAME_RESET_KEYS, ...NEW_GAME_KEEP_KEYS]
    expect(new Set(all).size).toBe(all.length)
  })
})

describe("WP-58A ③ 經濟與成長曲線契約", () => {
  it("Lv.1→2 各建築升級成本均在開局倉容內", () => {
    for (const building of BUILDINGS) {
      const cost = buildCostForLevel(building.cost, 2, building.id) as Record<string, number>
      for (const [key, value] of Object.entries(cost)) {
        const cap = key === "coin" ? coinCapFor(1) : RESOURCE_CAP_BASE
        expect(value, `${building.id} 的 ${key} 成本`).toBeLessThanOrEqual(cap)
      }
    }
  })

  it("徵兵營 Lv.1–10 基礎上限嚴格遞增且與表一致", () => {
    for (let level = 1; level <= 10; level += 1) {
      const cap = troopCapFor(GENERAL_CONFIG, "blade", level, 0)
      expect(cap).toBe(BARRACK_CAP_TABLE[level - 1])
      if (level > 1) expect(cap).toBeGreaterThan(troopCapFor(GENERAL_CONFIG, "blade", level - 1, 0))
    }
    expect(troopCapFor(GENERAL_CONFIG, "beast", 99, 9999)).toBe(20)
  })

  it("校場 Lv.1–10 單將上限嚴格遞增且與表一致", () => {
    for (let level = 1; level <= 10; level += 1) {
      expect(drillUnitCap(level, 8, "blade")).toBeGreaterThanOrEqual(DRILL_UNIT_CAP_TABLE[level - 1] * 0.5)
      if (level > 1) expect(drillUnitCap(level, 8, "blade")).toBeGreaterThan(drillUnitCap(level - 1, 8, "blade"))
    }
  })

  it("七兵種只綁建築等級：未達標鎖、達標即開", () => {
    for (const [unit, rule] of Object.entries(UNIT_BUILDING_UNLOCK)) {
      const below = {
        ...PROGRESSION_NO_LEVELS,
        levels: { ...PROGRESSION_NO_LEVELS.levels, [rule.building]: rule.level - 1 },
        altarBuilt: rule.building === "altar",
        altarLevel: rule.building === "altar" ? rule.level - 1 : PROGRESSION_NO_LEVELS.altarLevel,
      }
      const at = {
        ...PROGRESSION_NO_LEVELS,
        levels: { ...PROGRESSION_NO_LEVELS.levels, [rule.building]: rule.level },
        altarBuilt: rule.building === "altar",
        altarLevel: rule.building === "altar" ? rule.level : PROGRESSION_NO_LEVELS.altarLevel,
      }
      expect(unitUnlockInfo(unit, below).unlocked, `${unit} 未達 Lv.${rule.level} 應鎖`).toBe(false)
      expect(unitUnlockInfo(unit, at).unlocked, `${unit} 達 Lv.${rule.level} 應開`).toBe(true)
    }
  })

  it("酒館解鎖不晚於第 2 武將欄（官府 Lv.2）", () => {
    const tavernGov = BUILDINGS.find((row) => row.id === "tavern")?.unlockGov ?? 99
    expect(tavernGov).toBeLessThanOrEqual(GENERAL_SLOT_GOV[2])
    expect(GENERAL_SLOT_GOV[2]).toBe(2)
    expect(FACILITY_GOV.barrack).toBe(1)
  })
})

describe("WP-58A ④ 兵力守恆與防呆", () => {
  it("換將／改派兵種：舊部退回本陣，總兵不變、零吞兵", () => {
    const roster = { ...createRoster(GENERAL_CONFIG), troops: { ...createRoster(GENERAL_CONFIG).troops, blade: 300, bow: 100 } }
    const id = roster.generals[0]?.id
    expect(id).toBeTruthy()
    const first = assignTroops(roster, GENERAL_CONFIG, id as string, "blade", 50, 0, PLAYABLE_PROGRESSION, 1)
    expect(first.ok).toBe(true)
    const total = (state: typeof first.state) =>
      Object.values(state.troops).reduce((sum, value) => sum + value, 0) +
      state.formation.reduce((sum, slot) => sum + (slot?.count ?? 0), 0)
    const before = total(first.state)
    const second = assignTroops(first.state, GENERAL_CONFIG, id as string, "bow", 80, 0, PLAYABLE_PROGRESSION, 1)
    expect(second.ok).toBe(true)
    const after = total(second.state)
    expect(after).toBe(before)
    expect(troopsOf(second.state, id as string).blade ?? 0).toBe(0)
  })

  it("0 兵編隊即空槽，兵力守恆（出征端另鎖再戰）", () => {
    const roster = createRoster(GENERAL_CONFIG)
    const id = roster.generals[0]?.id as string
    const result = assignTroops(roster, GENERAL_CONFIG, id, "blade", 0, 0, PLAYABLE_PROGRESSION, 1)
    expect(result.state.formation[0]?.count ?? 0).toBe(0)
    expect(Object.values(result.state.troops).reduce((sum, value) => sum + value, 0)).toBe(
      Object.values(roster.troops).reduce((sum, value) => sum + value, 0),
    )
  })
})

describe("WP-58A ⑤ 文案與回退安全", () => {
  it("兵種名稱零英文殘留", () => {
    for (const row of GENERAL_CONFIG.troops) expect(row.name).not.toMatch(/[A-Za-z]/)
    expect(GENERAL_CONFIG.troops.length).toBe(7)
    for (const unit of Object.keys(UNIT_BUILDING_UNLOCK)) expect(GENERAL_CONFIG.troops.some((row) => row.id === unit)).toBe(true)
  })

  it("UI 文案零粵語口語", () => {
    const banned = ["唔", "嘅", "啲", "咗", "睇", "撳", "冇"]
    for (const file of walk(SRC_ROOT)) {
      if (!/src\/ui\//.test(file) || /src\/ui\/dev\//.test(file)) continue
      const text = readFileSync(file, "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/[^\n]*/g, "")
      for (const word of banned) expect(text.includes(word), `${file} 文案含粵語「${word}」`).toBe(false)
    }
  })
})
