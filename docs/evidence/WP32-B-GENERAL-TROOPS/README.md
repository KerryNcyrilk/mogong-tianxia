# WP32-B：方案 A 武將獨立帶兵 ＋ 校場去 12×8 格仔（配兵／修煉／陣勢）

派單：`queue/20261130-2255-…TASK-WP32-BARRACK-GENERAL-TROOPS.md` 第 ② ④ 項
＋ `queue/20261130-2258-…TASK-WP32-ADD-DRILL-NOGRID.md`（整張併入 WP-32）

## 一、方案 A：一將獨立統率、多兵種、殘兵不清

| 項目 | 舊 | 新 |
|---|---|---|
| 一將領兵 | 一將只准一格（`general-busy`） | 一將可領多兵種多格；**同兵種**才擋（`unit-busy`） |
| 戰後回兵 | 全部倒回兵營池、`formation` 全清 | 殘兵**留在該將原格**、只扣戰損；未出征格不動 |
| 全滅 | — | 該格 `count` 為 0 才清成空格 |
| 左欄兵力 | 只讀兵營池 | 主將麾下（已編隊）＋兵營未編入，出征後唔會忽然見 0 |

實作：`src/general/camp.ts` 新增 `troopsOf`／`troopsTotalOf`／`recallUnit`／`recallGeneral`／`fillGeneral`；
`src/demo/settle.ts` 以 `DeployedSlot.slotIndex` 回寫原格（對不上格位時退回兵營池，唔會蒸發）。

## 二、校場三功能（12×8 手動格仔已取消）

`src/ui/city/DrillPanel.tsx` 全重寫（700 寬）：
1. **武將配兵**：武將切換（顯示階級／麾下總兵）、逐兵種「麾下 X／上限 Y／兵營 Z／可撥 N」、滑桿＋數字框、撥兵、單兵種遣返、「一鍵補滿」「全部遣返」。
2. **掛機修煉**：1／4／8 小時選擇、預估經驗（校場每級 +3% 封頂 +60%，疊仙亭 +4%/lv）、即時領取。
3. **三套陣勢**：平衡陣／鋒矢陣／守禦陣，點即套用並把已編隊武將排到 12×8 左側出發區（主將優先最前）。

`src/general/formationPref.ts`（新）：`layoutFor`／`applyFormationPref`／`FORMATION_PREFS`；
`RosterState.formationPref` 新欄位，`deserialize` 逐項 sanitize（缺欄或非法值 → `balance`）。

出征檢查文案改為「主戰武將麾下無兵：去點兵校場『一鍵補滿』」。

## 三、驗證（七閘）

| 閘 | 結果 |
|---|---|
| `npx tsc -b` | PASS |
| `npx vitest run` | **59 files / 561 passed** |
| `scripts/city-check.mjs` | overlaps 0 |
| `scripts/ui-check.mjs` | areas 276+391+455+158=1280、style alpha 1.00、scale 692、typography PASS、0 FAIL |
| `scripts/v3-check.mjs` | 16 zones 2496×1440、overlaps 0 |
| `npm run build` | 834ms |
| `scripts/check-no-syslog.mjs` | 15 js / 0 hits |

新測試 `tests/wp32-barrack-troops-a.test.ts`（16 條）：多兵種多格、`unit-busy`、兵源守恆、戰後殘兵留格、
敗退按 `woundPctOnLose` 保留、一鍵補滿／全部遣返、單兵種遣返、陣勢三種幾何、套用寫 grid、舊存檔遷移（含非法值回落）。
既有契約同步 4 條：`tests/b7-demo.test.ts`（戰後不再清空）、`tests/hotfix-formation.test.ts`（一將多格＋新 data-ui-id）。

## 四、已知限制
- 掛機修煉仍以**真實經過時間**結算（≧1 小時才可領），1／4／8 只是介面目標與預估，不預扣資源。
- 「耗糧或刀幣」未實裝扣費（派單列為可選），現為免費派遣。
- 陣勢只重排「開局站位」（`grid`），不改兵種組合與統帥上限。
- vm 無 playwright，無實機截圖。
