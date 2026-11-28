# WP-10 CALIBRATOR-POLYGON-AND-BADGE-FIX 證據包

基準 `main@ee6ba576`（WP-09 合併後），分支 `cursor/calibrator-polygon-badge-fix`。

## 1. 「手繪／拉動點位寫唔入、永遠 0 點」

**根因（兩個疊住）**

1. **點擊被名牌食咗**：手繪模式其實仍然讓名牌 div（`pointerEvents: auto`，約 60×22px，正正壓在建築物上面）同頂點圓點（半徑 18 藝術像素）收 pointer event。用戶想圍住間屋畫熱區，第一下通常就係點落名牌 → 變成拖名牌或者揀區，`onAdd` 從未觸發 → 草稿永遠 0 點。頂點圓點同理：點落舊頂點附近變成拖拉頂點，唔會加點。
2. **寫入成功但顯示 0**：按鈕寫死 `完成寫入（{draft.length} 點）`，寫入成功後清草稿 → 按鈕變返「0 點」，面板亦冇顯示已寫入點數，睇落好似冇寫到。

**修法**

- 手繪模式（`draw === true`）時，名牌與頂點圓點 `pointerEvents: "none"`，全幅 art `rect` 用 `onPointerDown`（只收左鍵）統一收點；關手繪後名牌／頂點才恢復可拖。
- 面板常駐一行：`草稿 N 點｜此區已寫入 M 點（刷新後仍在）`；寫入成功出綠字提示「已寫入 X 區 Y 點，已存 localStorage，刷新都仲喺度」；少於 3 點明確講「至少要 3 點先寫得入」。
- 草稿本身逐區落 `localStorage`（`mogong.calibrator.draft.v1`）：加到一半刷新都唔會消失，寫入成功／重繪／還原此區自動清。
- `setPolygon` 寫入成功即 `clearDraft`，避免草稿同已寫入兩份並存。

## 2. 名牌可拖＋可儲存

- 新增 API `setBadge(zoneId, x, y)`（絕對藝術板座標）、`badgeAt(zone)`、`resetBadge(zoneId)`、`polygonCount(zoneId)`。
- 底圖上直接拖「官府 Lv.1」等名牌 → 即時更新 `badgeOffset`、寫 `localStorage`、主城畫面即時跟住走。
- 面板顯示 `名牌 (x, y)　偏移 dx, dy`，可用數字欄直接改，另有「還原名牌」。
- 匯出 `cityLayoutV3.json` 時 `badge = 原點 + 偏移`，即拖完即可覆蓋落檔；`layout-v3-diff.json` 亦帶 `badgeOffset`。

## 3. 測試

`tests/wp10-calibrator.test.ts`（6 tests）：四點寫入後 `polygonCount` 即時 4、寫入即落 localStorage、少過 3 點拒收且不清空原多邊形、草稿存／讀／寫入後自動清、`setBadge` 座標與偏移同步、匯出 badge 用新座標＋還原名牌回原點。

## 4. 六閘（本地）

```
npx vitest run              → 17 files / 185 passed
node scripts/city-check.mjs → bounds/overlap(0)/drill-clear/delivery PASS
node scripts/ui-check.mjs   → areas/style/scale/safe/camera/typography/combat-live 全 PASS
node scripts/v3-check.mjs   → PASS (15 zones, 2496×1440, overlaps 0)
npm run build               → ✓
node scripts/check-no-syslog.mjs dist → PASS (15 js, 0 hits)
```

## 5. 紅線

`data/cityLayout.json`、`data/units.json`、`data/stages.json`、`data/cityLayoutV3.json`、`public/art/**` 零改動；`src/ui/city/**` 零 `rgba(`／零 `opacity`／只用 11 色。

## 截圖

| 檔 | 內容 |
|---|---|
| `01-draw-4points-on-badge.png` | 手繪中，第一下就點落「官府 Lv.1」名牌位置，草稿即時 1 點（以前會被名牌食掉） |
| `02-write-note-and-count.png` | 按完成寫入後：綠字「已寫入 官府 4 點，已存 localStorage」＋「此區已寫入 4 點（刷新後仍在）」 |
| `03-reload-persisted.png` | 重新整理後再開校準器，4 點仍在、差異 1 區 |
| `04-badge-dragged.png` | 手繪關閉時拖名牌，偏移即時更新並已存 |

全部 1512×982（Kerry 雲電腦接近尺寸），`vite preview` 出圖，`response>=400` 為 0。
