# WP-39B 證據包：徵兵按時間比例取消／寶塔木框雙欄重設

- 基準：`main@9954a17`（WP-39A 已合併）
- 派單：`queue/20261202-0137-from-gemini-TASK-WP39B-RECRUIT-CANCEL-PAGODA.md`
- 分支：`wp39b-recruit-cancel-pagoda`

## 一、徵兵按時間比例取消

**資料層**（`src/config/recruitQueue.ts`）：
- `RecruitJob` 新增 `cost?: { coin; food; iron? }`——下單時把 `recruitTroops()` 實付金額寫入批次，取消時才有退費依據。
- 新增純函數 `planRecruitCancel(job, now)` → `{ progress, completed, remaining, refundRatio }`：
  `progress = clamp((now - startedAt) / (seconds×1000), 0, 1)`；`completed = floor(men × progress)`。
- `pushRecruitQueue(..., cost?)` 末位新增可選參數；主城兩處下單都傳 `result.cost`。

**流程層**（`CityScreen`）：
- 取消改為：`completed` 立即入兵額（`min(completed, 兵種上限 − 現有)`，超出部分不入列）；`remaining/men` 比例退還刀幣／糧／鐵；`applySettlement` 一次落檔並 `markSaved()`。
- Toast 顯示「入列 X／總數（P%），退回 刀幣… 糧… 鐵…」。

**UI**：工部隊列徵兵卡片單行倒數右側按鈕由「取消退費」改「取消·按比例退」，新增 `data-ui-id="recruit_cancel_{id}"` 與提示。取消後該兵種行即解鎖可重新下單（`RecruitPanel` 以在隊 job 鎖行）。

**邊界**：0%／50%／99%、0 秒工期、超時（100%）、負時間（0%）皆測；退費＝實付×剩餘比例，零超退、零蒸發。

## 二、寶塔（墨家鎮城塔）木框雙欄重設

- 頂欄改用 `HUD.modalHeader` 木框山水橫幅＋黑底金框牌匾「寶塔」＋「墨家鎮城塔 Lv.X」＋右側「已通 N／15 層」。
- **雙欄**：左 228px 為 5 段塔階清單（1–3／4–6／7–9／10–12／13–15），每格 `tower_floor_{n}` 以 `data-state` 標 `cleared / open / locked`，選中格金底；右 `1fr` 為所選層詳情卡。
- 詳情卡：層名＋第 N 層＋狀態、敵軍編制（`unitName()` 一律繁中：刀兵／戟兵／弓兵／盾兵／騎兵／學者／神獸）、首通聲望、玉石／生鐵、幻影兵制說明、「挑戰本層」主鈕；已通層改出「一鍵掃蕩（重複通關）」鈕（走 `onFightTower(floor)`，重複通關只給少量鐵玉、無聲望）。
- 舊版純黑 `<table>` 與 `${draft.count} ${draft.type}` 英文殘留整段移除。

## 三、七閘（本地）

| 閘 | 結果 |
|---|---|
| `npx tsc -b` | PASS |
| `npx vitest run` | **78 files／787 passed**（新增 `tests/wp39b-recruit-cancel-pagoda.test.ts` 12 條） |
| `node scripts/city-check.mjs` | PASS |
| `node scripts/ui-check.mjs` | PASS（6 行全 PASS） |
| `node scripts/v3-check.mjs` | PASS（17 zones） |
| `npm run build` | PASS（1.23s） |
| `node scripts/check-no-syslog.mjs dist` | PASS（15 js，0 hits） |

## 四、基線修正

- `tests/wp32-recruit-slider.test.ts`：`pushRecruitQueue(...)` 斷言補第 7 參數 `result.cost`（簽名擴充，語意不變）。

## 五、已知限制

- 掃蕩目前是「該層重複通關」（打一場），非一次掃全 15 層；如需批次掃到最高已通層需另拍板（涉及多次戰鬥耗時與獎勵結算）。
- VM 無 playwright，雙欄寶塔只經源碼審查＋邏輯測試，未實機截圖。
