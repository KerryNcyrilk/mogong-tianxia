# WP32A-FIX：徵兵營入口統一（Kerry 實測「冇改到徵兵」）＋校場版面定稿微調

派單：`queue/20261130-2324-…TASK-WP32A-FIX-LIVE-BARRACK.md`（緊急插修）
＋ `queue/20261130-2317-…TASK-WP32-DRILL-UI-REF.md`（併入 WP-32 版面定稿）

## 一、根因（雙面板分岔）

主城建築「徵兵營」走 `goZone("barrack") → setBarrackOpen(true)` → 渲染 **舊 `BarrackPanel.tsx`**（WP-19B 表格式「存量／上限／一鍵收兵」），
而 WP32-A 只重寫了 `RecruitPanel.tsx`（滑桿版），只有 `recruitUnit` 入口會開它。
所以 Kerry 點「徵兵營」見到舊介面＝**確實冇改到該入口**。

## 二、修法

- `CityScreen.tsx`：`barrackOpen` 區塊改渲染 `<RecruitPanel>`（同一個滑桿面板），移除 `BarrackPanel` import 與 `barrackNotice` 舊 state。
- `RecruitPanel.tsx`：頂欄標題改「徵兵營」；新增收兵條（`recruit_pending_bar`：待入列／可收／`recruit_collect` 一鍵收兵），把舊面板唯一的專屬功能接回。
- 兩條入口（建築「徵兵營」、`recruitUnit` 指令）**渲染同一個組件**，日後只改一個檔。
- `BarrackPanel.tsx` 保留在盤（`tests/p0-settle-ui7.test.ts` 仍讀其源碼字樣），但已無任何 UI 入口引用，屬歷史遺留，可下一包刪。

## 三、校場版面定稿（派單 2317）

`DrillPanel.tsx` 文案與結構對齊：標題「點兵校場 Lv.N」＋關閉；「指派出戰主將」橫排卡片（★ 現任）；「補兵」區逐兵種「麾下 X／上限 Y／兵營 Z／可撥 N」＋拉動滑桿＋數字框＋金色「補兵」＋「全部補兵」＋「遣返」；右側「出戰陣勢」三卡；底部「掛機修煉」橫條（1／4／8 小時＋領取）。
**全檔零「格1／格2／格3」「派兵入格」「一鍵自動編隊」字樣**（測試硬斷言）。

## 四、新增契約測試

- `tests/wp32-recruit-slider.test.ts`：截 `CityScreen` 的 `barrackOpen` 區塊，斷言含 `<RecruitPanel>`、**不含** `<BarrackPanel>`、含 `pendingReady`；並驗面板本身有 `type="range"` 與 `recruit-slider-`。
- `tests/wp32-barrack-troops-a.test.ts`：校場四條——無格仔字樣、滑桿＋補兵／全部補兵、三陣卡、底部修煉列。

## 五、七閘

| 閘 | 結果 |
|---|---|
| `npx tsc -b` | PASS |
| `npx vitest run` | **59 files / 566 passed** |
| `city-check` | overlaps 0 |
| `ui-check` | 7 項全 PASS（style alpha 1.00／scale 692／safe／camera／typography／combat-live／delivery） |
| `v3-check` | 16 zones 2496×1440 |
| `build` | 879ms |
| `no-syslog` | 15 js / 0 hits |

## 六、備註
- 收兵後仍走 `collectReadyIntoRoster(false)`，與舊面板行為一致（到期批次入兵額）。
- 徵兵下單仍即扣資源、入 `recruitQueue`；面板不顯示隊列逐條倒數（舊面板也沒有），如需進度條請回單。
- vm 無 playwright，無實機截圖；請 Kerry 直接點主城「徵兵營」覆核。
