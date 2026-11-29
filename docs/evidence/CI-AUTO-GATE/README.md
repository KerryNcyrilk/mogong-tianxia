# WP-17 CI-AUTO-GATE 證據

新增 `.github/workflows/ci-gates.yml`：PR（base=main）自動跑齊六閘＋紅線保護，綠燈即可合併。

## 正向：本 PR 自身綠燈
- PR #31 `cursor/ci-auto-gate`
- run `46232507706`：conclusion **success**
- 步驟：Checkout → Setup Node → Install → 紅線檔案保護（success，紅線檔零改動）→ Gate 1/6 vitest → Gate 2/6 build → Gate 3/6 city-check → Gate 4/6 v3-check → Gate 5/6 ui-check → Gate 6/6 no-syslog，全 success。

## 負向：紅線保護真會攔截
- 臨時分支 `tmp/redline-negtest2`（由本分支開出，只加 `data/units.json` 尾換行，PR 標題無 `[REDLINE-APPROVED]`）
- run `46233341529`：conclusion **failure**，失敗步驟正是「紅線檔案保護」，其後六閘全部 `skipped`（快速失敗）
- 測完已關閉 PR #33 並刪除分支，主線零污染。

## Kerry 可能要落一步（Settings → Branches）
本 workflow 以「工作流狀態」形式呈現，若要**強制**阻擋合併，需在 `Settings → Branches` 為 `main` 新增 branch protection rule，勾選 `Require status checks to pass`，再把 check 名 `六閘門 + 紅線保護` 選為必需。未勾之前 CI 只係提示性，紅燈仍可人手合併。

## 基線
本分支基於 `main`（PR #29／#30 未合併）：`vitest 21 files／204 passed`（main 199＋本包 5）。
