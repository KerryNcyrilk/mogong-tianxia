/**
 * WP-39B：徵兵按時間比例取消 ＋ 寶塔木框雙欄重設（清除英文兵種名）。
 */
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { planRecruitCancel, pushRecruitQueue, resetRecruitQueueForTest, cancelRecruitJob, listRecruitQueue } from "../src/config/recruitQueue.ts"
import { TOWER_FLOORS, towerFloor } from "../src/config/scenic.ts"
import { GENERAL_CONFIG } from "../src/general/config.ts"

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8")
const screen = read("../src/ui/city/CityScreen.tsx")
const bottom = read("../src/ui/city/BottomBar.tsx")
const scenic = read("../src/ui/city/ScenicPanel.tsx")

const job = (men: number, seconds: number, startedAt = 0) => ({
  id: "rq_t",
  unit: "blade",
  men,
  drillLevel: 1,
  seconds,
  startedAt,
  status: "building" as const,
  cost: { coin: 300, food: 120, iron: 40 },
})

describe("WP-39B-1 徵兵按時間比例取消", () => {
  it("0%：全數退費、零入列", () => {
    const plan = planRecruitCancel(job(100, 100), 0)
    expect(plan.completed).toBe(0)
    expect(plan.remaining).toBe(100)
    expect(plan.refundRatio).toBe(1)
    expect(plan.progress).toBe(0)
  })

  it("50%：入列 50、退一半", () => {
    const plan = planRecruitCancel(job(100, 100), 50_000)
    expect(plan.completed).toBe(50)
    expect(plan.remaining).toBe(50)
    expect(plan.refundRatio).toBe(0.5)
  })

  it("99%：入列 99、只退 1%", () => {
    const plan = planRecruitCancel(job(100, 100), 99_000)
    expect(plan.completed).toBe(99)
    expect(plan.remaining).toBe(1)
    expect(plan.refundRatio).toBeCloseTo(0.01, 6)
  })

  it("邊界：0 秒建造工時、超時、負時間都不會出現負數或超出", () => {
    const zero = planRecruitCancel(job(80, 0), 10)
    expect(zero.progress).toBe(1)
    expect(zero.completed).toBe(80)
    expect(zero.remaining).toBe(0)
    const late = planRecruitCancel(job(80, 100), 999_999)
    expect(late.refundRatio).toBe(0)
    expect(late.completed).toBe(80)
    const before = planRecruitCancel(job(80, 100), -5000)
    expect(before.progress).toBe(0)
    expect(before.refundRatio).toBe(1)
  })

  it("退費＝實付 × 剩餘比例（刀幣／糧／鐵同口徑，零超退零蒸發）", () => {
    const plan = planRecruitCancel(job(100, 100), 25_000)
    const refund = {
      coin: Math.round(300 * plan.refundRatio),
      food: Math.round(120 * plan.refundRatio),
      iron: Math.round(40 * plan.refundRatio),
    }
    expect(refund).toEqual({ coin: 225, food: 90, iron: 30 })
    expect(refund.coin + Math.round(300 * (1 - plan.refundRatio))).toBe(300)
  })

  it("隊列：取消後即移除，該兵種可重新下單", () => {
    resetRecruitQueueForTest()
    const created = pushRecruitQueue("blade", 100, 1, 1, 0, 0, { coin: 300, food: 120 })
    expect(listRecruitQueue()).toHaveLength(1)
    const removed = cancelRecruitJob(created.id)
    expect(removed?.cost).toEqual({ coin: 300, food: 120 })
    expect(listRecruitQueue()).toHaveLength(0)
  })

  it("主城取消流程用 planRecruitCancel，入列受兵種上限約束", () => {
    expect(screen).toContain("const plan = planRecruitCancel(job)")
    expect(screen).toContain("const add = Math.min(plan.completed")
    // WP-53E：退費收攏成 refund()，同時覆蓋刀幣／糧／鐵／木／石／玉，並先過二次確認。
    expect(screen).toContain("const refund = (value?: number) => Math.round((value ?? 0) * plan.refundRatio)")
    expect(screen).toContain("refund(job.cost?.coin)")
    expect(screen).toContain("refund(job.cost?.food)")
    expect(screen).toContain("RecruitCancelConfirm")
    expect(bottom).toContain("取消·按比例退")
    expect(bottom).toContain("recruit_cancel_")
  })
})

describe("WP-39B-2 寶塔木框雙欄重設", () => {
  it("木框山水頂欄＋牌匾，雙欄 228px + 1fr", () => {
    expect(scenic).toContain('data-ui-id="tower_header"')
    expect(scenic).toContain('data-ui-id="tower_plaque"')
    expect(scenic).toContain("HUD.modalHeader")
    expect(scenic).toContain('gridTemplateColumns: "228px minmax(0, 1fr)"')
  })

  it("左欄 5 段塔階清單，狀態＝已通／可挑戰／未解鎖", () => {
    expect(scenic).toContain("Array.from({ length: 5 }")
    expect(scenic).toContain("tower_seg_")
    expect(scenic).toContain('data-state={cleared ? "cleared" : open ? "open" : "locked"}')
    expect(TOWER_FLOORS % 3 === 0 || TOWER_FLOORS === 15).toBe(true)
  })

  it("右欄詳情卡：敵軍繁中編制、首通聲望、玉鐵、幻影說明、挑戰／掃蕩", () => {
    expect(scenic).toContain('data-ui-id="tower_detail"')
    expect(scenic).toContain("unitName(draft.type)")
    expect(scenic).toContain("首通聲望")
    expect(scenic).toContain("幻影兵制")
    expect(scenic).toContain('data-ui-id="tower_fight"')
    expect(scenic).toContain('data-ui-id="tower_sweep"')
    expect(scenic).toContain("一鍵掃蕩（重複通關）")
  })

  it("零英文兵種殘留：舊表格 `${draft.count} ${draft.type}` 已移除", () => {
    expect(scenic).not.toContain("${draft.count} ${draft.type}")
    expect(scenic).not.toContain("<th style={th}>敵軍</th>")
    const names = ["刀兵", "戟兵", "弓兵", "盾兵", "騎兵", "學者", "神獸"]
    const troops = GENERAL_CONFIG.troops.map((row) => row.name)
    for (const name of names) expect(troops).toContain(name)
  })

  it("towerFloor 每層都有中文層名與敵軍編制", () => {
    for (let n = 1; n <= TOWER_FLOORS; n += 1) {
      const row = towerFloor(n)
      expect(row.name.length).toBeGreaterThan(0)
      expect(row.enemy.length).toBeGreaterThan(0)
      expect(row.enemy.every((draft) => draft.count > 0)).toBe(true)
    }
  })
})
