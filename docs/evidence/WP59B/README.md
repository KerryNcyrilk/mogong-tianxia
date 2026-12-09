# WP-59B 驗收證據

## ① 射程內零敵軍：移動後自動跳過攻擊階段

- `src/combat/board.ts` 新增 `hasAttackTarget(state, unitId)`：己方單位目前位置射程內有敵軍，或仍有可施放的自輔（鐵壁）／友輔（兼愛非攻）主動技，即算「仍有後續」。
- `src/ui/BattleView.tsx` 的 `run()` 在移動成功後呼叫：若無後續，直接代為 `{ type: "wait" }`，並提示「射程內無敵軍，已自動跳過攻擊階段」，免玩家白點一下空棋盤。
- 測試：`tests/wp59b-combat-ux-guard.test.ts` ⑪ 以真實 `createBoard` 驗近戰 4 格（射程外）／貼身 1 格、弓兵 4 格／5 格、場上無敵軍四種情形。

## ② 可行格與可打格分色＋常駐圖例

- `07_battle_board_colors.png`：可行格青藍底（`0x2C7C86` α0.42）＋翡翠邊（`0x62C6B4`）＋淺玉格心點；可打格朱紅底（`0xB0362A` α0.44）＋赤金邊（`0xD9A441`）。
- `src/ui/BattleView.tsx` 右上工具列下方新增 `battle_legend`：`battle_legend_move`（可行格）／`battle_legend_attack`（可打格），常駐不遮棋盤（`pointerEvents: none`）。
- 底欄舊提示同步改口徑：「青藍＝可行 N 格；朱紅＝可打敵軍」。舊測試 `tests/hotfix-settle-range.test.ts` 的色值斷言已按新色票更新。

## ③ 撤退二次確認

- `16_battle_retreat_confirm.png`：按「撤退」不再即時散陣，先出古風木框確認卡（`battle_retreat_confirm_panel`）：文案「撤退只保原本兵員七成，未取戰利品一律作廢。確定收兵？」＋「確定撤退」／「繼續作戰」。
- `board-retreat` 只負責開框；真正 `retreat(board)` 與結算延時搬入 `battle_retreat_confirm`。取消後棋盤照打（⑮-C 已驗）。

## ④ 技能再點取消（驗證既有行為）

- `skill_<id>` 再按同一技能會 `setSkillMode(null)` 並提示「已取消施放」；visual-qa ⑧ 既有覆蓋，本包補上原始碼斷言。

## ⑤ 出戰低兵力防呆

- `15_stage_troop_warn.png`：三名上陣武將各帶 1 兵時按「立即出戰」，先出「兵馬未足」古風提示，寫明「總帶兵 X／上限 Y，不足三成」與未帶兵武將名單，並列「前往補兵」（直達點兵校場）／「仍要出戰」。
- 判定在 `src/ui/expedition/StageMap.tsx`：總帶兵 < 帶兵上限（`statsOf(record, config).troopCap` 合計）× 30%，或陣中含 0 兵武將，即出框；`立即出戰` 改走 `pickOrAsk` 先過防呆。
- 主 QA 流程（⑦）進入戰場前亦已兼容防呆框，會自動按「仍要出戰」放行。

## 閘門

tsc 綠；vitest 全綠（**135 files／1,330 passed／4 skipped**，新增 `tests/wp59b-combat-ux-guard.test.ts` 12 項）；oxlint 0 error／72 warning；build 綠；city-check／v3-check／ui-check 全 PASS；`check-no-syslog` PASS；visual-qa **33／33（16 張截圖）**，新增 ⑮ 三項（低兵力防呆／格色圖例／撤退二次確認）。
