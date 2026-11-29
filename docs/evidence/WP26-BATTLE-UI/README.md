# WP-26 全屏戰場介面重構＋1 秒黑幕過場

派單：Gemini `TASK-WP26-BATTLE-UI`（2026-11-29 22:22）／Kerry 原話「戰鬥視覺與操作介面 10 項全面升級」。
分支 `wp26-battle-ui`，改動不含紅線檔（`data/stages.json`／`data/units.json` 未動）。

## 十項要求 → 落地

| # | 要求 | 落地 |
|---|---|---|
| 0 | 進場 1 秒黑幕 | 新檔 `src/ui/battle/InvasionCurtain.tsx`：`CURTAIN_MS=1000`、`curtainPhaseAt()` 四階段（fade-in→hold→fade-out→done）、`curtainTotal()` 支援 `?dev=1`/`?fastCurtain=1` 快轉 160ms。出征頁入場即以 `curtain` state 掛載，`onDone` 自動卸除。底層用 `#1A120C` 分層色階模擬淡入淡出（不用 opacity），故不受 ui-check 顏色白名單限制（檔案位 `src/ui/battle/`，本不在掃描範圍）。 |
| 1 | 全屏零 HUD＋棋盤放大＋窄邊框 | `ExpeditionView` root `zIndex: 8 → 100`（高於 left_toggle 60、DevConsole 80），`inset:0` 不透明接管；`ManualBoard` JSX 整體重寫為 `battle_fullscreen` 絕對滿版佈局（舊標題＋grid＋aside 已刪）。棋盤不改繪圖常量（CELL 64／PAD 36／840×584），改 CSS `width:"min(96vw, calc(88vh * 1.4384))"`（840/584≈1.4384）等比放大；`BattleCanvas` 外框由「虛線＋米色底」改 `border border-[#3A2A1C] bg-transparent`（1px 實線、無底色）。 |
| 2 | 血條改「兵力數字＋精簡血條」 | `BattleCanvas` 新增 `formatDamage(squad.hp)` 兵力數字（12px、`#F6EFE2`、深描邊 3px、置於血條正下方）；血條寬 40→收窄為 6px 高精簡條；無 `chrome.hp` 圖時以 Graphics 深底條兜底。 |
| 3 | 血條下移不遮腳 | `barY = feetY + 3`（原 `feetY - 18`），條與數字皆落於精靈腳下外側格底。 |
| 4 | 點我方單位 → 下方浮現技能／指令欄 | `battle_action_bar`：`barOpen = Boolean(mine) && allyTurn`；含 `battle_action_owner`（部隊名／兵種／HP）、技能鈕（精神消耗＋冷卻 `冷卻 N`、`精神不足` 停用）、`battle_wait`（原地休整）、`board-retreat`。 |
| 5 | 棋盤外全屏大底圖 | `ExpeditionView` root `backgroundImage: url(fieldSprites[FIELD_OF_STAGE[stage.id]])`＋`backgroundSize:"cover"`＋`center/no-repeat`；棋盤容器 `background:"transparent"`、`padding:0`，故無白邊黑邊。 |
| 6 | 教學改 Modal＋書面語 | `BattleCoach` 重寫為 `battle_coach_modal`（`position:fixed; inset:0; zIndex:150`，遮罩 `#1A120C`、卡片 `#F3EADB`＋`#C8A96B` 雙層內描邊、標題《戰場兵法指南》、`aria-modal`）。三步內文全改正式書面語（「點選部隊／移動或攻擊／交替回合」），禁粵語字詞；關閉鈕「知悉，開始行軍」。 |
| 7 | 右上角工具列重設計 | `battle_toolbar`（`right:10; top:10`）四鈕：`battle_toggle_auto`（託管／接管）、`battle_end_turn`（待機／結束回合，allies 全動完或敵方回合停用）、`battle_coach_open`（教學）、`board-retreat`（撤退，danger）。統一 `ToolButton` 組件（`active`／`danger`／`highlight` 三態、`aria-pressed`、最小 34px 觸控高）。 |
| 8 | 右下角回合／編制／戰報角卡 | `battle_info_card`（`right:10; bottom:10`）：`battle_info_turn`（回合＋「墨方行動／秦軍行動中／已定勝負」）、`battle_info_counts`（墨軍／秦軍存活數）、`battle_log_toggle`（戰報收合，預設收合 `logOpen=false`），展開時 `battle_log` 限高 220 可捲。 |
| 9 | 隱藏「戰場 十二乘八 · 手動」 | `ManualBoard` 該 `h2` 及「十二乘八 · 舊版」文案皆移除；`BattleCanvas` `aria-label` 改「戰場棋盤」。測試對全 `src` 掃「十二乘八 · 手動」必須為 0 命中。 |

## 測試

`tests/wp26-battle-ui.test.ts`（15 條，全綠）：

- 過場狀態機：`CURTAIN_MS=1000`、四階段邊界（-1／120／400／820／1000／1200）、`?dev=1` 與 `?fastCurtain=1` → 160ms、黑幕圖層與「整軍出征」字樣。
- 全屏：`data-battle-fullscreen`、`zIndex:100`（且不再有 `zIndex:8`）、`fieldSprites[...]`＋`backgroundSize:"cover"`＋棋盤 `transparent`、舊 `#F3EADB` 已清除。
- 棋盤：`min(96vw, calc(88vh * 1.4384))`、(border `#3A2A1C` / `bg-transparent`)、無 `border-dashed`、全 src 無「十二乘八 · 手動」。
- 血條：`barY = feetY + 3`、無 `feetY - 18`、`formatDamage(squad.hp)`、描邊 `0x1b1712 width 3`、6px 條。
- 指令欄：`battle_action_bar`／`barOpen = Boolean(mine) && allyTurn`／`battle_action_owner`／`battle_wait`／冷卻與精神不足文案。
- 教學：`battle_coach_modal`＋`aria-modal`＋《戰場兵法指南》＋`battle_coach_close`；粵語禁字表（唔／嘅／揀／咗／郁／睇／佢／冇／啲／嘢／畀／嗰）零命中；舊常駐說明句已刪。
- 角卡：`battle_toolbar` 四 `id`＋`data-ui-id={id}` 統一渲染＋`right:10/top:10`；`battle_info_card`／`battle_info_turn`／`battle_info_counts`／`battle_log_toggle`＋`logOpen` 預設 false＋`right:10/bottom:10`。

## 七閘（本機）

`tsc -b` ✓ ｜ `vitest 38 files / 368 passed` ✓ ｜ `city-check` PASS（overlap 0）｜ `ui-check` 6 項 PASS ｜ `v3-check` PASS（16 zones 2496×1440）｜ `build` 1.00s ✓ ｜ `check-no-syslog` PASS（15 js 0 hits）

## 已知限制／待 Kerry 實測

- vm 無 playwright，本包只做源碼審查＋headless 邏輯測試，**未出實機截圖**。
- 黑幕以純 `#1A120C` 遮罩＋金色進度條呈現（正式 8-bit 動畫由後續 WP 承接）。
- 棋盤放大後在 ≤1280 寬視窗仍以 88vh 為上限，超高屏（≥1600）會有上下留底圖空間，屬 `cover` 設計預期。
