import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import * as mod from "../src/config/stageModifiers.ts"

const read = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8")

describe("WP-60B ② S1–S10 逐關解鎖", () => {
  it("StageMap 以「前一關已通關」判定解鎖，首關恆開", () => {
    const src = read("ui/expedition/StageMap.tsx")
    expect(src).toContain("file.stages.map((stage, stageIndex)")
    expect(src).toContain("stageIndex === 0")
    expect(src).toContain('roster?.clearedStages?.includes(prev?.id ?? "")')
    expect(src).toContain("isTestUnlockAll()")
    expect(src).toContain("通關〈")
    expect(src).toContain("data-stage-locked")
  })

  it("未解鎖關卡：按鈕停用且文案為「通關〈上一關名〉後解鎖」", () => {
    const src = read("ui/expedition/StageMap.tsx")
    expect(src).toContain("disabled={!ready || !unlocked}")
    expect(src).toContain("{unlocked ? \"立即出戰\" : lockText}")
    expect(src).toContain("unlocked ? pickOrAsk(stage.id) : undefined")
  })

  it("僅「測試全開」可跳關；正常存檔必須逐關推進", () => {
    const src = read("ui/city/CityScreen.tsx")
    expect(src).toContain("isTestUnlockAll")
  })
})

describe("WP-60B ③ 兵馬未足改比對敵軍總兵量", () => {
  it("以關卡敵軍總兵量為門檻，含 0 兵", () => {
    const src = read("ui/expedition/StageMap.tsx")
    expect(src).toContain("stage.enemy.reduce((sum, draft) => sum + draft.count, 0)")
    expect(src).toContain("ours <= 0 || ours < enemyTotal")
    expect(src).not.toContain("cap * 0.3")
  })

  it("彈窗刪去「現時總帶兵 X／上限 Y，不足三成」數字行，只留勸補兵文案", () => {
    const src = read("ui/expedition/StageMap.tsx")
    expect(src).not.toContain("不足三成")
    expect(src).not.toContain("上限 ${army.cap}")
    expect(src).toContain("兵少則陣虛，先行補兵較穩妥；仍要出戰亦可，惟傷亡自負。")
    expect(src).toContain('data-ui-id="stage_troop_go_drill"')
    expect(src).toContain('data-ui-id="stage_troop_force_go"')
  })
})

describe("WP-60B ④ 舊文案清理與上限公式", () => {
  it("S3 秦營改全殲，不再提神獸／學者", () => {
    const table = (mod as unknown as { STAGE_MODIFIERS: Record<string, unknown> }).STAGE_MODIFIERS ?? mod
    const s3 = (table as Record<string, { victory: { kind: string; label: string }; recommend: string }>).s_qinying

    expect(s3.victory.kind).toBe("rout")
    expect(s3.victory.label).not.toContain("神獸")
    expect(s3.recommend).not.toContain("學者")
  })

  it("帶兵上限改走校場曲線（統 16 由 4,480 降為 1,120）", () => {
    const src = read("config/generals2009.ts")
    expect(src).toContain("export function schoolTotalCap")
    const engine = read("general/engine.ts")
    expect(engine).toContain("schoolTotalCap(stats2009(record, config).cmd, drillLevel)")
    expect(engine).not.toContain("totalCommandCap(stats2009")
  })

  it("克制建議只推已解鎖兵種", () => {
    const src = read("config/battleCompare.ts")
    expect(src).toContain("unlocked?: ReadonlySet<string>")
    expect(src).toContain("尚未解鎖，先以刀兵正面推進")
  })
})
