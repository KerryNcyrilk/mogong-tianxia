# WP-63A：壓縮高頻補兵與佇列操作摩擦

## 問題（高頻操作的三處摩擦）

1. **戰後補兵要繞一圈**：打完一仗殘兵只剩六、七成，想再打同一關或下一關，必須「結算 → 回城 → 徵兵營／點兵校場 → 重新編隊 → 選關」，一趟四、五次點擊，高頻刷關時極其耗神。結算頁也看不到「陣容現在到底剩多少」。
2. **出征頁逐格補兵**：選關頁的編隊要一格一格按 `+` 補，三格就得點三次，且沒有一處總覽告訴玩家「還差多少人」。
3. **倒數要開窗才看得到**：建造與徵兵的倒數只存在於各自的建築彈窗裡，想確認「森林還要多久」「刀兵還差幾秒」就得反覆開窗關窗。

## 做法

### 一、戰後結算「補滿再戰／補滿挑戰下一關」

- 結算頁（戰績冊）新增「出征陣容」卡：`陣容兵力：67%（480／720）`，未滿編時數字轉朱砂色，並註明「補滿即接戰：直接由徵兵營現有庫存撥兵，免返城、免開點兵校場」。
- 卡下即接主動作掣（金階木框）：勝利且有下一關為「補 滿 挑 戰 下 一 關」，失敗或重刷本關為「補 滿 再 戰」；滿編時則顯示「挑 戰 下 一 關」。主掣整組上移至摘要之後、詳情卡（聲望、經驗、掉落）之前——1440×810 首屏即可見，不必捲動紙卷。原本的「再整兵馬／返回主城」留在最下方。
- 補兵全部走 `src/general/refill.ts` 的 `refillLineup()`：只補**既有編隊格**到 `commandCapByUnit()` 上限、跳過北門駐防將、跳過未解鎖兵種，庫存不足即「盡補」，回傳 `deficits[]`（`刀兵尚缺 120、弓兵尚缺 60` 由 `deficitsText()` 產出）。補完立即接戰，0 次返城。
- 庫存不足時，卡下以朱砂細字列缺口，並附古風小掣「前往徵兵」直跳主城徵兵營。0 兵時不開戰（`canLaunchAfterRefill()` 只認 `after.current > 0`，維持 WP-51 的 0 兵禁戰不變量）。

### 二、選關出征頁「全軍補滿」

- 出征準備面板新增 `stage_fill_row`：讀數 `陣容兵力 13%（60／480）· 尚缺 420`，右側古風掣「全 軍 補 滿」；已滿編時掣轉停用態並顯示「兵員已滿」，讀數同時轉「尚缺 0」。
- **預設皮膚（三國羊皮紙皮 `SanguoStageMap`）與舊皮（`StageMap`）兩套都接同一支補滿列**：可點狀態由 `ready` 與缺口共同決定，滿編或未編隊時不亮。
- 點按即以同一支 `refillLineup()` 由兵營庫存一次補滿全部上陣武將，即時刷新總兵力對比與「兵馬未足」提示；庫存不足則盡補，並在列內顯示「庫存不足，已盡補：刀兵尚缺 120…」＋「前往徵兵」入口。

### 三、主城 HUD「營造令」佇列牌

- 頂欄左側（季節牌右側）新增深木／青銅細邊狀態牌 `city_hud_deck`，內含 `HudQueueCard`：
  - 建造：`建 森林 Lv.2 00:53`（建築中文名＋實時倒數；建築 label 為「森林」而非「林場」）
  - 徵兵：`募 徵募刀兵 00:18`；到期轉 `刀兵 已徵募` 並以暗金 `complete` 高亮
  - 完工後顯示「森林 已完工」暗金高亮（見 13 號截圖），`QUEUE_DONE_LINGER_MS = 6000` 後自動收起
- 點任何一條狀態牌即跳轉：建造 → 直接開該建築升級卷宗；徵兵 → 開徵兵營並註明「徵兵營 · 徵募佇列」。
- 尺寸**不隨地圖縮放放大**（`clamp(scale, 0.8, 1.15)`，寬 168／232），否則 2560 視口牌組會撐爆頂部安全帶並壓住森林／石窟熱區。`SeasonBadge` 為此新增 `anchored={false}`，交由牌組排版。
- 新局 `newGame()` 會 `resetQueueCard()` ＋ `resetRecruitQueue()`，完工殘留不會跨局。

## 結果

七項閘門全綠（實機跑於雲端 Linux 主機、Node 22、Chromium headless；於本機重跑亦全綠）：

| 閘門 | 指令 | 結果 |
| --- | --- | --- |
| 型別 | `npx tsc -b` | 0 錯 |
| 建置 | `npx vite build` | 綠（dist 產出正常） |
| 單元測試 | `npx vitest run` | **201 檔 / 1795 通過（4 skipped）**，含新增 `tests/wp63a-refill-queue.test.ts` 12 項 |
| UI 規範 | `node scripts/ui-check.mjs` | style／scale／safe／camera／typography／combat-live 全 PASS |
| 版面稽核（主線 WP-58B） | `node scripts/layout-audit.mjs` | **78／78 PASS** |
| 版面稽核（WP-63A 專項） | `node scripts/layout-audit-queue.mjs` | **42／42 PASS** |
| 端到端（WP-63A） | `node scripts/e2e.mjs` | **18／18 PASS** |
| 端到端（黃金路徑） | `node scripts/e2e-golden-path.mjs` | **8／8 PASS** |
| 視覺閘門 | `node scripts/visual-qa.mjs` | **48／48 PASS** |
| 系統日誌殘留 | `node scripts/check-no-syslog.mjs dist` | PASS（24 個 js，0 命中） |

- **兵力守恆可證**：e2e 實測刀兵 `4000 → 3580`（出征頁全軍補滿，+420 全數由兵營扣減）、`3580 → 3429`（結算頁補滿再戰，+151 同樣由兵營扣減），全程零無中生有、零超編。
- **四視口版面**：1440／1512／2560／390 佇列牌皆完整落在安全帶內，不壓 17+1 區熱區，零頁面溢出、零 pageerror／console.error。
- 閘門腳本：沿用 main 的 `scripts/layout-audit.mjs`（WP-58B，port 4174）；本卡新增 `scripts/layout-audit-queue.mjs`（WP-63A 專項，port 4173）與 `scripts/e2e.mjs`，並新增 `.github/workflows/layout-e2e.yml` 兩個 job（版面稽核、端到端）常駐 CI。

## 限制

- 「下一已解鎖關卡」以 `data/stages.json` 的陣列索引 +1 判定（現行 3 關），尚無獨立解鎖鎖鏈；打到最後一關時掣文字退回「補 滿 再 戰」並提示「已是最後一關」。
- 「盡補」只補既有編隊格，不自動增開新格（避免替玩家決定兵種配比）；全滅後編隊被清空的情況，以出征前的 orders 為基準重建格。
- 佇列牌只顯示最近 2（compact）／3（desktop）條；更多佇列仍以既有底部建造面板為準。
- 版面稽核腳本注入遮罩時會一併屏蔽教學引導條（`modi_outbound_bar`／`modi_epilogue_bar`／`modi_tutorial_bar`）——這些屬既有引導浮層，非主城建築熱區。

## 證據

- `01-hud-before-no-card.png` / `02-hud-after-with-card.png`：**同一版 build、同一份存檔**，僅切換營造令牌顯示的 before／after 對照（`建 森林 Lv.2 00:53`）
- `03-layout-1440x810.png` / `04-layout-1512x982.png` / `05-layout-2560x1440.png` / `06-layout-390x844.png`：四視口版面稽核實拍
- `07-stage-fill-gap.png`：出征準備面板缺口讀數 `陣容兵力 13%（60／480）· 尚缺 420`＋「全 軍 補 滿」
- `08-stage-fill-full.png`：一鍵補滿後轉「兵員已滿」、`尚缺 0`、100%
- `09-settle-refill-readout.png`：戰績冊「出征陣容 `陣容兵力：67%（480／720）`」＋首屏可見的「補 滿 再 戰」
- `10-refill-then-fight.png`：補滿後直接接戰（未返城）
- `11-queue-card-to-building.png`：點佇列牌直開「森林升級」卷宗
- `12-settlement-seal-style.png`：結算紙卷朱砂印與新增卡片的古風一致性
- `13-queue-done-gold.png`：建造完工當下「建 森林 已完工」暗金高亮
- 01／02／13 由 `node scripts/wp63a-evidence.mjs` 重拍（先 `npm run build`，腳本自起 preview 於 4176）；03–06 取自 `layout-audit-out/`，07–11 取自 `e2e-out/`，12 取自 `visual-qa-out/`。
