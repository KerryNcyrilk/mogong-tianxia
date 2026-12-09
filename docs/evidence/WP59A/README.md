# WP-59A 驗收證據

## ① 起神壇在「測試全開」下即時顯示（官府 Lv.3）

- `12_altar_testunlock_gov3.png`：1440×810，官府 Lv.3＋右上角「測試全開：開」，祭殿庭院出現「起神壇（可興建）」名牌，點擊即開興建確認。
- 根因：`altarUnlocked()` 只睇官府等級（舊值 Lv.5）同引導完成，完全忽略 `testUnlockAll`，所以開全開都唔亮。
- 修法：`progression.testUnlockAll === true` 直接解鎖；正式版門檻改為**官府 Lv.6**（配合 WP-59C 解鎖節奏），鎖定提示同步寫「官府 Lv.6」。

## ② 寬幅 4096×2000 手繪熱區 hover 不再被核心框切半

- `13_pond_hover_wide.png`：池塘 hover 完整高亮，右半段（核心 2496 之外）一樣亮。
- 根因：hover 提亮 `<image>` 貼核心 2496×1440 圖於 (0,0)，但 SVG `viewBox` 係 `-800 -280 4096 2000`，令提亮圖向右下偏一整個 margin／padTop，池塘右半落空、又被核心右界切斷。
- 修法：寬世界模式改用同一張 pano（`WIDE_WORLD.src`），`x=-800`、`y=-280`、`width=4096`、`height=2000`，同 clipPath 同一座標系。⑭-B 以 `getAttribute` 直接驗四項皆對。

## ③ 校準器殘留控制點與重繪清點

- `14_calibrator_draw_clean.png`：開手繪後畫面上再無 17 區鋪成一片的紅／黃控制點。
- 舊版：無論手唔手繪，都把 17 區全部頂點畫成圓點（選中區紅、其餘黃）→ 一片雜點，重繪時舊點仍在。
- 修法：手繪模式零舊點（只畫新草稿點）；非手繪只畫選中區頂點；「開手繪模式」與「重繪（清舊點同草稿）」會 `clearDraft()` 清該區舊草稿；手繪中切換目標自動清上一區草稿。⑭-C 實測「開手繪前 6 點 → 之後 0 點」。

## ④ 開發控制台補回玉石

- `LIVE` 資源列加回「石頭」「玉石」，另加 `dev_jade_quick`：「+100 玉／+1,000 玉／+10,000 玉」。
- ⑭-D 實測存檔玉石 0 → 100。

## 閘門

tsc 綠；vitest 全綠（含新增 `tests/wp59a-*.test.ts` 9 項）；oxlint 0 error；build 綠；city-check／v3-check／ui-check 全 PASS；`check-no-syslog` PASS；visual-qa **28／28**（新增 ⑭ 四項，截圖 14 張）。
