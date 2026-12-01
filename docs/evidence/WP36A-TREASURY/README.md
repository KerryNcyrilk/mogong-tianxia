# WP-36A 墨城寶庫（道具庫）

## 目的

Kerry 指示先立「寶庫（道具庫）」，令 WP-35A-C 的急築令一落地即有正式存放與使用入口。本包只做**系統與入口**，獎勵產出留待 35A-C（簽到第 7 日／古塔首通／S1–S10 過關）。

## 改動

| 檔案 | 內容 |
|---|---|
| `src/config/itemsConsumable.ts`（新） | 七款道具定義：急築令（每枚 −15 分鐘，`RUSH_SECONDS=900`）、百煉精鐵碎片、糧／木／鐵／刀幣補給箱、武將兵法經驗書（800 點）；三分類加速／資源／養成；`consumableOf`／`consumablesOf` |
| `src/general/treasury.ts`（新） | 背包存取純邏輯：`ensureInventory`（清負數非數字）、`itemCount`／`setItemCount`（精鐵碎片以 `shards` 為唯一真相）、`grantItems`、`takeItems`（不足扣到 0 不負數）、`inventoryTotal` |
| `src/general/types.ts` | `RosterState` 加 `inventory?: Record<string, number>` |
| `src/general/engine.ts` | `createRoster` 補 `inventory: {}`；`deserialize` 逐欄補齊並套 `ensureInventory`，舊存檔安全遷移 |
| `src/ui/city/TreasuryPanel.tsx`（新） | 木框山水橫幅＋分類頁籤（全部／加速／資源／養成）＋道具格（圖標＋名稱＋數量）＋右側詳情（說明、持有量、使用／使用全部、前往工坊鍛造／前往營造隊列） |
| `src/ui/city/CityScreen.tsx` | 左欄「寶庫」由「開發中」改開真彈窗；`useTreasuryItem` 結算：資源箱入庫（受上限約束）、經驗書走 `gainExp`、急築令逐枚扣營造隊列 `remaining`（無工程時提示且不扣） |
| `tests/wp36a-treasury.test.ts`（新） | 10 條：道具齊備與 id 唯一、急築令 15 分／箱量／經驗 800、分類篩選、入庫扣減不負數、碎片 `shards` 同步、總件數、舊存檔遷移與垃圾值清零、存檔往返、經驗書結算、入口接線 |

## 七閘

- `npx tsc -b`：通過
- `npx vitest run`：**68 files／661 passed**（新增 1 檔 10 條）
- `node scripts/city-check.mjs`：bounds／overlap 0／drill-clear／delivery PASS
- `node scripts/ui-check.mjs`：safe／camera／typography／combat-live／drill-clear／delivery 全 PASS 0 FAIL
- `node scripts/v3-check.mjs`：16 zones／2496×1440／overlaps 0
- `npm run build`：通過
- `node scripts/check-no-syslog.mjs dist`：15 js／0 hits

## 已知限制（誠實標注）

- 本包**未接獎勵產出**：寶庫開局為空，急築令與資源箱要等 WP-35A-C 加入簽到第 7 日、古塔首通、S1–S10 過關獎勵後才有存量。
- 急築令圖示暫借 B2「加速符·30分」（`speedup_30.png`），名稱與說明以 `itemsConsumable.ts` 為準；未新增美術檔。
- 百煉精鐵碎片圖示暫借「鐵箱」，待美術補專屬碎片圖後只改 `sprite` 一行。
- 移動端 1512×982／1280×720 未經實機截圖驗收（vm 無 playwright，只能源碼審查＋headless 邏輯測試）。
