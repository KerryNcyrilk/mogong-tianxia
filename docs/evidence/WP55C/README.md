# WP-55C 驗收證據：移除礦山浮標＋局部重繪礦山

日期：2026-12-08（HKT）　授權：派單自帶 `[REDLINE-APPROVED]`

## 一、改動範圍

- 移除 `V3WorldLayer` 內 `v3_mine_marker`／`v3_mine_glow`／「礦山 · 可採」整段，主城不再有額外浮標；統一建築名牌「礦山 Lv.X」保留。
- 底圖：`public/art/v3/city_full_base_v16_pano_4096x2000.jpg`（派單寫 v12，實際 `WIDE_WORLD.src` 已於 WP-47B 升 v16，故改 v16）。
- 重繪只在原圖像素 `x 1915–2193、y 261–457`，以放射羽化回貼；`Δ>28` 的像素僅 35,745 個，全圖其餘像素未重繪（JPEG 重編碼平均差 0.98/255）。

## 二、重繪內容

深鑿岩壁礦洞入口、粗木支撐棚架與橫樑、礦道木軌與載礦木車、洞口兩側銅鐵礦石與碎石；色溫／霧氣與原山水融合，非 Q 版，無文字。

## 三、驗收

1. 實機 1512×982：`v3_mine_marker` 不存在；礦山熱區 `elementFromPoint` 命中 `mine`，點擊開啟礦山升級面板（Lv.1→Lv.2、刀 200／木 150）。
2. 底圖礦洞清晰可辨，城牆與相鄰 16 熱區無位移；`v3-check` 17 區 0 overlap、`city-check` bounds／overlap／delivery PASS。
3. `tests/wp53a-wide-calibrator.test.ts` 改為斷言浮標已移除。

## 四、閘

`tsc -b`／全測 1,255（1,251 passed／4 skipped）／build／lint 0 error／city-check／v3-check／ui-check／`visual-qa` 13／13（pageerror 0、console.error 0）全 PASS。

圖：`mine-before.jpg`、`mine-after.jpg`、`mine-ingame.jpg`。
