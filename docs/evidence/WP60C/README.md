# WP-60C 六者聯動經濟大曲線：證據包

- 派單：`20261211-0122-from-gemini-TASK-WP60C-SIX-WAY-ECONOMY-CURVE.md`
- 拍板：`20261211-0310-from-gemini-RE-WP60C-ANSWERS.md`（舊數值測試可同步更新；產速按資源田、倉容按官府）
- 基線：`c651b3c`（WP-60B）
- 紅線遵守：`data/*.json` 零改、`public/art/**` 零改

## 1. 正式開局（FORMAL_START ＋ INTERNAL_CONFIG.start 程式層覆寫）

| 資源 | 舊值（WP-57A） | 新值 |
| --- | --- | --- |
| 刀幣 coin | 10,000 | 2,400 |
| 糧 food | 5,000 | 1,200 |
| 木 wood | 5,000 | 1,100 |
| 石 stone | 5,000 | 800 |
| 鐵 iron | 5,000 | 600 |
| 人口 pop | 20 | 20 |
| 玉石 jade | 0 | 0 |

`data/internal.json` 未動，僅在 `src/internal/config.ts` 以 `start: { ...BASE_CONFIG.start, … }` 覆寫，令 `createState()` 與 `FORMAL_START` 一致。

## 2. 四資源產速 × 倉容三段曲線（`src/config/economyCurves.ts`）

產速只看資源田等級（四資源共用）：

| 等級 | Lv.1 | Lv.2 | Lv.3 | Lv.5 | Lv.7 | Lv.10 |
| --- | --- | --- | --- | --- | --- | --- |
| 產速／時 | 600 | 1,000 | 1,500 | 3,600 | 9,500 | 30,000 |

倉容只看官府等級，升資源田不再擴倉：

| 等級 | Lv.1 | Lv.3 | Lv.5 | Lv.7 | Lv.10 |
| --- | --- | --- | --- | --- | --- |
| 四資源倉容 | 2,000 | 6,800 | 27,000 | 95,000 | 540,000 |
| 刀幣倉容 | 4,500 | 15,000 | 58,000 | 200,000 | 1,100,000 |
| 刀幣產速／時 | 1,200 | 3,600 | 9,000 | 30,000 | 90,000 |

滿倉時間（同階、無神壇加成）：Lv.1 3.33h、Lv.2 4.0h、Lv.3 4.53h、Lv.5 7.5h、Lv.7 10h、Lv.10 18h。神壇四季 ×1.6 提升產速，防隔夜爆倉。Lv.11–30 一律 ×1.25 逐級外推，上限 Lv30。

## 3. 徵兵消耗（`src/balance/wp13.ts` `RECRUIT_PRICE`，每 100 兵）

| 兵種 | 刀幣 | 糧 | 木 | 石 | 鐵 | 玉 |
| --- | --- | --- | --- | --- | --- | --- |
| 刀兵 blade | 700 | 450 | 220 | — | — | — |
| 弓兵 bow | 800 | 400 | 400 | — | — | — |
| 盾兵 shield | 1,100 | 600 | — | 420 | 280 | — |
| 戟兵 halberd | 1,500 | 800 | 400 | — | 500 | — |
| 騎兵 cavalry | 2,400 | 1,400 | — | — | 750 | — |
| 學者 scholar | 2,200 | 700 | 800 | 700 | — | — |
| 神獸 beast（每 10 隻） | 3,500 | 2,000 | — | 800 | 1,000 | 1 |

神獸以「每 10 隻」為一檔計價，上表即該檔實數。

## 4. 建築升級成本三段（`buildCostFraction` ＋ `BUILD_COST_WEIGHT`）

比例帶：Lv.2–10 = 15%／22%／35%／40%／45%／50%／60%／68%／75%，Lv.11+ 每級 +1% 封頂 85%；`refLevel = min(官府, 目標等級)`，確保成本嚴格 ≤ 同階倉容。

示例（官府等級 = 目標等級 − 1）：

| 建築 | 升級 | 刀幣 | 木 | 石 | 糧 | 鐵 |
| --- | --- | --- | --- | --- | --- | --- |
| 官府 | Lv.1→2 | 800 | 200 | 200 | — | — |
| 農田 | Lv.1→2 | 200 | 220 | — | — | — |
| 民居 | Lv.1→2 | 400 | 380 | 200 | 320 | — |
| 官府 | Lv.2→3 | 2,112 | 590 | 590 | — | — |

## 5. S1 必贏永久不變量

> 正式開局 ＋ 八步引導賞賜 − 引導升級消耗 ≥ 徵 120 兵（60 刀＋60 弓）打贏 S1 所需消耗。

算式：開局 刀 2,400／糧 1,200／木 1,100／鐵 600／石 800；引導賞賜 刀 3,550／糧 1,000／木 1,500／鐵 350／石 350；引導升級（官府 250＋200、農田 150＋100、森林 150＋100、石窟 200＋150、礦山 200＋150、民居 150＋100）共刀 1,100／木 800。結餘 刀 4,850／糧 2,200／木 1,800／鐵 950／石 1,150；徵 60 刀＋60 弓需 刀 900／糧 510／木 372，結餘充足。此式已寫入 `tests/invariants/gameInvariants.spec.ts`。

## 6. Gate 結果（本機，2026-12-11）

| Gate | 結果 |
| --- | --- |
| `npx tsc --noEmit` | 0 error |
| `npm run lint`（oxlint） | 0 error／73 warning（既有） |
| `npx vitest run` | 1,380 passed／4 skipped（1,384） |
| `npm run ui-check` | 全項 PASS（692 色值、安全框、鏡頭、字級） |
| `npm run city-check` | zones 31、bounds／overlap／drill-clear／delivery 全 PASS |
| `npm run v3-check` | 17 zones、2,496×1,440、overlaps 0、art ok |
| `node scripts/layout-audit.mjs` | 78／78 PASS、零 pageerror、零 console.error |
| `node scripts/visual-qa.mjs` | 39／39 通過、19 張截圖（見 `visual-qa/`） |
| `node scripts/e2e-golden-path.mjs` | 5／5 PASS |

截圖：`visual-qa/01_city_main.png`（HUD 新產速／倉容）、`02_recruit_panel.png`、`08_upgrade_modal.png`（新成本）、`09_pagoda_panel.png`、`10_academy_panel.png`、`18_recruit_caps_lv1.png`、`summary.md`。

## 7. 兼容與邊界

- 舊存檔超出新倉容：不回扣，只擋自然產出溢倉（`resourceCapFor` 封頂），有測試覆蓋（舊 51,298 糧）。
- 刀幣上限語意由「民居等級」改為「官府等級」；民居改為 +10% 刀幣產速／級。
- 市集兌換、民居收稅、北門巡防、景區獎勵等所有 `coinCapFor` 調用點統一改傳官府等級。
