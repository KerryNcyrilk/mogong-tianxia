# P0-TICKER-NULL 結算切換白屏真因修復

## 症狀
Kerry 實機由戰場切去結算時白屏，`PaneBoundary` 抓到精準報錯：

```
TypeError: can't access property "remove", e.ticker is null
```

## 真因
`src/ui/BattleCanvas.tsx` 有兩個 effect 都碰同一個 PixiJS `Application`：

1. **init effect**（`[field]`）：cleanup 內 `app.destroy(true)`。PixiJS v8 的 `destroy()` 會把 `app.ticker` **直接設成 `null`**。
2. **ticker effect**（`[ready, field]`）：cleanup 內 `app.ticker.remove(tick)`。

React 卸載／依賴變更時，cleanup 按 effect **宣告順序**執行 → 先 destroy（ticker 變 null）→ 再 remove → 對 null 取 `.remove` → `TypeError`。

而 `BattleCanvas` 掛喺出征樹內，`PaneBoundary` 接住異常就整片白——**這就是之前反覆查唔到嘅白屏真因**，與 `settle_screen` 圖層、`localStorage` 護欄無關。

## 修復
### 新檔 `src/ui/battle/tickerGuard.ts`
純函數、不碰 Pixi／DOM，可 node 直接單測：

- `addTickerSafe(ticker, fn): boolean` — ticker 為 null／缺 `add`／`add` 拋錯，一律回 `false`。
- `removeTickerSafe(ticker, fn): boolean` — ticker 為 null／缺 `remove`／`remove` 拋錯，一律回 `false`，**絕不向外拋**。
- 型別收成 `unknown` 再逐層降級，避免 Pixi 型別宣告（`ticker: Ticker` 非 nullable）與執行期事實（destroy 後為 null）打架。

### `src/ui/BattleCanvas.tsx`
- 新增 `destroyedRef`：`release()` **先** `destroyedRef.current = true`，**再** `app.destroy(true)`；init effect 每次重掛時先設回 `false`。
- ticker 回呼第一行：`if (destroyedRef.current || !appRef.current) return`——destroy 後殘留嘅最後一格幀回呼即刻收手。
- 掛載：`if (!addTickerSafe(app.ticker, tick)) return`
- 卸載：`if (destroyedRef.current) return` 之後 `removeTickerSafe(app.ticker, tick)`
- `app.destroy` 本身仍在 `try/catch` 內，維持「最後安全執行」。

### `tests/wp26b-battle-vfx.test.ts`
契約由 `app.ticker.add(tick)` 更新為 `addTickerSafe/removeTickerSafe`（同檔仍保留 shake／flash／飄字／歸位／零 `console.log` 斷言）。

### 新檔 `tests/p0-ticker-null.test.ts`（7 條）
1. ticker 已 null → `removeTickerSafe` 零拋錯、回 `false`
2. ticker `undefined`／空物件 → 零拋錯
3. `ticker.remove` 自身拋 `TypeError`（半毀狀態）→ 被吞、回 `false`
4. 正常 ticker → add/remove 真正生效、回 `true`
5. **模擬真實卸載序列**：先 `app.ticker = null`（等同 destroy），再跑 ticker cleanup → `threw === null`、tick 不再被叫、`SettlementPanel` 仍可渲染
6. 源碼契約：`destroyedRef` 存在、`addTickerSafe/removeTickerSafe` 接線、**不再有裸 `app.ticker.add(tick)` / `app.ticker.remove(tick)`**、`destroyedRef.current = true` 先於 destroy
7. 零 `console`

## 七閘（合併前）
| 閘 | 結果 |
| --- | --- |
| `npx tsc -b` | PASS |
| `npx vitest run` | 56 files／**528 passed**（基線 521 ＋7） |
| `node scripts/city-check.mjs` | bounds／overlap 0／drill-clear／delivery PASS |
| `node scripts/ui-check.mjs` | 7 項 PASS |
| `node scripts/v3-check.mjs` | 16 zones 2496×1440，overlaps 0 |
| `npm run build` | ✓ built in 865ms |
| `node scripts/check-no-syslog.mjs dist` | 15 js，0 hits |

## 影響面
- 只碰 `BattleCanvas.tsx`＋新增 `tickerGuard.ts`，**唔改出征流程、唔改結算面板、唔改任何資料／美術檔**。
- 全 repo 只此一處 `new Application()`，已 grep 確認冇第二個 Pixi 元件有同類風險。
- 紅線零改動。

## 待驗收
Kerry 再按一次「撤退／打完自動結算」，預期：唔再白屏、直接見結算面板；如仍有異常，`localStorage["mogong.lastError.v1"]` 會記低新堆疊。
