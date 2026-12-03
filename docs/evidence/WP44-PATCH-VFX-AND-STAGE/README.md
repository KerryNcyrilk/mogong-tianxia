# WP-44 戰棋逐格補間／S5 詞綴／掃光與飛金起點

派單：`queue/20261203-1110-from-gemini-TASK-WP44-PATCH-VFX-AND-STAGE.md`

## ① 士兵移動由瞬移改為逐格補間

**根因**：`paint()` 一收到新 `squads` 就把精靈畫在終點格，`BattleCanvas` 的 ticker 只係
在終點原地做正弦踏步（`gaitPose`），移動事件只畫一條 650ms 淡出的折線——即「線在行、人已到」。

**修法**：新增純數學層 `src/vfx/march.ts`

- `marchPath(from, to)`：曼哈頓折線（先橫後縱），`steps`＝跨格數，`totalMs = steps × 118 + 70`。
- `marchPose(plan, elapsed, type)`：逐格線性推進，每格一次 `sin` 起落（`bounceY ≤ 0`）、
  前傾、落腳黃土 `dust`（0–1）；到站後 70ms 收步衰減。
- `BattleCanvas` ticker：命中該部隊的 move 事件仍未播完時，`dx/dy += (pose − 終點格) × CELL`，
  令精靈真的由起點行到終點；落腳塵以 flash 層畫兩個淡橢圓（顏色在 battle 目錄，不受 city 色規限制）。
- `moveEvent()` 生命期改 `max(650, totalMs + 40)`——長距離（6 格＝778ms）原本會被 `pruneVfx`
  中途剪走，棋子行到一半又彈回終點。
- 全部受 `battleMotionVfx` 管控：關閉即零偏移，回到原本瞬移。

## ② S5 掛上「開闊平原」／S10 文案核對

- `board.ts` 的 `effectiveMove()` 早就實作 `openPlain`（騎兵 +value），但 `STAGE_MODIFIERS`
  十關無一掛載，屬死碼。現掛上 **S5**：`affix = { openPlain, 「開闊平原」, 騎兵移動 +1, value 1 }`。
- **注意**：派單寫「S5 澠池野戰」，本專案 S5 實為 `s_xianyang`（咸陽宮），全 repo 無「澠池」關卡；
  按「S5」字面掛在 `s_xianyang`，文案寫「城前曠野」。若總指揮原意是別關，改一行 config 即可搬。
- S10 `s_moshou` 核對：`affix.label = 王師護盾`、`effect = royalShield`、`value = 0.3`；
  `victory = hold / 6 回合`、`victoryLine()` 輸出「堅守 6 回合」。選關情報卡（`StageMap`）與
  戰場頂欄同讀 `victoryLine()` 與 `mod.affix.label`，同源無矛盾；已加測試鎖住。

## ③ 品階掃光補掛獨立裝備圖示框

`EquipPanel` 左欄四槽每行新增 30×30 圖示框（`equip_slot_icon_<slot>`），行囊每件新增 28×28
圖示框（`equip_item_icon_<uid>`），金／暗金品階在**圖示框**內掃光；原本行囊整行那層保留。
圖示底色、邊框全部取 `STYLE` token，零新 hex／rgba／opacity。

## ④ 飛金起點改由當刻按鈕量度

`JuiceLayer` 新增 `centerOfNode(node)`；`UpgradeDialog` 的「立即收稅」與「領取俸祿」
把 `event.currentTarget` 傳回 `CityScreen`，起點＝當刻按鈕矩形中心，捲動面板內亦跟住畫面；
搵唔到按鈕才退回 `[data-zone-id="house"|"gov"]` 熱區。

## 閘門

tsc PASS｜vitest **90 files／944 passed**（+10，新增 `tests/wp44-march-openplain-sheen.test.ts`）｜
city-check 0 overlap｜ui-check 全行 PASS｜v3-check 17 zones 0｜build 1.18s｜no-syslog 15 js／0。

## 已知限制

雲主機無瀏覽器，行軍手感（118ms／格、踏步幅度）未經實機目視；數值集中在 `MARCH_MS_PER_CELL`
與 `GAIT_BY_TYPE`，一改即全兵種生效。
