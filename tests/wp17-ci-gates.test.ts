import { describe, expect, it } from "vitest"
import workflow from "../.github/workflows/ci-gates.yml?raw"

/** WP-17：PR 自動六閘門 + 紅線保護工作流（純設定檔存在性／內容檢查）。 */
describe("WP-17 CI-AUTO-GATE", () => {
  it("PR、push main 與手動觸發都會跑", () => {
    expect(workflow).toMatch(/^name: ci-gates$/m)
    expect(workflow).toMatch(/pull_request:/)
    expect(workflow).toMatch(/push:/)
    expect(workflow).toMatch(/branches: \[main\]/)
    expect(workflow).toMatch(/workflow_dispatch:/)
  })

  it("六閘逐條跑，指令對齊 package.json／scripts", () => {
    expect(workflow).toMatch(/npx vitest run/)
    expect(workflow).toMatch(/npm run build/)
    expect(workflow).toMatch(/node scripts\/city-check\.mjs/)
    expect(workflow).toMatch(/node scripts\/v3-check\.mjs/)
    expect(workflow).toMatch(/node scripts\/ui-check\.mjs/)
    expect(workflow).toMatch(/node scripts\/check-no-syslog\.mjs dist/)
  })

  it("紅線檔清單齊：cityLayout／cityLayoutV3／units／stages／art/v3", () => {
    expect(workflow).toMatch(/data\/cityLayout\\\.json/)
    expect(workflow).toMatch(/data\/cityLayoutV3\\\.json/)
    expect(workflow).toMatch(/data\/units\\\.json/)
    expect(workflow).toMatch(/data\/stages\\\.json/)
    expect(workflow).toMatch(/public\/art\/v3\//)
  })

  it("未註明 [REDLINE-APPROVED] 即 fail 攔截", () => {
    expect(workflow).toMatch(/REDLINE-APPROVED/)
    expect(workflow).toMatch(/::error::/)
    expect(workflow).toMatch(/exit 1/)
    expect(workflow).toMatch(/origin\/main\.\.\.HEAD/)
  })

  it("Node 22、npm ci、完整歷史（紅線比對要 merge-base）", () => {
    expect(workflow).toMatch(/node-version: 22/)
    expect(workflow).toMatch(/run: npm ci/)
    expect(workflow).toMatch(/fetch-depth: 0/)
  })
})
