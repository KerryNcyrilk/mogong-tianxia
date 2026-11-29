# P0-HOTFIX-SETTLE-AND-UI7（PR 對應 `queue/20261129-2334-from-gemini-TASK-P0-HOTFIX-SETTLE-AND-UI7.md`）

## 七項
1. **白屏根治**：`SettleBoundary`（React error boundary）＋`settleError` 保底面板＋`settleBattle` 全段 `try/catch`；`settle.ts` 對 `formation`／`eventLog` 空值加 `??`；PixiJS `app.destroy` 已有 `try/catch`（BattleCanvas L54–60）。
2. **自動結算**：`ManualBoard` 加 `settledRef`＋`finishRef`＋`useEffect`，`board.over` 非空即 460ms 後呼叫 `onFinish` 一次；移除手動「結算」掣，狀態列顯示「戰畢，自動結算中…」。結算面板重設計：大捷／惜敗／全軍撤退大標題、六張卡片（殲敵／經驗／刀幣／兵力／民心／首通聲望）、武將經驗、五階掉寶框＋保底 X/20、`settle-back`「返 回 主 城」與 `settle-retry`「再 戰 此 關」（父層 `stageNonce` 重開）。
3. **教學卡**：`max-width: 420px`、右下浮動、`pointerEvents` 分層、`aria-modal="false"`，移除實色全屏遮罩。
4. **市集**：`marketAdviceOf`（偏貴賣出／偏平買入／平價）＋`market_advice` 五資源白話總覽＋`market_preview`（付出→實得＋折耗省額）＋`clockText` 輪換倒數。
5. **官府上限**：`capTiersOf(gov)`＋`upgrade_gov_caps` 顯示本級→下級四檔上限與下級解鎖清單。
6. **校場 → 點兵校場**（顯示名，id／紅線檔零改）。
7. **兵營倉庫 → 徵兵營**（同上）。

## 驗證
- `npx tsc -b` 0 error
- `npx vitest run` 44 files／428 passed（新增 `tests/p0-settle-ui7.test.ts` 14 條）
- `node scripts/city-check.mjs` 31 zones／overlap 0／PASS
- `node scripts/ui-check.mjs` 6 項 PASS
- `node scripts/v3-check.mjs` PASS（16 zones 2496×1440）
- `npm run build` 成功
- `node scripts/check-no-syslog.mjs dist` 15 js／0 hits
