# WP-86 開局零建築：底圖同未建熱區一致（空地貼片）

## 問題
WP-76 起正式局八棟基礎設施（官府、民居、農田、林場、礦山、石窟、徵兵營、點兵校場）開局 Lv.0＝空地待建；
但 v16 底圖係「全城建好」嘅畫，熱區名牌寫「官府 · 待建」而底圖畫住完整宮殿，視覺同狀態不一致。

## 做法
- `scripts/build-city-plots.py`：由 v16 核心圖（2496×1440）裁出每棟原位 → seedream 5.5 圖像編輯局部重繪成「舊基／荒地」→
  以「AI 圖 vs 原裁片」差異遮罩（>38）閉合填洞、外擴 10–18px、高斯羽化做成 alpha → 輸出 `public/art/city_plots/plot_<id>.webp`（8 張，約 450 KB）。
- `src/demo/cityPlots.ts`：貼片表（核心 2496×1440 座標）＋ `cityPlotFor(id)`。
- `src/ui/city/V3WorldLayer.tsx`：普通模式下，`facilityLevel(internal.levels, id) <= 0` 就疊空地貼片並跳過該棟建成 sprite；
  Lv.1 落成後貼片自動消失，露出底圖真建築。`?split=1|2` 試玩通道維持原分層渲染。
- 紅線：冇改 `data/*.json`、冇改 `public/art/v3/**` 原圖；貼片係新增資產。
- `tests/wp86-unbuilt-city-plots.test.ts`：8 條（貼片存在、蓋住熱區、開局八棟掛貼片、後期設施不掛、落成後切回首圖、全建成零貼片、舊存檔缺鍵唔誤掛、split 通道不受影響）。

## 八棟空地內容
| 設施 | 重繪成 |
|---|---|
| 官府 gov | 整座圍牆宮殿 → 夯土空地＋殘存條石地基線、舊木料 |
| 點兵校場 drill | 營房／門樓／旗杆 → 圍牆內夯土練兵場空地 |
| 徵兵營 barrack | 紅柱灰瓦營房台基 → 空地＋石基輪廓 |
| 民居 house | 整排老屋 → 空置宅基地＋矮石牆基腳 |
| 農田 farm | 山坡梯田 → 天然草坡 |
| 林場 forest | 密林 → 疏林空地＋樹樁、倒木 |
| 礦山 mine | 礦洞木架、鐵軌、礦車 → 天然岩壁山坡 |
| 石窟 quarry | 採石洞口、方石 → 未開採苔綠岩山 |

## 證據
- `a_empty_city_all8_unbuilt.jpg`：八棟全未建合成（官府、校場、兵營、民居、農田、林場、礦山、石窟全變空地／荒地）。
- `e_gov_plot_detail.jpg`、`f_house_plot_detail.jpg`：官府／民居貼片細節。
- `b_step1_gov_plot_ingame.png`：實機（1600×1000，本地 build）新局引導第 1 步——金框框住空地，名牌「官府 · 待建」。
- `c_gov_built_lv1.png`：官府落成 Lv.1——貼片消失、宮殿重現，引導移到「農田 · 待建」。
- `d_mobile_step1.png`：手機 390×844 第 1 步，官府空地對位正常。

## 附帶修正（合併 533d2f6 後量到）
533d2f6 之後手機 390×844 上 `layout-audit` 由 78 跌到 68：收合後嘅「開發控制台」右側豎排 tab（fixed top:40%）壓住酒館／民居／池塘等熱區，
force click 誤觸開控制台、彈窗打唔開（乾淨 533d2f6 同樣重現，非 WP-86 引起）。
`src/index.css` 加 `@media (max-width: 640px)` 把該 tab 移去右下空白帶（bottom:124px，底欄上方），桌面不受影響；390×844 十八棟全部撳得開。

## 驗收（main @ a79d4f5 合併 533d2f6 後重跑）
- `npx tsc --noEmit`、`npx vite build`：通過
- `vitest`：1601 passed／4 skipped（含 WP-86 新 8 條）
- `node scripts/ui-check.mjs`：6 項 PASS
- `node scripts/layout-audit.mjs`：78/78 PASS
- `node scripts/e2e-golden-path.mjs`：8/8 PASS
- `node scripts/visual-qa.mjs`：0 ❌（exit 0）

## WP-87（Kerry 指示）：hover 唔再「浮起」
- 成因：hover 提亮圖係用底圖（v16 全城建好嘅畫）裁 polygon 提亮，空地貼片蓋住嘅位置 hover 就浮返原本建成宮殿出嚟；再加 WP-64A 整層 1.025 倍鏡頭推近。
- 修正（`V3WorldLayer.tsx`）：① 移除整層 hover 縮放（HOVER_ZOOM）；② `isPlotShown(id)` 為真（空地貼片顯示中）時唔畫 hover 提亮圖，貼片只做 brightness(1.06) 微提亮，唔移位、唔放大、唔加光暈；③ 已建成建築維持原本提亮（WP-59A 寬幅 hover 零裁切行為不變）。
- 證據：`g_hover_plot_static_before_hover.jpg`（靜態）／`g_hover_plot_after_hover.jpg`（hover 官府·待建：仍然係空地，無宮殿浮出、畫面無位移）。
- 測試：`tests/wp87-hover-no-lift.test.ts` 3 條；`tests/wp59a-...`（hover 提亮 pano）照過；visual-qa ⑭-B 照過。
- 驗收（78f624b + WP-87）：tsc／build 通過；vitest 171 files／1604 passed（4 skipped）；ui-check PASS；layout-audit 78/78；e2e 8/8；visual-qa 0 ❌。
