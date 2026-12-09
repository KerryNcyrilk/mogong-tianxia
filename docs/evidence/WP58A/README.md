# WP-58A 跨系統不變量守衛 · 證據包

## 閘門

| 閘門 | 結果 |
| --- | --- |
| `tsc -b` | 綠 |
| `vitest run` | **1368 passed／4 skipped**（138 檔；新增 `tests/invariants/gameInvariants.spec.ts` 14 項） |
| `npm run lint` | 0 error／73 warning |
| `npm run build` | 綠 |
| `city-check`／`v3-check`／`ui-check` | 全 PASS |
| `check-no-syslog` | PASS（15 js，0 命中） |
| `visual-qa` | **39／39** |

## 五層不變量

1. **開局與倉容**：正式新局刀 10,000、糧木石鐵各 5,000、人口 20、零兵；Lv.1 倉容 12,000、刀幣 25,000。
2. **localStorage 全覆蓋**：掃 `src/**/*.{ts,tsx}` 全部 `mogong.*` 字面鍵，逐一歸類至 reset／keep／明確 allowlist，零未歸類。
3. **經濟與成長**：Lv.1→2 各建築成本均在開局倉容內；徵兵營 Lv.1–10、校場 Lv.1–10 嚴格遞增且與表一致；七兵種只綁建築等級；酒館 ≤ 官府 Lv.2。
4. **兵力守恆**：換兵種舊部回池、總兵（庫存＋編隊）不變；0 兵編隊即空槽。
5. **文案與回退**：兵種名零英文；玩家 UI（不含 dev 控制台）零粵語口語。

## 最小修補

- `newGameReset.ts` 補 `mogong.sfx.volume` 至保留鍵（真實遺漏）。
- `DevSandbox.tsx` 一句提示由粵語改書面語。
- `vite.config.ts` 的 test include 增列 `tests/**/*.spec.ts`（派單指定 `.spec.ts` 檔名）。
