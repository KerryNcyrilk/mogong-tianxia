# WP32-A：徵兵營自由選量（滑桿＋數字框＋快捷）

派單：`queue/20261130-2255-from-gemini-TASK-WP32-BARRACK-GENERAL-TROOPS.md` 第 ① 項
（② 武將獨立帶兵、③ 校場去 12×8 兩項另包 `WP32-B`，見文末）

## 改動
- `src/demo/recruit.ts`
  - `recruitStep(unit)`：神獸 20／其餘 100（沿用 `BEAST_CAP`、`RECRUIT_BATCH`）。
  - `recruitLimits(roster, internal, config, barrackLevel, unit)`：三上限取最小後按步長對齊
    - `unitRoom` = 該兵種額度 − 現有
    - `barrackRoom` = `barrackCapFor(level)` − 全軍現有
    - `popRoom` = 人口上限 − 現用人口
  - `recruitPreview(unit, men)`：回 `{men, cost:{coin,food,pop,iron}}`，**純計價不扣資源**。
- `src/ui/expedition/RecruitPanel.tsx`（660 寬全重寫）
  - 每兵種一列：圖標／名／「現有 X ／上限 Y」／「可徵 N」／「每 100（或 20）：刀幣·糧·鐵」
  - 滑桿 `data-ui-id=recruit-slider-<unit>` ＋ 數字框 `recruit-input-<unit>`（雙向同步、夾在 0–max）
  - 快捷 10%／50%／最大：`recruit-quick-<unit>-10|50|max`
  - 即時預覽 `recruit-preview-<unit>`：本次兵數、四項消耗（不足標朱紅 `cinnabar`）、工期 `formatSeconds`
  - 確認 `recruit-confirm-<unit>`：選量 0 或資源不足即 disabled
- `src/ui/city/CityScreen.tsx`：傳入 `barrackLevel`／`drillLevel`（`facilityLevel(internal.levels, …)`）

## 驗證
| 閘 | 結果 |
|---|---|
| `npx tsc -b` | PASS |
| `npx vitest run` | 58 files / 545 passed（新增 `tests/wp32-recruit-slider.test.ts` 6 條） |
| `scripts/city-check.mjs` | overlaps 0 |
| `scripts/ui-check.mjs` | areas 276+391+455+158=1280、style alpha 1.00、typography PASS |
| `scripts/v3-check.mjs` | 16 zones 2496×1440、overlaps 0 |
| `npm run build` | 841ms |
| `scripts/check-no-syslog.mjs` | 15 js / 0 hits |

## 測試覆蓋
- 雙上限公式（取三項最小、`barrackRoom` 等於 `barrackCapFor(lv) − 全軍現有`）
- 神獸步長 20／其餘 100
- 各兵種上限按步長對齊且不超任何單一上限
- 預覽零副作用（0 兵 = 0 耗）
- 面板存在五個 data-ui-id 契約與 `type="range"`、無 `rgba(`／`opacity`

## 未含（下一包 WP32-B）
- ② 方案 A：`generalTroops` 獨立兵力池、單將統兵、戰後只扣戰損不清殘兵
- ③ 校場 3 功能（配兵／掛機修煉／三套陣勢）
- ④ 舊存檔遷移 ＋ `tests/wp32-barrack-troops-a.test.ts`
