import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { applyCommand, createBoard } from "../src/combat/board.ts"
import { SKILLS_2009, stats2009 } from "../src/config/generals2009.ts"
import { general75Of } from "../src/config/generals75.ts"
import { getSkillUnlockLevel, isSkillUnlocked } from "../src/config/skillUnlock.ts"
import { buildSquads } from "../src/demo/squads.ts"
import { STAGE_FILE } from "../src/demo/stages.ts"
import { emptyGearRow } from "../src/engine/lootTable.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import {
  battleGeneral,
  createRoster,
  deserialize,
  refreshTavern,
  serialize,
  setFormation,
} from "../src/general/engine.ts"
import {
  STARTER_GENERAL_ID,
  STARTER_GENERAL_NOTICE,
  applyStartProfile,
  grantStarterGeneral,
  seedStartProfile,
  shouldAutoGrantStarterGeneral,
  skipTutorial,
} from "../src/general/startProfile.ts"
import { makeGeneral75, recruited75Count, tavern75Pool } from "../src/general/tavern75.ts"
import { freeRefresh, paidRefresh } from "../src/general/tavernRefresh.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createState } from "../src/internal/engine.ts"

const T0 = Date.UTC(2026, 11, 20, 12, 0, 0)
const root = join(__dirname, "..")
const read = (file: string) => readFileSync(join(root, file), "utf8")

function memStore() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
  }
}

describe("Item 39（方案 A1）：開局 0 武將與玄甲親衛長請纓入陣", () => {
  it("正式開局（FORMAL_START）為 0 武將、無 g_mozi、activeId=null、gear={}", () => {
    const { roster } = applyStartProfile(createRoster(GENERAL_CONFIG, T0), createState(INTERNAL_CONFIG, T0), "formal")
    expect(roster.generals).toEqual([])
    expect(roster.activeId).toBeNull()
    expect(roster.gear).toEqual({})
    expect(roster.generals.some((item) => item.id === "g_mozi")).toBe(false)
    expect(roster.tutorial?.step).toBe(1)
    expect(roster.tutorial?.completed).toBe(false)
  })

  it("正式開局引導第 1–9 步序列化／反序列化跨重載維持 0 武將（不倒灌 g_mozi）", () => {
    const { roster } = applyStartProfile(createRoster(GENERAL_CONFIG, T0), createState(INTERNAL_CONFIG, T0), "formal")
    for (const step of [1, 5, 9] as const) {
      const saved = serialize({
        ...roster,
        tutorial: { step, completed: false, skipped: false, claimedSteps: [] },
      })
      const restored = deserialize(saved, GENERAL_CONFIG)
      expect(restored).not.toBeNull()
      expect(restored!.generals).toEqual([])
      expect(restored!.activeId).toBeNull()
      expect(restored!.gear).toEqual({})
    }
  })

  it("存檔到達第 10 步「點兵入伍」／已完成／已跳過若為 0 武將，反序列化自動兜底補發 g75_75", () => {
    const { roster } = applyStartProfile(createRoster(GENERAL_CONFIG, T0), createState(INTERNAL_CONFIG, T0), "formal")
    const cases = [
      { step: 10 as const, completed: false, skipped: false, claimedSteps: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
      { step: 10 as const, completed: true, skipped: false, claimedSteps: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
      { step: 3 as const, completed: true, skipped: true, claimedSteps: [1, 2] },
    ]
    for (const tutorial of cases) {
      const restored = deserialize(serialize({ ...roster, tutorial }), GENERAL_CONFIG)
      expect(restored?.generals.map((g) => g.id)).toEqual([STARTER_GENERAL_ID])
      expect(restored?.activeId).toBe(STARTER_GENERAL_ID)
      expect(restored?.gear?.[STARTER_GENERAL_ID]).toEqual(emptyGearRow())
    }
  })

  it("開發高庫存開局（DEV_START / seedStartProfile('dev')）自動配發玄甲親衛長（無 g_mozi）", () => {
    const store = memStore()
    const { roster } = seedStartProfile("dev", GENERAL_CONFIG, INTERNAL_CONFIG, store)
    expect(roster.generals).toHaveLength(1)
    expect(roster.generals[0]!.id).toBe(STARTER_GENERAL_ID)
    expect(roster.generals[0]!.name).toBe("玄甲親衛長")
    expect(roster.generals[0]!.tier75).toBe("white")
    expect(roster.generals[0]!.archetype).toBe("brawler")
    expect(roster.generals[0]!.growth).toBe(0.5)
    expect(roster.activeId).toBe(STARTER_GENERAL_ID)
    expect(roster.gear?.[STARTER_GENERAL_ID]).toEqual(emptyGearRow())
    expect(roster.tutorial?.completed).toBe(true)
  })

  it("舊存檔已有武將（含舊版 g_mozi）反序列化後完整保留、不覆寫不丟失", () => {
    const legacy = createRoster(GENERAL_CONFIG, T0)
    expect(legacy.generals[0]!.id).toBe("g_mozi")
    const restored = deserialize(serialize(legacy), GENERAL_CONFIG)
    expect(restored?.generals.map((g) => g.id)).toEqual(["g_mozi"])
    expect(restored?.activeId).toBe("g_mozi")
  })

  it("grantStarterGeneral 嚴格冪等：0 武將時補入 g75_75 並清酒館同 id，再次呼叫或已有將時不重複加入", () => {
    const { roster } = applyStartProfile(createRoster(GENERAL_CONFIG, T0), createState(INTERNAL_CONFIG, T0), "formal")
    const withOffer = {
      ...roster,
      tavern: { ...roster.tavern, offers: [STARTER_GENERAL_ID, "g75_46", "g75_47"] },
    }
    const first = grantStarterGeneral(withOffer, T0)
    expect(first.granted).toBe(true)
    expect(first.roster.generals).toHaveLength(1)
    expect(first.roster.generals[0]!.id).toBe(STARTER_GENERAL_ID)
    expect(first.roster.activeId).toBe(STARTER_GENERAL_ID)
    expect(first.roster.gear?.[STARTER_GENERAL_ID]).toEqual(emptyGearRow())
    expect(first.roster.tavern.offers).not.toContain(STARTER_GENERAL_ID)

    // 冪等再呼叫
    const second = grantStarterGeneral(first.roster, T0 + 1000)
    expect(second.granted).toBe(false)
    expect(second.roster).toBe(first.roster)
    expect(second.roster.generals).toHaveLength(1)

    // 已有其他武將時亦不覆寫
    const other = makeGeneral75("g75_46", T0)!
    const hasOther = { ...roster, generals: [other], activeId: other.id }
    const third = grantStarterGeneral(hasOther, T0 + 2000)
    expect(third.granted).toBe(false)
    expect(third.roster.generals.map((g) => g.id)).toEqual(["g75_46"])
    expect(third.roster.activeId).toBe("g75_46")
  })

  it("skipTutorial 與 shouldAutoGrantStarterGeneral 覆蓋跳過引導、第 10 步、測試全開與開校場兜底", () => {
    const { roster } = applyStartProfile(createRoster(GENERAL_CONFIG, T0), createState(INTERNAL_CONFIG, T0), "formal")
    // 第 1–9 步且未開校場：不自動發放
    expect(shouldAutoGrantStarterGeneral(roster)).toBe(false)
    expect(shouldAutoGrantStarterGeneral({ ...roster, tutorial: { step: 9, completed: false, skipped: false, claimedSteps: [] } })).toBe(false)
    // 進入第 10 步「點兵入伍」：自動發放
    expect(shouldAutoGrantStarterGeneral({ ...roster, tutorial: { step: 10, completed: false, skipped: false, claimedSteps: [] } })).toBe(true)
    // 測試全開：自動發放
    expect(shouldAutoGrantStarterGeneral(roster, { testUnlockAll: true })).toBe(true)
    // 已建校場下打開校場兜底：自動發放
    expect(shouldAutoGrantStarterGeneral(roster, { openingDrill: true, drillLevel: 1 })).toBe(true)
    expect(shouldAutoGrantStarterGeneral(roster, { openingDrill: true, drillLevel: 0 })).toBe(false)

    // 跳過引導立即發放玄甲親衛長
    const skipped = skipTutorial(roster, T0)
    expect(skipped.granted).toBe(true)
    expect(skipped.roster.tutorial?.completed).toBe(true)
    expect(skipped.roster.tutorial?.skipped).toBe(true)
    expect(skipped.roster.generals.map((g) => g.id)).toEqual([STARTER_GENERAL_ID])
    expect(skipped.roster.activeId).toBe(STARTER_GENERAL_ID)
    // 已發放後再判定不重複觸發
    expect(shouldAutoGrantStarterGeneral(skipped.roster, { testUnlockAll: true, openingDrill: true, drillLevel: 1 })).toBe(false)
  })

  it("玄甲親衛長（g75_75）Lv.1 白階猛將：擁有猛將 4 招、Lv.1 解鎖『奮迅強擊』且 S1 野村可即時施放", () => {
    const entry = general75Of(STARTER_GENERAL_ID)!
    expect(entry).toMatchObject({ id: "g75_75", name: "玄甲親衛長", tier: "white", system: "brawler", growth: 0.5 })

    const { roster: bootRoster } = applyStartProfile(createRoster(GENERAL_CONFIG, T0), createState(INTERNAL_CONFIG, T0), "formal")
    const granted = grantStarterGeneral({ ...bootRoster, troops: { ...bootRoster.troops, blade: 100 } }, T0).roster
    const record = granted.generals[0]!
    expect(record.skills).toEqual(SKILLS_2009.brawler.map((s) => s.id))
    const six = stats2009(record, GENERAL_CONFIG)
    expect(six.tier.id).toBe("white")
    expect(six.system).toBe("brawler")

    // Lv.1 解鎖奮迅強擊，其餘 3 招分別於 Lv.5／10／15 解鎖
    expect(isSkillUnlocked("sk_fenxun", record.level)).toBe(true)
    expect(getSkillUnlockLevel("sk_fenxun")).toBe(1)
    expect(isSkillUnlocked("sk_tiebi", record.level)).toBe(false)
    expect(isSkillUnlocked("sk_xianzhen", record.level)).toBe(false)
    expect(isSkillUnlocked("sk_zhanhun", record.level)).toBe(false)

    // battleGeneral 與 S1 野村組隊＋施放奮迅強擊
    const bg = battleGeneral(granted, STARTER_GENERAL_ID, GENERAL_CONFIG)!
    expect(bg.name).toBe("玄甲親衛長")
    expect(bg.skills.map((s) => s.id)).toEqual(["sk_fenxun", "sk_tiebi", "sk_xianzhen", "sk_zhanhun"])
    expect(bg.skills[0]!.name).toBe("奮迅強擊")
    expect(bg.skills[0]!.unlockLevel).toBe(1)

    const formed = setFormation(granted, GENERAL_CONFIG, 0, STARTER_GENERAL_ID, "blade", 100)
    expect(formed.ok).toBe(true)
    const stage = STAGE_FILE.stages[0]!
    const built = buildSquads(formed.state, GENERAL_CONFIG, stage, STAGE_FILE)
    expect(built.ok).toBe(true)
    const attacker = built.squads.find((s) => s.side === "attacker")!
    const defender = built.squads.find((s) => s.side === "defender")!
    expect(attacker.general?.id).toBe(STARTER_GENERAL_ID)

    // 貼近敵軍 1 格測試 Lv.1 主動技「奮迅強擊」真實結算，並驗證 Lv.5「鐵壁固守」仍被鎖定
    const nearBoard = createBoard([
      { ...attacker, x: 3, y: 3 },
      { ...defender, x: 4, y: 3 },
    ])
    const lockedCast = applyCommand(nearBoard, {
      type: "skill",
      unitId: attacker.id,
      skillId: "sk_tiebi",
      targetId: attacker.id,
    })
    expect(lockedCast.ok).toBe(false)
    expect(lockedCast.reason).toBe("skill-locked")

    const cast = applyCommand(nearBoard, {
      type: "skill",
      unitId: attacker.id,
      skillId: "sk_fenxun",
      targetId: defender.id,
    })
    expect(cast.ok).toBe(true)
    const foeAfter = cast.state.units.find((u) => u.id === defender.id)!
    expect(foeAfter.hp).toBeLessThan(defender.hp)
    expect(cast.state.log.some((entry) => entry.kind === "skill" && entry.skillId === "sk_fenxun")).toBe(true)
  })

  it("酒館與名冊一致性：獲贈 g75_75 後酒館不再重複出現 g75_75，亦不洩漏舊版 g_mozi，暗金墨翟 g75_01 於 Lv.10 可遇", () => {
    const { roster: bootRoster } = applyStartProfile(createRoster(GENERAL_CONFIG, T0), createState(INTERNAL_CONFIG, T0), "formal")
    // 0 武將階段刷新酒館：不出現舊紅線 g_mozi
    const zeroRefresh = refreshTavern(bootRoster, GENERAL_CONFIG, T0, 0)
    expect(zeroRefresh.tavern.offers).not.toContain("g_mozi")

    // 獲贈玄甲親衛長後
    const granted = grantStarterGeneral(bootRoster, T0).roster
    expect(recruited75Count(granted)).toEqual({ used: 1, total: 78 })
    for (const lv of [1, 2, 3, 5, 10]) {
      const pool = tavern75Pool(granted, lv)
      expect(pool.some((e) => e.id === STARTER_GENERAL_ID)).toBe(false)
      expect(pool.some((e) => e.name === "玄甲親衛長")).toBe(false)
    }
    // 因開局已無 g_mozi，Lv.10 酒館名冊包含暗金墨翟 g75_01
    expect(tavern75Pool(granted, 10).some((e) => e.id === "g75_01")).toBe(true)

    // 免費刷新與付費刷新皆不出現 g75_75 與舊 g_mozi
    const refreshed = refreshTavern({ ...granted, tavern: { day: "", offers: [] } }, GENERAL_CONFIG, T0, 1)
    expect(refreshed.tavern.offers).not.toContain(STARTER_GENERAL_ID)
    expect(refreshed.tavern.offers).not.toContain("g_mozi")
    const free = freeRefresh(granted, GENERAL_CONFIG, T0, 1)
    expect(free?.tavern.offers).not.toContain(STARTER_GENERAL_ID)
    expect(free?.tavern.offers).not.toContain("g_mozi")
    const paid = paidRefresh(granted, GENERAL_CONFIG, T0, 1)
    expect(paid.state.tavern.offers).not.toContain(STARTER_GENERAL_ID)
    expect(paid.state.tavern.offers).not.toContain("g_mozi")
  })

  it("0 武將 UI 空態與安全守衛：LeftPanel／CityScreen 與面板無 rgba(／opacity／console. 且提示清晰", () => {
    const left = read("src/ui/city/LeftPanel.tsx")
    const city = read("src/ui/city/CityScreen.tsx")
    expect(left).toContain("暫無武將")
    expect(left).toContain("完成徵兵後，守城親衛長將請纓入陣")
    expect(left).toContain('data-empty-roster={noGeneral ? "true" : "false"}')
    expect(city).toContain("STARTER_GENERAL_NOTICE")
    expect(city).toContain("grantStarterGeneral")
    expect(city).toContain("shouldAutoGrantStarterGeneral")
    expect(city).toContain("尚未任命武將，完成徵兵入伍後即可開啟技能與裝備")
    expect(city).toContain("Array.isArray(parsed?.state?.generals) && parsed.state.generals.length === 0")
    expect(STARTER_GENERAL_NOTICE).toBe("玄甲親衛長請纓入陣，願率守軍衛護墨城！")

    for (const file of [
      "src/ui/city/LeftPanel.tsx",
      "src/ui/city/CityScreen.tsx",
      "src/ui/city/GeneralPanel.tsx",
      "src/ui/city/SkillPanel.tsx",
      "src/ui/city/EquipPanel.tsx",
      "src/ui/city/DrillPanel.tsx",
      "src/ui/city/TavernPanel.tsx",
    ]) {
      const content = read(file)
      expect(content.includes("rgba("), `${file} 含 rgba(`).toBe(false)
      expect(content.includes("opacity"), `${file} 含 opacity`).toBe(false)
      expect(content.includes("console."), `${file} 含 console.`).toBe(false)
    }
  })
})
