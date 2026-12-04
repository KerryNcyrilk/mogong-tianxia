/**
 * 四階段成長型解鎖系統回歸測試：
 * 1. 四階段門檻計算（官府等級＋北門烽火／主線里程碑／晉爵邊界）
 * 2. 邏輯層雙重守衛（建築 enqueue／兵種 recruitTroops／武將位 assignToSlot 不可繞過）
 * 3. 精簡開局資源與人口上限隨民居／官府等級提升
 * 4. 舊存檔相容性（不崩潰、不截斷既有資源、保留既有建築／兵種／武將）
 * 5. 「測試一鍵全開」開關開啟／關閉與持久化
 * 6. UI 契約與紅線守衛（鎖頭提示、測試全開開關、零 rgba(／opacity／console.*）
 */
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { beforeEach, describe, expect, it } from "vitest"
import {
  FACILITY_STAGE,
  PROGRESSION_STAGES,
  TEST_UNLOCK_ALL_KEY,
  UNIT_STAGE,
  buildProgressionInput,
  currentStageLabel,
  currentStageOf,
  facilityUnlockInfo,
  featureUnlockInfo,
  generalSlotUnlockInfo,
  isTestUnlockAll,
  resetTestUnlockAllForTest,
  setTestUnlockAll,
  stageRequirementStatus,
  subscribeTestUnlockAll,
  toggleTestUnlockAll,
  unitUnlockInfo,
  unlockedGeneralSlots,
  type ProgressionInput,
} from "../src/config/progression.ts"
import { FACILITIES, isUnlocked, popCapacity, upgradeBlock } from "../src/config/facilities.ts"
import { unitUnlockState } from "../src/config/unitUnlock.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import {
  createState,
  deserialize as deserializeInternal,
  enqueue,
  formatResource,
  popCapForState,
  serialize as serializeInternal,
  tick,
} from "../src/internal/engine.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import {
  createRoster,
  deserialize as deserializeRoster,
  recruit,
  serialize as serializeRoster,
} from "../src/general/engine.ts"
import { assignToSlot, lineupLimit } from "../src/general/lineup.ts"
import { DEV_START, FORMAL_START, applyStartProfile } from "../src/general/startProfile.ts"
import { recruitLimits, recruitTroops } from "../src/demo/recruit.ts"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")
const read = (relative: string) => readFileSync(join(ROOT, relative), "utf8")
const T0 = 1_800_000_000_000

function memStore() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
  }
}

beforeEach(() => {
  resetTestUnlockAllForTest()
})

describe("1. 四階段門檻計算（官府等級 ＋ 北門烽火／主線里程碑）", () => {
  it("階段一（立基）：官府 Lv.1 預設達成，僅開放 6 基礎建築、刀兵與第 1 武將位", () => {
    const p: ProgressionInput = { govLevel: 1, clearedStages: [], claimedQuests: [], siegeClearedWaves: 0, prestige: 0 }
    expect(currentStageOf(p)).toBe(1)
    expect(unlockedGeneralSlots(p)).toBe(1)

    for (const id of ["gov", "farm", "forest", "house", "barrack", "drill"]) {
      expect(facilityUnlockInfo(id, p).unlocked).toBe(true)
    }
    for (const id of ["mine", "quarry", "gate_n", "academy", "market", "pond", "stable", "workshop", "tavern", "pavilion", "shrine"]) {
      const info = facilityUnlockInfo(id, p)
      expect(info.unlocked).toBe(false)
      expect(info.reason.length).toBeGreaterThan(0)
    }
    expect(unitUnlockInfo("blade", p).unlocked).toBe(true)
    for (const unit of ["bow", "shield", "halberd", "cavalry", "scholar", "beast"]) {
      expect(unitUnlockInfo(unit, p).unlocked).toBe(false)
    }
    expect(generalSlotUnlockInfo(1, p).unlocked).toBe(true)
    expect(generalSlotUnlockInfo(2, p).unlocked).toBe(false)
    expect(featureUnlockInfo("treasury_premium", p).unlocked).toBe(false)
  })

  it("階段二（固城）：須同時滿足官府 Lv.3 與主線里程碑（通關≥1 或主線卷宗≥3）", () => {
    // 僅官府 Lv.3 但未達成里程碑 → 仍停階段一
    const govOnly: ProgressionInput = { govLevel: 3, clearedStages: [], claimedQuests: ["Q01", "Q02"], siegeClearedWaves: 0, prestige: 0 }
    expect(stageRequirementStatus(2, govOnly).govMet).toBe(true)
    expect(stageRequirementStatus(2, govOnly).milestoneMet).toBe(false)
    expect(currentStageOf(govOnly)).toBe(1)
    expect(facilityUnlockInfo("academy", govOnly).unlocked).toBe(false)
    expect(unitUnlockInfo("bow", govOnly).unlocked).toBe(false)

    // 僅通關 1 關但官府 Lv.2 → 仍停階段一
    const milestoneOnly: ProgressionInput = { govLevel: 2, clearedStages: ["s_yecun"], claimedQuests: [], siegeClearedWaves: 0, prestige: 0 }
    expect(stageRequirementStatus(2, milestoneOnly).govMet).toBe(false)
    expect(stageRequirementStatus(2, milestoneOnly).milestoneMet).toBe(true)
    expect(currentStageOf(milestoneOnly)).toBe(1)

    // 雙條件滿足（通關第 1 關）→ 進入階段二
    const byStage: ProgressionInput = { govLevel: 3, clearedStages: ["s_yecun"], claimedQuests: [], siegeClearedWaves: 0, prestige: 0 }
    expect(currentStageOf(byStage)).toBe(2)
    expect(unlockedGeneralSlots(byStage)).toBe(2)
    for (const id of ["mine", "quarry", "gate_n", "academy", "market", "pond"]) {
      expect(facilityUnlockInfo(id, byStage).unlocked).toBe(true)
    }
    expect(unitUnlockInfo("bow", byStage).unlocked).toBe(true)
    expect(unitUnlockInfo("shield", byStage).unlocked).toBe(true)
    expect(unitUnlockInfo("halberd", byStage).unlocked).toBe(false)

    // 雙條件滿足（主線卷宗完成 3 步）→ 同樣進入階段二
    const byQuests: ProgressionInput = { govLevel: 3, clearedStages: [], claimedQuests: ["Q01", "Q02", "Q03"], siegeClearedWaves: 0, prestige: 0 }
    expect(currentStageOf(byQuests)).toBe(2)
  })

  it("階段三（強兵）：須官府 Lv.5 且北門烽火擊退≥1 波（或通關≥3 關）", () => {
    const govOnly: ProgressionInput = { govLevel: 5, clearedStages: ["s_yecun", "s_shankou"], siegeClearedWaves: 0, prestige: 500 }
    expect(currentStageOf(govOnly)).toBe(2)
    expect(facilityUnlockInfo("stable", govOnly).unlocked).toBe(false)
    expect(unitUnlockInfo("cavalry", govOnly).unlocked).toBe(false)

    const bySiege: ProgressionInput = { govLevel: 5, clearedStages: ["s_yecun"], siegeClearedWaves: 1, prestige: 500 }
    expect(currentStageOf(bySiege)).toBe(3)
    expect(unlockedGeneralSlots(bySiege)).toBe(3)
    for (const id of ["stable", "workshop", "tavern", "pavilion"]) {
      expect(facilityUnlockInfo(id, bySiege).unlocked).toBe(true)
    }
    expect(unitUnlockInfo("halberd", bySiege).unlocked).toBe(true)
    expect(unitUnlockInfo("cavalry", bySiege).unlocked).toBe(true)
    expect(unitUnlockInfo("scholar", bySiege).unlocked).toBe(false)

    const byCleared: ProgressionInput = { govLevel: 5, clearedStages: ["s_yecun", "s_shankou", "s_qinying"], siegeClearedWaves: 0, prestige: 0 }
    expect(currentStageOf(byCleared)).toBe(3)
  })

  it("階段四（墨攻）：須官府 Lv.7 且擊退烽火≥3 波／聲望≥2,000 晉爵／通關≥5 關", () => {
    const blocked: ProgressionInput = { govLevel: 7, clearedStages: ["s1", "s2", "s3"], siegeClearedWaves: 2, prestige: 1999 }
    expect(currentStageOf(blocked)).toBe(3)
    expect(facilityUnlockInfo("shrine", blocked).unlocked).toBe(false)
    expect(unitUnlockInfo("beast", blocked).unlocked).toBe(false)
    expect(featureUnlockInfo("treasury_premium", blocked).unlocked).toBe(false)

    const byPrestige: ProgressionInput = { govLevel: 7, clearedStages: ["s1", "s2", "s3"], siegeClearedWaves: 1, prestige: 2000 }
    expect(currentStageOf(byPrestige)).toBe(4)
    expect(unlockedGeneralSlots(byPrestige)).toBe(4)
    expect(facilityUnlockInfo("shrine", byPrestige).unlocked).toBe(true)
    expect(featureUnlockInfo("treasury_premium", byPrestige).unlocked).toBe(true)
    expect(unitUnlockInfo("scholar", byPrestige).unlocked).toBe(true)
    expect(unitUnlockInfo("beast", byPrestige).unlocked).toBe(true)

    const bySiege: ProgressionInput = { govLevel: 7, clearedStages: ["s1"], siegeClearedWaves: 3, prestige: 0 }
    expect(currentStageOf(bySiege)).toBe(4)

    const byStages: ProgressionInput = { govLevel: 7, clearedStages: ["s1", "s2", "s3", "s4", "s5"], siegeClearedWaves: 0, prestige: 0 }
    expect(currentStageOf(byStages)).toBe(4)
  })

  it("所有 17 棟設施與 7 兵種均完整收錄於四階段真相表", () => {
    expect(PROGRESSION_STAGES).toHaveLength(4)
    for (const fac of FACILITIES) {
      expect(FACILITY_STAGE[fac.id]).toBeGreaterThanOrEqual(1)
      expect(FACILITY_STAGE[fac.id]).toBeLessThanOrEqual(4)
    }
    for (const troop of GENERAL_CONFIG.troops) {
      expect(UNIT_STAGE[troop.id]).toBeGreaterThanOrEqual(1)
      expect(UNIT_STAGE[troop.id]).toBeLessThanOrEqual(4)
    }
  })
})

describe("2. 邏輯層雙重守衛（不可繞過）", () => {
  it("建築建造／升級：未解鎖設施被 enqueue 攔截，零扣資源、零入隊", () => {
    const state = createState(INTERNAL_CONFIG, T0)
    state.resources.coin = 99_999
    state.resources.wood = 99_999
    state.resources.stone = 99_999
    state.resources.iron = 99_999
    state.levels.gov = 3
    // 官府雖到 Lv.3，但未達第二階段里程碑 → 仍鎖住書院
    const p: ProgressionInput = { govLevel: 3, clearedStages: [], claimedQuests: [], siegeClearedWaves: 0, prestige: 0 }
    const res = enqueue(state, INTERNAL_CONFIG, "academy", p)
    expect(res.ok).toBe(false)
    expect(res.reason).toBe("locked")
    expect(res.lockText).toContain("🔒")
    expect(res.state.resources.coin).toBe(99_999)
    expect(res.state.slots.every((slot) => slot.kind === "")).toBe(true)
    expect(upgradeBlock("academy", state.levels, p)).toContain("🔒")

    // 達成階段二里程碑後放行
    const p2: ProgressionInput = { govLevel: 3, clearedStages: ["s_yecun"], claimedQuests: [], siegeClearedWaves: 0, prestige: 0 }
    const ok = enqueue(state, INTERNAL_CONFIG, "academy", p2)
    expect(ok.ok).toBe(true)
  })

  it("徵兵：未解鎖兵種被 recruitTroops 與 recruitLimits 攔截，零扣資源、零加兵", () => {
    const boot = applyStartProfile(createRoster(GENERAL_CONFIG, T0), createState(INTERNAL_CONFIG, T0), "formal")
    boot.internal.resources.coin = 50_000
    boot.internal.resources.food = 50_000
    boot.internal.resources.iron = 50_000
    const p1: ProgressionInput = { govLevel: 1, clearedStages: [], claimedQuests: [], siegeClearedWaves: 0, prestige: 0 }

    // 刀兵可徵
    const okBlade = recruitTroops(boot.roster, boot.internal, GENERAL_CONFIG, INTERNAL_CONFIG, "blade", 50, 1, 150, p1)
    expect(okBlade.ok).toBe(true)
    expect(okBlade.roster.troops.blade).toBe(170)

    // 弓兵、騎兵、神獸均被鎖
    for (const unit of ["bow", "shield", "halberd", "cavalry", "scholar", "beast"]) {
      const limits = recruitLimits(boot.roster, boot.internal, GENERAL_CONFIG, INTERNAL_CONFIG, 1, unit, undefined, 150, p1)
      expect(limits.max).toBe(0)
      const blocked = recruitTroops(boot.roster, boot.internal, GENERAL_CONFIG, INTERNAL_CONFIG, unit, 10, 1, 150, p1)
      expect(blocked.ok).toBe(false)
      expect(blocked.reason).toBe("locked")
      expect(blocked.lockText).toBeTruthy()
      expect(blocked.internal.resources.coin).toBe(50_000)
      expect(blocked.roster.troops[unit]).toBe(0)
    }
  })

  it("武將位：未解鎖出戰位被 assignToSlot 嚴格攔截，不改動名冊順序", () => {
    let roster = createRoster(GENERAL_CONFIG, T0)
    roster.tavern = { ...roster.tavern, offers: ["g75_02", "g75_03", "g75_04"] }
    for (const id of ["g75_02", "g75_03", "g75_04"]) {
      const r = recruit(roster, GENERAL_CONFIG, id, { coin: 9_999_999, jade: 9_999_999 }, T0)
      if (r.ok) roster = r.state
    }
    const p1: ProgressionInput = { govLevel: 1, clearedStages: [], claimedQuests: [], siegeClearedWaves: 0, prestige: 2000 }
    expect(lineupLimit(2000, p1)).toBe(1)
    const blocked = assignToSlot(roster, "g75_02", 1, 2000, p1)
    expect(blocked.ok).toBe(false)
    expect(blocked.reason).toBe("locked-slot")
    expect(blocked.state).toBe(roster)

    // 進入階段二後第 2 位解鎖，但第 3 位仍鎖
    const p2: ProgressionInput = { govLevel: 3, clearedStages: ["s_yecun"], claimedQuests: [], siegeClearedWaves: 0, prestige: 0 }
    expect(lineupLimit(0, p2)).toBe(2)
    expect(assignToSlot(roster, "g75_03", 1, 0, p2).ok).toBe(true)
    expect(assignToSlot(roster, "g75_03", 2, 0, p2).reason).toBe("locked-slot")
  })
})

describe("3. 精簡開局資源與人口上限成長", () => {
  it("新存檔（formal）糧／木／鐵／石落於 500–1,500，不再 5000 人口與 6 萬資源爆倉", () => {
    for (const key of ["food", "wood", "iron", "stone"] as const) {
      expect(FORMAL_START.resources[key]).toBeGreaterThanOrEqual(500)
      expect(FORMAL_START.resources[key]).toBeLessThanOrEqual(1500)
    }
    expect(FORMAL_START.resources.pop).toBeLessThan(330)
    expect(FORMAL_START.resources.pop).toBeGreaterThanOrEqual(100)
    expect(FORMAL_START.troops).toEqual({ blade: 120 })
    expect(DEV_START.buildings?.gov).toBe(7)
  })

  it("初始人口上限依官府與民居等級動態計算（Lv.1/1 = 330），民居升級同步拉高上限", () => {
    const boot = applyStartProfile(createRoster(GENERAL_CONFIG, T0), createState(INTERNAL_CONFIG, T0), "formal")
    expect(popCapForState(boot.internal, INTERNAL_CONFIG)).toBe(popCapacity(1, 1))
    expect(popCapForState(boot.internal, INTERNAL_CONFIG)).toBe(330)
    expect(formatResource(boot.internal, INTERNAL_CONFIG, "pop")).toBe("150/330")

    // 經過很長時間 tick，人口停於 330，不會衝上 5000
    const afterTick = tick(boot.internal, INTERNAL_CONFIG, 3600 * 100)
    expect(afterTick.resources.pop).toBe(330)

    // 民居升至 Lv.3 後人口上限增至 150 + 3×180 = 690
    const upgraded = { ...boot.internal, levels: { ...boot.internal.levels, house: 3 } }
    expect(popCapForState(upgraded, INTERNAL_CONFIG)).toBe(690)
    const afterHouse = tick(upgraded, INTERNAL_CONFIG, 3600 * 100)
    expect(afterHouse.resources.pop).toBe(690)
  })
})

describe("4. 舊存檔相容性", () => {
  it("載入舊版高資源／高人口內政存檔不崩潰，且 tick 絕不扣除或截斷既有存量", () => {
    const legacy = createState(INTERNAL_CONFIG, T0)
    legacy.resources.pop = 4800
    legacy.resources.food = 58000
    legacy.resources.coin = 45000
    legacy.levels.gov = 1
    legacy.levels.house = 1
    legacy.levels.mine = 4
    delete (legacy.levels as Record<string, number>).academy

    const restored = deserializeInternal(serializeInternal(legacy), INTERNAL_CONFIG)
    expect(restored).not.toBeNull()
    expect(restored!.resources.pop).toBe(4800)
    expect(restored!.resources.food).toBe(58000)
    expect(restored!.levels.mine).toBe(4)
    expect(restored!.levels.academy).toBe(1)

    const ticked = tick(restored!, INTERNAL_CONFIG, 3600)
    expect(ticked.resources.pop).toBe(4800)
    expect(ticked.resources.coin).toBe(45000)
    expect(ticked.resources.food).toBeGreaterThanOrEqual(58000)
  })

  it("載入舊版名冊存檔（已有騎兵／神獸與多名武將）不崩潰、資料完整保留", () => {
    let legacy = createRoster(GENERAL_CONFIG, T0)
    legacy.troops.cavalry = 240
    legacy.troops.beast = 5
    legacy.tavern = { ...legacy.tavern, offers: ["g75_02"] }
    const hired = recruit(legacy, GENERAL_CONFIG, "g75_02", { coin: 9_999_999, jade: 9_999_999 }, T0)
    expect(hired.ok).toBe(true)
    legacy = hired.state

    const restored = deserializeRoster(serializeRoster(legacy), GENERAL_CONFIG)
    expect(restored).not.toBeNull()
    expect(restored!.generals).toHaveLength(2)
    expect(restored!.troops.cavalry).toBe(240)
    expect(restored!.troops.beast).toBe(5)
    const input = buildProgressionInput(createState(INTERNAL_CONFIG, T0), restored!, 0, false)
    expect(input.govLevel).toBe(1)
  })
})

describe("5. 「測試一鍵全開」開關", () => {
  it("新存檔預設關閉；開啟後即刻全解鎖，關閉後即刻恢復真實階段判定並通知訂閱者", () => {
    const store = memStore()
    expect(isTestUnlockAll(store)).toBe(false)
    expect(isTestUnlockAll()).toBe(false)

    let ticks = 0
    const unsub = subscribeTestUnlockAll(() => {
      ticks += 1
    })

    const lv1Input: ProgressionInput = { govLevel: 1, clearedStages: [], claimedQuests: [], siegeClearedWaves: 0, prestige: 0 }
    expect(currentStageOf(lv1Input)).toBe(1)
    expect(isUnlocked("shrine", 1)).toBe(false)
    expect(unitUnlockState("beast", { gov: 1 }).unlocked).toBe(false)
    expect(lineupLimit(0, lv1Input)).toBe(1)

    // 開啟測試一鍵全開
    expect(setTestUnlockAll(true, store)).toBe(true)
    expect(store.getItem(TEST_UNLOCK_ALL_KEY)).toBe("1")
    expect(isTestUnlockAll(store)).toBe(true)
    expect(ticks).toBe(1)

    expect(currentStageOf(lv1Input)).toBe(4)
    expect(currentStageLabel(lv1Input)).toContain("測試全開")
    expect(isUnlocked("shrine", 1)).toBe(true)
    expect(facilityUnlockInfo("shrine", lv1Input).bypassed).toBe(true)
    expect(unitUnlockState("beast", { gov: 1 }).unlocked).toBe(true)
    expect(featureUnlockInfo("treasury_premium", lv1Input).unlocked).toBe(true)
    expect(lineupLimit(0, lv1Input)).toBe(4)

    // 開啟時邏輯層放行建造與徵兵
    const boot = applyStartProfile(createRoster(GENERAL_CONFIG, T0), createState(INTERNAL_CONFIG, T0), "formal")
    boot.internal.resources.coin = 50_000
    boot.internal.resources.food = 50_000
    boot.internal.resources.iron = 50_000
    expect(recruitTroops(boot.roster, boot.internal, GENERAL_CONFIG, INTERNAL_CONFIG, "beast", 1, 1, 150, lv1Input).ok).toBe(true)

    // 關閉後即刻恢復階段一判定
    expect(toggleTestUnlockAll(store)).toBe(false)
    expect(store.getItem(TEST_UNLOCK_ALL_KEY)).toBe("0")
    expect(ticks).toBe(2)
    expect(currentStageOf(lv1Input)).toBe(1)
    expect(isUnlocked("shrine", 1)).toBe(false)
    expect(unitUnlockState("beast", { gov: 1 }).unlocked).toBe(false)
    expect(lineupLimit(0, lv1Input)).toBe(1)
    expect(recruitTroops(boot.roster, boot.internal, GENERAL_CONFIG, INTERNAL_CONFIG, "beast", 1, 1, 150, lv1Input).reason).toBe("locked")

    unsub()
  })
})

describe("6. UI 契約與紅線守衛", () => {
  it("鎖定介面與測試全開開關已接齊至所有目標元件", () => {
    expect(read("src/ui/city/V3WorldLayer.tsx")).toContain("zone_locked_")
    expect(read("src/ui/city/V3WorldLayer.tsx")).toContain("🔒")
    expect(read("src/ui/expedition/RecruitPanel.tsx")).toContain("unitUnlockState")
    expect(read("src/ui/expedition/RecruitPanel.tsx")).toContain("🔒")
    expect(read("src/ui/city/RosterPanel.tsx")).toContain("🔒")
    expect(read("src/ui/city/LeftPanel.tsx")).toContain("🔒")
    expect(read("src/ui/city/CornerButtons.tsx")).toContain('data-ui-id="test_unlock_all_toggle"')
    expect(read("src/ui/city/CornerButtons.tsx")).toContain('data-ui-id="progression_stage_badge"')
    expect(read("src/ui/dev/DevConsole.tsx")).toContain('data-ui-id="dev_test_unlock_all_toggle"')
  })

  it("新增與改動之 src/ui/city 檔案零 rgba(／opacity 與零 console.*", () => {
    const cityFiles = [
      "src/ui/city/CityScreen.tsx",
      "src/ui/city/CornerButtons.tsx",
      "src/ui/city/V3WorldLayer.tsx",
      "src/ui/city/LeftPanel.tsx",
      "src/ui/city/RosterPanel.tsx",
      "src/ui/city/UpgradeDialog.tsx",
      "src/ui/city/LockBar.tsx",
      "src/ui/city/MarketPanel.tsx",
      "src/ui/city/ScenicPanel.tsx",
      "src/ui/city/TechPanel.tsx",
      "src/ui/city/ForgePanel.tsx",
      "src/ui/city/StablePanel.tsx",
      "src/ui/city/TavernPanel.tsx",
      "src/ui/city/TreasuryPanel.tsx",
    ]
    for (const file of cityFiles) {
      const text = read(file)
      expect(text.includes("rgba("), `${file} 含 rgba(`).toBe(false)
      expect(text.includes("opacity"), `${file} 含 opacity`).toBe(false)
      expect(text.includes("console."), `${file} 含 console.`).toBe(false)
    }
    for (const file of [
      "src/config/progression.ts",
      "src/config/facilities.ts",
      "src/config/unitUnlock.ts",
      "src/config/generalSlots.ts",
      "src/demo/recruit.ts",
      "src/general/lineup.ts",
      "src/general/startProfile.ts",
      "src/internal/engine.ts",
      "src/ui/expedition/RecruitPanel.tsx",
      "src/ui/dev/DevConsole.tsx",
    ]) {
      expect(read(file).includes("console."), `${file} 含 console.`).toBe(false)
    }
  })
})
