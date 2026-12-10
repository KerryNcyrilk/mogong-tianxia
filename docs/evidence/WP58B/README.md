# WP-58B 版面巡檢證據包

`scripts/layout-audit.mjs`：Playwright 巡檢四個視口（1440×810／1512×982／2560×1080／390×844）× 18 座建築（含起神壇）與底欄／左欄功能彈窗，逐個彈窗斷言：

- 零水平溢出（`scrollWidth <= clientWidth + 2`）
- 桌面彈窗完全落於主城可視 `frame` 內，且不壓左欄／底欄
- 主要按鈕與關閉掣可見、可點（`elementFromPoint` 命中測試）
- 全程零 `console.error`／`pageerror`
- 畫面文字不含 `[object Object]`／`NaN`／`undefined`

本輪結果：**78／78 PASS**（桌面 4 視口嚴格，手機 390 視口把「內層表格橫向滾動」「按鈕被裝飾層覆蓋」降為 WARN，只硬性檢查頁面級溢出、彈窗外框、零報錯與文字污染）。

## 修復前後對照

同一視口 1512×982 開北門（`gate_n`）「出征選關」分頁：

- `00_before_gate_n_1512x982.png`：修復前，`gate_modal` 高度溢出畫面（2136px）、內容橫向 740>715。
- `00_after_gate_n_1512x982.png`：修復後，彈窗收進 `frame`（左欄右界至畫面右界），無橫向溢出。

## 本輪修法（均在 `src/ui/`，未動 `data/*.json`、未動 `public/art/**`）

| 檔案 | 改動 |
| --- | --- |
| `src/ui/city/CityModal.tsx` | `frame` 未傳時自動量左欄／底欄換算可視區（`autoFrame`＋`resize` 監聽）；統一補 `${label}_modal_close` 關閉掣 |
| `src/ui/city/CityScreen.tsx` | `gate_modal` 改 `width:"100%"`／`maxWidth:760`／`maxHeight:min(64vh,560px)`；分頁列 `flexWrap:"wrap"` |
| `src/ui/expedition/StageMap.tsx` | 根節點 720 固定寬改 `width:"100%"`，跟隨彈窗內寬 |
| `src/ui/city/WorldMapPanel.tsx` | 760 固定寬改 `width:"100%"`／`maxWidth:760` |

CI：`.github/workflows/visual-qa.yml` 於截圖 job 後接 `node scripts/layout-audit.mjs`，並上傳 artifact `layout-audit-evidence`；本機入口 `npm run layout-audit`。
