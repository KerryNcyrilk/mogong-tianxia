# WP-57B 驗收證據

## ① 熱區對位「石階青銅鼎紅瓦祭殿庭院」

- `altar_hotspot_city_1440.png`：1440×810 主城實機。熱區框（`ALTAR_HOTSPOT = { x: 1965, y: 478, w: 165, h: 94 }`，核心底圖 2496×1440 座標）
  精準蓋在祭殿庭院的石階與青銅鼎上，名牌顯示「起神壇 Lv.X」。
- 對位依據：`refs/ref_altar_building.jpg`（紅瓦祭殿＋石階＋青銅鼎＋櫻樹）與 `public/art/v3/city_full_base_v16_pano_4096x2000.jpg`
  核心區（pano 座標減 margin 800／padTop 280）比對定位；青銅鼎中心約核心 (2028, 498)。
- 零誤觸：熱區四角、中心與 17 個紅線熱區 polygon 全部零重疊（單測以射線法逐點驗證）；17 區座標零改動，神壇不入登記表。
- 未建前名牌為「起神壇（可興建）」，建成後為「起神壇 Lv.X」。
- 命中測試：visual-qa ⑬ 以 `elementFromPoint` 確認熱區中心未被其他元件覆蓋（真實點擊可達）。

## ② 四季天時（Lv.1 開啟＋倍率）

- 建成 Lv.1 即 `syncSeasonBoost(true)`，四季數值加成與天氣粒子恢復；頂部季節牌回復完整後綴、下拉箭咀與加成卡片。
- 幅度表（`seasons.ts` `ALTAR_SEASON_AMPLITUDE`）：Lv.1 1.0× → Lv.2 1.15× → Lv.3 1.3× → Lv.4 1.45× → Lv.5 1.6×。
  只放大偏離 1 的部分（春糧產 Lv.5 = 1 + 0.3 × 1.6 = 1.48；冬城防加成 0.2 × 1.6 = 0.32），中性倍率永遠維持 1。
- 接入點：`economy.ts`（徵兵工期／稅收）、`market.ts`（匯率）、`northGateDefense.ts`／`northGateSiege.ts`（城防）、`engine.ts`（產出）全部走同一個 `getSeasonModifiers`。

## ③ 祈天轉季（Lv.3）

- 祭品：糧 600／木 300／石 300；冷卻 4 小時，以 `altarPrayerAt` 牆鐘持久化；`altarSeasonShift` 累計轉季數，
  `currentSeason()` 與主城季節牌一併套用偏移（含倒數時間軸）。
- 新局重置：`resetNewGameProgress` 呼叫 `resetAltarSeasonCache()` 清掉模組快取。

## ④ 香火獻祭（Lv.4–5）

- 每次奉獻糧／木／石各 1,000 → 香火 +100，滿 1,000 可兌換：急築令 ×2、百煉精鐵碎片 ×15（入寶庫 `inventory`）或玉石 ×300（入內政資源）。
- 神獸祝福（Lv.5）：指定兵種 24 小時內攻防各 +10%，經 `buildSquads` 的 `aura.blessing` 真正進戰鬥數值（單測驗證指定兵種加成、非指定兵種不受影響）。

## ⑤ 面板

- `altar_panel_lv5.png`：羊皮紙／深木／青銅包角，寬度 780px 上限、置中於主城可視區，零橫向溢出；
  純 HEX 零 `rgba(`／`opacity`、零 `console.log`、全繁體書面語。

## 閘門

tsc 綠；vitest **133 files / 1,309 passed / 4 skipped**；oxlint 0 error／72 warning；build 綠；
city-check／v3-check／ui-check 全 PASS；`check-no-syslog` PASS；visual-qa **21／21 通過**（11 張截圖，新增 ⑬）。
