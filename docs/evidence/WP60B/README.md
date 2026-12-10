# WP-60B 驗收證據（2026-12-11 HKT）

## ① 開局 2 號位

`src/ui/city/CityScreen.tsx` 的 `leftGenerals` 改為只按 `lineupLimit(prestige, progression)`（官府 Lv.1 → 1 位、
官府 Lv.2 與酒館同步 → 2 位）判鎖，名冊已有武將亦不再顯示「在陣」。

## ② S1–S10 逐關解鎖（實測）

關掉「測試全開」後實際量得（`01_stage_lock.png`）：

- 已鎖：`s_shankou, s_qinying, s_hangu, s_xianyang, s_linzi, s_chuishui, s_queu, s_julu, s_moshou`（9 關）
- 按鈕文案逐關為「通關〈野村〉後解鎖」「通關〈山口〉後解鎖」…「通關〈巨鹿堅城〉後解鎖」，全部 `disabled`
- 測試全開（`mogong.testUnlockAll.v1=1`）時 10 關全開、無鎖定卡

## ③ 兵馬未足

觸發條件改「我方出征總帶兵 < 該關敵軍總兵量」（含 0 兵），內文刪去「現時總帶兵 X／上限 Y，不足三成」，
只留「兵少則陣虛，先行補兵較穩妥；仍要出戰亦可，惟傷亡自負。」，保留「前往補兵／仍要出戰」雙鈕
（`03_troop_warn_no_numbers.png`，visual-qa ⑮ 同步改驗新文案並轉綠）。

## ④ 舊文案與上限公式

- S3 秦營：`data/stages.json` 編制只有盾兵與弓兵，(8,6) 無神獸，舊「斬首主將：秦營神獸」判定不到；
  已改 `rout`（全殲），推薦改「刀兵正面推進，弓兵壓制盾陣，盾兵擋箭」。
- S1 克制提示：S1 敵主力為弓兵，克制環推薦學者（書院 Lv.1 才解鎖）。改由 `counterHint(stage, unlocked)`
  只推已解鎖兵種，未解鎖時改寫「克制兵種學者兵尚未解鎖，先以刀兵正面推進」。
- 上限 4,480：源自 `totalCommandCap`（統×16 舊倍率，統 16 → 刀 960×4＋騎 320＋學 320 = 4,480）。
  已新增 `schoolTotalCap()` 走校場曲線（統 16、校場 Lv.1 → 1,120），`statsOf()` 的 `troopCap` 全線改用，
  `tests/b6-general.test.ts` 同步斷言（統 8 → 560）。

## 測試

`tests/wp60b-stage-lock.test.ts` 8 條全綠；全套 `vitest run` 138 檔 1,368 條通過（4 skipped）。
