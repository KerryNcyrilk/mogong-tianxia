# WP-33 修煉按工時收費（1／4／8 小時）

## 問題
點兵校場「掛機修煉」原為免費派遣：1／4／8 小時只作經驗預估，不扣任何資源，
玩家可零成本把閒置武將長期掛機，與徵兵／設宴的資源取捨脫節。

## 改法
1. `src/general/camp.ts`
   - 新增 `TRAIN_COST_PER_HOUR = { food: 600, coin: 40 }` 與 `trainCost(hours)`（按小時線性、
     最少 1 小時計價）。
   - `trainStart(state, id, hours = 4, now)` 改為記錄預付工時：`training[id] = now`、
     `trainPlan[id] = hours`。
   - `trainCollect` 以 `min(實際經過, 預付工時)` 結算經驗——付 1 小時練足 8 小時只得 1 小時經驗，
     提早領取則按實際時間（不滿預付不退費）。結算後清 `trainPlan[id]`。
   - `dismiss` 同步清 `trainPlan`。
2. `src/general/types.ts`：`RosterState.trainPlan?: Record<string, number>`。
3. `src/general/engine.ts`：`createRoster` 補 `trainPlan: {}`；`deserialize` 對舊存檔補空物件
   （缺欄即回退「按實際時間結算」，不會令在練武將卡死）。
4. `src/ui/city/DrillPanel.tsx`：新增 `wallet` prop；每行顯示 `drill_cost_<id>`（例「2400 糧・160 幣」），
   資源不足轉硃紅；標題列寫明「每小時耗 600 糧、40 刀幣；經驗按預付工時封頂」。
5. `src/ui/city/CityScreen.tsx`：`onTrainStart` 先驗資源，不足即提示「資源不足：N 小時修煉需 X 糧、Y 刀幣」，
   足夠則同時扣糧與刀幣（`withResource`×2）再派單。

## 費率
| 時長 | 糧秣 | 刀幣 |
| --- | --- | --- |
| 1h | 600 | 40 |
| 4h | 2,400 | 160 |
| 8h | 4,800 | 320 |

以起始庫存（糧 51,298／刀幣 12,000）與農田 Lv.1 產量（120／批）衡量：8 小時約佔存糧 9.4%、
刀幣 2.7%，有成本但不致卡死。費率集中於 `TRAIN_COST_PER_HOUR` 兩行，隨時可調。

## 測試
- 新增 `tests/wp33-train-cost.test.ts`（6 條）：三檔計價、派遣記工時、預付封頂、提早領取按實際、
  舊存檔無 `trainPlan` 仍可結算、面板費用文案與 `drill_cost_` 契約。
- 同步 `tests/wp20b-camp.test.ts` 三處 `trainStart` 呼叫為新簽名 `(state, id, hours, now)`。

## 七閘基線（本 PR）
- `npx tsc -b` PASS
- `npx vitest run` 60 files／572 passed
- `node scripts/city-check.mjs` overlap 0／drill-clear／delivery PASS
- `node scripts/ui-check.mjs` areas 276+391+455+158=1280、style alpha 1.00、typography min 10/12 hit 32、
  combat-live 3 entries 全 PASS
- `node scripts/v3-check.mjs` 16 zones 2496×1440 overlaps 0
- `npm run build` 869ms
- `node scripts/check-no-syslog.mjs dist` 15 js／0 hits

## 紅線
`data/*.json`、`public/art/v3/**`、`public/art/ui/**` 零改動；無 `console.log`；ui-check 白名單 11 色內。
