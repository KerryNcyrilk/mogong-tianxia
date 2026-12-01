# WP-36B 餘兩項 — 徵兵營單行倒數 ＋ 底圖 contain

- 來源：`WP36B-V12-POLISH` 第 2／5 項（`archive/outbox/2026-12/20261201-2305-…`）
- Kerry 2026-12-02 裁示：①「是將拉動位置整列變改，不會改高度」；②「contain 吧」
- 分支：`feat/wp36b-remainder`（base `7df4b8d`）
- 紅線：零改動（不改 `data/*.json`、`public/art/**`）
- 驗收：七閘全綠

## ① 徵兵營「單行倒數」

**規格**：哪個兵種正在徵兵，該兵種那一行的滑桿區整列切換成倒數＋進度條；未徵兵的其他兵種仍可獨立落單、獨立計時。

**做法**（`src/ui/expedition/RecruitPanel.tsx`）：
- 刪除獨立「徵兵中」計時卡（原 `recruit_timer_card`，會把整個面板往下推、觀感像整面板鎖死）。
- 改 `const runningByUnit = new Map(building.map(job => [job.unit, job]))`，逐行取 `job`。
- 行內 `rowLocked = Boolean(job)`：只有該行的滑桿／快捷／確認鈕禁用，其他行完全可操作。
- 有 job 的行：原本高 30px 的滑桿列整段換成同高（`height: 30`）的進度條，條內文字「徵兵中 {men} 兵　餘 HH:MM:SS」——**行高與面板總高不變**，符合「整列變改、不改高度」。

## ② 主城底圖 contain（等比、不裁切）

**舊問題**：`v3CoverFrame` 在 `zoom 0.4` 的畫框小於安全區時直接把底圖 stretch 到安全區（2496:1440 = 1.733 → 1135.6:886.5 = 1.281，橫向壓扁約 26%）；若按 cover 則 1512×982 下左右各裁約 139 底圖 px，`shrine`（熱區 x 8–98 px）整塊被裁走。

**做法**（`src/ui/city/rects.ts` + `CityScreen.tsx`）：
- `v3CoverFrame` 改 contain：`k = min(safe.w / 2496, safe.h / 1440)`，框 = `2496k × 1440k`，在安全區內居中。熱區與 sprite 都用百分比定位，隨 frame 等比縮放，零變形、零裁切。
- 世界層容器加邊緣同色漸變補上下帶：取底圖實際像素色，頂＝天空 `rgb(223,241,250)`、底＝土 `rgb(125,120,90)`，中段過渡。
- 底欄基線 `ui-check area.h === 70` **不動**（本項只改底圖框與填色，不改 HUD 版面）。

**幾何（實測）**：

| 視窗 | 安全區 | contain 框 | 上下留帶 |
|---|---|---|---|
| 1280×720 | 1004×650 | 1004×579.2 | 各 35.4px |
| 1512×982（主測） | 1135.6×886.5 | 1135.6×655.2 | 各 115.7px |
| 1920×1080 | 1506×975 | 1506×869.9 | 各 52.5px |

寬高比恆為 1.7333（2496:1440），均勻縮放 `kx == ky`。

## 測試

新增 `tests/wp36b-2b-remainder.test.ts`（6 條）：
- 面板無 `recruit_timer_card`／無「徵兵期間禁止再次下單」／無全域 `locked`；
- `runningByUnit` ＋ `rowLocked` 只鎖對應行；
- 倒數條 `height: 30`、`recruit-progress-{unit}`／`recruit-timer-{unit}`、仍保留 `type="range"`；
- contain：1280／1920 等比、居中、不超安全區；
- 1512×982：shrine 左右緣全在框內、`kx == ky`；
- 容器漸變色存在。

基線更新：`tests/wp32-recruit-slider.test.ts`（倒數卡 → 單行倒數）、`tests/dev-console-v2b.test.ts`（cover → contain 幾何）。

## 七閘結果

| 閘 | 結果 |
|---|---|
| `npx tsc -b` | PASS |
| `npx vitest run` | PASS 74 files / 735 tests |
| `node scripts/city-check.mjs` | PASS（zones 31、bounds、overlap 0、drill-clear、delivery） |
| `node scripts/ui-check.mjs` | PASS（areas 4 = 1280、七項全 PASS，底欄 70 未變） |
| `node scripts/v3-check.mjs` | PASS（16 zones、2496×1440、overlap 0） |
| `npm run build` | PASS |
| `node scripts/check-no-syslog.mjs dist` | PASS |

## 備註

- 1512×982 上下各留 115.7px 漸變帶，係 contain 的必然代價（該比例下寬先貼滿）。若日後想減少留帶，可考慮把左欄寬度或底欄高度作可調，但會動 `ui-check` 基線，需另行拍板。
- vm 無 playwright，無實機截圖；以上為源碼＋幾何單測＋閘結果。
