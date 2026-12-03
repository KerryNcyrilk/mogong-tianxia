import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { MARCH_MS_PER_CELL, MARCH_TAIL_MS, marchPath, marchPose } from "../src/vfx/march.ts"
import { STAGE_MODIFIERS, victoryLine } from "../src/config/stageModifiers.ts"
import { moveEvent, VFX_TIMING } from "../src/ui/battle/vfx.ts"

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")

describe("WP-44 ①：逐格補間行軍", () => {
  it("曼哈頓折線：先橫後縱，含起終點，steps = 格數", () => {
    const plan = marchPath({ x: 2, y: 3 }, { x: 5, y: 1 })
    expect(plan.waypoints).toEqual([
      { x: 2, y: 3 },
      { x: 3, y: 3 },
      { x: 4, y: 3 },
      { x: 5, y: 3 },
      { x: 5, y: 2 },
      { x: 5, y: 1 },
    ])
    expect(plan.steps).toBe(5)
    expect(plan.totalMs).toBe(5 * MARCH_MS_PER_CELL + MARCH_TAIL_MS)
  })

  it("原地移動只得一點、零時長", () => {
    const plan = marchPath({ x: 1, y: 1 }, { x: 1, y: 1 })
    expect(plan.waypoints).toHaveLength(1)
    expect(plan.steps).toBe(0)
    expect(plan.totalMs).toBe(0)
    expect(marchPose(plan, 0).done).toBe(true)
  })

  it("時間推進＝位置單調向前，唔會跳格", () => {
    const plan = marchPath({ x: 0, y: 0 }, { x: 3, y: 0 })
    let previous = -1
    for (let t = 0; t <= plan.totalMs; t += 10) {
      const pose = marchPose(plan, t)
      const travelled = pose.x + pose.y
      expect(travelled).toBeGreaterThanOrEqual(previous)
      previous = travelled
      expect(pose.x).toBeGreaterThanOrEqual(0)
      expect(pose.x).toBeLessThanOrEqual(3)
    }
    const end = marchPose(plan, plan.totalMs)
    expect(end.x).toBe(3)
    expect(end.done).toBe(true)
    expect(end.moving).toBe(false)
  })

  it("踏步彈跳向上、煙塵 0–1、每格一次起落", () => {
    const plan = marchPath({ x: 0, y: 0 }, { x: 2, y: 0 })
    const samples = Array.from({ length: 24 }, (_, index) => marchPose(plan, (index / 24) * plan.totalMs, "cavalry"))
    for (const pose of samples) {
      expect(pose.bounceY).toBeLessThanOrEqual(0)
      expect(pose.dust).toBeGreaterThanOrEqual(0)
      expect(pose.dust).toBeLessThanOrEqual(1)
    }
    // 每格中段離地最高：第 0 格半步位 bounce 最負。
    const mid = marchPose(plan, MARCH_MS_PER_CELL * 0.5, "cavalry")
    expect(mid.bounceY).toBeLessThan(marchPose(plan, 4, "cavalry").bounceY)
    expect(mid.stepIndex).toBe(0)
  })

  it("移動事件生命期蓋過整段行軍（否則 prune 會剪斷）", () => {
    const from = { x: 0, y: 0 }
    const to = { x: 6, y: 3 }
    const event = moveEvent(from, to, 1, 0)
    const plan = marchPath(from, to)
    expect(event.lifeMs).toBeGreaterThanOrEqual(plan.totalMs)
    expect(event.lifeMs).toBeGreaterThan(VFX_TIMING.trailMs)
  })
})

describe("WP-44 ②：S5 開闊平原／S10 王師護盾一致性", () => {
  it("S5 已掛上開闊平原（騎兵移動 +1）", () => {
    const s5 = STAGE_MODIFIERS.s_xianyang
    expect(s5.affix.effect).toBe("openPlain")
    expect(s5.affix.label).toBe("開闊平原")
    expect(s5.affix.value).toBe(1)
    expect(s5.affix.note).toContain("騎兵")
  })

  it("board.effectiveMove 讀 openPlain（騎兵 +value）", () => {
    const board = read("src/combat/board.ts")
    expect(board).toContain('rule.affix.effect === "openPlain"')
    expect(board).toContain("move += rule.affix.value ?? 1")
  })

  it("S10 詞綴與勝利條件同源、文案無矛盾", () => {
    const s10 = STAGE_MODIFIERS.s_moshou
    expect(s10.affix.label).toBe("王師護盾")
    expect(s10.affix.effect).toBe("royalShield")
    expect(s10.victory.kind).toBe("hold")
    expect(s10.victory.rounds).toBe(6)
    expect(victoryLine(s10.victory)).toBe("堅守 6 回合")
    expect(s10.victory.label).toContain("堅守 6 回合")
    const map = read("src/ui/expedition/StageMap.tsx")
    expect(map).toContain("victoryLine(mod.victory)")
    expect(map).toContain("mod.affix.label")
  })
})

describe("WP-44 ③④：裝備圖示掃光／飛金起點", () => {
  it("已穿裝備與行囊裝備都有獨立圖示框兼掃光", () => {
    const panel = read("src/ui/city/EquipPanel.tsx")
    expect(panel).toContain("equip_slot_icon_${slot}")
    expect(panel).toContain("equip_item_icon_${item.uid}")
    const slotBlock = panel.slice(panel.indexOf("equip_slot_icon_${slot}"), panel.indexOf("equip_slot_icon_${slot}") + 900)
    expect(slotBlock).toContain("<SheenSweep")
    const itemBlock = panel.slice(panel.indexOf("equip_item_icon_${item.uid}"), panel.indexOf("equip_item_icon_${item.uid}") + 900)
    expect(itemBlock).toContain("<SheenSweep")
  })

  it("飛金起點改由 click 當刻節點量度", () => {
    const juice = read("src/vfx/JuiceLayer.tsx")
    expect(juice).toContain("export function centerOfNode")
    expect(juice).toContain("getBoundingClientRect")
    const city = read("src/ui/city/CityScreen.tsx")
    expect(city).toContain("centerOfNode(origin)")
    expect(city).toContain("claimDailySalary(origin")
    const dialog = read("src/ui/city/UpgradeDialog.tsx")
    expect(dialog).toContain("onClaimSalary?.(event.currentTarget)")
    expect(dialog).toContain("onCollectTax?.(event.currentTarget)")
  })
})
