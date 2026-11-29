# WP-28A · 書院科技樹＋工坊強化鍛造

## 交付
- `src/config/techTree.ts`：12 項（內政 4／軍事 5／城防 3），Lv.1–5；成本 `base × 1.65^(L-1)`，名義工時 `180 × 2^(L-1)` 秒（`?dev=1` 顯示 ÷10）。`aggregateTech()` 一次過輸出農／林／礦／稅／盾防／弓攻／騎攻／經驗／神獸／城牆減傷／統御／行軍係數。
- `src/config/forge.ts`：`+1~+10`，每級六維 +10%；`+1~+5` 必成、`+6~+10` 失拜不碎不降、祝福 +20/100 保底；定向鍛造紅 12／金 35／暗金 90 碎片，暗金排重已持有款。
- `src/general/types.ts`／`engine.ts`：roster 新增 `tech`／`forge`／`bless`／`shards`，舊存檔缺欄自動補，不清已存資料。
- UI：新 `src/ui/city/TechPanel.tsx`（書院，由寶塔面板「墨家書院」掣進入）、`src/ui/city/ForgePanel.tsx`（工坊，左欄「裝備」掣進入）；`CityScreen` 接線扣費與存檔。
- 測試：`tests/wp28a-tech-forge.test.ts` 10 條。

## 閘結果
tsc／vitest 50 檔 473 條／city-check／ui-check／v3-check／build 1.06s／no-syslog 全 PASS。

## 備註
- 科技「研習時間」為單機即時完成（不佔營造隊列）；時間常數保留作日後排程用，UI 未顯示倒數。
- `aggregateTech()` 效果表已備，產出乘數接線留待後續小包（避免本包改動 economy tick 影響既有平衡）。
