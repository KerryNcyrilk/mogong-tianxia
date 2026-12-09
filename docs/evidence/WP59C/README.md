# WP-59C 證據包：進程解鎖節奏與引導補強

## 一、五項交付
1. **校場 0 兵單兵種一鍵補滿**：`fillUnitForGeneral`（`src/general/camp.ts`）按單將上限由兵營庫存補滿指定兵種，空槽自動建立；`DrillPanel` 每行「補滿」直接呼叫 `onFillUnit`，不再靠滑桿草稿兩步。截圖 `01_drill_fill_full.png`（刀兵 0 → 480／上限 480）。
2. **北門告急嚴格綁北門塔 Lv.2**：`NORTHGATE_ALERT_GATE_LEVEL = 2`；Lv.1 時告急事件與頂部紅框入口均不觸發／不顯示。
3. **新建築聚光燈＋古風解說卡**：修正引導期間仍寫入已解鎖快照的根因，引導內解鎖亦會出卡；起神壇（不在 FACILITIES）納入解鎖清單；`guidedBuildings[]` 持久化去重，新局以全新名冊重生。
4. **民居調耗**：刀幣 1,200 → 600，改耗糧 320／木 380／石 200；工期 120 秒不變。
5. **解鎖節奏重排（官府單一門檻）**：Lv.1 官府／民居／農田／森林／徵兵營／點兵校場；Lv.2 礦山／石窟／市集／酒館；Lv.3 工坊／北門塔；Lv.4 馬廄／亭院；Lv.5 墨家書院／池塘／寶塔。武將位 Lv.1／2／3／5，酒館不遲於第 2 位。四階段只留兵種與階段標籤；高階寶庫仍走階段四（Lv.7＋里程碑）。

## 二、閘門
- `tsc -b`：綠
- `vitest run`：135 檔／1,343 passed／4 skipped（新增 `tests/wp59c-progression-learning.test.ts` 13 項；按新節奏更新 `four-stage-unlock`／`lean-start-tutorial`／`wp18-facilities`／`wp36b-academy-zone`／`wp49-northgate-defense`／`wp53b-weather-defer` 期望值）
- `npm run lint`：0 error／73 warning
- `npm run build`：綠
- `city-check`／`v3-check`／`ui-check`／`check-no-syslog`：全 PASS
- `visual-qa`：**36／36**（17 張截圖，新增 ⑯ 校場補滿＋北門告急 Lv.2 門檻）

## 三、備註
- 本次不改 `data/*.json`，不改 `public/art/v3/**`。
- 舊測試只改期望值以配合新節奏，未放寬檢查；新增測試覆蓋補滿六種原因、告急 Lv.1 擋閘、官府門檻表、酒館／武將位同步、民居成本與引導聚光燈接線。
