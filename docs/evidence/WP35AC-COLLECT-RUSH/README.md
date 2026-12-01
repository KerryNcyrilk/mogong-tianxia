# WP-35A-C：主城一鍵全收 ＋ 急築令實裝

本包為 WP-35A-1／A-2 之餘項（C），並依 Gemini 派單調整：急築令來源加入「每日簽到第 7 日、古塔首通、S1–S10 關卡首通」。

## 一、一鍵全收

主城底欄「工部營造」標題右側新增 `works_collect_all`「一鍵全收」按鈕，一下收齊四類待收項：

| 類別 | 走哪條既有入口 | 說明 |
| --- | --- | --- |
| 城稅 | `collectTax(houseLevel, now)` | 沿用 `taxStamp` 內部節流，不會雙領 |
| 每日俸祿 | `claimSalary(rank, day)` | 爵位由 `peerageOf(prestige)` 推導 |
| 40×40 駐守產出 | `garrisonYield(tile, hours)`（新 `src/general/collectAll.ts` 逐格累加） | 每小時 40×tier（ruins 30×tier 幣），12 小時封頂；收後把該批 `claims` 時間戳推到 `now` |
| 校場修煉 | `trainCollect(...)` 逐將結算 | 未滿 1 小時者跳過 |

- 純邏輯集中 `src/general/collectAll.ts`：`garrisonTotal`／`emptySummary`／`hasAnything`／`collectSummaryText`，不重寫經濟公式，只串接。
- 全空時不彈假成功：`hasAnything=false` 時提示「暫無可收：稅、俸祿、駐守、修煉皆未就緒」。
- 有收時一句匯總，例：`一鍵全收：城稅 1200 刀幣（2 筆）；俸祿 300 刀／5 玉；駐守 3 格（糧 240／鐵 60）；修煉 1 將 +800 經驗`。
- 結算後經 `applySettlement` 一次寫存檔，並播 `city_coin`。

## 二、急築令

- 按鈕 `works_rush`「急築 ×N」置於同一列，N 為寶庫現存數；N=0 時字色 `textMuted` 並提示來源。
- 施用邏輯沿用 WP-36A 的 `useTreasuryItem("item_rush_order", 1)`：對首個進行中營造扣 900 秒（`RUSH_SECONDS`），扣一件庫存。
- 三個新來源（只在「首通」發，避免刷）：
  1. 每日簽到第 7 日：`CHECKIN_CYCLE` day7 改為「急築令 ×1 · 精鐵碎片 ×4」（新增 `item`／`itemCount` 欄），CityScreen 領獎時 `grantItems`。
  2. 古塔首通：`doFightTower` 比較 `towerBest()` 前後，`best` 上升即代表新層首通，發 1 枚並在提示補「首通賞急築令 ×1」。
  3. S1–S10 關卡首通：`ExpeditionView` 於 `markStageCleared` 回 `first=true` 時 `grantItems(..., "item_rush_order", 1)`，重複通關不發；舊 localStorage 首通紀錄仍先併入，老存檔不會重複領。

## 三、測試

新增 `tests/wp35ac-collect-rush.test.ts`（14 條）：

- 簽到 day7 獎勵欄位、連簽 7 日實領到 `item_rush_order`、同日不可重領、`rewardOfDay(7)` 一致；
- `garrisonTotal` 空 claims／兩格 6 小時等於單格之和／30 小時按 12 小時封頂／壞座標與越界跳過／時間未前進不計；
- 匯總文案空與全滿兩種、`hasAnything`；
- `grantItems`／`itemCount` 對急築令的讀寫與「條件式只發一次」寫法。

## 四、七閘結果

| 閘 | 結果 |
| --- | --- |
| `npx tsc -b` | 過（0 error） |
| `npx vitest run` | 69 files／675 passed |
| `node scripts/city-check.mjs` | overlap PASS 0 conflicts／drill-clear PASS／delivery PASS |
| `node scripts/ui-check.mjs` | 7 行全 PASS（areas 4／style／scale／safe／camera／typography／combat-live） |
| `node scripts/v3-check.mjs` | 16 zones 2496×1440，overlaps 0 |
| `npm run build` | ✓ built in 637ms |
| `node scripts/check-no-syslog.mjs dist` | 15 js／0 hits |

## 五、限制

- vm 無 playwright，**零實機截圖**：按鈕外觀與點擊熱區僅由 ui-check（`hit` ≥32、字體 ≥10px）與源碼審查保證，仍待 Kerry 實機過目。
- 急築令圖示仍借 B2 素材（`speedup_30.png`），專屬美術未拍板。
- 城池駐守產出沿用 `garrisonYield` 的 12 小時上限；若日後要放寬，需另開派單改 `collectAll` 與 worldMap 兩處。
