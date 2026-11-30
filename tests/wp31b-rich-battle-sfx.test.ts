import { describe, expect, it } from "vitest"
import richSource from "../src/audio/richBattleSfx.ts?raw"
import audioSource from "../src/audio/audioManager.ts?raw"
import battleSource from "../src/ui/BattleView.tsx?raw"
import { RICH_BATTLE_SFX, RICH_SFX_KEYS, UNIT_ROLES, playStrike, roleOf, roleOfType } from "../src/audio/richBattleSfx.ts"
import { playBattleStrike, resetAudioManagerForTest, strikeFile } from "../src/audio/audioManager.ts"

describe("WP-31B 多層次擬音引擎", () => {
  it("七兵種齊備且各自有出擊／受擊音色", () => {
    expect([...UNIT_ROLES]).toEqual(["blade", "spear", "archer", "shield", "cavalry", "scholar", "beast"])
    for (const role of UNIT_ROLES) {
      expect(playStrike(role, "atk")).toBe(true)
      expect(playStrike(role, "hit")).toBe(true)
    }
  })

  it("未知兵種靜默回 false，零拋錯", () => {
    expect(playStrike("dragon", "atk")).toBe(false)
    expect(playStrike("", "hit")).toBe(false)
    expect(() => playStrike("blade", "atk")).not.toThrow()
  })

  it("戰鬥單位型別映射：halberd→戟、bow→弓，其餘同名", () => {
    expect(roleOfType("blade")).toBe("blade")
    expect(roleOfType("halberd")).toBe("spear")
    expect(roleOfType("bow")).toBe("archer")
    expect(roleOfType("shield")).toBe("shield")
    expect(roleOfType("cavalry")).toBe("cavalry")
    expect(roleOfType("scholar")).toBe("scholar")
    expect(roleOfType("beast")).toBe("beast")
    expect(roleOfType(undefined)).toBeNull()
    expect(roleOfType("unknown")).toBeNull()
  })

  it("中文兵種名亦能識別（刀／戟／弓／盾／騎／學者／神獸）", () => {
    expect(roleOf("刀兵")).toBe("blade")
    expect(roleOf("戟兵")).toBe("spear")
    expect(roleOf("弓兵")).toBe("archer")
    expect(roleOf("盾兵")).toBe("shield")
    expect(roleOf("騎兵")).toBe("cavalry")
    expect(roleOf("學者")).toBe("scholar")
    expect(roleOf("神獸")).toBe("beast")
  })

  it("RICH_BATTLE_SFX 覆蓋 14 個戰鬥掛點，不含主城 UI", () => {
    expect(RICH_SFX_KEYS.length).toBe(14)
    expect(RICH_SFX_KEYS).toEqual([
      "battle_start",
      "battle_select",
      "unit_move_foot",
      "atk_blade",
      "atk_archer",
      "hit_shield",
      "atk_cavalry",
      "skill_cast",
      "atk_beast",
      "hit_normal",
      "hit_crit",
      "skill_buff_heal",
      "unit_down",
      "loot_drop",
    ])
    for (const key of RICH_SFX_KEYS) expect(typeof RICH_BATTLE_SFX[key]).toBe("function")
    expect(RICH_BATTLE_SFX.ui_click).toBeUndefined()
  })

  it("暴擊與進場戰鼓為獨立層次（非共用刀擊）", () => {
    expect(RICH_BATTLE_SFX.hit_crit).not.toBe(RICH_BATTLE_SFX.hit_normal)
    expect(RICH_BATTLE_SFX.battle_start).not.toBe(RICH_BATTLE_SFX.atk_blade)
    expect(RICH_BATTLE_SFX.atk_blade).not.toBe(RICH_BATTLE_SFX.atk_archer)
    expect(RICH_BATTLE_SFX.hit_shield).not.toBe(RICH_BATTLE_SFX.atk_cavalry)
  })
})

describe("WP-31B 音訊管理器接線", () => {
  it("SFX_SYNTH 的 14 個戰鬥掛點已改走多層次引擎", () => {
    expect(audioSource).toContain('import { RICH_BATTLE_SFX')
    expect(audioSource).toContain("atk_blade: RICH_BATTLE_SFX.atk_blade")
    expect(audioSource).toContain("hit_crit: RICH_BATTLE_SFX.hit_crit")
    expect(audioSource).toContain("battle_start: RICH_BATTLE_SFX.battle_start")
  })

  it("兵種音效檔路徑為 sfx/strike/<role>_<phase>.ogg", () => {
    expect(strikeFile("blade", "atk")).toBe("sfx/strike/blade_atk.ogg")
    expect(strikeFile("beast", "hit")).toBe("sfx/strike/beast_hit.ogg")
    expect(audioSource).toContain('`sfx/strike/${role}_${phase}.ogg`')
  })

  it("缺檔／靜音／未解鎖時 playBattleStrike 零拋錯", () => {
    resetAudioManagerForTest()
    expect(() => playBattleStrike("blade", "atk")).not.toThrow()
    expect(() => playBattleStrike("halberd", "hit", 0.5)).not.toThrow()
    expect(() => playBattleStrike(undefined, "atk")).not.toThrow()
    expect(() => playBattleStrike("未知", "hit")).not.toThrow()
  })

  it("BattleView 按出手兵種發聲，唔再全兵種共用 atk_blade", () => {
    expect(battleSource).toMatch(/playBattleStrike/)
    expect(battleSource).toMatch(/playSfx/)
    expect(battleSource).toContain("playBattleStrike(actor?.type, \"atk\")")
    expect(battleSource).toContain("playBattleStrike(target?.type, \"hit\")")
    expect(battleSource.includes('playSfx("atk_blade")')).toBe(false)
    // 暴擊仍走獨立 hit_crit
    expect(battleSource).toContain('playSfx("hit_crit")')
    // 入場與倒下保留
    expect(battleSource).toContain('playSfx("battle_start")')
    expect(battleSource).toContain('playSfx("unit_down")')
  })

  it("每層合成都有 try/catch，任何環境都不外拋", () => {
    expect(richSource).toContain("} catch {")
    expect(richSource.includes("console.")).toBe(false)
    expect(audioSource.includes("console.")).toBe(false)
  })
})
