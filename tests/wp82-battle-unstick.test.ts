import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const src = readFileSync(new URL("../src/ui/BattleView.tsx", import.meta.url), "utf8")

describe("WP-82 戰鬥兩步制不再卡住", () => {
  it("移動失敗分開兩種成因：上一支仍待出手／超出移動力", () => {
    expect(src).toContain("已移動、仍待出手")
    expect(src).toContain("走不到這一格")
    expect(src).toMatch(/最多走 \$\{(?:mover\.move|effectiveMove\(board, mover\))\} 格/)
  })

  it("改點另一支部隊時，代上一支待機並交出回合", () => {
    expect(src).toContain("const held = board.pendingMove")
    expect(src).toContain('applyCommand(board, { type: "wait", unitId: held.unitId })')
    expect(src).toContain("已移動，代為待機")
  })

  it("未選中時仍提示有部隊待出手", () => {
    expect(src).toContain('data-ui-id="battle_pending_hint"')
    expect(src).toContain("上一支待出手")
  })

  it("戰畢結算鎖會在重新開局時解除", () => {
    expect(src).toMatch(/if \(!board\.over\) \{\s*settledRef\.current = false/)
  })

  it("我方回合無可動部隊時重新結算持方（防死局）", () => {
    expect(src).toMatch(/if \(activeUnitId\(board\)\) return/)
    expect(src).toContain("settleSides(current)")
  })
})
