import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")

describe("WP-77 引導第 7／8 步：不代玩家拉滿，硬規定玩家自己拉", () => {
  it("徵兵面板不再在引導第 7 步預填刀兵 100", () => {
    const src = read("src/ui/expedition/RecruitPanel.tsx")
    expect(src).not.toContain("tutorialStep7 ? { blade: 100 }")
    expect(src).toContain("const [picks, setPicks] = useState<Record<string, number>>({} as Record<string, number>)")
  })

  it("徵兵面板：未拉到最右時「徵兵」鍵停用並改寫「拉到盡」", () => {
    const src = read("src/ui/expedition/RecruitPanel.tsx")
    expect(src).toContain('const mustMax = tutorialStep7 && troupe.id === "blade" && limits.max > 0')
    expect(src).toContain("const notMaxed = mustMax && picked < limits.max")
    expect(src).toContain("|| notMaxed")
    expect(src).toContain('{notMaxed ? "拉到盡"')
    expect(src).toContain("data-ui-id={`recruit-pull-max-${troupe.id}`}")
  })

  it("校場面板：未拉到最右時「補兵」鍵停用並改寫「拉到盡」", () => {
    const src = read("src/ui/city/DrillPanel.tsx")
    expect(src).toContain("mustFillAll?: boolean")
    expect(src).toContain('const mustFill = mustFillAll && row.id === "blade" && room > 0')
    expect(src).toContain("const notMaxed = mustFill && value < room")
    expect(src).toContain("|| notMaxed")
    expect(src).toContain('{notMaxed ? "拉到盡" : "補兵"}')
    expect(src).toContain("data-ui-id={`drill_pull_max_${row.id}`}")
  })

  it("主城在第 8 步把 mustFillAll 傳給點兵校場", () => {
    const src = read("src/ui/city/CityScreen.tsx")
    expect(src).toContain("mustFillAll={tutorialActive && tutorialStep === 8}")
  })

  it("WP-78：徵兵倒數中，金框改指刀兵進度條與倒數", () => {
    const src = read("src/ui/city/CityScreen.tsx")
    expect(src).toContain('const bladeRecruiting = tutorialStep === 7 && recruitJobView.some((job) => job.unit === "blade" && job.seconds > 0)')
    expect(src).toContain('hint: "等倒數完，刀兵自動入營"')
    expect(src).toContain('[data-ui-id="recruit-progress-blade"]')
  })

  it("引導聚光燈改指滑桿並要求自己拉到底", () => {
    const src = read("src/ui/city/CityScreen.tsx")
    expect(src).toContain('selector: [\'[data-ui-id="recruit-slider-blade"]\', \'[data-ui-id="recruit-confirm-blade"]\']')
    expect(src).toContain('selector: [\'[data-ui-id="drill_slider_blade"]\', \'[data-ui-id="drill_assign_blade"]\']')
  })
})
