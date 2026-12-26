import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { createBoard, hasAttackTarget } from "../src/combat/board.ts"
import type { Side, Squad, UnitType } from "../src/combat/types.ts"

const ROOT = new URL("..", import.meta.url)
function text(path: string): string {
  return readFileSync(new URL(path, ROOT), "utf8")
}

const TYPE: Record<string, { atk: number; def: number; spd: number; range: number; hp: number }> = {
  blade: { atk: 420, def: 260, spd: 60, range: 1, hp: 1000 },
  bow: { atk: 460, def: 180, spd: 65, range: 4, hp: 800 },
}

function squad(id: string, side: Side, type: UnitType, x: number, y: number, seq: number): Squad {
  const stats = TYPE[type] ?? TYPE.blade!
  return {
    id,
    side,
    type,
    atk: stats.atk,
    def: stats.def,
    count: 10,
    hp: stats.hp,
    maxHp: stats.hp,
    hpPer: stats.hp / 10,
    range: stats.range,
    move: 2,
    x,
    y,
    seq,
    general: null,
  }
}

/** WP-59B 第 1 項：移動後零敵軍在射程內 → 應判定「無後續可做」。 */
describe("⑪ 射程內零敵軍自動跳過攻擊", () => {
  it("近戰移動後距敵 4 格 → 射程外，無後續", () => {
    const state = createBoard([
      squad("a1", "attacker", "blade", 0, 0, 0),
      squad("e1", "defender", "blade", 6, 0, 1),
    ])
    expect(hasAttackTarget(state, "a1")).toBe(false)
  })

  it("近戰貼近敵軍 1 格 → 有後續", () => {
    const state = createBoard([
      squad("a1", "attacker", "blade", 0, 0, 0),
      squad("e1", "defender", "blade", 1, 0, 1),
    ])
    expect(hasAttackTarget(state, "a1")).toBe(true)
  })

  it("弓兵距 4 格（射程 4）→ 有後續；距 5 格 → 無", () => {
    const near = createBoard([
      squad("a1", "attacker", "bow", 0, 0, 0),
      squad("e1", "defender", "blade", 4, 0, 1),
    ])
    const far = createBoard([
      squad("a1", "attacker", "bow", 0, 0, 0),
      squad("e1", "defender", "blade", 5, 0, 1),
    ])
    expect(hasAttackTarget(near, "a1")).toBe(true)
    expect(hasAttackTarget(far, "a1")).toBe(false)
  })

  it("場上無敵軍 → 無後續", () => {
    const state = createBoard([squad("a1", "attacker", "blade", 0, 0, 0)])
    expect(hasAttackTarget(state, "a1")).toBe(false)
  })

  it("BattleView 在移動後確實接到自動待機分支（原始碼斷言）", () => {
    const src = text("src/ui/BattleView.tsx")
    expect(src).toContain("hasAttackTarget(result.state, command.unitId)")
    expect(src).toContain("已自動跳過攻擊階段")
    expect(src).toContain('type: "wait"')
  })
})

/** 第 2 項：可行／可打格分色＋底欄圖例。 */
describe("⑫ 移動格與攻擊格分色", () => {
  it("畫布可用格改為青藍／翡翠、可打格改為朱紅／赤金", () => {
    const src = text("src/ui/BattleCanvas.tsx")
    expect(src).toContain("0x2C7C86")
    expect(src).toContain("0x62C6B4")
    expect(src).toContain("0xB0362A")
    expect(src).toContain("0xD9A441")
    // 舊色（綠／金 vs 紅／米白）不應再出現於可用格／可打格繪製
    expect(src).not.toContain("0x6E8B4F, alpha: 0.34")
    expect(src).not.toContain("0xA5342A, alpha: 0.4")
  })

  it("戰場有圖例，兩個標籤各帶 data-ui-id", () => {
    const src = text("src/ui/BattleView.tsx")
    expect(src).toContain('data-ui-id="battle_legend_move"')
    expect(src).toContain('data-ui-id="battle_legend_attack"')
    expect(src).toContain("可行格")
    expect(src).toContain("可打格")
  })
})

/** 第 3 項：撤退二次確認。 */
describe("⑬ 撤退二次確認", () => {
  it("按鈕只開確認框，確認後才 retreat(board)", () => {
    const src = text("src/ui/BattleView.tsx")
    expect(src).toContain('data-ui-id="battle_retreat_confirm"')
    expect(src).toContain('data-ui-id="battle_retreat_cancel"')
    expect(src).toContain("繼續作戰")
    expect(src).toContain("撤退只保原本兵員七成")
  })

  it("確認框先於實作：board-retreat 不再直接結算", () => {
    const src = text("src/ui/BattleView.tsx")
    const seg = src.slice(src.indexOf('id="board-retreat"'), src.indexOf('title="收兵回城'))
    expect(seg).toContain("setRetreatAsk(true)")
    expect(seg).not.toContain("retreat(board)")
  })
})

/** 第 4 項：技能再點取消（既有功能補測）。 */
describe("⑭ 技能再點取消施放", () => {
  it("同一技能再點會清 skillMode 並提示已取消", () => {
    const src = text("src/ui/BattleView.tsx")
    expect(src).toContain("已取消施放")
    expect(src).toContain("setSkillMode(null)")
  })
})

/** 第 5 項：出戰低兵力防呆。 */
describe("⑮ 出戰低兵力防呆", () => {
  it("StageMap 有低兵力／0 兵判定與確認框", () => {
    const src = text("src/ui/expedition/StageMap.tsx")
    expect(src).toContain('data-ui-id="stage_troop_warn"')
    expect(src).toContain('data-ui-id="stage_troop_go_drill"')
    expect(src).toContain('data-ui-id="stage_troop_force_go"')
    // WP-60B／#105：防呆改走共用 isArmyUnderstrength（推薦兵力＋戰力對比）。
    expect(src).toContain("isArmyUnderstrength(")
    expect(src).toContain("陣中有武將未帶一兵")
    expect(src).toContain("仍要出戰")
    expect(src).toContain("前往補兵")
  })

  it("立即出戰改走 pickOrAsk（先過防呆）", () => {
    const src = text("src/ui/expedition/StageMap.tsx")
    expect(src).toContain("pickOrAsk(stage.id)")
    expect(src).toContain("setAskStage(id)")
  })
})
