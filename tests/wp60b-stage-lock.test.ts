import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import * as mod from "../src/config/stageModifiers.ts"
import { isArmyUnderstrength } from "../src/config/battleCompare.ts"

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

describe("WP-60B ③ 兵馬未足改依推薦兵力與戰力對比判定", () => {
  it("StageMap 與 SanguoStageMap 皆改用共用 isArmyUnderstrength（推薦兵力＋stageCompare），不含舊三成上限", () => {
    for (const file of ["ui/expedition/StageMap.tsx", "ui/expedition/SanguoStageMap.tsx"]) {
      const src = read(file)
      expect(src).toContain("isArmyUnderstrength(")
      expect(src).toContain("recommendedTroops(")
      expect(src).toContain("stageCompare(")
      expect(src).not.toContain("cap * 0.3")
      expect(src).not.toContain("ours <= 0 || ours < enemyTotal")
    }
    expect(read("ui/expedition/SanguoStageMap.tsx")).toContain("低於推薦 ${fmt(activeRecTroops)} 兵且戰力處弱，出戰將彈補兵提醒。")
  })

  it("isArmyUnderstrength：勝券在握（S4 案例）不誤報，僅無兵／空將／兵弱雙缺才提醒", () => {
    // S4 函谷關案例：現有 1,080 < 敵 1,100，但 > 推薦 397 且戰力 66,570 vs 24,429 → 不誤報
    expect(
      isArmyUnderstrength({
        ours: 1080,
        idleCount: 0,
        recTroops: 397,
        enemyTotal: 1100,
        ourPower: 66570,
        enemyPower: 24429,
      }),
    ).toBe(false)
    // 無兵 → 提醒
    expect(
      isArmyUnderstrength({ ours: 0, idleCount: 0, recTroops: 397, enemyTotal: 1100, ourPower: 0, enemyPower: 24429 }),
    ).toBe(true)
    // 有 0 兵空將 → 提醒
    expect(
      isArmyUnderstrength({ ours: 1080, idleCount: 1, recTroops: 397, enemyTotal: 1100, ourPower: 66570, enemyPower: 24429 }),
    ).toBe(true)
    // 兵數低於推薦且戰力處弱 → 提醒
    expect(
      isArmyUnderstrength({ ours: 200, idleCount: 0, recTroops: 397, enemyTotal: 1100, ourPower: 12000, enemyPower: 24429 }),
    ).toBe(true)
    // 兵數雖少但戰力足以壓制 → 不誤報
    expect(
      isArmyUnderstrength({ ours: 200, idleCount: 0, recTroops: 397, enemyTotal: 1100, ourPower: 30000, enemyPower: 24429 }),
    ).toBe(false)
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
