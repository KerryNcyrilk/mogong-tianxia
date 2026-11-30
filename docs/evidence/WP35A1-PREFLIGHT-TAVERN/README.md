# WP-35A-1 戰前戰力對比＋兵種克制 / 酒館真倒數真扣幣＋10 刷保底

## 一、戰前敵我戰力對比＋克制提示（A）

新檔 `src/config/battleCompare.ts`（純計算）：

- `cellPower(unit, count, atkAdd, defAdd)`＝人數 ×（攻×1.15＋防×0.85＋每兵血×0.2），數值與棋盤同一張 `SANDBOX_UNITS`。
- `ourPower(roster, config)`：只計「武將＋兵種＋兵數齊」的編隊格，武將攻防按 0.35 權重併入。
- `enemyPower(stage)`：按關卡編制加總。
- `comparePower(ours, theirs)`：≥1.25「勝券在握」（`STYLE.building` 綠）／≥0.85「勢均力敵」（gold）／其餘「敵強我弱」（cinnabar）；敵方為 0 時判勝且不除零。
- `counterHint(stage)`：取敵方兵數最多者為主力，用 `COUNTER_TARGET` 反查優勢兵種（學→弓→盾→刀→戟→騎→學環），文案如「敵主力 盾（800）· 推薦 弓兵克制（×1.25）」；獸兵不在環內，明示「不受兵種克制左右」。

UI（`StageMap`）：每張關卡卡加兩行——
- `stage_compare_<id>`：「我方 N · 敵軍 M · 勝券在握／勢均力敵／敵強我弱」；未編隊時顯示「尚未編隊」而不誤導。
- `stage_counter_<id>`：克制提示。
餵料：`CityScreen` 把 `roster` 與 `GENERAL_CONFIG` 傳入。

## 二、酒館真倒數＋真扣幣＋10 刷保底（B）

新檔 `src/general/tavernRefresh.ts`：

- 存檔新三欄（`tavern`）：`nextFreeAt`（免費冷卻到點時間）、`paid`（付費累計）、`pity`（保底計數）。`sanitizeRoster` 保留三欄（舊檔補 0），`refreshTavern` 只換候選、不再清掉三欄。
- `freeRefresh`：冷卻未到回 `null`；成功重抽並把冷卻推到 `now + 4h`（`TAVERN_FREE_MS`）。種子帶時間戳，**同日重按不再同結果**。
- `paidRefresh`：每次重抽（種子帶 `paid` 序號與時間），`paid +1`；`pity +1`，若本刷出紅以上即歸零。
- 保底：`pity + 1 ≥ 10` 時把當前解鎖最高階（`TIERS75` 由高至低）名冊候選放到首位，確保「第 10 刷必出紅將以上」並歸零；`pityHit` 回給 UI 出專屬文案。
- `formatCooldown`：>1 小時用 `H:MM:SS`，否則 `MM:SS`。

UI（`TavernPanel`）：
- `tavern_free`：冷卻中顯示「下次免費尋訪 3:59:59」並禁用，到點恢復可按。
- `tavern_paid`：文案帶實際刀幣價。
- `tavern_pity`：「付費已刷 N 次 · 保底：再刷 X 次必得紅將以上（每 10 刷）」。

扣幣（`CityScreen`）：付費即刷走 `spendForStudy({ coin: cost })` 真扣家庫刀幣，不足即拒；成功通知分「保底觸發」與「已累計 X/10 刷未見紅」兩種。

## 三、測試
新增 `tests/wp35a-preflight-tavern.test.ts`（16 條）：單格戰力與武將加成、敵我加總、三檔邊界（1.25／0.85）、零敵不除零、盾→弓與獸無克制、只計已編隊格、StageMap 交線；冷卻 4 小時與到點恢復、每次換批、付費累計、pity 9 時下一刷保底出紅並歸零、紅將判定、冷卻文案、UI 交線（三鍵＋扣幣）。

## 四、七閘
`tsc -b` PASS｜`vitest` **65 files／636 passed**｜`city-check` PASS｜`ui-check` 0 FAIL｜`v3-check` 16 區 PASS｜`build` 1.09s｜`no-syslog` 0 hits。

## 五、紅線
零改動。

## 六、未納入（本包只做 A、B）
- C 一鍵全收＋急築令、D 墨家典籍光環、E 純日期簽到 → 留 `WP-35A-2`。
- 戰力對比只用我方三格編隊的靜態數值，未計精神力、寶塔光環與科技乘數（棋盤實戰仍照舊計）；如需與實戰完全同口徑，下一包可接 `aggregateTech`。
