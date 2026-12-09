# WP-59D 建軍曲線與兵種解鎖 · 證據包

## 一、驗收摘要

| 閘門 | 結果 |
| --- | --- |
| `tsc -b` | 綠 |
| `vitest run`（全量） | 1343 passed／4 skipped（含新增 `tests/wp59d-army-curve.test.ts` 11 項） |
| `npm run lint`（oxlint） | 0 error／73 warning（基線不變） |
| `npm run build` | 綠 |
| `city-check`／`v3-check`／`ui-check` | 全 PASS（overlap 0、layout 17 zones、combat-live 3 entries） |
| `check-no-syslog` | PASS（15 js，0 命中） |
| `visual-qa` | **39／39**（含新增 ⑰ 段，截圖 19 張） |

## 二、五項交付對照

1. **七兵種純建築解鎖＋即時解說**：`UNIT_BUILDING_UNLOCK`（blade/bow→barrack 1、shield→barrack 2、halberd→barrack 4、cavalry→stable 1、scholar→academy 1、beast→altar 1），移除烽火／聲望／通關前置；文案「〈兵種〉：〈建築〉升至 Lv.X 後解鎖」。`UNIT_GUIDES` 七兵種定位／克制卡，新解鎖即彈出並持久化。
2. **徵兵營容量凸曲線**：`BARRACK_CAP_TABLE=[100,160,260,420,700,1100,1700,2600,3800,5500]`（Lv.11+ 每級 ×1.45、取整 50），盾 .85／戟 .8／騎 .55／學者 .45，神獸恆 20；每級工期 −5%、下限 0.35；單批封頂 1200 秒。
3. **校場單將帶兵曲線**：`DRILL_UNIT_CAP_TABLE=[120,200,340,550,900,1450,2200,3200,4500,6500]`，`drillUnitCap()` 以統／8 為基準、騎學 1/3、神獸 1/6；`commandCapByUnit` 有 drillLevel 走新制，未傳則保留 480 舊制相容。
4. **敵軍 S1–S10 重排**：`ENEMY_SIZE_MULT` 全改 1；S1 120 → S10 28,000，S4 起見戟／騎，S7 起見學者／神獸。
5. **測試與 CI**：新增 11 項單測；按新制改 7 個既有測試期望（含 `data/stages.json` sha256 紅線更新，派單 `[REDLINE-APPROVED]` 授權）。

## 三、視覺證據

- `01_recruit_caps_lv1.png`：徵兵營 Lv.1，舊存檔 1,200 刀兵高於新上限 100，面板顯示「可徵 0」不溢出。
- `02_drill_cap_lv1.png`：校場 Lv.1、統 8 武將，刀兵上限 120，按「補滿」即到頂。

## 四、已知取捨

- `data/units.json` 未改（曲線與解鎖全在 config，派單授權但非必需）。
- s_queu 敵軍暫無騎兵（既有 6 格位限制），已在回信備註標明。
- 舊存檔兵力高於新上限時不回收、只擋新增，沿用 WP-57A 決定。
