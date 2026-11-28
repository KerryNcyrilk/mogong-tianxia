# WP-11 FIX-CALIBRATOR-E2E 證據包

基準 `main@7c25cee0`（WP-10 已合併），分支 `cursor/fix-calibrator-e2e`。

## 1. 真實根因（同 WP-10 完全唔同層）

Kerry 報「重繪後再加唔到點、依舊寫唔入／記唔到點位」。用無頭 Chromium 對**真實頁面**（`?dev=1`，真滑鼠事件）逐個 viewport 複測，發現關鍵唔係 React 狀態，而係**右側 460px 開發控制台浮在主城上面**：

| viewport | 地圖可用寬 | 控制台蓋住 | 4 次點擊實際入到幾點 |
|---|---|---|---|
| 1512×982 | 1135 | 從 x=1052 起 | 4／4 |
| 1366×768 | 1071 | 從 x=906 起 | 4／4 |
| 1024×768 | **729** | 從 x=564 起（蓋 40%） | **1／4** |
| 1280×800（Kerry 雲電腦相近） | 973 | 從 x=820 起 | 點中間／右邊全部食咗 |

即係： Kerry 點落底圖中右部（官府、市集、校場一帶正好在控制台底下）時，點擊其實落喺控制台面板，`onAdd` 從未觸發──所以「重繪後再加唔到點」「永遠寫唔入」其實同一個病灶：**畫布被面板遮住**。

## 2. 修法

1. **手繪模式自動收起右側控制台**：`CalibratorView` 開手繪時 dispatch `mogong:calibrator-draw`，`DevConsole` 收到就把 `aside` 寬度縮到 0、`visibility: hidden`、`pointerEvents: none`（**只隱藏、不卸載**，組件狀態保住），底圖整幅可點。
2. **浮動手繪工具列**（portal 到 body，z=95，固定在地圖左上）：區選擇、撤銷、完成寫入（草稿 N 點）、重繪、退出（面板返嚟），同時顯示「草稿 N｜此區已寫入 M」與寫入結果提示。
3. **重繪保持手繪狀態**：`clearPoints` 只清草稿（記憶體＋localStorage），唔關手繪，可即刻再點。
4. **localStorage 寫入體檢**：新增 `storageHealthy()`（寫入探針再讀回），若瀏覽器封鎖（私隱模式／配額滿）寫入照樣成功但提示「只留記憶體，刷新會失」，唔會靜靜失敗。
5. 退出後控制台寬度回復 460、手繪工具列消失（E2E 有驗）。

## 3. 真實瀏覽器 E2E（`e2e-calibrator.py`，真滑鼠）

流程：`?dev=1` → 校準分頁 → 開手繪 → 點底圖 4 下（草稿 4 點）→ **重繪**（0 點）→ **再點 4 下**（4 點）→ **完成寫入**（此區已寫入 4 點、localStorage 有 4 點）→ **reload**（4 點仍在）。

| viewport | 四點 | 重繪後 | 重繪後四點 | 寫入後 | reload 後 |
|---|---|---|---|---|---|
| 1512×982 | 4 | 0 | 4 | 寫入 4・已存 | 4 |
| 1280×800 | 4 | 0 | 4 | 寫入 4・已存 | 4 |
| 1024×768 | 4 | 0 | 4 | 寫入 4・已存 | 4 |
| 1366×768 | 4 | 0 | 4 | 寫入 4・已存 | 4 |

四輪全部 `console error = 0`、`response>=400 = 0`。

## 4. 六閘（本地）

```
npx vitest run              → 18 files / 187 passed（新增 tests/wp11-calibrator-e2e.test.ts 2 tests）
node scripts/city-check.mjs → bounds/overlap(0)/drill-clear/delivery PASS
node scripts/ui-check.mjs   → areas/style/scale/safe/camera/typography/combat-live 全 PASS
node scripts/v3-check.mjs   → PASS (15 zones, 2496×1440, overlaps 0)
npm run build               → ✓
node scripts/check-no-syslog.mjs dist → PASS (15 js, 0 hits)
```

## 5. 紅線

`data/cityLayoutV3.json`、`data/cityLayout.json`、`data/units.json`、`data/stages.json`、`public/art/**` 零改動；`src/ui/city/**` 未動。

## 截圖（1512×982）

| 檔 | 內容 |
|---|---|
| `1-four-points.png` | 手繪中、控制台已收起、草稿 4 點 |
| `2-redraw-four-points.png` | 按重繪後再點 4 下，草稿重新 4 點（以前呢步死） |
| `3-write.png` | 完成寫入，綠字「已寫入 官府 4 點，已存 localStorage」 |
| `4-reload.png` | 重整後再開校準，此區仍 4 點 |
