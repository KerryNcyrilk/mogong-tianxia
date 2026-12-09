# WP-57A 驗收證據

## ① 寶塔／墨家書院版面

- `pagoda_panel_1440.png`：1440×810，寶塔彈窗 800px 外框／780px 內容，`scrollWidth == clientWidth`，無元件越出彈窗。
- `academy_panel_1440.png`：1440×810，墨家書院同上，科技格全名完整顯示（不再截成「內…」）。

實測（visual-qa ⑪，兩個 viewport）：

| viewport | 寶塔 | 墨家書院 |
| --- | --- | --- |
| 1440×810 | 800px · 內容 780/780 | 800px · 內容 780/780 |
| 1512×982 | 800px · 內容 780/780 | 800px · 內容 780/780 |

根因：WP-56B 把外框寬度封在 `780 * Math.min(scale, 1)`，但羊皮紙面板與殼的內部尺寸仍用原始 `scale`
（1512×982 時 scale 1.36 → 左欄 408px、右欄只剩約 255px）。修法為殼與三個面板內部一律改用
`const s = Math.min(scale, 1)`；書院科技格改可換行、寶塔試煉標題列 `flexWrap`；
寶塔／書院／神壇 CityModal 傳 `frame={{ left: leftW, bottom: barH }}` 置中於主城可視區。

## ② 正式開局資源與倉容上限

- 正式開局：刀幣 10,000，糧／木／石／鐵各 5,000（visual-qa ⑫ 實測 `localStorage` 為 10000／5000×4，左欄上限 12,000）。
- 63,002 根因：`createState()` 把資源等級鏡像種子成 `levels[key] = cap.levels`（`data/internal.json` 為 70），
  而 `resourceCapFor` 以 `levels[key]` 當 `cap.base + cap.unit × levels` 倍率 → `2 + 900 × 70 = 63,002`。
- 新公式（`src/config/economy.ts` `resourceStorageCap`）：
  四項基礎資源 `12,000 + 6,000 × (資源建築 Lv − 1) + 4,000 × (官府 Lv − 1)`；刀幣維持 `coinCapFor(house)`（Lv.1 = 25,000）。
- 舊存檔相容：`deserialize` 回壓門檻仍用舊版定義上限，避免新上限把正常舊庫存當異常蒸發。

## 閘門

tsc 綠；vitest **132 files / 1,281 passed / 4 skipped**；oxlint 0 error／71 warning；build 綠；
city-check／v3-check／ui-check 全 PASS；`check-no-syslog` PASS；visual-qa **19／19 通過**（10 張截圖）。
