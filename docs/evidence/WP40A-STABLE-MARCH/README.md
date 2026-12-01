# WP-40A 馬廄行軍減時正式接入世界地圖行軍秒數

WP-37B 的馬廄方案 A 只把「行軍 −2%/級（封頂 30%）」寫進 `stableAura().marchCut` 與面板文案，實際行軍秒數仍只用科技「急行輜重」的 `marchFactor`，屬標了數字但不生效。本包補上入口。

## 改動

1. `src/ui/city/CityScreen.tsx`（世界地圖 `WorldMapPanel`）：
   ```tsx
   supplyFactor={aggregateTech(roster.tech).marchFactor * (1 - stableAura(facilityLevel(internal.levels, "stable")).marchCut)}
   ```
   兩者為相乘關係：科技滿 −32%、馬廄 Lv.15 −28% → 0.68 × 0.72 ≈ 0.49。
2. `src/config/worldMap.ts`：新增 `MARCH_FACTOR_FLOOR = 0.5`，`marchSeconds` 的 clamp 下限由 0.68 放寬至 0.5，避免「兩來源相加後被單一科技封頂吃掉」。合計減時最多 −50%，單格 15 秒保底不變。
3. `tests/wp40a-stable-march.test.ts`（7 條）：Lv.1／Lv.11／Lv.15 數值、科技×馬廄相乘、硬下限、舊行為回歸、CityScreen 與 StablePanel 同源斷言。

## 數值示例（走 6 格）

| 情況 | factor | 秒數 |
| --- | --- | --- |
| 無加成 | 1.00 | 72 |
| 舊科技滿（−32%） | 0.68 | 49 |
| 只馬廄 Lv.11（−20%） | 0.80 | 58 |
| 科技滿＋馬廄 Lv.11 | 0.544 | 39 |
| 極端（factor 0.1） | 0.50 | 36 |

## 閘門

- `npx tsc -b --force` PASS；`npx vitest run` **81 files／823 passed**；`city-check` PASS；`ui-check` 6 行 PASS；`v3-check` PASS（17 zones）；`build` 1.30s；`check-no-syslog` 0 hits。
- 紅線零改動（只動 `src/ui/city/CityScreen.tsx`、`src/config/worldMap.ts` 與新測試、證據包）。
