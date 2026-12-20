/**
 * WP-37B：左下角 HUD Grid 重構＋四將聲望門檻＋七兵種建築鎖＋雙開局＋馬廄方案 A。
 */
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { GENERAL_SLOT_PRESTIGE, generalSlotCap, nextGeneralSlot, nextGeneralSlotText } from "../src/config/generalSlots.ts"
import { UNIT_UNLOCK, unitUnlockState } from "../src/config/unitUnlock.ts"
import { hireCapByRank } from "../src/config/generals2009.ts"
import { hireRoom } from "../src/general/camp.ts"
import { createRoster } from "../src/general/engine.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createState } from "../src/internal/engine.ts"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { DEV_START, FORMAL_START, applyStartProfile, applyStartTroops, seedStartProfile } from "../src/general/startProfile.ts"
import {
  MOUNT_POOL,
  STABLE_DRAW_DAILY,
  STABLE_MAX_LEVEL,
  stableAura,
  stableDraw,
  stableDrawLeft,
  stableDrawTaken,
} from "../src/config/stable.ts"

const T0 = 1700000000000
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8")
const leftPanel = read("../src/ui/city/LeftPanel.tsx")
const stablePanel = read("../src/ui/city/StablePanel.tsx")
const cityScreen = read("../src/ui/city/CityScreen.tsx")
const tavern = read("../src/ui/city/TavernPanel.tsx")
const recruit = read("../src/ui/expedition/RecruitPanel.tsx")
const upgrade = read("../src/ui/city/UpgradeDialog.tsx")
const devConsole = read("../src/ui/dev/DevConsole.tsx")

function memStore() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
  }
}

describe("WP-37B-2 四將聲望門檻 200／800／2000", () => {
  it("聲望階梯：0／200／800／2000 對應 1–4 將", () => {
    expect(GENERAL_SLOT_PRESTIGE).toEqual([0, 200, 800, 2000])
    expect(generalSlotCap(0)).toBe(1)
    expect(generalSlotCap(199)).toBe(1)
    expect(generalSlotCap(200)).toBe(2)
    expect(generalSlotCap(799)).toBe(2)
    expect(generalSlotCap(800)).toBe(3)
    expect(generalSlotCap(1999)).toBe(3)
    expect(generalSlotCap(2000)).toBe(4)
    expect(generalSlotCap(99999)).toBe(4)
  })

  it("下一將提示與尚欠數", () => {
    expect(nextGeneralSlot(0)).toEqual({ slot: 2, need: 200, remain: 200 })
    expect(nextGeneralSlot(620)).toEqual({ slot: 3, need: 800, remain: 180 })
    expect(nextGeneralSlot(2000)).toBeNull()
    expect(nextGeneralSlotText(620)).toContain("第 3 將需聲望 800")
    expect(nextGeneralSlotText(2000)).toContain("四將已齊")
  })

  it("hireRoom 取「爵位 ∩ 聲望」較嚴者", () => {
    const roster = createRoster(GENERAL_CONFIG, T0)
    expect(hireCapByRank(0)).toBe(1)
    expect(hireCapByRank(8)).toBe(4)
    expect(hireRoom(roster, 0, 0).cap).toBe(1)
    expect(hireRoom(roster, 0, 2000).cap).toBe(1)
    expect(hireRoom(roster, 8, 0).cap).toBe(1)
    expect(hireRoom(roster, 8, 200).cap).toBe(2)
    expect(hireRoom(roster, 8, 800).cap).toBe(3)
    expect(hireRoom(roster, 8, 2000).cap).toBe(4)
    expect(hireRoom(roster, 8, 2000).byRank).toBe(4)
    expect(hireRoom(roster, 8, 2000).byPrestige).toBe(4)
  })

  it("酒館與官府都標示開將門檻", () => {
    expect(tavern).toContain("byPrestige")
    expect(cityScreen).toContain("prestige={prestige}")
    expect(upgrade).toContain("gov_general_slot")
    expect(upgrade).toContain("nextGeneralSlotText(prestige)")
  })
})

describe("WP-37B-3 七兵種四階段解鎖", () => {
  it("規格：四階段解鎖表（刀 Lv.1／弓盾 Lv.3／戟騎 Lv.5／學獸 Lv.7）", () => {
    expect(UNIT_UNLOCK.blade).toEqual({ stage: 1, gov: 1 })
    expect(UNIT_UNLOCK.bow).toEqual({ stage: 2, gov: 3 })
    expect(UNIT_UNLOCK.shield).toEqual({ stage: 2, gov: 3 })
    expect(UNIT_UNLOCK.halberd).toEqual({ stage: 3, gov: 5 })
    expect(UNIT_UNLOCK.cavalry).toEqual({ stage: 3, gov: 5 })
    expect(UNIT_UNLOCK.scholar).toEqual({ stage: 4, gov: 7 })
    expect(UNIT_UNLOCK.beast).toEqual({ stage: 4, gov: 7 })
  })

  it("開局（官府 Lv.1）僅刀兵解鎖，其餘六兵種鎖住並附解鎖條件；官府 Lv.7 全開", () => {
    const lv1 = { gov: 1, barrack: 1, stable: 1, academy: 1, workshop: 1 }
    expect(unitUnlockState("blade", lv1).unlocked).toBe(true)
    for (const unit of ["bow", "shield", "halberd", "cavalry", "scholar", "beast"]) {
      const state = unitUnlockState(unit, lv1)
      expect(state.unlocked).toBe(false)
      expect(state.text.length).toBeGreaterThan(0)
    }
    const lv7 = { gov: 7, barrack: 1, stable: 1, academy: 1, workshop: 1 }
    for (const unit of ["blade", "halberd", "bow", "shield", "cavalry", "scholar", "beast"]) {
      expect(unitUnlockState(unit, lv7).unlocked).toBe(true)
    }
  })

  it("徵兵面板讀解鎖狀態並顯示鎖頭與四階段提示", () => {
    expect(recruit).toContain("unitUnlockState")
    expect(recruit).toContain("recruit-unlock-")
    expect(recruit).toContain("🔒")
    expect(cityScreen).toContain("levels={internal.levels}")
  })
})

describe("WP-37B-4 雙開局預設", () => {
  it("正式開局 Lv.1 起步量（P0：刀 800／糧 900／木 600／石 300／鐵 200／人口 20），七兵種全 0", () => {
    expect(FORMAL_START.resources.coin).toBe(800)
    expect(FORMAL_START.resources.food).toBe(900)
    expect(FORMAL_START.resources.wood).toBe(600)
    expect(FORMAL_START.resources.stone).toBe(300)
    expect(FORMAL_START.resources.iron).toBe(200)
    expect(FORMAL_START.resources.jade).toBe(0)
    expect(FORMAL_START.resources.pop).toBe(20)
    expect(FORMAL_START.troops).toEqual({})
  })

  it("套用後七兵種全 0（由引導第 5 步親手徵兵），資源照表", () => {
    const roster = createRoster(GENERAL_CONFIG, T0)
    const internal = createState(INTERNAL_CONFIG, T0)
    const boot = applyStartProfile(roster, internal, "formal")
    expect(boot.roster.troops.blade).toBe(0)
    expect(boot.roster.troops.cavalry).toBe(0)
    expect(boot.roster.troops.beast).toBe(0)
    expect(boot.internal.resources.coin).toBe(800)
    expect(boot.internal.resources.stone).toBe(300)
    // 新手引導由第 1 步開始
    expect(boot.roster.tutorial?.step).toBe(1)
    expect(boot.roster.tutorial?.completed).toBe(false)
    // Item 39（方案 A1）：正式新開局 0 武將（移走開局暗金墨翟），待點兵入伍獲贈玄甲親衛長。
    expect(boot.roster.generals).toHaveLength(0)
    expect(boot.roster.activeId).toBeNull()
    expect(boot.roster.gear).toEqual({})
  })

  it("高庫存測試開局：資源各 60,000（刀幣 30,000）＋七兵種 3,961＋核心建築跳級", () => {
    const total = Object.values(DEV_START.troops).reduce((sum, value) => sum + value, 0)
    expect(total).toBe(3961)
    expect(DEV_START.resources.coin).toBe(30000)
    expect(DEV_START.resources.food).toBe(60000)
    expect(DEV_START.buildings?.barrack).toBe(10)
    expect(DEV_START.buildings?.stable).toBe(3)
    expect(DEV_START.buildings?.academy).toBe(3)
    expect(DEV_START.buildings?.workshop).toBe(6)
  })

  it("控制台一鍵寫入存檔（可注入 storage），且 dev 檔自動附帶玄甲親衛長", () => {
    const store = memStore()
    const seeded = seedStartProfile("dev", GENERAL_CONFIG, INTERNAL_CONFIG, store)
    expect(seeded.roster.troops.blade).toBe(1200)
    expect(seeded.roster.generals).toHaveLength(1)
    expect(seeded.roster.generals[0]!.id).toBe("g75_75")
    expect(seeded.roster.activeId).toBe("g75_75")
    expect(seeded.internal.levels.barrack).toBe(10)
    expect(store.getItem("mogong.general.v1")).not.toBeNull()
    expect(store.getItem("mogong.internal.v1")).not.toBeNull()
  })

  it("真·新檔才套正式開局，舊檔原封不動", () => {
    expect(cityScreen).toContain('applyStartProfile(baseRoster, firstInternal, "formal")')
    expect(cityScreen).toContain("const fresh = !savedInternal && !savedRoster")
    expect(devConsole).toContain('data-ui-id="dev_seed_high_stock"')
    expect(devConsole).toContain('seedStartProfile("dev"')
  })

  it("registry 覆寫純函數唔會漏兵種鍵", () => {
    const roster = createRoster(GENERAL_CONFIG, T0)
    const next = applyStartTroops(roster, { blade: 120 })
    expect(Object.keys(next.troops).sort()).toEqual(["beast", "blade", "bow", "cavalry", "halberd", "scholar", "shield"])
    expect(next.troops.halberd).toBe(0)
  })
})

describe("WP-37B-5 馬廄方案 A", () => {
  it("每級騎兵 +3%／神速 +1／行軍 −2%（封頂 30%）", () => {
    expect(stableAura(1)).toEqual({ cavalryAtk: 1, speed: 1, marchCut: 0 })
    const lv5 = stableAura(5)
    expect(lv5.cavalryAtk).toBeCloseTo(1.12, 6)
    expect(lv5.speed).toBe(5)
    expect(lv5.marchCut).toBeCloseTo(0.08, 6)
    // 1 級為基準（0%），15 級 = 14 級成長 → 28%，封頂 30% 於 Lv.16 觸發
    expect(stableAura(STABLE_MAX_LEVEL).marchCut).toBe(0.28)
    expect(stableAura(STABLE_MAX_LEVEL + 1).marchCut).toBe(0.3)
    expect(stableAura(99).marchCut).toBe(0.3)
  })

  it("伯樂相馬三類獎勵權重 40／35／25，坐騎取現有 mount 池", () => {
    expect(MOUNT_POOL.length).toBeGreaterThan(0)
    expect(stableDraw(1, 0.1, 0).kind).toBe("mount")
    expect(stableDraw(1, 0.5, 0).kind).toBe("shard")
    const coin = stableDraw(10, 0.9, 0)
    expect(coin.kind).toBe("coin")
    expect(coin.coin).toBe(700)
    expect(coin.label).toContain("刀幣")
  })

  it("每日上限 3 次（同日累加、跨日重置）", () => {
    const store = memStore()
    expect(stableDrawLeft(T0, store)).toBe(STABLE_DRAW_DAILY)
    stableDrawTaken(T0, store)
    stableDrawTaken(T0, store)
    expect(stableDrawLeft(T0, store)).toBe(1)
    stableDrawTaken(T0, store)
    expect(stableDrawLeft(T0, store)).toBe(0)
    expect(stableDrawLeft(T0 + 86_400_000, store)).toBe(STABLE_DRAW_DAILY)
  })

  it("馬廄彈窗與主城入口", () => {
    expect(stablePanel).toContain('data-ui-id="stable_panel"')
    expect(stablePanel).toContain("stable_upgrade")
    expect(stablePanel).toContain("stable_draw")
    expect(stablePanel).toContain("Lv.3 解鎖騎兵徵兵")
    expect(cityScreen).toContain('message === "MOCK_馬廐"')
    expect(cityScreen).toContain("<StablePanel")
  })
})

describe("WP-37B-1 左下角 HUD 精準 Grid", () => {
  it("武將槽依欄高成正方形、縫 3px，nowrap＋hidden", () => {
    expect(leftPanel).toContain('data-ui-id="left_war_grid"')
    expect(leftPanel).toContain('data-ui-id="left_slot_sizer"')
    expect(leftPanel).toContain('containerType: "size"')
    expect(leftPanel).toContain("const SLOT_SEAM = 3")
    expect(leftPanel).toContain("calc((100cqh - ${SLOT_SEAM * 3}px) / 4)")
    expect(leftPanel).toContain("gap: SLOT_SEAM")
    expect(leftPanel).toContain('alignSelf: "stretch"')
    expect(leftPanel).toContain('gridTemplateRows: "repeat(4, 1fr)"')
    expect(leftPanel).toContain('whiteSpace: "nowrap"')
    expect(leftPanel).toContain("overflow: \"hidden\"")
    expect(leftPanel).not.toContain("GENERAL_SLOT")
    expect(leftPanel).not.toContain('justifyContent: "space-between"')
    expect(leftPanel).not.toContain('gridTemplateColumns: "40px 1fr"')
    expect(leftPanel).not.toContain('alignSelf: "start"')
    expect(leftPanel).not.toContain("repeat(4, 40px)")
  })

  it("4 個 1:1 頭像槽填滿格子、LV 角標、選中高亮、空槽？", () => {
    expect(leftPanel).toContain('width: "100%"')
    expect(leftPanel).toContain('height: "100%"')
    expect(leftPanel).toContain("<Portrait")
    expect(leftPanel).toContain("fill")
    expect(leftPanel).not.toContain("GENERAL_SLOT")
    expect(leftPanel).not.toContain("width: 40")
    expect(leftPanel).not.toContain("height: 40")
    expect(leftPanel).toContain("left_slot_lv_")
    expect(leftPanel).toContain("未開啟")
    expect(leftPanel).toContain("LV.")
    expect(leftPanel).toContain('?')
    expect(leftPanel).toContain("STYLE.complete")
  })

  it("右欄：名／技能裝備／兵力題／兩欄兵力，神獸橫跨，數字 tabular-nums", () => {
    expect(leftPanel).toContain("left_general_name")
    expect(leftPanel).toContain("left_general_exp")
    expect(leftPanel).toContain("left_general_status")
    expect(leftPanel).toContain("left_btn_skill")
    expect(leftPanel).toContain("left_btn_equip")
    expect(leftPanel).toContain("left_troop_title")
    expect(leftPanel).toContain("left_troop_matrix")
    expect(leftPanel).toContain("fontVariantNumeric: \"tabular-nums\"")
    expect(leftPanel).toContain('gridColumn: spanFull ? "1 / -1" : undefined')
    expect(leftPanel).not.toContain("⊕ 補充")
    expect(leftPanel).not.toContain("left_btn_roster")
  })

  it("左上方君主／資源列完全未動（資源列與君主區 id 仍在）", () => {
    expect(leftPanel).toContain("MOCK_選將:")
    expect(leftPanel).toContain("MOCK_招賢")
    expect(leftPanel).toContain("res_coin")
    expect(leftPanel).toContain("領俸祿")
  })
})
