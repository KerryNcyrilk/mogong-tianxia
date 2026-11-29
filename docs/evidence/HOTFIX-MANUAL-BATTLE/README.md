# HOTFIX-MANUAL-BATTLE：手動戰鬥「唔識郁」

Kerry 回報「手動戰鬥好像唔識郁」。診斷出兩個獨立真因，兩者都會單獨造成「點咩都無反應」。

## 真因 A：秦方回合冇人代打（判定層）

`src/combat/board.ts`：`initiative()` 只列當前 `state.side` 的部隊；`advance()` 在「該方全部 acted」後換邊。`applyCommand()` 每次成功都經 `settleSides()`，所以玩家把墨方幾支隊動完，回合會自動交去 `side: "defender"`。

但 `src/ui/BattleView.tsx` 的 `ManualBoard` **沒有任何替秦方出手的路徑**（只有整個「託管」會跑 `stepAutoBoard`）。於是：

- `applyCommand` 第 373 行 `unit.side !== state.side` → 玩家點自己部隊回 `not-your-turn`；
- 點敵軍 → `onCellClick` 以 `target.side !== board.side` 判斷敵我，`board.side` 已變 defender，於是自家部隊被當成敵人、敵軍被當成自己 → 一律走不通。

體感：整個棋盤死掉，只能按「託管」或「重開」。

## 真因 B：斜放棋盤令點擊落錯格（命中層）

`Board3D` 對整塊棋盤加 CSS `perspective`＋`rotateX` 斜放；舊版 `BattleCanvas` 在 canvas 上以 `getBoundingClientRect()` 反算格座標。transform 之後包的是一個**軸對齊包圍盒**，與實際斜放格位不成比例，越靠上／越靠邊偏得越多 → 玩家以為點了某格，實際落到別格（加上 A，就感覺「完全唔郁」）。

## 修復

1. **敵方回合自動代打**：`ManualBoard` 新增 `foeTurn` effect，`side === "defender"` 且非託管時每 480ms 取 `autoCommands(current)[0]` 執行一手，並在棋盤上顯示「秦軍行動中（自動還手）」橫幅 `data-ui-id="foe_turn_banner"`；打完自動交回墨方（`settleSides`→`advance`，回合 +1）。
2. **點擊改 HTML 格層**：`BattleCanvas` 不再在 canvas 上算座標，改在畫布上鋪一層絕對定位 12×8 `<button>` 格層（`data-ui-id="battle_cell_layer"`、逐格 `battle_cell_${x}_${y}`），命中交由瀏覽器處理 transform，逐格精準；hover 有金框提示。
3. **只認墨方**：`onCellClick` 一律「我方＝attacker」。秦方回合點擊回「秦軍行動中，打埋呢輪就到你」；託管時回「按手動接回」。
4. **入場即鎖定可動部隊**：未選人時 `mine` 自動取 `activeUnitId()` 的墨方部隊，金框可行格與青藍光環一入場就可見；點金框格會直接用該部隊移動（少一步盲點）。
5. **結束回合**：新增 `battle_end_turn`，把我方未動部隊逐一 `wait`，即刻交棒（不用逐支點）。
6. **教程**：新增 `BattleCoach`（`data-ui-id="battle_coach"`），首次入戰場自動展開三步卡（揀自己人→行／打→交回合），寫入 `localStorage["mogong.battle.coach.v1"]` 後不再自動彈；右上「打法」鈕（`battle_coach_open`）可隨時喚回。
7. `REASON_TEXT` 補 `no-mp`；清理 `run()` 內無意義的 `board.auto ? board : board`。
8. 底部說明改寫成操作口徑（點自己人→點金框→點敵軍），status 加「待動 N 支」。

## 測試

`tests/hotfix-manual-battle.test.ts`（6 條）：

- 重現舊版卡死前提（墨方全動完 → `side: defender`、自家部隊 `not-your-turn`）；
- 逐手代打後交回墨方、`turn + 1`、`acted` 清空；
- 代打期間秦軍確實有 move／attack／wait／skill 紀錄（不是空轉）；
- 源碼層守門：`foeTurn`／`foe_turn_banner`／`battle_end_turn`／`battle_coach`／`mogong.battle.coach.v1`；
- 源碼層守門：入場自動鎖定（`activeAllyId`、`highlightId={mine?.id ?? null}`）；
- 源碼層守門：格層存在且**不再**用 `canvas.getBoundingClientRect`。

## Kerry 驗證 5 步（線上 Pages）

1. 入戰場，應該即刻見到一支墨方部隊有青藍光圈＋周圍金框虛線格（不用先點）。
2. 點金框格 → 部隊行過去、右邊戰報多一行「移動至 x,y」。
3. 行到秦軍隔籬，點敵軍 → 出現朱紅斜網、「攻擊」紀錄＋傷害，敵軍血條下降。
4. 把我方幾支隊都動完（或按「結束回合」）→ 出現「秦軍行動中」黑底橫幅，秦軍每半秒走一手 → 之後左上回到「第 2 回合 墨方行動」。
5. 首次入場應自動彈「點樣打（三步）」卡；按「知喇，開始」後不再彈，之後可從「打法」鈕再看。
