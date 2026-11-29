# HOTFIX2：結算卡死／撤退白屏／名牌未改／移動路徑（對應 Kerry 2026-11-30 四項回報）

## 1. 自動結算「冇成功結算」
真因：結算 effect 依賴 `[board, onFinish]`，父層每秒 re-render 會換 `onFinish` 引用 → effect cleanup 清走 460ms timer，而 `settledRef` 已 true → 之後每次 effect 都直接 return，「自動結算中」永久卡住。

修法：effect 只依賴 `board.over`；timer 存 `settleTimerRef`；用 `boardRef.current` 取當刻棋盤；unmount 才清 timer。

## 2. 撤退白屏
撤退按鈕原本只 `setBoard(retreat(current))`，之後完全靠同一條 effect——effect 卡死即等於「按完冇反應／空盤」。現改為：按撤退即 `retreat(board)` → `settledRef = true` → 清舊 timer → 460ms 後直接 `finishRef.current(withdrawn)`，唔再經 effect 依賴。結算面板本身有 `SettleBoundary` 與 `settle_error` 保底。

## 3. 主城名牌未改名
名牌文字來自紅線檔 `data/cityLayoutV3.json` 的 `label`（`drill: 校場`／`barrack: 兵營倉庫`），不可改檔。新增 `src/ui/city/zoneName.ts`：`zoneDisplayName()` 在渲染出口映射「校場 → 點兵校場」、「兵營倉庫 → 徵兵營」，`V3WorldLayer` chip 已套用；id 與 json 零改。

## 4. 士兵移動路徑不明顯
`src/ui/battle/vfx.ts` 新增 `moveEvent`／`trailAlpha`（`VFX_TIMING.trailMs = 650`）；`BattleCanvas` ticker 由起點按曼哈頓折線畫到終點（金白虛線＋起點圓點＋終點雙圈），650ms 淡出；`BattleView` 手動移動、託管 step、秦軍代打三路都會推軌跡事件。

## 驗證
- `npx tsc -b` 0 error
- `npx vitest run` 45 files／436 passed（新增 `tests/p0b-settle-trail-name.test.ts` 8 條；舊 `p0-settle-ui7` 兩條斷言同步）
- city-check 31 區 overlap 0｜ui-check 6 項｜v3-check 16 區｜build 1.07s｜no-syslog 0 hits
