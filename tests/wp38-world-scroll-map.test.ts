/**
 * WP-38 天下大地圖「山河卷」驗收守衛測試：
 * 1. 15 座實繪據點座標落於 [4, 96] 安全區、古道圖全連通無孤島、零英文與粵語口語殘留。
 * 2. 兵力與武將守恆（出征扣除／鳴金召回全額退還／結算殘存兵＋戰損精準對齊／busyReason 擋主線與駐防）。
 * 3. 牆鐘離線結算（Date.now 快進至 arriveAt + 1000ms 自動產出戰報、釋放武將、翻旗開霧、突發軍情刷新與逾期暫停進貢 6 小時）。
 * 4. 點擊特效池上限、開關旗標 `vfxFlags.worldMapClickVfx`、`.wm-ink-ripple`／`.wm-node-burst` 樣式與元件掛點。
 * 5. `?worldMap=0` 完整回退舊版 40×40 `WorldMapPanel`。
 * 6. 新局重置清鍵（`mogong.worldMap.v1`、`mogong.worldReports.v1`）與紅線零觸碰靜態確認。
 */

import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it, beforeEach } from "vitest"
import {
  WORLD_CAPITAL_ID,
  WORLD_NODES,
  WORLD_ROAD_CURVES,
  WORLD_TROOP_ORDER,
  WORLD_UNIT_LABELS,
  buildMarchPathD,
  shortestNodePath,
  worldNodeById,
} from "../src/config/worldMapNodes.ts"
import { isWorldDevMode, isWorldScrollMapEnabled, parseWorldMapFlag } from "../src/config/worldMapFlags.ts"
import { DEFAULT_VFX_FLAGS, VFX_FLAGS, resetVfxFlagsForTest, setVfxFlag } from "../src/config/vfxFlags.ts"
import {
  EMERGENCY_DURATION_MS,
  EMERGENCY_MIN_COOLDOWN_MS,
  TRIBUTE_PAUSE_MS,
  WORLD_MAP_KEY,
  WORLD_REPORTS_KEY,
  claimAllWorldReports,
  claimWorldReport,
  clearWorldMapStorage,
  collectWorldTribute,
  countCapturedEnemyCities,
  createInitialWorldMapState,
  dispatchWorldOrder,
  inFlightTroopsTotal,
  instantCompleteWorldOrders,
  isSoleGeneralExempt,
  loadWorldMapState,
  recallWorldOrder,
  saveWorldMapState,
  settleWorldOrders,
  totalTroopsCount,
  turnOrderToReturn,
} from "../src/worldMap/engine.ts"
import {
  INK_RIPPLE_POOL_MAX,
  canPlayWorldMapVfx,
  createInkRipple,
  pushCappedPool,
} from "../src/vfx/worldMapVfx.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster } from "../src/general/engine.ts"
import { assignTroops, fillGeneral, trainStart } from "../src/general/camp.ts"
import { assignToSlot, lineupIds } from "../src/general/lineup.ts"
import { assignGarrisonGeneral } from "../src/config/northGateDefense.ts"
import { NEW_GAME_RESET_KEYS, resetNewGameProgress } from "../src/ui/city/newGameReset.ts"

class MemStorage {
  map = new Map<string, string>()
  getItem(key: string) {
    return this.map.get(key) ?? null
  }
  setItem(key: string, value: string) {
    this.map.set(key, value)
  }
  removeItem(key: string) {
    this.map.delete(key)
  }
}

function makeRosterWithGenerals() {
  const base = createRoster(GENERAL_CONFIG)
  const g1 = {
    id: "g_test_1",
    name: "墨羽",
    archetype: "general",
    level: 20,
    exp: 0,
    equip: { weapon: null, armor: null, horse: null },
    skills: [],
    recruitedAt: 1,
    tier75: "gold" as const,
    growth: 0.8,
  }
  const g2 = {
    id: "g_test_2",
    name: "秦風",
    archetype: "general",
    level: 10,
    exp: 0,
    equip: { weapon: null, armor: null, horse: null },
    skills: [],
    recruitedAt: 2,
  }
  return {
    ...base,
    generals: [g1, g2],
    activeId: g1.id,
    troops: {
      blade: 2000,
      bow: 800,
      shield: 600,
      halberd: 500,
      cavalry: 400,
      scholar: 200,
      beast: 50,
    },
  }
}

describe("WP-38A 座標表、古道連通性與語系規範", () => {
  it("恰好 15 座實繪據點，全部座標（pos／nameplatePos／flagAnchor）落於 [4, 96] 安全區", () => {
    expect(WORLD_NODES).toHaveLength(15)
    const ids = WORLD_NODES.map((n) => n.id)
    expect(new Set(ids).size).toBe(15)
    for (const node of WORLD_NODES) {
      for (const p of [node.pos, node.nameplatePos, node.flagAnchor]) {
        expect(p.x, `${node.id}.x`).toBeGreaterThanOrEqual(4)
        expect(p.x, `${node.id}.x`).toBeLessThanOrEqual(96)
        expect(p.y, `${node.id}.y`).toBeGreaterThanOrEqual(4)
        expect(p.y, `${node.id}.y`).toBeLessThanOrEqual(96)
      }
      expect(node.marchSeconds).toBeGreaterThanOrEqual(900)
      expect(node.marchSeconds).toBeLessThanOrEqual(14400)
    }
    // 中輕度離線節奏守衛：近點 15–30 分鐘、中遠點 1–4 小時
    for (const nearId of ["node_xinzheng", "node_hexi_mine", "node_daliang", "node_wancheng", "node_changping"]) {
      const sec = worldNodeById(nearId)!.marchSeconds
      expect(sec, nearId).toBeGreaterThanOrEqual(900)
      expect(sec, nearId).toBeLessThanOrEqual(1800)
    }
    for (const farId of [
      "node_aocang",
      "node_xianyang",
      "node_songcheng",
      "node_handan",
      "node_hangu",
      "node_wuguan",
      "node_jicheng",
      "node_linzi",
      "node_yingdu",
    ]) {
      const sec = worldNodeById(farId)!.marchSeconds
      expect(sec, farId).toBeGreaterThanOrEqual(3600)
      expect(sec, farId).toBeLessThanOrEqual(14400)
    }
    expect(worldNodeById(WORLD_CAPITAL_ID)?.name).toBe("墨城")
  })

  it("古道無向圖全連通無孤島，且每條邊都有對應貝茲曲線", () => {
    const visited = new Set<string>([WORLD_CAPITAL_ID])
    const queue = [WORLD_CAPITAL_ID]
    while (queue.length > 0) {
      const id = queue.shift()!
      const node = worldNodeById(id)!
      for (const neighbor of node.neighbors) {
        const nb = worldNodeById(neighbor)
        expect(nb, `missing neighbor ${neighbor} on ${id}`).not.toBeNull()
        expect(nb!.neighbors, `asymmetric edge ${id} <-> ${neighbor}`).toContain(id)
        if (!visited.has(neighbor)) {
          visited.add(neighbor)
          queue.push(neighbor)
        }
      }
    }
    expect(visited.size).toBe(WORLD_NODES.length)
    expect(WORLD_ROAD_CURVES.length).toBeGreaterThanOrEqual(20)
    expect(shortestNodePath("node_mocheng", "node_yingdu").length).toBeGreaterThanOrEqual(3)
    expect(buildMarchPathD("node_mocheng", "node_xinzheng")).toMatch(/^M .+ Q .+ .+$/)
  })

  it("兵種呈現嚴格按 刀→弓→盾→戟→騎→學→獸 且介面標籤零英文／零粵語口語殘留", () => {
    expect([...WORLD_TROOP_ORDER]).toEqual(["blade", "bow", "shield", "halberd", "cavalry", "scholar", "beast"])
    expect(WORLD_TROOP_ORDER.map((u) => WORLD_UNIT_LABELS[u])).toEqual([
      "刀兵",
      "弓兵",
      "盾兵",
      "戟兵",
      "騎兵",
      "學者",
      "神獸",
    ])
    const cantoneseTokens = ["嘅", "唔", "佢", "咗", "咁", "喺", "乜", "嘢", "嚟", "係"]
    const uiFiles = [
      "../src/worldMap/WorldScrollMap.tsx",
      "../src/worldMap/NodeOrderModal.tsx",
      "../src/worldMap/WorldReportsModal.tsx",
    ]
    for (const rel of uiFiles) {
      const text = readFileSync(new URL(rel, import.meta.url), "utf8")
      // 僅檢查 JSX 文字／字串常數內的中文字，避免註解誤報
      for (const token of cantoneseTokens) {
        const literalHits = [...text.matchAll(/["'`][^"'`\n]*["'`]|>[^<{]+</g)].filter((m) => m[0].includes(token))
        expect(literalHits, `${rel} 含口語字「${token}」`).toEqual([])
      }
    }
  })
})

describe("WP-38A/C/D 兵力武將守恆、離線結算與突發軍情", () => {
  it("出征扣兵鎖將、busyReason 擋主線與修煉、鳴金召回全額退還", () => {
    const t0 = 1_700_000_000_000
    const world = createInitialWorldMapState(t0)
    const roster = makeRosterWithGenerals()
    const totalBefore = totalTroopsCount(roster.troops)

    // 嚴格互斥：多將狀態下 g_test_1（佔用主城 4 格出征位）不可兼任山河卷遠征；獨將則豁免防鎖死。
    const blockedLineup = dispatchWorldOrder(world, roster, {
      nodeId: "node_xinzheng",
      generalId: "g_test_1",
      troops: { blade: 600, bow: 300, cavalry: 100 },
      now: t0,
      prestige: 0,
    })
    expect(blockedLineup.ok).toBe(false)
    expect(blockedLineup.reason).toBe("general-in-lineup")

    // g_test_2 未佔用主城 4 格位（prestige=0 → 上限 1 格），可合法派出
    const d = dispatchWorldOrder(world, roster, {
      nodeId: "node_xinzheng",
      generalId: "g_test_2",
      troops: { blade: 600, bow: 300, cavalry: 100 },
      now: t0,
      prestige: 0,
    })
    expect(d.ok).toBe(true)
    expect(d.order?.busyReason).toBe("world_march")
    expect(d.roster.busyReasons?.g_test_2).toBe("world_march")

    // 守恆：留城 + 在途 === 出征前總兵力
    expect(totalTroopsCount(d.roster.troops) + inFlightTroopsTotal(d.worldState)).toBe(totalBefore)

    // 不可重複派出同一武將
    const dup = dispatchWorldOrder(d.worldState, d.roster, {
      nodeId: "node_daliang",
      generalId: "g_test_2",
      troops: { blade: 100 },
      now: t0,
      prestige: 0,
    })
    expect(dup.ok).toBe(false)
    expect(dup.reason).toBe("general-busy")

    // busyReason: world_march 擋主線陣列、北門駐防、校場調兵與掛機修煉
    expect(lineupIds(d.roster, 1000)).not.toContain("g_test_2")
    expect(assignToSlot(d.roster, "g_test_2", 0, 1000).ok).toBe(false)
    expect(assignGarrisonGeneral(d.roster, "g_test_2", 0).reason).toBe("world-march")
    expect(assignTroops(d.roster, GENERAL_CONFIG, "g_test_2", "blade", 50, 0).ok).toBe(false)
    expect(fillGeneral(d.roster, "g_test_2", GENERAL_CONFIG).ok).toBe(false)
    expect(trainStart(d.roster, "g_test_2", 4, t0).ok).toBe(false)

    // 獨將防鎖死豁免：僅有 1 名武將時允許兼顧遠征（並隨時可鳴金召回）
    const soloRoster = { ...roster, generals: [roster.generals[0]!] }
    expect(isSoleGeneralExempt(soloRoster)).toBe(true)
    const soloDispatch = dispatchWorldOrder(world, soloRoster, {
      nodeId: "node_xinzheng",
      generalId: "g_test_1",
      troops: { blade: 200 },
      now: t0,
      prestige: 0,
    })
    expect(soloDispatch.ok).toBe(true)

    // 返程狀態支援切換並保留兵力
    const ret = turnOrderToReturn(d.worldState, d.order!.id, t0 + 10_000)
    expect(ret.ok).toBe(true)
    expect(ret.worldState.orders[0]?.status).toBe("returning")
    expect(inFlightTroopsTotal(ret.worldState)).toBe(1000)

    // 鳴金召回：全額退兵退將
    const recalled = recallWorldOrder(ret.worldState, d.roster, d.order!.id)
    expect(recalled.ok).toBe(true)
    expect(recalled.refunded).toBe(1000)
    expect(totalTroopsCount(recalled.roster.troops)).toBe(totalBefore)
    expect(inFlightTroopsTotal(recalled.worldState)).toBe(0)
    expect(recalled.roster.busyReasons?.g_test_2).toBeUndefined()
  })

  it("牆鐘快進至 arriveAt + 1000ms 自動離線結算：戰報、釋放武將、翻旗開霧與領獎冪等", () => {
    const t0 = 1_700_000_000_000
    const world = createInitialWorldMapState(t0)
    const roster = makeRosterWithGenerals()
    const totalBefore = totalTroopsCount(roster.troops)

    const d = dispatchWorldOrder(world, roster, {
      nodeId: "node_xinzheng",
      generalId: "g_test_2",
      troops: { blade: 1200, bow: 500, shield: 400, cavalry: 300, scholar: 100 },
      now: t0,
    })
    expect(d.ok).toBe(true)
    const arriveAt = d.order!.arriveAt

    // 未到時間不可結算
    const early = settleWorldOrders(d.worldState, [], d.roster, GENERAL_CONFIG, arriveAt - 500, 5)
    expect(early.settledCount).toBe(0)
    expect(early.reports).toHaveLength(0)

    // 快進至 arriveAt + 1000ms
    const settled = settleWorldOrders(d.worldState, [], d.roster, GENERAL_CONFIG, arriveAt + 1000, 5)
    expect(settled.settledCount).toBe(1)
    expect(settled.reports).toHaveLength(1)
    const report = settled.reports[0]!
    expect(report.category).toBe("victory")
    expect(report.captured).toBe(true)
    expect(settled.worldState.factions.node_xinzheng).toBe("ally")
    expect(settled.worldState.fog.node_xinzheng).toBe(false)
    expect(settled.roster.busyReasons?.g_test_2).toBeUndefined()

    // ?dev=1 一鍵立即結算
    expect(isWorldDevMode("?dev=1")).toBe(true)
    expect(isWorldDevMode("")).toBe(false)
    const d2 = dispatchWorldOrder(settled.worldState, settled.roster, {
      nodeId: "node_daliang",
      generalId: "g_test_2",
      troops: { blade: 400 },
      now: arriveAt + 2000,
    })
    expect(d2.ok).toBe(true)
    const instant = instantCompleteWorldOrders(d2.worldState, settled.reports, d2.roster, GENERAL_CONFIG, arriveAt + 3000, 5)
    expect(instant.settledCount).toBe(1)
    expect(instant.roster.busyReasons?.g_test_2).toBeUndefined()

    // 兵力守恆：出征前 === 結算後留城 + 戰損
    const totalLost = report.troopRows.reduce((s, r) => s + r.lost, 0)
    expect(totalTroopsCount(settled.roster.troops) + totalLost).toBe(totalBefore)

    // 領獎冪等
    const c1 = claimWorldReport(settled.reports, report.id, arriveAt + 2000)
    expect(c1.claimed).toBe(true)
    expect((c1.granted.coins ?? 0)).toBeGreaterThan(0)
    const c2 = claimWorldReport(c1.reports, report.id, arriveAt + 3000)
    expect(c2.claimed).toBe(false)
    expect(Object.keys(c2.granted)).toHaveLength(0)

    const ca = claimAllWorldReports(settled.reports, arriveAt + 4000)
    expect(ca.claimedCount).toBe(1)
    const ca2 = claimAllWorldReports(ca.reports, arriveAt + 5000)
    expect(ca2.claimedCount).toBe(0)
  })

  it("突發軍情：攻佔 ≥3 座敵城且官府 ≥ Lv.5 後刷出；逾期暫停該據點進貢 6 小時", () => {
    const t0 = 1_700_000_000_000
    const world = createInitialWorldMapState(t0)
    world.factions.node_xinzheng = "ally"
    world.factions.node_daliang = "ally"
    world.factions.node_wancheng = "ally"
    world.tributeLastAt.node_xinzheng = t0
    world.nextEmergencyAt = t0 - 1
    expect(countCapturedEnemyCities(world)).toBe(3)

    // 官府 < Lv.5 不刷
    const lowGov = settleWorldOrders(world, [], makeRosterWithGenerals(), GENERAL_CONFIG, t0, 4)
    expect(lowGov.worldState.emergency).toBeNull()

    // 官府 >= Lv.5 刷出突發軍情
    const spawned = settleWorldOrders(world, [], makeRosterWithGenerals(), GENERAL_CONFIG, t0 + 1000, 5)
    expect(spawned.worldState.emergency).not.toBeNull()
    const em = spawned.worldState.emergency!
    expect(em.expiresAt - em.createdAt).toBe(EMERGENCY_DURATION_MS)

    // 逾期未理：進貢暫停 6 小時（不刪城）
    const expired = settleWorldOrders(
      spawned.worldState,
      [],
      makeRosterWithGenerals(),
      GENERAL_CONFIG,
      em.expiresAt + 1000,
      5,
    )
    expect(expired.worldState.emergency).toBeNull()
    expect(expired.worldState.factions[em.nodeId]).toBe("ally")
    expect(expired.worldState.tributePausedUntil[em.nodeId]).toBe(em.expiresAt + 1000 + TRIBUTE_PAUSE_MS)
    expect(expired.worldState.nextEmergencyAt).toBeGreaterThanOrEqual(em.expiresAt + 1000 + EMERGENCY_MIN_COOLDOWN_MS)

    // 暫停期間不計該據點進貢
    const pausedWorld = { ...expired.worldState, tributeLastAt: { [em.nodeId]: em.expiresAt - 3_600_000 } }
    const tribute = collectWorldTribute(pausedWorld, em.expiresAt + 3_600_000)
    expect(Object.keys(tribute.granted)).toHaveLength(0)
  })
})

describe("WP-38B 點擊特效、旗標回退與新局清鍵守衛", () => {
  beforeEach(() => resetVfxFlagsForTest())

  it("worldMapClickVfx 納入 VFX_FLAGS 且預設開啟；墨紋波紋池上限為 6", () => {
    expect(VFX_FLAGS).toContain("worldMapClickVfx")
    expect(DEFAULT_VFX_FLAGS.worldMapClickVfx).toBe(true)
    expect(canPlayWorldMapVfx()).toBe(true)
    setVfxFlag("worldMapClickVfx", false)
    expect(canPlayWorldMapVfx()).toBe(false)

    let pool: ReturnType<typeof createInkRipple>[] = []
    for (let i = 1; i <= 10; i += 1) {
      pool = pushCappedPool(pool, createInkRipple(50, 50, i, 1000 + i), INK_RIPPLE_POOL_MAX)
    }
    expect(pool).toHaveLength(6)
    expect(pool[0]?.id).toBe(5)
    expect(pool[5]?.id).toBe(10)

    const mapSrc = readFileSync(new URL("../src/worldMap/WorldScrollMap.tsx", import.meta.url), "utf8")
    expect(mapSrc).toContain("wm-ink-ripple")
    expect(mapSrc).toContain("wm-node-burst")
    expect(mapSrc).toContain("getPointAtLength")
    expect(mapSrc).toContain("world_scroll_base_2k.jpg")
  })

  it("?worldMap=0 正確回退舊版 40×40 網格；預設與 ?worldMap=1 開啟山河卷", () => {
    expect(parseWorldMapFlag("")).toBe(true)
    expect(parseWorldMapFlag("?worldMap=1")).toBe(true)
    expect(parseWorldMapFlag("?worldMap=0")).toBe(false)
    expect(parseWorldMapFlag("?worldMap=false")).toBe(false)
    expect(isWorldScrollMapEnabled("?worldMap=0")).toBe(false)
    expect(isWorldScrollMapEnabled("?worldMap=1")).toBe(true)
  })

  it("localStorage 持久化與 newGameReset 清鍵覆蓋；底圖置於 src/worldMap/assets 不觸碰紅線目錄", () => {
    expect(NEW_GAME_RESET_KEYS).toContain(WORLD_MAP_KEY)
    expect(NEW_GAME_RESET_KEYS).toContain(WORLD_REPORTS_KEY)

    const store = new MemStorage()
    const w = createInitialWorldMapState(100)
    saveWorldMapState(w, store)
    store.setItem(WORLD_REPORTS_KEY, "[]")
    expect(loadWorldMapState(store, 200).version).toBe(1)

    resetNewGameProgress(store)
    expect(store.getItem(WORLD_MAP_KEY)).toBeNull()
    expect(store.getItem(WORLD_REPORTS_KEY)).toBeNull()

    clearWorldMapStorage(store)
    const assetPath = resolve(process.cwd(), "src/worldMap/assets/world_scroll_base_2k.jpg")
    expect(existsSync(assetPath)).toBe(true)
  })
})
