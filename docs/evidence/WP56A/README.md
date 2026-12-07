# WP-56A 驗收證據（含用戶三件實機反饋）

- `season_badge_minimal.png`：未建神壇時季節牌只顯「秋季」，無後綴、無展開。
- `drill_upgrade_entry.png`：點兵校場面板右上有「點兵校場升級」。
- `recruit_cancel_bar.png` / `recruit_cancel_confirm.png`：徵兵進度條右側「取消」→ 兩步確認（現進度 4%，得 2/60 兵）。
- `mine_prev_bad_ctx.png` / `mine_after_ctx.png`：礦山重繪前後（第二版改遠景柔和礦洞＋木支撐）。
- `mine_ingame.png`：實機主城礦山特寫，標籤「礦山 Lv.1」對位正常。

閘門：tsc -b、vitest 1,262 passed／4 skipped、oxlint 0 error／71 warning、build、city-check／v3-check／ui-check、visual-qa 13/13。
