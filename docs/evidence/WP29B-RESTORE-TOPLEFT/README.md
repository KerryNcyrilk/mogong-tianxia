# WP-29B 還原左上、只留左下武將兵力

## 背景
Kerry 實測線上版後指出：`WP-29`（`fa767f2`／PR #69）把整條 `area_left` 換成「武將＋兵力」面板，連**左上方的君主名稱／聲望／爵位／資源列／原有入口**一併移除，屬過度改動。本包按派單 `20261130-2207-from-gemini-TASK-WP29B-RESTORE-TOPLEFT.md` 修正覆蓋範圍。

## 改動
只改一個檔案 `src/ui/city/LeftPanel.tsx`（＋測試 `tests/wp29-bottomleft-panel.test.ts`）。

### 上半部：完整還原（0–368px，一字不改）
- 頭像框 `avatar`＋君主首字、`monarch_name` 君主名、`prestige` 聲望、`peerage` 爵位、`alliance` 聯盟
- `treasury` 寶庫／`mail` 信件／`salary` 領俸祿／`ranking` 排行 四個原有入口
- `city_name` 城池名列＋下拉箭頭
- 七行資源列（人口／玉石／刀幣／糧食／木材／生鐵／石頭），每行 圖標＋數值＋產量＋加號，配 `MOCK_RESOURCES` 原值與 `resourceView` 實時值
- 全部沿用 `uiNode` / `place` 既定位，與 `WP-29` 之前的 `baselineNodes()` 座標完全一致（`tokens.ts` 未改）

### 下半部：新版武將＋兵力（368–720px，352 高）
- 容器由 `inset: 0` 舖滿整欄改為 `place(warPanel, panel)`，`warPanel = uiNode(profile, "general_panel")`（0,368,276,352，1920 自動 ×1.5）
- 4 格寫實頭像槽縮至 44×44（`Portrait` 40），`LV.X` 角標、空位 `？`、點空位跳酒館、點槽切換檢視
- 右側：姓名＋`Lv`／經驗條＋百分比／狀態＋民心／`＋` 圓鈕／技能＋裝備雙鈕
- 兵力標題條保持乾淨：只有「兵 力」二字，**不再塞四枚資源小圖標**（左上方資源列已還原，避免重複）
- 2×4 矩陣 7 兵種＋第 8 格「⊕ 補充」，`flex: 1` 撐滿剩餘高度

## 窄／寬屏
- 1280×720：資源列最後一行 `res_stone`（y=336, h=32）恰好收在 `general_panel.y = 368`，零重疊
- 1920×1080：`UI_1920 = scale(UI_1280, 1.5)`，上下兩段等比放大
- 窄屏抽屜：`CityScreen` 抽屜內以 `transform: scale(drawerScale)` 縮放整條 276×720，上下共存不變

## 七閘（`main 43d3760` 基線 → 本包）
| 閘 | 結果 |
| --- | --- |
| `npx tsc -b` | PASS |
| `npx vitest run` | 55 files／521 passed（+3 條 WP-29B 斷言） |
| `node scripts/city-check.mjs` | bounds／overlap 0／drill-clear／delivery 全 PASS |
| `node scripts/ui-check.mjs` | 7 項 PASS（areas 4 合 1280、style alpha 1.00、typography min 10/12px） |
| `node scripts/v3-check.mjs` | 16 zones 2496×1440，overlaps 0 |
| `npm run build` | ✓ built in 825ms |
| `node scripts/check-no-syslog.mjs dist` | 15 js，0 hits |

## 紅線
`data/units.json`、`data/stages.json`、`data/generals.json`、`data/cityLayoutV3.json`、`public/art/v3/**`、`public/art/ui/**` 零改動；零 `console.log`。
