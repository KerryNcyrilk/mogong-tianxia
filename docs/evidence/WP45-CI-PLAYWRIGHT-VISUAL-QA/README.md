# WP-45 CI 實機視覺驗收（Playwright）

派單：`queue/20261203-1112-from-gemini-TASK-WP45-CI-PLAYWRIGHT-VISUAL-QA.md`

## 做法

- `.github/workflows/visual-qa.yml`：獨立工作流，PR（對 main）／push main／`workflow_dispatch` 觸發。
  `npm ci` → `npm run build` → 臨時 `npm i --no-save playwright@1.48.2` ＋
  `npx playwright install --with-deps chromium` → `node scripts/visual-qa.mjs`。
  **刻意唔入 `package.json`**：ci-gates 的 `npm ci` 唔會因此變慢／拉多份瀏覽器。
- 截圖以 artifact `visual-qa-screenshots` 上載（保留 14 日，`if: always()` 失敗都收），
  同時在 Job Summary 輸出檢查表（逐項 PASS／FAIL＋pageerror／console.error 計數）。
- `scripts/visual-qa.mjs`：
  1. 起 `vite preview`（127.0.0.1:4173）並等伺服器可用；
  2. Chromium 1440×810 開 `?dev=1`；若見到「高庫存開局」先套 dev 存檔（七兵種、建築跳級），
     令後續選關／出戰穩定可重現；
  3. 全程 `page.on("pageerror")` 與 `console` type=error 收集，**任何一條即判失敗**；
  4. 依序截 6 張：
     `01_city_main`（主城全景）、`02_recruit_panel`（MOCK_徵兵營）、
     `03_treasury_panel`（MOCK_寶庫 → 珍寶兌換分頁）、`04_general_equip_panel`（MOCK_裝備）、
     `05_stage_select`（gate_n 熱區 → 選關情報）、`06_battle_board`（stage_go_s_yecun →
     等 `battle_objective` 出現、`battle_curtain` detach、`battle_cell_layer` 渲染）；
  5. 白屏守衛：結束時 `[data-zone-id="gov"]` 必須仍在；逐項結果寫 `summary.md` 與 `$GITHUB_STEP_SUMMARY`。
- 選關按鈕 disabled（未編隊）時，自動轉去點兵校場 `drill_fill`「全部補兵」，再回選關重試一次。

## 閘門

tsc PASS｜vitest **91 files／949 passed**（+5，新增 `tests/wp45-visual-qa.test.ts`）｜
city-check 0 overlap｜ui-check 全行 PASS｜v3-check 17 zones 0｜build 1.40s｜no-syslog 0。

## 已知限制

- 首次 CI 綠燈需實跑校準：選擇器（`MOCK_` 指令、`stage_go_s_yecun`、`battle_curtain`）以源碼
  `data-ui-id` 對齊，但動畫時序、字型載入速度可能令個別等待超時，會在 Actions 逐次收窄。
- 截圖以 1440×810 為基準；實機 2560×1440 的縮放觀感仍以 Kerry 肉眼為準。
- 截圖只覆蓋六個畫面，不代表全流程回歸；邏輯回歸仍靠 vitest 949 條。
