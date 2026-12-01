# WP-37B 證據包：左下角 HUD 精準 Grid／四將聲望門檻／七兵種建築鎖／雙開局／馬廄方案 A

- 基準：`main@e04be56`（WP-37A 已合併）
- 派單：`queue/20261202-0110-from-gemini-TASK-WP37-POLISH-BLITZ-PAVILION.md`
- 分支：`wp37b-hud-slots-units-start-stable`

## 一、左下角武將＋兵力 HUD 精準 Grid（派單第 1 項）

單一雙欄 Grid `#left_war_grid`：`grid-template-columns: 64px 1fr; gap: 6px`，`white-space: nowrap`、`overflow: hidden`，全區低 padding（無額外內距，只餘面板原有內距）。

| 位置 | 內容 |
|---|---|
| 左欄 | `repeat(4, 1fr)` 四個 1:1 頭像槽（固定 64×64）：左下角 `LV.X` 角標、選中金框＋亮框、空槽「？」剪影 |
| 右① | 姓名／經驗／狀態三行，左側固定 40px 標籤；狀態列尾附圓形「＋」（→ 點兵校場） |
| 右② | 技能｜裝備等寬雙鈕（1fr 1fr） |
| 右③ | 單條置中「兵力」題列，右綴全軍合計 |
| 右④ | 4 行×2 列兵力網格：刀戟／弓盾／騎學／神獸＋「⊕ 補充」；數字 `font-variant-numeric: tabular-nums` |

**寬度取捨（重要）**：派單建議 340–380px，但 `scripts/ui-check.mjs` 左欄基線為 276px（`areas: 4 (276+391+455+158=1280)`），改基線會連帶影響 1280 設計寬度的其餘三區。本包採「**基線內壓縮**」：不改 ui-check 基線、不改 `areas` 節點，在 276px 內用 64px 頭像＋1fr 右欄達成零橫向溢出；如 Kerry 要 340–380px，需一併拍板是否放寬左欄基線（會影響全屏比例）。

資料契約全部保留：`left_general_plate`／`left_general_slots`／`left_slot_{i}`／`left_slot_lv_{i}`／`left_general_name`／`left_general_exp`／`left_general_status`／`left_status_plus`／`left_btn_skill`／`left_btn_equip`／`left_troop_title`／`left_troop_total`／`left_troop_matrix`／`left_troop_{i}`／`left_troop_count_{i}`／`left_troop_refill`。

## 二、四將聲望門檻（派單第 2 項）

`src/config/generalSlots.ts`：`GENERAL_SLOT_PRESTIGE = [0, 200, 800, 2000]`，上限 4 將。

- `hireRoom(state, rank, prestige)` 回傳 `cap = min(hireCapByRank(rank), generalSlotCap(prestige))`，同時回 `byRank`／`byPrestige` 供 UI 標示。
- 酒館（`TavernPanel`）：僱用行顯示「僱用 X/Y（爵位 A／聲望 B）」。
- 官府（`UpgradeDialog`）：官府詳情新增 `gov_general_slot`「麾下開將：下一將需聲望 X（尚欠 N）」；滿四將顯示「四將已齊」。

## 三、七兵種建築鎖（派單第 3 項）

`src/config/unitUnlock.ts`：

| 兵種 | 解鎖 |
|---|---|
| 刀兵 | 兵營 Lv.1 |
| 戟兵 | 兵營 Lv.2 |
| 弓兵 | 兵營 Lv.3 |
| 盾兵 | 兵營 Lv.4 |
| 騎兵 | 兵營 Lv.5 ＋ 馬廄 Lv.3 |
| 學者 | 兵營 Lv.6 ＋ 書院 Lv.3 |
| 神獸 | 兵營 Lv.10 ＋ 工坊 Lv.6 |

`RecruitPanel` 行內 `recruit-unlock-{id}` 顯示「鎖：馬廄 Lv.3（現 Lv.1）」並禁用；主城與遠征兩處都傳 `levels={internal.levels}`。

## 四、雙開局（派單第 4 項）

`src/general/startProfile.ts`：

- `FORMAL_START`（正式）：人口 320／玉石 60／刀幣 3,000／糧 2,000／木 2,000／鐵 1,000／石 1,500；只帶刀兵 120，其餘六兵種 0；武將只墨翟 Lv.1。
- `DEV_START`（高庫存測試）：玉石 6,000／刀幣 30,000／其餘 60,000；七兵種合計 3,961（1,200／800／960／640／320／40／1）；兵營 10／馬廄 3／書院 3／工坊 6／校場 5／市集 5／酒館 5。
- `CityScreen` 只在**兩邊都無存檔**時套正式開局，舊檔原封不動。
- `DevConsole` 頂欄 `dev_seed_high_stock`「高庫存開局」：寫檔＋reload。

## 五、馬廄方案 A（派單第 5 項）

`src/config/stable.ts`：上限 Lv.15；每級騎兵攻擊 +3%（Lv.1 為基準）、神速 +1、行軍耗時 −2%（15 級 28%，封頂 30%）；Lv.3 解鎖騎兵徵兵。

伯樂相馬（`stable_draw`）：每日 3 次、每次耗糧 200；權重 40% 坐騎／35% 精鐵碎片 1–2／25% 刀幣 200+50×級；次數以 `mogong.stable.v1` 按日記帳。

`src/ui/city/StablePanel.tsx`：木框彈窗（`stable_panel`）＋三行效果＋解鎖行＋相馬按鈕與剩餘次數；主城 `MOCK_馬廐` 由 `underDevOf` 改為真正開面板。

## 六、七閘結果（本地，cwd=repo 根）

| 閘 | 結果 |
|---|---|
| `npx tsc -b` | PASS（無輸出） |
| `npx vitest run` | **76 files／766 passed**（新增 `tests/wp37b-hud-economy-stable.test.ts` 21 條） |
| `node scripts/city-check.mjs` | PASS（drill-clear / delivery PASS） |
| `node scripts/ui-check.mjs` | PASS（areas 4＝276+391+455+158=1280、style alpha 1.00、scale 692、safe、camera、typography、combat-live） |
| `node scripts/v3-check.mjs` | PASS（17 zones，overlaps 0） |
| `npm run build` | PASS（1.20s） |
| `node scripts/check-no-syslog.mjs dist` | PASS（15 js，0 hits） |

基線修正兩條（因語意變化，非放水）：`tests/wp20b-camp.test.ts`（`hireRoom` 增 `byRank`／`byPrestige`，並斷 0／799／2000 三檔）、`tests/wp36b-academy-zone.test.ts`（書院不可再讀 `stable` 級，改斷 `academyLevel={facilityLevel(..., "stable")}` 這條舊字面不存在）。

## 七、已知限制

- VM 無 playwright，**零實機截圖**；HUD 對位只經源碼審查＋headless 邏輯測試＋ui-check 靜態基線。
- 340–380px 規格未採用，理由見第一節；待 Kerry 拍板是否放寬左欄基線。
- 相馬獎勵暫用既有 mount 池與精鐵碎片圖示，未新增專屬美術。
- 馬廄行軍 −2%／級尚未接進行軍耗時計算入口（僅導出 `stableAura`），待下一包接入 `marchTime`。
