# HOTFIX-SETTLE-RANGE：結算白屏護欄 ＋ 可走範圍可讀性

## 1. 結算／撤退白屏
**判斷**：React 未接住的錯誤會 unmount 全棵樹，body 底色即白——所以「白屏」唔一定係結算算錯，而係結算換分支時同一個 commit 內發生 throw（例如棋盤 Pixi 卸載、父層存檔套用），而舊版護欄只包住「結算面板」，包唔到 unmount 中的棋盤與父層。

**改動**
- 新增 `src/ui/PaneBoundary.tsx`：`getDerivedStateFromError`＋`componentDidCatch`，深色全屏面板顯示錯誤一行（`name: message`），並把最近一次錯誤寫入 `localStorage["mogong.lastError.v1"]`，方便回報。
- `ExpeditionView`：用 `PaneBoundary` **包住整個 `expedition_view`**（棋盤、提示、結算全在內），而唔再只包 `SettlementPanel`；對話按鈕「返 回 主 城」。
- `main.tsx`：再包一層 `PaneBoundary`（標題「遊戲遇到錯誤」＋「重 新 載 入」），未接錯誤都唔會全頁白。
- 結算面板改為 `settle_screen`（`position:absolute; inset:0; zIndex:130; background:#1A120C; overflow:auto`）內含 `settle_panel`，唔再靠父層 flex/overflow 撐高度，避免「面板高度塌成 0 → 見到一片白」。

**限制（要老實講）**：VM 無 Playwright，做唔到實機點擊驗證。今次係把「白屏」轉成「一定睇得見的錯誤面板＋可返回」，並留下錯誤行；如再現，畫面會顯示 `XXXError: ...` 一行，請截圖回報，我按訊息精準落刀。

## 2. 可走範圍顏色不明顯（原始症狀定義）
Kerry 澄清：「移動路徑不明顯」指**士兵等待操控時、棋盤上可見的移動範圍**顏色淡，唔係移動軌跡。

**改動（`src/ui/BattleCanvas.tsx`）**
- 原有 4 張 `overlaySprites.rangeMove` 貼圖只當底紋（`alpha 0.92 → 0.40`）。
- 逐格加實色青綠底 `0x6E8B4F @0.34` ＋ **2.5px 金邊 `0xC9A227`** ＋ 格心米白亮點（半徑 3.2）。
- 攻擊範圍同步加強：朱紅 `0xA5342A @0.40` ＋ 2.5px 米白 `0xE8DCC0` 邊。
- 範圍層命名 `battle_range_layer`，ticker 內 `alpha = 0.66 + 0.34 × (0.5+0.5·sin(now/340))` **整體呼吸**，眼尾都掃得到。
- `BattleView`：一選兵即在 `battle_notice` 寫「金框＝可行 N 格；紅底＝可打敵軍。點格即動。」（N 用 `reachable` 即時算）。

## 驗證
`tsc -b` 0 error｜`vitest` 49 files／463 passed（新增 `tests/hotfix-settle-range.test.ts` 7 條）｜city-check 31 區｜ui-check 6 項｜v3-check 16 區｜build 1.16s｜no-syslog 0 hits。
