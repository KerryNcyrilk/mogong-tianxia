# WP-55B 驗收證據：季節隱藏・起神壇落地・擴圖手繪

日期：2026-12-08（HKT）　分支：`main`　施工：豆包（Doubao）

## 一、季節加成未建神壇前徹底隱藏

- `CityScreen`：季節數值一律改讀 `effectSeason = weatherEffectsActive(internal) ? activeSeason : null`（23 處），只有 `SeasonBadge` 名稱牌與氛圍層保留真季節。
- `SeasonBadge`：未建時詳情只顯示「未建成【起神壇】，天時庇佑尚未開啟。」（`data-ui-id="season_altar_locked"`），不渲染 `meta.effects` 與倒數。
- 數值層：`syncSeasonBoost()` 隨存檔 `altarBuilt` 同步；`tick()` 每步以 `weatherEffectsActive(next)` 開關，未建時 `getSeasonModifiers` 全中性。已補 `tests/wp55b-season-altar-wide.test.ts` 驗 spring 糧 +30% 只在建成後出現。

## 二、起神壇熱區與建造

- 神壇**不**併入 `FACILITIES`（維持 17 棟 ↔ 17 熱區一對一紅線），獨立 `src/config/altar.ts`（官府 Lv.5／階段三解鎖，5 分鐘，刀幣 6000／木 800／石 600／鐵 200）。
- `V3WorldLayer` 以 UI 疊層畫石壇熱區（`data-ui-id="v3_altar_hotspot"`，原圖座標 870×1250），未建「起神壇 · 未建」、建成「起神壇 Lv.1」。
- `AltarPanel`（`data-ui-id="altar_panel"`）未建顯示耗時／四項資源與「開始建造」；已建顯示「神壇已立，天時庇佑開啟」與當季效果。
- 引擎：入隊以 0 級起算、只可建一次，落成 `altarBuilt=true`。
- 實機：官府 Lv.5 存檔 → 熱區可見 → 開面板 → 入隊後右下佇列即時顯示「起神壇 4:59」（見 `altar-city.jpg`、`altar-panel.jpg`、`altar-queued.jpg`）。

## 三、擴圖後核心區外手繪

- 根因：`layoutCalibrator.artPoint()` 把點夾在核心 2496×1440。
- 修正：放寬至 pano 全幅（x ∈ [-800, 3296]、y ∈ [-280, 1720]）；`CalibratorView` 拖點換算改與加點同一套寬世界座標（`WORLD.w/h - ox/oy`）。
- 渲染：`V3WorldLayer` 新增 `wide` 框（4096×2000），熱區／名牌百分比加回 800／280 偏移，核心區外多邊形照樣渲染與點擊。
- 實機（2560×1080）：手繪熱區 `x=2500–2780` 顯示於右側延伸段，`elementFromPoint` 命中該熱區，點擊開啟寶塔面板（`wide-zone-2560.jpg`）。1512 寬屏下延伸段本身在視窗外，屬版面物理限制。

## 四、WP-53A–54C 覆檢

`npm run test` 1,251 條（含新增 13 條）全綠；`city-check`／`v3-check`／`ui-check`／`lint`／`build` 全綠；`visual-qa` 13／13（7 截圖），其中①天時牌改為「未建神壇→鎖定提示」分支。1512 全景截圖（`altar-city.jpg`）確認名牌與建築對位無偏移。

## 五、指令與結果

| 閘 | 結果 |
| --- | --- |
| `tsc -b` | PASS |
| `npm run test` | 1,251 passed／4 skipped |
| `npm run build` | PASS |
| `npm run lint` | 0 error（70 warning 為既有 react-compiler 提示） |
| `city-check` | PASS（zones 31、bounds／overlap／delivery） |
| `v3-check` | PASS（17 zones、2496×1440、overlaps 0） |
| `ui-check` | PASS（scale／safe／camera／typography／combat-live） |
| `visual-qa` | 13／13、pageerror 0、console.error 0 |

## 六、紅線自查

`data/*.json` 零改動；`public/art/v3/**` 零改動；`src/ui/city/**` 無 `rgba(`／`opacity`；`src` 零 `console.log`。
