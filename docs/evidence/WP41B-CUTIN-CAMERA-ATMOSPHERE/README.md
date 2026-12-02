# WP-41B 武將大招水墨 Cut-in ＋ 微運鏡 ＋ 沙場氛圍與開戰結算儀式

全包受 `vfxFlags.battleCinemaVfx` 單一閘門管控（`cinemaEnabled()`），關閉即零 rAF、零 overlay、零濾鏡。

## 交付範圍

| 項 | 落點 | 說明 |
| --- | --- | --- |
| 水墨 Cut-in | `src/vfx/cinema.ts`＋`src/ui/battle/CinemaOverlay.tsx` | 壓暗 600ms（最深 0.62）→ 筆刷橫掃 260ms → 燙金大字疾劃 300ms → 停留 420ms → 淡出 280ms；立繪取 `portraitOf(generalId)`，十名暗金專屬技各配氣勢語 |
| 微運鏡 | `src/vfx/camera.ts`＋`BattleView` | 暴擊／大招命中：棋盤 `scale 1.05`＋`rotate 0.8°`，160ms 推近、180ms 停留、320ms 拉回；2× 時全段減半 |
| 沙場氛圍 | `src/vfx/atmosphere.ts`＋`BattleCanvas` ticker | 18 粒火星餘燼、6 團烽煙、兩側軍旗反相擺動、火油火舌／水澤波紋／密林落葉聯動 WP-40 地形、殘血暗紅內框 |
| 開戰儀式 | `src/vfx/ritual.ts`＋`DrumSealOverlay` | 「戰鼓三響」每響脈衝圈＋5px 震動，三響後金墨「開戰」大印由 2.6× 砸落 |
| 結算儀式 | `victoryPose`／`VictorySealOverlay` | 玉璽落下 300ms、停留 900ms、淡出 420ms；金／暗金光柱＋開箱閃光僅在高階掉落時出現 |

## 雙層回退

1. `battleCinemaVfx=false`：`cinemaEnabled()` 回 false，Cut-in／戰鼓／玉璽 overlay 直接 `return null`，`useClock` 不啟動；BattleCanvas ticker 氛圍段與 BattleView 運鏡 transform 一律跳過。
2. 演出全在 `src/vfx/**` 純函數＋`src/ui/battle/**` 疊層；`src/ui/city/**` 零改動、零 `rgba(`／`opacity`，`city→combat` imports 仍 0。

## 驗收證據

- 七閘全綠：`tsc -b --force` / `vitest run` **87 files、906 passed** / `city-check` 0 overlap / `ui-check` 6 行 PASS（含 combat-live）/ `v3-check` 17 zones 0 overlap / `build` 1.15s / `no-syslog` 15 js 0 hits。
- 新增單測 `tests/wp41b-cinema-atmosphere.test.ts` 15 條：Cut-in 五段時序與總長、十技文案、普通技不切、運鏡峰值與 2× 減半、火星／烽煙確定性與數量、軍旗反相、地形三態、殘血框單調與上限、戰鼓三響與總長、玉璽三態與稱號、光柱品階優先、`battleCinemaVfx=false` 閘門靜默。

## 已知限制

- vm 無 playwright，Cut-in 與運鏡只能以時間軸數值＋源碼審查驗收，未做錄屏對比。
- Cut-in 為非阻塞疊層（不暫停戰鬥），自動 2× 連打時會以最新一個大招覆蓋前一個。
- 立繪沿用既有 `public/art/portraits/*.webp`，未新增美術資產。
