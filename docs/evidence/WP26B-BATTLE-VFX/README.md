# WP-26B（DEC-02）：戰鬥打擊感 v2——受擊震動／傷害飄字／暴擊閃光

派單：Gemini `TASK-WP26B-DEC02-VFX`（2026-11-29 22:24）。`DEC-02` 由 Kerry 於 WP-26 後批准。
分支 `wp26b-battle-vfx`，獨立 PR。紅線檔零改動。

## 四項要求 → 落地

| # | 要求 | 落地 |
|---|---|---|
| 1 | 受擊震動 180–240ms，暴擊加劇 | `vfx.ts` `shakeOffset()`：正弦三段衰減（`sin(t·6π)·amp·(1−t)`），普攻 200ms／amp 4px，暴擊 240ms／amp 7px；垂直分量 ×0.18（避免上下跳）。`BattleCanvas` 每幀對「部隊圖層容器」寫 `layer.x`，事件結束自動歸零；選格光環、地貌、血條不受影響（血條隨層同震，視覺一致）。 |
| 2 | 飄字 `-XXX`／`+XXX`，600–800ms 緩升淡出 | `vfxText()`：普攻 `-1234`、暴擊 `暴擊 -4567`、治療 `+88`。顏色 `vfxColor()`：對敵白／我方受擊紅／暴擊金／治療綠（`VFX_HEX` 全部取自 11 色白名單）。`floatY()` 緩出上浮 34px、`floatAlpha()` 前 60% 不透明後 40% 淡出、`popScale()` 120ms 由 0.6 彈到基準（暴擊基準 1.25）。普攻 life 700ms、暴擊 800ms。落點在格上方 `cell.y + 8`，**不壓兵力數字（該數字在 `feetY+3` 以下）**。 |
| 3 | 暴擊／技能命中 150ms 亮閃，手動與託管共用 | `flashAlpha()` 150ms 由 1 衰到 0；`BattleCanvas` 於目標腳前畫 `CELL*0.5` 半徑亮環（`alpha * 0.55`）。事件來源統一為 `queueFromLog(board.log, seenLength, …)`，`board.log` 手動（`applyCommand`→`adjustBoardHit`）與託管（`stepAutoBoard`）都會寫入，故兩路共用同一佇列。 |
| 4 | 單元測試＋紅線＋零 console.log | `tests/wp26b-battle-vfx.test.ts` 16 條；`src/ui/battle/vfx.ts`／`BattleView.tsx`／`BattleCanvas.tsx` 三檔 `console.log` 命中 0。 |

## 事件模型

`VfxEvent`：`id / kind(hit|crit|skill|heal) / unitId / cell / amount / text / color / onAlly / bornMs / lifeMs / shakeMs / shakeAmp / flashMs`。

- `eventFromLog(entry, options)`：`heal > 0` → heal；`damage > 0` → `crit`／`skill`／`hit`；`move／wait／auto／retreat` 或目標已離場 → `null`。
- `queueFromLog(log, seenLength, options)`：只吃新增段，回 `{ events, nextId, seenLength }`；`seenLength > log.length` 不越界。
- `pruneVfx(events, now)`：`vfxSpan = max(lifeMs, shakeMs, flashMs)`，過期即丟。
- 治療路徑已就緒（`BoardLog.heal?` 為可選欄位，本版尚無回血技能，故線上暫不產生綠字；單元測試以合成資料驗證）。

## 七閘（本機）

`tsc -b` ✓ ｜ `vitest 39 files / 381 passed`（新增 16）｜ `city-check` PASS ｜ `ui-check` 6 項 PASS ｜ `v3-check` PASS ｜ `build` 1.03s ｜ `check-no-syslog` PASS

## 已知限制

- vm 無 playwright，未出實機錄影；震動幅度與飄字速度需 Kerry 線上目測微調（參數集中在 `VFX_TIMING`，改一處即全域生效）。
- `adjustBoardHit` 若在 dev 調參下改寫傷害，VFX 取 `board.log.damage`（調參後值），與 HUD 數字一致。
- 治療字僅在 `BoardLog.heal` 出現時才畫；回血技能未實作前不會出現在線上。
