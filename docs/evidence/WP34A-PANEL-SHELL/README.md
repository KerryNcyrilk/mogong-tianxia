# WP-34A 高頻彈窗共用木框山水外殼

## 共用組件
新檔 `src/ui/city/PanelHeader.tsx`：
- `PanelHeader`：山水橫幅（`HUD.modalHeader`，`backgroundSize 100% 100%`）＋黑底金框牌匾（`STYLE.border` 底、`STYLE.gold` 字與邊、16px、字距 2）＋`Lv.X`＋說明＋右側 `margin-left:auto` 動作組；底部 1px 金線＋2px 暗線，接官府／市集同一語言。
- `panelBtn`：統一古風按鈕，`padding 9px 10px`（高 ≥32，合 `ui-check` hit 規格）。
- `panelPrimary`：全寬金色主按鈕（`STYLE.gold` 底、`STYLE.border` 字、`STYLE.complete` 邊），供各面板確認動作。

## 套用範圍（6 個高頻彈窗）
| 面板 | 頂欄 | 保留契約 |
|---|---|---|
| 徵兵營 `RecruitPanel` | `recruit_header`＋「徵兵營」牌匾＋Lv.＋七兵種上限說明 | `recruit_upgrade_barrack`、`recruit_store`、新增 `recruit_close` |
| 點兵校場 `DrillPanel` | `drill_header`＋「點兵校場」＋Lv.＋需 Lv.3 提示 | `drill_panel`、`drill_active_line` |
| 酒館 `TavernPanel` | `tavern_header`＋「酒館」＋Lv.＋解鎖提示 | `tavern_panel`、`tavern_odds`、`tavern_roster75` |
| 工坊 `ForgePanel` | `forge_header`＋「工坊 · 鍛造」＋碎片／鐵／刀 | `forge_mats`、`forge_empty`、`forge_close`＋新增 `forge_close_head` |
| 武將／行囊 `GeneralPanel` | `general_header`＋「武將 · 點兵校場」＋五頁籤＋關閉 | `general_panel`、`general_six`、`general_skills2009`、`loot_panel` |
| 市集 `MarketPanel` | 改用共用外殼（`dataId="market"`），山丘漸變換成山水橫幅圖 | `market_plate`、`market_upgrade`、`market_close`、`market_preview` |

## 書面語清理（用戶可見字串）
- `CityScreen`：「同一種資源唔可以互兌」→「同一種資源不可互兌」；「前往升級（睇費用與工期）」→「前往升級（查看費用與工期）」。
- `CornerButtons`：「已靜音 · 撳此恢復」→「已靜音 · 點此恢復」。
- `SavePanel`：「唔會覆蓋紅線資料」→「不會覆蓋紅線資料」；「再撳一次確認重開」→「再點一次確認重開」。
- `ScenicPanel`：「敗陣唔損真實兵馬」→「敗陣不損真實兵馬」。
- 六個面板檔（含註釋）零「唔／嘅／啲／咗／睇／撳／冇」。

## 測試
新增 `tests/wp34a-panel-shell.test.ts`（6 條）：外殼素材與樣式、主按鈕規格、六面板接線、原 `data-ui-id` 契約、粵語零命中、零 rgba／opacity／console、紅線零引用。

## 七閘
`tsc -b` PASS｜`vitest` **62 files／596 passed**｜`city-check` PASS｜`ui-check` 7 項全 PASS｜`v3-check` 16 區 PASS｜`build` 1.05s｜`no-syslog` 15 js／0 hits。

## 紅線
`public/art/v3/**`、`public/art/ui/**`、四個 data JSON 零改動（只讀 `HUD.modalHeader`）。
