# WP-41A 戰場動態與刀光（步態／三段攻擊／七兵種彈道／焦痕／折旗）

## 交付範圍

| 項 | 落點 | 說明 |
| --- | --- | --- |
| 步態 | `src/vfx/motion.ts` → `BattleCanvas` ticker | 每秒相位由部隊 id 派生，bounce 3–6px、前傾 4–10°、腳底橢圓影縮放與變淡、待機 scaleY 0.985↔1.015 |
| 三段攻擊 | `attackPose()` | 前搖 120ms（後撤壓低．武器漸亮）→ 猛撲 90ms（突進 10px．2 層殘影）→ 頓幀 60ms → 緩動回位 160ms，合共 430ms |
| 七兵種彈道 | `src/vfx/projectile.ts` | 弓拋物火箭雨／騎衝擊波環／刀金＋戟赤貝茲刀光絲帶＋墨滴／學者八卦金陣／神獸三圈 3×3 震波／盾鈍擊 |
| 焦痕 | `src/vfx/decals.ts` | 火攻／學者／神獸→焦黑，箭雨→插箭，重擊（≥25% 最大生命）→裂紋；存 3 回合，0.9→0.6→0.3 淡出 |
| 傷害分級 | `src/vfx/damageTier.ts` | 普通白／克制金字「克制」／會心紅金 19px「會心一擊」／治療翠綠加號 |
| 折旗化煙 | `src/vfx/flag.ts` | 陣亡部隊原格：旗桿 620ms 倒下 → 760ms 化煙，合共 1380ms |

## 雙層回退

1. `vfxFlags.battleMotionVfx` 管步態、三段攻擊、殘影、腳底影、折旗；`battleProjectileVfx` 管彈道與刀光。關閉即 ticker 走原靜態分支（僅保留舊 0.96/1.06 出擊縮放）。
2. 純資料層（`queueFromLog`、傷害分級、痕跡派生）與繪製層解耦；`typeOf` 為可選注入，舊呼叫端缺失時自動退回無彈道、normal 分級。

## 驗收證據

- 七閘全綠：`tsc -b --force` / `vitest run` **86 files、891 passed** / `city-check` 0 overlap / `ui-check` 6 行 PASS / `v3-check` 17 zones 0 overlap / `build` 1.38s / `no-syslog` 15 js 0 hits。
- 新增單測 `tests/wp41a-battle-motion-vfx.test.ts` 30 條：三段時序與方向、步態上限與 power=0 靜止、相位確定性、待機呼吸區間、七兵種形態與配色、拋物線與貝茲曲線端點、墨滴確定性、震波單調、八卦旋轉、焦痕生命與清理、分級優先次序、折旗時序、開關關閉後事件仍生成、克制／會心／治療文字、舊呼叫端降級。
- `src/vfx/**` 不在 `ui-check` 色規掃描範圍；`city→combat` imports 仍為 0，未新增 city 依賴。

## 已知限制

- vm 無 playwright，動態效果只能以純函數數值＋源碼審查驗收，未做逐幀截圖對比。
- 移動踏步以「移動軌跡事件仍在播放」為觸發窗，貼圖位移仍由原瞬移邏輯處理，踏步係疊加在終點位置。
