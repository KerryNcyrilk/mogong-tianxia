import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
  COMPARE_LOSE_RATIO,
  COMPARE_WIN_RATIO,
  cellPower,
  comparePower,
  counterHint,
  enemyPower,
  mainEnemyUnit,
  ourPower,
} from "../src/config/battleCompare.ts"
import {
  TAVERN_FREE_MS,
  TAVERN_PITY,
  formatCooldown,
  freeReady,
  freeRefresh,
  freeRemainMs,
  offersHaveRedOrAbove,
  paidRefresh,
  pityRemain,
  tierOfOffer,
} from "../src/general/tavernRefresh.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster } from "../src/general/engine.ts"
import { STAGE_FILE } from "../src/demo/stages.ts"

const root = join(__dirname, "..")
const read = (p: string) => readFileSync(join(root, p), "utf8")
const stage = STAGE_FILE.stages[0]!

describe("WP-35A-A 戰前戰力對比", () => {
  it("單格戰力按兵種數值，0 兵回 0", () => {
    expect(cellPower("blade", 0)).toBe(0)
    expect(cellPower("blade", 100)).toBeGreaterThan(0)
    expect(cellPower("beast", 10)).toBeGreaterThan(cellPower("bow", 10))
    expect(cellPower("unknown", 100)).toBe(0)
  })

  it("武將加成會抬高單格戰力", () => {
    const base = cellPower("blade", 100)
    expect(cellPower("blade", 100, 30, 20)).toBeGreaterThan(base)
  })

  it("敵軍戰力＝關卡編制加總", () => {
    const manual = stage.enemy.reduce((sum, d) => sum + cellPower(d.type, d.count), 0)
    expect(enemyPower(stage)).toBe(manual)
  })

  it("判定三檔邊界：≥1.25 勝、≥0.85 勢均、其餘弱", () => {
    expect(comparePower(125, 100).tone).toBe("win")
    expect(comparePower(124, 100).tone).toBe("even")
    expect(comparePower(85, 100).tone).toBe("even")
    expect(comparePower(84, 100).tone).toBe("lose")
    expect(comparePower(125, 100).label).toBe("勝券在握")
    expect(comparePower(100, 100).label).toBe("勢均力敵")
    expect(comparePower(10, 100).label).toBe("敵強我弱")
    expect(COMPARE_WIN_RATIO).toBe(1.25)
    expect(COMPARE_LOSE_RATIO).toBe(0.85)
  })

  it("敵方為零時判勝，比例不除零", () => {
    expect(comparePower(0, 0).tone).toBe("win")
    expect(comparePower(50, 0).ratio).toBe(99)
  })

  it("克制提示：盾主力推薦弓，獸主力無克制", () => {
    const shieldStage = { ...stage, enemy: [{ type: "shield" as const, count: 500, x: 1, y: 1 }, { type: "bow" as const, count: 100, x: 2, y: 1 }] }
    const hint = counterHint(shieldStage)
    expect(mainEnemyUnit(shieldStage)).toEqual({ type: "shield", count: 500 })
    expect(hint?.main).toBe("dun")
    expect(hint?.counter).toBe("gong")
    expect(hint?.note).toContain("推薦 弓")

    const beastStage = { ...stage, enemy: [{ type: "beast" as const, count: 1, x: 1, y: 1 }] }
    const beastHint = counterHint(beastStage)
    expect(beastHint?.counter).toBeNull()
    expect(beastHint?.note).toContain("獸")
  })

  it("我方戰力只計已編隊格", () => {
    const roster = createRoster(GENERAL_CONFIG)
    const empty = ourPower(roster, GENERAL_CONFIG)
    expect(empty).toBe(0)
    const messy = {
      ...roster,
      formation: [
        { generalId: null, unit: "blade", count: 100 },
        { generalId: roster.generals[0]?.id ?? null, unit: null, count: 100 },
        { generalId: roster.generals[0]?.id ?? null, unit: "blade", count: 0 },
      ],
    }
    expect(ourPower(messy, GENERAL_CONFIG)).toBe(0)
  })

  it("StageMap 交線：對比與克制兩行都在", () => {
    const map = read("src/ui/expedition/StageMap.tsx")
    expect(map).toContain("stage_compare_${stage.id}")
    expect(map).toContain("stage_counter_${stage.id}")
    expect(map).toContain("stageCompare(")
    expect(map).toContain("尚未編隊")
  })
})

describe("WP-35A-B 酒館真倒數與保底", () => {
  it("初始可免費尋訪；用完即入 4 小時冷卻", () => {
    const roster = createRoster(GENERAL_CONFIG)
    const now = 1_800_000_000_000
    expect(freeReady(roster, now)).toBe(true)
    const after = freeRefresh(roster, GENERAL_CONFIG, now, 3)
    expect(after).not.toBeNull()
    expect(after!.tavern.nextFreeAt).toBe(now + TAVERN_FREE_MS)
    expect(freeRemainMs(after!, now + 1000)).toBe(TAVERN_FREE_MS - 1000)
    expect(freeRefresh(after!, GENERAL_CONFIG, now + 1000, 3)).toBeNull()
    // 到點再可用
    expect(freeReady(after!, now + TAVERN_FREE_MS)).toBe(true)
  })

  it("免費尋訪每次換一批（不會同日同結果）", () => {
    const roster = createRoster(GENERAL_CONFIG)
    const now = 1_800_000_000_000
    const a = freeRefresh(roster, GENERAL_CONFIG, now, 5)
    const b = freeRefresh(a!, GENERAL_CONFIG, now + TAVERN_FREE_MS, 5)
    expect(a!.tavern.offers.join()).not.toBe(b!.tavern.offers.join())
  })

  it("付費即刷累計次數與保底計數", () => {
    const roster = createRoster(GENERAL_CONFIG)
    const now = 1_800_000_000_000
    const r1 = paidRefresh(roster, GENERAL_CONFIG, now, 5)
    expect(r1.state.tavern.paid).toBe(1)
    expect(pityRemain(roster)).toBe(TAVERN_PITY)
  })

  it("已累計 9 刷未見紅時，下一刷即保底出紅並歸零", () => {
    const roster = createRoster(GENERAL_CONFIG)
    const now = 1_800_000_000_000
    const almost = { ...roster, tavern: { ...roster.tavern, paid: 9, pity: TAVERN_PITY - 1 } }
    expect(pityRemain(almost)).toBe(1)
    const res = paidRefresh(almost, GENERAL_CONFIG, now, 10)
    expect(res.pityHit).toBe(true)
    expect(tierOfOffer(res.state.tavern.offers[0]!)).not.toBeNull()
    expect(offersHaveRedOrAbove(res.state.tavern.offers)).toBe(true)
    expect(res.state.tavern.pity).toBe(0)
    expect(res.state.tavern.paid).toBe(10)
  })

  it("未有紅時保底計數逐刷遞增，出紅即歸零", () => {
    let roster = createRoster(GENERAL_CONFIG)
    const now = 1_800_000_000_000
    for (let i = 0; i < 4; i += 1) {
      roster = paidRefresh(roster, GENERAL_CONFIG, now + i * 1000, 10).state
      expect(roster.tavern.pity ?? 0).toBeLessThanOrEqual(TAVERN_PITY - 1)
    }
    expect(roster.tavern.paid).toBe(4)
    expect(pityRemain(roster)).toBe(TAVERN_PITY - (roster.tavern.pity ?? 0))
  })

  it("紅將以上判定與階級查詢", () => {
    expect(tierOfOffer("g75_01")).toBe("darkgold")
    expect(tierOfOffer("不存在")).toBeNull()
    expect(offersHaveRedOrAbove(["g75_01"])).toBe(true)
    expect(offersHaveRedOrAbove([])).toBe(false)
  })

  it("冷卻文案：H:MM:SS 與 MM:SS", () => {
    expect(formatCooldown(4 * 3600_000)).toBe("4:00:00")
    expect(formatCooldown(65_000)).toBe("01:05")
    expect(formatCooldown(-5)).toBe("00:00")
  })

  it("UI 交線：倒數鍵、付費鍵、保底行、扣幣", () => {
    const panel = read("src/ui/city/TavernPanel.tsx")
    expect(panel).toContain('data-ui-id="tavern_free"')
    expect(panel).toContain('data-ui-id="tavern_paid"')
    expect(panel).toContain('data-ui-id="tavern_pity"')
    expect(panel).toContain("formatCooldown(freeRemain)")
    const screen = read("src/ui/city/CityScreen.tsx")
    expect(screen).toContain("paidRefresh(rosterRef.current")
    expect(screen).toContain("spendForStudy({ coin: cost })")
    expect(screen).toContain("freeRefresh(rosterRef.current")
  })
})
