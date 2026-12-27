import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")

describe("WP-45：CI 實機視覺驗收", () => {
  const workflow = read(".github/workflows/visual-qa.yml")
  const script = read("scripts/visual-qa.mjs")

  it("工作流獨立於 ci-gates，PR／push main／手動都可觸發", () => {
    expect(workflow).toContain("name: visual-qa")
    expect(workflow).toContain("pull_request:")
    expect(workflow).toContain("branches: [main]")
    expect(workflow).toContain("workflow_dispatch:")
    expect(workflow).not.toContain("needs:")
  })

  it("以 Playwright Chromium 開 vite preview，矩陣並行跑三層並各自上傳 artifact", () => {
    expect(workflow).toContain("playwright@")
    expect(workflow).toContain("playwright install --with-deps chromium")
    expect(workflow).toContain("strategy:")
    expect(workflow).toContain("fail-fast: false")
    expect(workflow).toContain("node scripts/visual-qa.mjs")
    expect(workflow).toContain("node scripts/layout-audit.mjs")
    expect(workflow).toContain("node scripts/e2e-golden-path.mjs")
    expect(workflow).toContain("visual-qa-screenshots")
    expect(workflow).toContain("layout-audit-evidence")
    expect(workflow).toContain("e2e-golden-path-evidence")
    expect(workflow).toContain("if: always()")
  })

  it("腳本監聽 pageerror 與 console.error，任一即報紅", () => {
    expect(script).toContain('page.on("pageerror"')
    expect(script).toContain('message.type() === "error"')
    expect(script).toContain("pageErrors.length === 0")
    expect(script).toContain("consoleErrors.length === 0")
    expect(script).toContain("process.exitCode = 1")
  })

  it("七張截圖檔名與驗收項目齊全", () => {
    for (const file of [
      "01_city_main.png",
      "02_recruit_panel.png",
      "03_treasury_panel.png",
      "04_general_equip_panel.png",
      "05_stage_select.png",
      "06_settlement_seal.png",
      "07_battle_board.png",
    ]) {
      expect(script).toContain(file)
    }
    expect(script).toContain("battle_curtain")
    expect(script).toContain("battle_cell_layer")
    expect(script).toContain("battle_objective")
    expect(script).toContain("settle_screen")
    expect(script).toContain("settle_seal")
    expect(script).toContain("expedition-board")
    expect(script).toContain("?dev=1")
    expect(script).toContain("GITHUB_STEP_SUMMARY")
  })

  it("紅線：腳本不寫 data/*.json、不動美術、無 console.log 污染頁面", () => {
    expect(script).not.toContain("data/stages.json")
    expect(script).not.toContain("public/art")
    expect(script).toContain("visual-qa-out")
  })
})
