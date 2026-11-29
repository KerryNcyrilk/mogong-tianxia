# WP-15 BATTLE-ENTRY-AND-HUD-CLEANUP · 證據

基准：`main@61a44603`（PR #28 合併後）。分支 `cursor/battle-entry-hud-cleanup`。
紅線檔 `data/units.json`、`data/stages.json`、`data/cityLayoutV3.json`、`public/art/**` 零改動。

## 1. 主城進入戰鬥入口
- 右上「出城」(`data-ui-id="ring_exit"`) 與主城「北門塔」熱區（`gate_n` action `MOCK_出城`）同一入口：開置中 `CityModal label="expedition"`，內裡是 `StageMap`「出征選關」。
- 三關卡（S1 野村／S2 山口／S3 秦營）各顯示：建議等級（`stage.level`）、敵兵總數與兵種明細、獎勵經驗（`WIN_EXP_PER_ENEMY_BY_STAGE` 4／敵 × 敵兵，疊 `winExpPerEnemyOf` 覆寫）、戰利品（敵兵×2 刀幣）、「立即出戰」(`data-ui-id="stage_go_<id>"`)。
- 校場未編隊時按鈕 disabled；有陣容即入 `ExpeditionView`（12×8 手動棋盤），勝／敗／撤退後由結算面板「回城」(`settle-back`) 或頂欄「撤退回城」返回主城，經驗與戰利品即時回寫。

## 2. 零死掣
新增 `src/ui/city/actions.ts`：`messageLabel` / `underDevText` / `underDevOf`，統一文案 **`【功能名稱】開發中，敬請期待`**。
覆蓋：任務、聯盟、組隊、論壇、幫助、充值、商城、待建隊列、工坊、馬廐、池塘、亭院、寶塔、探險、情報、聊天分頁（保留切頁，同時提示頻道開發中）。
建築／競技／技能／裝備／校場／酒館／點兵場／徵兵／升級／資源／出城 等已有下一步動作的入口保持原行為。

## 3. 移除玩家端存檔
`CornerButtons` 刪 `ring_save`；`CityScreen` 不再 import／掛 `SavePanel`、刪 `saveOpen` 狀態。右上只剩出城／探險／情報／音效。
背景自動保存照舊（`persist.save`、`markSaved`、每 15 秒存檔）；開發者控制台（`?dev=1`）內的快照／存檔校驗保留。

## 4. 真瀏覽器 E2E（無頭 Chromium，1512×982，本地 `vite preview`）
腳本：`/tmp/wp15_e2e.py`（Playwright + `/usr/local/bin/chromium`）。種子：`mogong.general.v1` 三格陣容（刀 200／弓 200／騎 140）。

| # | 驗證 | 結果 |
|---|---|---|
| 1 | 主城載入、右上無 `ring_save`、HUD 內無「存檔」字樣 | PASS |
| 2 | 點「出城」→ 出征選關置中彈窗、S1/S2/S3 齊、建議 Lv./獎勵經驗 齊 | PASS |
| 3 | 三個「立即出戰」皆 enabled | PASS |
| 4 | 點 S1 立即出戰 → `expedition_view` + `expedition-board`（12×8） | PASS |
| 5 | 撤退回城 → 回主城 | PASS |
| 6 | 任務／幫助／情報 → `【任務】/【幫助】/【情報】開發中，敬請期待` | PASS |
| 7 | 待建隊列（`queue_wait`）→ `【待建隊列】開發中，敬請期待` | PASS |
| 8 | console 0 error | PASS |

截圖：`1-city-1512.jpg`、`2-expedition-modal.jpg`、`3-battle-enter.jpg`、`4-back-city.jpg`、`5-toast-intel.jpg`、`6-toast-queue.jpg`。

## 5. 六閘
`npx tsc -b` PASS；`npx vitest run` **21 files／208 passed**；`city-check` PASS（0 overlap）；`ui-check` 全 PASS；`v3-check` PASS（15 zones）；`npm run build` ✓；`check-no-syslog dist` PASS（15 js、0 hits）。

## 6. 備註
- 選關彈窗仍叫「大地圖 40×40 ｜ 關卡」字樣（保留 B7 語義與既有靜態測試）；實際已由全屏大地圖改為置中彈窗卡片。
- 待建隊列格原本係純顯示 `div`，現對 `status: queued` 加 `role="button"` 與點擊提示；`building` 狀態不加。
