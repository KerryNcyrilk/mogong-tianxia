# WP-60A 驗收證據（2026-12-11 HKT）

## ① 徵兵營／出征選關彈窗置中

| 視口 | 彈窗框（expedition_modal） | 中心 | 主城可視區中心 |
| --- | --- | --- | --- |
| 1440×810 | x=525 y=46 w=700 h=538 | 875,315 | 875,315 |
| 1280×720 | x=428 y=40 w=700 h=481 | 778,280 | 778,281 |
| 1920×1080 | x=817 y=130 w=700 h=580 | 1167,420 | 1193,421 |

1920 寬橫向差 26px 係右側愛心／開發懸浮列佔位；三視口縱向均落在主城可視區正中。
根因與修法見 `src/ui/city/CityModal.tsx`：backdrop 由 `absolute` 改 `fixed`（不再被左欄寬、底欄高各扣一次），
彈窗補 `gridArea: "1 / 1"`（不再被排到隱含第 2 列壓低）。

- `01_city_hud_rate.png`：左欄四資源＋刀幣產速（例「+360/時」），數值在左、產速緊隨其後。
- `02_expedition_centered.png`：出征選關（S1–S3）於 1440 視口實拍。
- `03_recruit_panel.png`：徵兵營面板（visual-qa ⑰ 產出）。
- `04_ui-check.txt`：`npm run ui-check` 七行全 PASS（style 已由 FAIL 轉綠）。

## ②③④ 其餘三項

左欄產速、兵種解鎖序（刀→弓→盾→戟→騎→學→獸）、裸色收斂與卷宗中文建築名／進度數字，
對應 `scripts/ui-check.mjs`（允許色改由 `tokenColors()` 生成）、`src/config/troopOrder.ts`、
`src/config/questsAndSiege.ts`、`src/ui/city/SectPanel.tsx`。
