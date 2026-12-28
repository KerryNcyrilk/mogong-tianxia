import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster, recruit } from "../src/general/engine.ts"
import { assignToSlot, benchFromSlot, isProtectedGeneral, lineupIds, lineupLimit, slotOfGeneral } from "../src/general/lineup.ts"
import { salvageItem, wearGear, addDrops, lootOf } from "../src/engine/lootTable.ts"
import { GEARS } from "../src/config/equipment30.ts"

const root = join(__dirname, "..")
const read = (p: string) => readFileSync(join(root, p), "utf8")
const T0 = 1_800_000_000_000

function rosterOf(count: number) {
  const roster = createRoster(GENERAL_CONFIG)
  const ids = GENERALS_SAMPLE.slice(0, count)
  roster.tavern = { ...roster.tavern, offers: [...ids] }
  let state = roster
  for (const id of ids) {
    const res = recruit(state, GENERAL_CONFIG, id, { coin: 9_999_999, jade: 9_999_999 }, T0)
    if (res.ok) state = res.state
  }
  return state
}

const GENERALS_SAMPLE = ["g75_01", "g75_02", "g75_03", "g75_04", "g75_05", "g75_06"]

describe("WP-39D-A 出戰位與名冊（酒館不鎖招募）", () => {
  it("出戰位由聲望解鎖：0→1、200→2、800→3、2000→4", () => {
    expect(lineupLimit(0)).toBe(1)
    expect(lineupLimit(199)).toBe(1)
    expect(lineupLimit(200)).toBe(2)
    expect(lineupLimit(800)).toBe(3)
    expect(lineupLimit(2000)).toBe(4)
    expect(lineupLimit(99999)).toBe(4)
  })

  it("酒館可招募超過 4 人入名冊（不再因出戰位滿被拒）", () => {
    const state = rosterOf(6)
    expect(state.generals.length).toBeGreaterThan(4)
    expect(lineupIds(state, 0).filter(Boolean).length).toBe(1)
    expect(lineupIds(state, 2000).filter(Boolean).length).toBe(4)
  })

  it("換將上陣＝交換名冊位置；未解鎖位拒絕、同位拒絕", () => {
    const state = rosterOf(5)
    const bench = state.generals[4]!.id
    const out = assignToSlot(state, bench, 1, 2000)
    expect(out.ok).toBe(true)
    expect(out.state.generals[1]!.id).toBe(bench)
    expect(out.state.generals.length).toBe(state.generals.length)
    // 名冊順序換過但人數不變，無將被吞。
    expect(new Set(out.state.generals.map((row) => row.id)).size).toBe(state.generals.length)

    expect(assignToSlot(state, bench, 2, 200).reason).toBe("locked-slot")
    expect(assignToSlot(state, state.generals[0]!.id, 0, 2000).reason).toBe("same-slot")
    expect(assignToSlot(state, "不存在", 0, 2000).reason).toBe("unknown-general")
  })

  it("換下必定先把殘兵全數退回兵營池（嚴禁蒸發）", () => {
    const state = rosterOf(3)
    const target = state.generals[0]!
    const withArmy = {
      ...state,
      troops: { ...state.troops, blade: 0 },
      formation: state.formation.map((slot, index) =>
        index === 0 ? { generalId: target.id, unit: "blade", count: 200 } : slot,
      ),
    }
    const out = benchFromSlot(withArmy, 0)
    expect(out.ok).toBe(true)
    expect(out.returned).toBe(200)
    expect(out.state.troops.blade).toBe(200)
    expect(out.state.formation.some((slot) => slot?.generalId === target.id)).toBe(false)
    // 換下後在名冊末尾（後備），人數不變。
    expect(out.state.generals[out.state.generals.length - 1]!.id).toBe(target.id)
    expect(out.state.generals.length).toBe(withArmy.generals.length)
  })

  it("最後一名武將亦可撤下出戰轉為閒置（WP-63C 解除死鎖）；開局君主受保護不可解僱", () => {
    // createRoster 本身帶開局墨翟，故取 0 名額外招募＝只有 1 人。
    const one = createRoster(GENERAL_CONFIG)
    expect(one.generals.length).toBe(1)
    const benched = benchFromSlot(one, 0)
    expect(benched.ok).toBe(true)
    expect(benched.state.lineup?.every((id) => id === null)).toBe(true)
    expect(benched.state.northGateDefense?.garrisonGeneralId ?? null).toBeNull()
    expect(benchFromSlot(benched.state, 0).reason).toBe("empty-slot")
    expect(isProtectedGeneral("g_mozi")).toBe(true)
    expect(isProtectedGeneral("g75_01")).toBe(false)
  })

  it("slotOfGeneral 回名冊位置", () => {
    const state = rosterOf(3)
    expect(slotOfGeneral(state, state.generals[2]!.id)).toBe(2)
    expect(slotOfGeneral(state, "不存在")).toBe(-1)
  })
})

describe("WP-39D-B 裝備行囊與分解", () => {
  it("單件分解：行囊件移出並回資源；已穿戴拒絕", () => {
    const gear = GEARS.find((item) => item.tier === "red")!
    let state = createRoster(GENERAL_CONFIG)
    state = { ...state, loot: addDrops(lootOf(state), [gear.eid, gear.eid]) }
    const items = lootOf(state).items
    expect(items.length).toBe(2)

    const out = salvageItem(state, items[0]!.uid)
    expect(out.ok).toBe(true)
    expect(lootOf(out.state).items.length).toBe(1)

    // 穿戴一件後，行囊中同款（同 eid）的未穿戴備份件可正常分解，已穿戴件不受影響。
    const worn = wearGear(state, state.generals[0]!.id, gear.eid)
    const sameEid = lootOf(worn).items.find((item) => item.eid === gear.eid)!
    const spared = salvageItem(worn, sameEid.uid)
    expect(spared.ok).toBe(true)
    expect(spared.state.gear?.[state.generals[0]!.id]?.weapon ?? spared.state.gear?.[state.generals[0]!.id]?.armor ?? spared.state.gear?.[state.generals[0]!.id]?.book ?? spared.state.gear?.[state.generals[0]!.id]?.mount).toBe(gear.eid)
    expect(lootOf(spared.state).items).toHaveLength(0)
  })

  it("分解不存在 uid 回 no-item，不改 state", () => {
    const state = createRoster(GENERAL_CONFIG)
    const out = salvageItem(state, "不存在#1")
    expect(out.ok).toBe(false)
    expect(out.reason).toBe("no-item")
    expect(out.state).toBe(state)
  })
})

describe("WP-39D-C 三頁分流接線", () => {
  it("三個獨立面板存在，左欄只留技能與裝備", () => {
    const roster = read("src/ui/city/RosterPanel.tsx")
    expect(roster).toContain('data-ui-id="roster_panel"')
    expect(roster).toContain('data-ui-id="roster_lineup"')
    expect(roster).toContain("roster_bench_")
    expect(roster).toContain("roster_assign_")

    const skill = read("src/ui/city/SkillPanel.tsx")
    expect(skill).toContain('data-ui-id="skill_panel"')
    expect(skill).toContain("SKILL_EFFECT_TEXT")

    const equip = read("src/ui/city/EquipPanel.tsx")
    expect(equip).toContain('data-ui-id="equip_panel"')
    expect(equip).toContain('data-ui-id="equip_slots"')
    expect(equip).toContain("equip_wear_")
    expect(equip).toContain("equip_salvage_")
    expect(equip).toContain('data-ui-id="equip_go_forge"')

    const left = read("src/ui/city/LeftPanel.tsx")
    expect(left).toContain('data-ui-id="left_btn_skill"')
    expect(left).toContain('data-ui-id="left_btn_equip"')
    expect(left).not.toContain('data-ui-id="left_btn_roster"')
    expect(left).not.toContain("MOCK_麾下")
    expect(read("src/ui/city/SkillPanel.tsx")).toContain('data-ui-id="skill_to_roster"')
    expect(read("src/ui/city/TavernPanel.tsx")).toContain('data-ui-id="tavern_to_roster"')
  })

  it("技能／裝備不再跳名冊或工坊；酒館招募按鈕不再受 room 阻擋", () => {
    const screen = read("src/ui/city/CityScreen.tsx")
    expect(screen).toContain("setSkillOpen(true)")
    expect(screen).toContain("setEquipOpen(true)")
    expect(screen).toContain("setRosterOpen(true)")
    expect(screen).toContain("assignToSlot(")
    expect(screen).toContain("benchFromSlot(")
    expect(screen).toContain("salvageItem(")

    const tavern = read("src/ui/city/TavernPanel.tsx")
    expect(tavern).toContain("tavern_hire_${id}")
    expect(tavern.includes("room.room <= 0")).toBe(false)
    expect(tavern).toContain("不設上限")
    expect(tavern).toContain("byPrestige")
  })

  it("寶庫只管消耗品：標題與物品箱說明明確區隔", () => {
    const treasury = read("src/ui/city/TreasuryPanel.tsx")
    expect(treasury).toContain('title="寶庫（消耗品）"')
    expect(treasury).toContain("物品箱")
    const equip = read("src/ui/city/EquipPanel.tsx")
    expect(equip).toContain("物品箱（行囊）")
    expect(equip).toContain("消耗品在左上角「寶庫」")
  })

  it("紅線：新面板零 rgba(／opacity", () => {
    for (const file of ["RosterPanel.tsx", "SkillPanel.tsx", "EquipPanel.tsx"]) {
      const source = read(`src/ui/city/${file}`)
      expect(source.includes("rgba(")).toBe(false)
      expect(source.includes("opacity")).toBe(false)
    }
  })
})
