# WP-37A：亭院按圖重設 ＋ 已通關一鍵掃蕩 ＋ 自動戰鬥放慢

派單：`queue/20261202-0110-from-gemini-TASK-WP37-POLISH-BLITZ-PAVILION.md`（WP-37A 段）。
參考圖：`refs/ref_pavilion.jpg`（1024×576 縮圖）。
紅線：零改動（`data/*.json`、`public/art/**` 全未動）。

## 1. 亭院（名士雅集）按圖重設

`src/ui/city/ScenicPanel.tsx`（pavilion 分支整段重寫，`data-ui-id` 契約保留）：

| 區塊 | 實作 |
|---|---|
| 頂部木框山水橫幅 | `HUD.modalHeader` 底圖；左「亭院」黑底金框牌（`pavilion_plaque`）＋「名士雅集 Lv.{level}」（`pavilion_level`）；右「升級」／「關閉」並排（`pavilion_upgrade`／`pavilion_close`） |
| 提示條 | 官府未解鎖時「官府未解鎖，只可預覽」；可訪「門外有名士候見」；否則「距下次名士來訪：hh:mm:ss」 |
| 宣紙捲軸主卡 | 米黃漸變紙底＋雙層木框；名士標題（`pavilion_event_title`）、古風敘述（`pavilion_event_desc`）；兩枚等寬大按鈕（標題＋獎勵副標），未解鎖／未到訪一律 `disabled`（只預覽） |
| 6 名士頁籤 | `grid-template-columns: repeat(6, 1fr)`；墨者論劍／遊方匠師／縱橫策士／隱世醫者／雲遊樂師／散財豪商（`pavilion_tab_{id}`），點擊切換預覽；到訪時鎖定為當前奇遇 |
| 底部小字 | 「名士每隔六小時來訪，每次二選一。」（`pavilion_foot`） |
| 被動說明 | 右上保留「校場修煉經驗 ×1.xx（每級 +4%）」（`pavilion_bonus`） |

面板寬度：亭院 800，其餘 720。零 Q 版、零新色 token（非 token 色以 `rgb()` 表示，滿足 `ui-check` style 閘）。

## 2. 已通關一鍵掃蕩

- `StageMap.tsx`：新增 `onSweep`；每關 `cleared = isStageCleared(roster, stage.id)`，只有已首通關卡多出一枚「一鍵掃蕩」（`stage_sweep_{id}`），未編隊時 disabled。
- `CityScreen.tsx`：`stageSweep` 狀態；`onSweep` → 關選關 → `setStageId` → `ExpeditionView autoResolve`；key 加 `sweep/play` 分流，重開不沿用舊快照。
- `ExpeditionView.tsx`：`autoResolve` 時不播入場黑幕；`sweep()` 用 `createBoard` ＋ `autoTurn` headless 跑（上限 240 回合，未收束按敗退），終局盤交回 `finish()`——戰損、經驗、刀幣、掉寶、20 場保底、首通判定全部走原路徑，無另寫一套公式。
- 設計取捨：用同一套 12×8 引擎而非概率表，掃蕩結果與手動打完一致；已通關才可掃，故不會偷首通聲望與急築令。

## 3. 自動戰鬥放慢

新增 `src/combat/pacing.ts`（單一真相）：

| 倍速 | 託管（我方） | 敵軍回合 |
|---|---|---|
| 1× | 1,100ms | 950ms |
| 2× | 550ms | 480ms |

`BattleView.tsx` 兩處 `setInterval` 改用 `autoStepMs(speed)`／`foeStepMs(speed)`，不再散落 `Math.round(600 / speed)` 魔術數。

## 4. 測試

- 新增 `tests/wp37a-pavilion-sweep-pace.test.ts`（10 條）：橫幅／頁籤／二選一契約、掃蕩只對已通關、headless 實跑 300 刀兵勝野村、節奏四值。
- 基線更新：`tests/wp34-polish-tech-skills.test.ts`（舊 `600/480` 正則 → `autoStepMs/foeStepMs`）、`tests/p0-settle-ui7.test.ts`（ExpeditionView key 加 sweep 段）。

## 5. 七閘

| 閘 | 結果 |
|---|---|
| `npx tsc -b` | PASS |
| `npx vitest run` | **75 files／745 passed** |
| `city-check` | zones 31 PASS／overlap 0／drill-clear／delivery |
| `ui-check` | 7 行全 PASS（areas 276+391+455+158=1280；style alpha 1.00） |
| `v3-check` | 17 zones／2496×1440／overlaps 0 |
| `npm run build` | ✓ 1.22s |
| `check-no-syslog dist` | 15 js／0 hits |

## 6. 未做／待拍板

- WP-37B（左下角 HUD Grid 重構、200/800/2000 聲望、7 兵種建築鎖、雙開局、馬廄方案 A）另開一張 PR。
- 掃蕩的「輕微戰損」目前＝自動戰鬥真實戰損（保留殘兵），未再套額外折扣；如要固定折扣率請另行拍板。
