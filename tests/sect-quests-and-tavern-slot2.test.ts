import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { claimableQuests, type QuestContext } from "../src/config/questsAndSiege.ts"
import {
  buildProgressionInput,
  generalSlotUnlockInfo,
  unlockedGeneralSlots,
} from "../src/config/progression.ts"
import { SectPanel } from "../src/ui/city/SectPanel.tsx"
import { INTERNAL_CONFIG } from "../src/internal/config.ts"
import { createState } from "../src/internal/engine.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"
import { createRoster } from "../src/general/engine.ts"

const baseCtx: QuestContext = {
  govLevel: 1,
  levels: {},
  clearedStages: [],
  troops: 0,
  generals: 1,
  techTotal: 0,
  forgeMax: 0,
}

const completedRoster = () => ({
  ...createRoster(GENERAL_CONFIG, 1_800_000_000_000),
  tutorial: { step: 10 as const, completed: true, skipped: false, claimedSteps: [] },
})

describe("墨門卷宗嚴格順序解鎖（Bug #1）", () => {
  it("Q07 未完成時，即使 Q09／Q12／Q19／Q20 已達成條件也不得提前可領", () => {
    const claimed = ["Q01", "Q02", "Q03", "Q04", "Q05", "Q06"]
    const ctx: QuestContext = {
      ...baseCtx,
      govLevel: 3, // Q19 條件達成
      levels: { farm: 1, forest: 1, quarry: 1, house: 1, drill: 1, workshop: 1, mine: 1 }, // Q09/Q11/Q12 達成，Q07(house>=2) 未達成
      clearedStages: ["s_yecun", "s_shankou"], // Q06/Q10 達成
      troops: 200, // Q20 條件達成
      generals: 2, // Q08 達成
    }
    expect(claimableQuests(claimed, ctx)).toEqual([])
  })

  it("完成 Q07 後依序推進邊界，於下一個未完成卷宗 Q10 處阻斷 Q19／Q20", () => {
    const claimed = ["Q01", "Q02", "Q03", "Q04", "Q05", "Q06"]
    const ctx: QuestContext = {
      ...baseCtx,
      govLevel: 3,
      levels: { farm: 1, forest: 1, quarry: 1, house: 2, drill: 1, workshop: 1, mine: 1 },
      clearedStages: ["s_yecun"], // Q10(s_shankou) 未達成
      troops: 200,
      generals: 2,
    }
    expect(claimableQuests(claimed, ctx).map((quest) => quest.id)).toEqual(["Q07", "Q08", "Q09"])
    expect(claimableQuests([...claimed, "Q07"], ctx).map((quest) => quest.id)).toEqual(["Q08", "Q09"])
    expect(claimableQuests([...claimed, "Q07", "Q08", "Q09"], ctx)).toEqual([])
  })

  it("舊存檔若亂序已領 Q08 但 Q07 未完成，仍阻斷後續卷宗提前亮紅", () => {
    const claimed = ["Q01", "Q02", "Q03", "Q04", "Q05", "Q06", "Q08"]
    const ctx: QuestContext = {
      ...baseCtx,
      govLevel: 3,
      levels: { farm: 1, forest: 1, quarry: 1, house: 1, drill: 1, workshop: 1, mine: 1 },
      clearedStages: ["s_yecun", "s_shankou"],
      troops: 200,
      generals: 2,
    }
    expect(claimableQuests(claimed, ctx)).toEqual([])
  })

  it("SectPanel：Q07 未成時無待領列、Q20 進度格維持未達提示，且不顯示原始 Q 編號", () => {
    const ctx: QuestContext = {
      ...baseCtx,
      govLevel: 3,
      levels: { farm: 1, forest: 1, quarry: 1, house: 1, drill: 1, workshop: 1, mine: 1 },
      clearedStages: ["s_yecun", "s_shankou"],
      troops: 200,
      generals: 2,
    }
    const html = renderToStaticMarkup(
      createElement(SectPanel, {
        ctx,
        claimed: ["Q01", "Q02", "Q03", "Q04", "Q05", "Q06"],
        onClaim: () => {},
        onGo: () => {},
        onClose: () => {},
      }),
    )
    expect(html).not.toContain('data-ui-id="sect_ready"')
    expect(html).toContain('data-quest-step="7" data-quest-state="current"')
    expect(html).toContain('data-quest-step="12" data-quest-state="locked"')
    expect(html).toContain('title="第 12 卷 · 擴軍備戰（完成前置卷宗後開啟）"')
    expect(html).toContain("第 7 卷")
    expect(html).not.toContain(">Q07<")
    expect(html).not.toContain(">Q20<")
    for (const uiId of [
      "sect_panel",
      "sect_drag",
      "sect_pin",
      "sect_reset_pos",
      "sect_collapse",
      "sect_close",
      "sect_current",
      "sect_progress",
      "sect_go",
    ]) {
      expect(html).toContain(`data-ui-id="${uiId}"`)
    }
  })

  it("SectPanel：舊存檔已領之未來卷宗保留金色已入卷；待領列顯示卷序中文並保留 sect_claim_* ID", () => {
    const ctx: QuestContext = {
      ...baseCtx,
      govLevel: 3,
      levels: { farm: 1, forest: 1, quarry: 1, house: 2, drill: 1 },
      clearedStages: ["s_yecun", "s_shankou"],
      troops: 200,
      generals: 2,
    }
    const html = renderToStaticMarkup(
      createElement(SectPanel, {
        ctx,
        claimed: ["Q01", "Q02", "Q03", "Q04", "Q05", "Q06", "Q07", "Q08", "Q09", "Q10", "Q18"],
        onClaim: () => {},
        onGo: () => {},
        onClose: () => {},
      }),
    )
    expect(html).toContain('data-ui-id="sect_ready"')
    expect(html).toContain('data-ui-id="sect_claim_Q19"')
    expect(html).toContain('data-ui-id="sect_claim_Q20"')
    expect(html).toContain("卷拾壹")
    expect(html).toContain("卷拾貳")
    expect(html).not.toContain(">Q19<")
    expect(html).not.toContain(">Q20<")
    expect(html).toContain('data-quest-step="20" data-quest-state="claimed"')
    expect(html).toContain('data-quest-step="11" data-quest-state="ready"')
    expect(html).toContain('data-quest-step="12" data-quest-state="ready"')
  })
})

describe("酒館缺鍵正規化與第 2 武將位解鎖（Bug #4）", () => {
  it("buildProgressionInput：levels 省略 tavern 時正規化為 1 且不改寫原物件，官府 Lv.3 解鎖第 2 位", () => {
    const originalLevels = { gov: 3, barrack: 1 }
    const internal = { ...createState(INTERNAL_CONFIG, 1_800_000_000_000), levels: originalLevels }
    const input = buildProgressionInput(internal, completedRoster(), 0, false)
    expect(originalLevels).toEqual({ gov: 3, barrack: 1 })
    expect(input.levels?.tavern).toBe(1)
    expect(generalSlotUnlockInfo(2, input).unlocked).toBe(true)
    expect(unlockedGeneralSlots(input)).toBe(2)

    const lv4 = buildProgressionInput({ ...internal, levels: { gov: 4 } }, completedRoster(), 0, false)
    expect(unlockedGeneralSlots(lv4)).toBe(3)

    const lv5 = buildProgressionInput({ ...internal, levels: { gov: 5 } }, completedRoster(), 0, false)
    expect(unlockedGeneralSlots(lv5)).toBe(4)
  })

  it("buildProgressionInput：顯式 tavern: 0 維持 0，第 2 武將位仍鎖定（預留空地建置 PR）", () => {
    const internal = { ...createState(INTERNAL_CONFIG, 1_800_000_000_000), levels: { gov: 3, tavern: 0 } }
    const input = buildProgressionInput(internal, completedRoster(), 0, false)
    expect(input.levels?.tavern).toBe(0)
    const slot2 = generalSlotUnlockInfo(2, input)
    expect(slot2.unlocked).toBe(false)
    expect(slot2.reason).toContain("建成酒館")
    expect(unlockedGeneralSlots(input)).toBe(1)
  })

  it("官府未滿 Lv.3 時即使省略 tavern 正規化為 1，第 2 位仍維持鎖定", () => {
    const internal = { ...createState(INTERNAL_CONFIG, 1_800_000_000_000), levels: { gov: 2 } }
    const input = buildProgressionInput(internal, completedRoster(), 0, false)
    expect(input.levels?.tavern).toBe(1)
    expect(generalSlotUnlockInfo(2, input).unlocked).toBe(false)
    expect(unlockedGeneralSlots(input)).toBe(1)
  })
})
