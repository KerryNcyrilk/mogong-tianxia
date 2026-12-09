import { readFileSync } from "node:fs"
import { describe, expect, it, beforeEach } from "vitest"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { claim, createState, deserialize, enqueue, serialize } from "../src/internal/engine.ts"
import {
  ALTAR,
  ALTAR_BLESSING,
  ALTAR_HOTSPOT,
  ALTAR_INCENSE,
  ALTAR_MAX_LEVEL,
  ALTAR_PRAYER,
  ALTAR_REDEEM_OPTIONS,
  ALTAR_UPGRADES,
  activateBlessing,
  altarLevelOf,
  altarSeasonAmplitude,
  altarUpgradeSpec,
  blessingOf,
  canPray,
  incenseValueOf,
  offerIncense,
  pray,
  redeemIncense,
  resetAltarSeasonCache,
  syncAltarSeasonCache,
} from "../src/config/altar.ts"
import {
  SEASON_DURATION_MS,
  getSeasonModifiers,
  seasonAmplitude,
  seasonBoostActive,
  seasonShiftCount,
  shiftSeason,
  syncSeasonShift,
} from "../src/config/seasons.ts"
import { createRoster, makeGeneral, setFormation } from "../src/general/engine.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { itemCount } from "../src/general/treasury.ts"
import { buildSquads } from "../src/demo/squads.ts"
import { STAGE_FILE, stageById } from "../src/demo/stages.ts"
import { V3_LAYOUT } from "../src/demo/cityV3.ts"
import type { ProgressionInput } from "../src/config/progression.ts"
import type { InternalState } from "../src/internal/types.ts"

const T0 = 1_800_000_000_000
const P: ProgressionInput = { tutorialCompleted: true, tutorialStep: 0, govLevel: 20, stage: 4 } as ProgressionInput

function rich(gov = 20) {
  const state = createState(INTERNAL_CONFIG, T0)
  state.levels.gov = gov
  state.resources.coin = 200000
  state.resources.food = 100000
  state.resources.wood = 100000
  state.resources.stone = 100000
  state.resources.iron = 100000
  return state
}

function builtAt(level: number): InternalState {
  return { ...rich(), altarBuilt: true, altarLevel: level }
}

/** 點是否在多邊形內（射線法）。 */
function pointInPolygon(point: [number, number], polygon: [number, number][]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i]!
    const [xj, yj] = polygon[j]!
    const intersect = yi > point[1] !== yj > point[1] && point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi
    if (intersect) inside = !inside
  }
  return inside
}

beforeEach(() => {
  resetAltarSeasonCache()
})

describe("WP-57B ① 熱區對位「石階青銅鼎紅瓦祭殿庭院」", () => {
  it("熱區框落在核心底圖 2496×1440 內", () => {
    expect(ALTAR_HOTSPOT.x).toBeGreaterThanOrEqual(0)
    expect(ALTAR_HOTSPOT.y).toBeGreaterThanOrEqual(0)
    expect(ALTAR_HOTSPOT.x + ALTAR_HOTSPOT.w).toBeLessThanOrEqual(2496)
    expect(ALTAR_HOTSPOT.y + ALTAR_HOTSPOT.h).toBeLessThanOrEqual(1440)
  })

  it("與 17 個紅線熱區零重疊（四角＋中心皆不入任何 polygon）", () => {
    const { x, y, w, h } = ALTAR_HOTSPOT
    const probes: [number, number][] = [
      [x, y],
      [x + w, y],
      [x, y + h],
      [x + w, y + h],
      [x + w / 2, y + h / 2],
      [x + w / 2, y],
      [x + w / 2, y + h],
    ]
    for (const zone of V3_LAYOUT.zones) {
      for (const probe of probes) {
        expect(pointInPolygon(probe, zone.polygon), `${zone.id} @ ${probe.join(",")}`).toBe(false)
      }
    }
  })

  it("17 區紅線座標零改動（神壇不入登記表）", () => {
    expect(V3_LAYOUT.zones).toHaveLength(17)
    expect(V3_LAYOUT.zones.some((zone) => zone.id === "altar")).toBe(false)
  })

  it("疊層熱區改用 ALTAR_HOTSPOT 並顯示等級", () => {
    const src = readFileSync(new URL("../src/ui/city/V3WorldLayer.tsx", import.meta.url), "utf8")
    expect(src).toContain("ALTAR_HOTSPOT")
    expect(src).toContain("起神壇（可興建）")
    expect(src).toContain("起神壇 Lv.${Math.max(1, altar.level ?? 1)}")
    expect(src).not.toContain("pctL(870)")
  })
})

describe("WP-57B ② 四季天時：Lv.1 開啟＋升級倍率", () => {
  it("未建神壇：季節加成一律中性", () => {
    syncAltarSeasonCache({ altarBuilt: false, altarLevel: 0 })
    expect(seasonBoostActive()).toBe(false)
    expect(getSeasonModifiers("spring").foodProdMult).toBe(1)
  })

  it("建成 Lv.1 即開啟四季天時（幅度 1.0×）", () => {
    syncAltarSeasonCache({ altarBuilt: true, altarLevel: 1 })
    expect(seasonBoostActive()).toBe(true)
    expect(seasonAmplitude()).toBe(1)
    expect(getSeasonModifiers("spring").foodProdMult).toBe(1.3)
  })

  it("Lv.1→Lv.5 幅度線性 1.0／1.15／1.3／1.45／1.6", () => {
    expect([1, 2, 3, 4, 5].map((level) => altarSeasonAmplitude(level))).toEqual([1, 1.15, 1.3, 1.45, 1.6])
    expect(altarSeasonAmplitude(0)).toBe(1)
    expect(altarSeasonAmplitude(99)).toBe(1.6)
  })

  it("倍率只放大偏離 1 的部分：春糧產 Lv.5 = 1 + 0.3 × 1.6", () => {
    syncAltarSeasonCache({ altarBuilt: true, altarLevel: 5 })
    const mods = getSeasonModifiers("spring")
    expect(mods.foodProdMult).toBeCloseTo(1.48, 5)
    expect(mods.popGrowthMult).toBeCloseTo(1.32, 5)
    // 中性項永遠維持 1。
    expect(mods.marketRateMult).toBe(1)
    // 冬：城防加成同樣放大。
    expect(getSeasonModifiers("winter").siegeDefenseBonus).toBeCloseTo(0.32, 5)
  })

  it("舊存檔只有 altarBuilt 者視為 Lv.1", () => {
    expect(altarLevelOf({ altarBuilt: true })).toBe(1)
    expect(altarLevelOf({ altarBuilt: false })).toBe(0)
    expect(altarLevelOf({ altarBuilt: true, altarLevel: 4 })).toBe(4)
  })

  it("可由 Lv.1 逐級升至 Lv.5，造價按等級查表", () => {
    let state = rich()
    for (let level = 1; level <= ALTAR_MAX_LEVEL; level += 1) {
      const spec = altarUpgradeSpec(level)
      expect(spec.seconds).toBeGreaterThan(0)
      const queued = enqueue(state, INTERNAL_CONFIG, "altar", P)
      expect(queued.ok, `Lv.${level} 入隊`).toBe(true)
      state = queued.state
      const slot = state.slots.find((item) => item.kind === "altar")!
      const done = {
        ...state,
        slots: state.slots.map((item) => (item.id === slot.id ? { ...item, status: "done" as const, remaining: 0 } : item)),
      }
      const claimed = claim(done, slot.id)
      expect(claimed.ok).toBe(true)
      state = claimed.state
      expect(altarLevelOf(state)).toBe(level)
    }
    expect(enqueue(state, INTERNAL_CONFIG, "altar", P).reason).toBe("max-level")
    expect(ALTAR_UPGRADES[2]!.cost.coin).toBe(9000)
    expect(altarUpgradeSpec(1).cost.coin).toBe(ALTAR.cost.coin)
  })
})

describe("WP-57B ③ 祈天轉季（Lv.3）", () => {
  it("Lv.2 未解鎖、Lv.3 解鎖", () => {
    expect(canPray(builtAt(2), T0).reason).toBe("locked")
    expect(canPray(builtAt(3), T0).ok).toBe(true)
  })

  it("祈一次：扣祭品、轉季 +1、寫入牆鐘冷卻", () => {
    const base = builtAt(3)
    const out = pray(base, T0)
    expect(out.ok).toBe(true)
    expect(out.state.resources.food).toBe(base.resources.food - ALTAR_PRAYER.cost.food!)
    expect(out.state.altarSeasonShift).toBe(1)
    expect(out.state.altarPrayerAt).toBe(T0)
    syncAltarSeasonCache(out.state)
    expect(seasonShiftCount()).toBe(1)
    expect(shiftSeason("spring")).toBe("summer")
  })

  it("冷卻 4 小時：未滿冷卻拒絕，滿冷卻可再祈", () => {
    const first = pray(builtAt(3), T0).state
    expect(canPray(first, T0 + 60_000).reason).toBe("cooldown")
    expect(canPray(first, T0 + ALTAR_PRAYER.cooldownMs - 1).reason).toBe("cooldown")
    const second = pray(first, T0 + ALTAR_PRAYER.cooldownMs)
    expect(second.ok).toBe(true)
    expect(second.state.altarSeasonShift).toBe(2)
  })

  it("祭品不足時拒絕且零扣資源", () => {
    const poor = { ...builtAt(3), resources: { ...rich().resources, food: 10 } }
    const out = pray(poor, T0)
    expect(out.ok).toBe(false)
    expect(out.reason).toBe("not-enough-resource")
    expect(out.state.resources.food).toBe(10)
  })

  it("轉季偏移持久化於存檔（serialize／deserialize 原樣保留）", () => {
    const prayed = pray(builtAt(3), T0).state
    const back = deserialize(serialize(prayed), INTERNAL_CONFIG)!
    expect(back.altarSeasonShift).toBe(1)
    expect(back.altarPrayerAt).toBe(T0)
    expect(back.altarLevel).toBe(3)
  })

  it("偏移以四季循環（轉 4 季回到原季）", () => {
    syncSeasonShift(4)
    expect(shiftSeason("spring")).toBe("spring")
    syncSeasonShift(5)
    expect(shiftSeason("winter")).toBe("spring")
    expect(SEASON_DURATION_MS).toBe(6 * 3600 * 1000)
  })
})

describe("WP-57B ④ 香火獻祭（Lv.4–5）", () => {
  it("Lv.3 未解鎖奉獻，Lv.4 解鎖", () => {
    expect(offerIncense(builtAt(3), "food").reason).toBe("locked")
    const out = offerIncense(builtAt(4), "food")
    expect(out.ok).toBe(true)
    expect(out.state.resources.food).toBe(builtAt(4).resources.food - 1000)
    expect(incenseValueOf(out.state)).toBe(ALTAR_INCENSE.gain)
  })

  it("奉獻糧／木／石皆可累積，未滿格不可兌換", () => {
    let state = builtAt(4)
    for (const key of ["food", "wood", "stone"] as const) {
      state = offerIncense(state, key).state
    }
    expect(incenseValueOf(state)).toBe(300)
    expect(redeemIncense(state, createRoster(GENERAL_CONFIG, T0), "rush").reason).toBe("incense-not-full")
  })

  it("香火滿格兌換急築令：道具入寶庫、香火歸零", () => {
    const roster = createRoster(GENERAL_CONFIG, T0)
    const full = { ...builtAt(4), altarIncense: ALTAR_INCENSE.full }
    const out = redeemIncense(full, roster, "rush")
    expect(out.ok).toBe(true)
    expect(itemCount(out.roster, "item_rush_order")).toBe(2)
    expect(incenseValueOf(out.state)).toBe(0)
  })

  it("香火滿格兌換玉石：玉石入內政資源", () => {
    const roster = createRoster(GENERAL_CONFIG, T0)
    const full = { ...builtAt(4), altarIncense: ALTAR_INCENSE.full, resources: { ...rich().resources, jade: 0 } }
    const out = redeemIncense(full, roster, "jade")
    expect(out.ok).toBe(true)
    expect(out.state.resources.jade).toBe(300)
    expect(ALTAR_REDEEM_OPTIONS.map((option) => option.id)).toEqual(["rush", "shard", "jade"])
  })

  it("神獸祝福：Lv.5 解鎖、需滿格香火、24 小時後失效", () => {
    const roster = createRoster(GENERAL_CONFIG, T0)
    expect(activateBlessing({ ...builtAt(4), altarIncense: ALTAR_INCENSE.full }, "cavalry", T0).reason).toBe("locked")
    const out = activateBlessing({ ...builtAt(5), altarIncense: ALTAR_INCENSE.full }, "cavalry", T0)
    expect(out.ok).toBe(true)
    expect(incenseValueOf(out.state)).toBe(0)
    expect(blessingOf(out.state, T0 + 1000)?.unit).toBe("cavalry")
    expect(blessingOf(out.state, T0 + ALTAR_BLESSING.durationMs + 1)).toBeNull()
    expect(roster).toBeTruthy()
  })

  it("祝福真的進兵種加成：buildSquads 指定兵種攻防 +10%", () => {
    let roster = createRoster(GENERAL_CONFIG, T0)
    const extra = ["g_qinwuyang", "g_mengsheng"]
      .map((id) => makeGeneral(id, GENERAL_CONFIG, T0))
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
    roster = { ...roster, generals: [...roster.generals, ...extra] }
    const units: ["cavalry", "bow", "shield"] = ["cavalry", "bow", "shield"]
    roster.generals.slice(0, 3).forEach((general, index) => {
      const out = setFormation(roster, GENERAL_CONFIG, index, general.id, units[index], 100)
      if (!out.ok) throw new Error(`formation ${index}: ${out.reason}`)
      roster = out.state
    })
    const stage = stageById("s_shankou")!
    const plain = buildSquads(roster, GENERAL_CONFIG, stage, STAGE_FILE, {})
    const blessed = buildSquads(roster, GENERAL_CONFIG, stage, STAGE_FILE, {
      blessing: { unit: "cavalry", atk: ALTAR_BLESSING.atk, def: ALTAR_BLESSING.def },
    })
    expect(plain.ok && blessed.ok).toBe(true)
    const mine = (squads: typeof plain.squads) => squads.filter((squad) => squad.side === "attacker")
    const plainCav = mine(plain.squads).find((squad) => squad.type === "cavalry")!
    const blessedCav = mine(blessed.squads).find((squad) => squad.type === "cavalry")!
    expect(blessedCav.atk).toBeGreaterThan(plainCav.atk)
    expect(blessedCav.def).toBeGreaterThan(plainCav.def)
    // 非祝福兵種不受影響。
    const plainBow = mine(plain.squads).find((squad) => squad.type === "bow")!
    const blessedBow = mine(blessed.squads).find((squad) => squad.type === "bow")!
    expect(blessedBow.atk).toBe(plainBow.atk)
    expect(blessedBow.def).toBe(plainBow.def)
  })
})

describe("WP-57B ⑤ 新局重置", () => {
  it("resetAltarSeasonCache 清掉轉季偏移與加成幅度", () => {
    syncAltarSeasonCache({ altarBuilt: true, altarLevel: 5, altarSeasonShift: 3 })
    expect(seasonShiftCount()).toBe(3)
    expect(seasonAmplitude()).toBe(1.6)
    resetAltarSeasonCache()
    expect(seasonShiftCount()).toBe(0)
    expect(seasonAmplitude()).toBe(1)
    expect(seasonBoostActive()).toBe(false)
  })

  it("新局重置清單有呼叫神壇快取重置", () => {
    const src = readFileSync(new URL("../src/ui/city/newGameReset.ts", import.meta.url), "utf8")
    expect(src).toContain("resetAltarSeasonCache()")
  })
})

describe("WP-57B ⑥ 面板規範", () => {
  const panel = readFileSync(new URL("../src/ui/city/AltarPanel.tsx", import.meta.url), "utf8")

  it("羊皮紙／木框視覺，寬度上限 780px", () => {
    expect(panel).toContain("PARCHMENT")
    expect(panel).toContain("Math.round(780 * s)")
    expect(panel).toContain("const s = Math.min(scale, 1)")
  })

  it("零 rgba(／opacity、零 console.log", () => {
    expect(panel).not.toContain("rgba(")
    expect(panel).not.toContain("opacity")
    expect(panel).not.toContain("console.log")
  })

  it("三段玩法都有可驗收的 data-ui-id", () => {
    for (const id of [
      "altar_panel",
      "altar_build_confirm",
      "altar_pray_confirm",
      "altar_offer_${key}",
      "altar_redeem_${option.id}",
      "altar_bless_${unit.id}",
      "altar_incense_value",
      "altar_incense_bar",
      "altar_season_note",
    ]) {
      expect(panel).toContain(id)
    }
  })

  it("UI 文案不得出現粵語口語", () => {
    for (const word of ["唔", "嘅", "啲", "咗", "睇", "撳", "冇"]) {
      expect(panel.includes(word), word).toBe(false)
    }
  })
})
