# 戰鬥：移動後普攻射程內冇敵人，自動跳過攻擊階段（回歸熱修）

## 病徵
玩家回報：戰鬥士兵移動後，若普攻攻擊範圍內沒有敵人，沒有自動跳過攻擊階段（卡在 ACT 相）。此問題在 533d2f6 全專案審計修復後再度出現。

## 根因
`src/combat/board.ts` 的 `hasAttackTarget()` 在 533d2f6 被擴充成：
- 普攻射程內有敵軍 → true；
- 或主將有已解鎖、精神足夠、非冷卻中的主動技（鐵壁／兼愛等自輔，或技能射程內有敵軍的遠程技）→ true。

上陣部隊都配主將，猛將系 Lv.5 解鎖「鐵壁固守」、Lv.10 解鎖「陷陣衝鋒」（射程 3）；智將系 Lv.1 已有「火攻焚營」（射程 3）。因此即使普攻範圍內零敵人，`hasAttackTarget()` 仍回 true，BattleView 的自動待機分支永不觸發。

## 修法
`hasAttackTarget()` 收窄為只認普通攻擊射程 `effectiveRange(state, unit)` 內是否有存活敵軍；不再把主將主動技算作移動後的後續行動。BattleView 原有「移動後無目標即自動 wait 交棒」流程維持不變。

## 測試
- 新增 `tests/battle-autoskip-general-skills.test.ts`（4 項）：
  1. 主將已解鎖鐵壁／陷陣，但普攻射程外（敵軍 3 格）→ false；
  2. 場上完全冇敵軍、有可施放鐵壁 → false；
  3. 移動後射程外，接 `wait` 成功收尾且 `pendingMove` 清空；
  4. 敵軍貼到普攻射程 1 格 → true（不誤跳過）。
- 更新 `tests/swarm-audit-combat-fixes.test.ts` 第 6 項對齊新規格。

## 七閘結果
| 閘 | 結果 |
|---|---|
| tsc -b | exit 0 |
| build | exit 0 |
| vitest | 182 files / 1665 passed（4 skipped） |
| ui-check | 6 項 PASS |
| layout-audit | 78/78 PASS |
| e2e | 8/8 PASS |
| visual-qa | 48/48 PASS |
| check-no-syslog | PASS（25 js files, 0 hits） |
