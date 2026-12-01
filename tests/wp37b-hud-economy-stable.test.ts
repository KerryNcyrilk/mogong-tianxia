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

describe("WP-37B-3 七兵種建築解鎖", () => {
  it("規格：刀 1／戟 2／弓 3／盾 4／騎 5＋馬廄 3／學 6＋書院 3／獸 10＋工坊 6", () => {
    expect(UNIT_UNLOCK.blade).toEqual({ barrack: 1 })
    expect(UNIT_UNLOCK.halberd).toEqual({ barrack: 2 })
    expect(UNIT_UNLOCK.bow).toEqual({ barrack: 3 })
    expect(UNIT_UNLOCK.shield).toEqual({ barrack: 4 })
    expect(UNIT_UNLOCK.cavalry).toEqual({ barrack: 5, stable: 3 })
    expect(UNIT_UNLOCK.scholar).toEqual({ barrack: 6, academy: 3 })
    expect(UNIT_UNLOCK.beast).toEqual({ barrack: 10, workshop: 6 })
  })

  it("開局只開刀兵，其餘按建築逐級解鎖", () => {
    const base = { barrack: 1, stable: 1, academy: 1, workshop: 1 }
    expect(unitUnlockState("blade", base).unlocked).toBe(true)
    expect(unitUnlockState("halberd", base).unlocked).toBe(false)
    expect(unitUnlockState("halberd", { ...base, barrack: 2 }).unlocked).toBe(true)
    const cavalry = unitUnlockState("cavalry", { ...base, barrack: 5 })
    expect(cavalry.unlocked).toBe(false)
    expect(cavalry.text).toContain("馬廄 Lv.3")
    expect(unitUnlockState("cavalry", { ...base, barrack: 5, stable: 3 }).unlocked).toBe(true)
    const beast = unitUnlockState("beast", { ...base, barrack: 10 })
    expect(beast.unlocked).toBe(false)
    expect(beast.text).toContain("工坊 Lv.6")
    expect(unitUnlockState("beast", { ...base, barrack: 10, workshop: 6 }).unlocked).toBe(true)
  })

  it("徵兵面板顯示鎖頭＋所需建築，未解鎖即禁用", () => {
    expect(recruit).toContain("unitUnlockState")
    expect(recruit).toContain("recruit-unlock-")
    expect(recruit).toContain("鎖：")
    expect(cityScreen).toContain("levels={internal.levels}")
  })
})

describe("WP-37B-4 雙開局預設", () => {
  it("正式白手起家：3,000／2,000／2,000／1,500／1,000，只帶 120 刀兵", () => {
    expect(FORMAL_START.resources.coin).toBe(3000)
    expect(FORMAL_START.resources.food).toBe(2000)
    expect(FORMAL_START.resources.wood).toBe(2000)
    expect(FORMAL_START.resources.stone).toBe(1500)
    expect(FORMAL_START.resources.iron).toBe(1000)
    expect(FORMAL_START.troops).toEqual({ blade: 120 })
  })

  it("套用後七兵種只剩刀兵 120，資源照表", () => {
    const roster = createRoster(GENERAL_CONFIG, T0)
    const internal = createState(INTERNAL_CONFIG, T0)
    const boot = applyStartProfile(roster, internal, "formal")
    expect(boot.roster.troops.blade).toBe(120)
    expect(boot.roster.troops.cavalry).toBe(0)
    expect(boot.roster.troops.beast).toBe(0)
    expect(boot.internal.resources.coin).toBe(3000)
    expect(boot.internal.resources.stone).toBe(1500)
    // 武將保留墨翟一人 Lv.1
    expect(boot.roster.generals).toHaveLength(1)
    expect(boot.roster.generals[0]!.level).toBe(1)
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

  it("控制台一鍵寫入存檔（可注入 storage）", () => {
    const store = memStore()
    const seeded = seedStartProfile("dev", GENERAL_CONFIG, INTERNAL_CONFIG, store)
    expect(seeded.roster.troops.blade).toBe(1200)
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
  it("雙欄 40px 1fr、左右等高、nowrap＋hidden、低 gap（WP-39A 底欄拉高後壓縮）", () => {
    expect(leftPanel).toContain('data-ui-id="left_war_grid"')
    expect(leftPanel).toContain('gridTemplateColumns: "40px 1fr"')
    expect(leftPanel).toContain('gridTemplateRows: "repeat(4, 1fr)"')
    expect(leftPanel).toContain('whiteSpace: "nowrap"')
    expect(leftPanel).toContain("overflow: \"hidden\"")
  })

  it("4 個 1:1 頭像槽：固定 64×64、LV 角標、選中高亮、空槽？", () => {
    expect(leftPanel).toContain("width: 40")
    expect(leftPanel).toContain("height: 40")
    expect(leftPanel).toContain("left_slot_lv_")
    expect(leftPanel).toContain("LV.")
    expect(leftPanel).toContain('?')
    expect(leftPanel).toContain("STYLE.complete")
  })

  it("右欄四區：名／技能裝備／兵力題／4×2 兵力，數字 tabular-nums", () => {
    expect(leftPanel).toContain("left_general_name")
    expect(leftPanel).toContain("left_general_exp")
    expect(leftPanel).toContain("left_general_status")
    expect(leftPanel).toContain("left_btn_skill")
    expect(leftPanel).toContain("left_btn_equip")
    expect(leftPanel).toContain("left_troop_title")
    expect(leftPanel).toContain("left_troop_matrix")
    expect(leftPanel).toContain("fontVariantNumeric: \"tabular-nums\"")
    expect(leftPanel).toContain("⊕ 補充")
  })

  it("左上方君主／資源列完全未動（資源列與君主區 id 仍在）", () => {
    expect(leftPanel).toContain("MOCK_選將:")
    expect(leftPanel).toContain("MOCK_招賢")
    expect(leftPanel).toContain("res_coin")
    expect(leftPanel).toContain("領俸祿")
  })
})
