# WP-28B · 40×40 單機大地圖

## 交付
- `src/config/worldMap.ts`：`MAP_SIZE 40`、主城 `(20,20)`、`WORLD_SEED 20261130` 確定性生成；切比雪夫四圈（近郊 1–6／邊境 7–12／前線 13–17／禁區 18–20），四角 `(1,1)(38,1)(1,38)(38,38)` 固定秦軍要塞。
- 佔領上限 `min(4, 1 + floor(官府Lv/4))`；禁區／主城／要塞不可直接佔（`claimable`）。
- 行軍 `max(15, round(d × 12 × supplyFactor))`，`supplyFactor` 接 WP-28A 急行輜重（下限 0.68）。
- 駐守 `garrisonYield`：每小時 40×tier，封頂 12 小時；遺跡出刀幣，空地零。
- 存檔 `roster.claims`（`"x,y"` → 佔領時間戳），舊檔缺欄自動補 `{}`。
- UI：`src/ui/city/WorldMapPanel.tsx`，由北門塔出征面板新增第三個 tab「天下圖（40×40）」進入；點格看圈／產出／行軍／駐守時數，可佔領、收取、撤守。
- 測試：`tests/wp28b-world-map.test.ts` 7 條（含同 seed 不變、四圈邊界、四角要塞、上限、行軍、12h 封頂、禁區不可佔）。

## 閘結果
tsc／vitest 51 檔 480 條／city-check／ui-check／v3-check／build 1.14s／no-syslog 全 PASS。

## 備註
- 地圖為單機固定種子，不入紅線資料檔；玩家佔領狀態存在存檔。
- 駐守產出為「按掣收取」制，未做背景自動入帳，避免與離線結算重複計算。
