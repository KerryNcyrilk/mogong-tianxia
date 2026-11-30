# WP-33 市集彈窗按圖重設

## 版面（嚴格對齊參考圖）

**① 頂部木框山水橫幅**
- 三層漸變（近丘／遠山／木底）＋雙金線內框，左側黑底金框「市集」牌匾＋`Lv.{level}`，
  右側並排「升級市集」「關閉」（達官府上限顯示「已達上限 Lv.X」並停用）。

**② 左欄「行情快報」**
- 標題右側 `距下次改價 MM:SS`（每 15 分鐘改價 1–2 條）。
- 金框焦點傳聞條，全書面語，句式：
  `殘垣取石：石料今日價廉，1.80 換 1，宜趁低買入囤積。`
- 五資源行情表（糧食／木材／生鐵／石料／刀幣）：左資源全名、中書面語提示
  （「今日價廉，宜買入囤積」／「今日價高，宜趁高售出」／「照常，按需兌換」）、
  右對齊比率 `2.00 : 1`；本輪異動項加粗並轉色（廉＝金、貴＝硃紅）。

**③ 右欄「兌換」**
- 頂部 `付出 [資源]` ＋中央「換」對調鈕＋`收到 [資源]`。
- 快捷 `100 / 500 / 1000 / 5000 / 全部`，緊接「自訂兌換量」文字輸入框（`inputMode="numeric"`），
  即時以 `clampAmount(raw, holding)` 夾在持有量之內（超額自動降為持有量、非數字歸零）。
- 深底金框預覽盒：置中 `持有 X 糧食` / `付出 N 糧食 → 實得 M 刀幣　聲望 +K`。
- 底部全寬金色「確認兌換」，只在 `!locked && from≠to && amount≥10 && receive>0 && holding≥amount` 時可用。

**④ 底欄持倉總覽**
- 單行置中：`持倉：糧 51,298　木 51,298　鐵 51,298　石 51,298　刀幣 12,000`。

## 文案清理
- 刪除舊 `marketAdviceOf`（口語「偏貴／偏平／平價」），改單一真相 `marketBriefOf`（價高／價廉／照常）。
- 新增 `MARKET_FULL`（資源全名）、`marketRumor()`（傳聞句）、`clampAmount()`（自訂量上限保護）。
- 面板與配置零「偏平／偏貴／抵買／好抵／平價」字樣；「全校場→徵兵營」等既有命名不受影響。

## 測試
新增 `tests/wp33-market-ui.test.ts`（16 條）：自訂量整數化與上限保護、快捷／對調、頂欄三件、
左欄倒數與傳聞句、右欄預覽與確認鈕、底欄五資源、傳聞句逐字對拍、三檔提示、口語零命中、
零 `rgba(`／`opacity`／`console`、紅線 JSON 零引用。

同步舊測試：
- `tests/p0-settle-ui7.test.ts` P0-4 改契約（`market_advice`→`market_brief`、`偏貴`→`market_rumor`、
  `距下次輪換`→`距下次改價`、`marketAdviceOf`→`marketBriefOf`）。

## 七閘
`tsc -b` PASS｜`vitest` **61 files／590 passed**｜`city-check` overlap 0／drill-clear／delivery PASS｜
`ui-check` 7 項全 PASS（typography min 10/12px、hit 32）｜`v3-check` 16 區 PASS｜`build` 1.03s｜
`no-syslog` 15 js／0 hits。

## 紅線
`data/units.json`、`data/stages.json`、`data/generals.json`、`data/cityLayoutV3.json`、
`public/art/v3/**`、`public/art/ui/**` 零改動；未新增任何圖檔，橫幅以純 CSS 漸變繪製。
