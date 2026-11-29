# WP-16 HUD-ART-ASSETS · 證據

基準 `main@61a44603`（WP-15 PR #29 開出前分支），分支 `cursor/hud-art-assets`。
紅線檔（`data/units.json`、`data/stages.json`、`data/cityLayoutV3.json`、`public/art/v3/**`）零改動；新增只在 `public/art/ui/`、`src/ui/city/hudAssets.ts`、`spec/HUD_ART_ASSETS.md`。

## 1. 素材（12 類／28 檔，`public/art/ui/`）
登記表見 `spec/HUD_ART_ASSETS.md`（檔名／尺寸／接入位逐項列）。全部由 Seedream 5.5 生成、統一 2009 暗木金邊古風，尺寸以 PIL 對齊登記像素。

## 2. 接入（經 `asset()` 加 BASE_URL）
| 素材 | 接入位 |
|---|---|
| 頭像框 128×128 | `LeftPanel` 君主頭像底 |
| 資源 7 枚 48×48 | `LeftPanel` 資源行 `ResIcon`（缺圖退回單字底托） |
| 兵種 7 枚 64×64 | `LeftPanel` 七行兵力小圖標（缺圖退回單字） |
| 左欄底 276×720 | `Panel` 新增 `bg` prop，`LeftPanel` 傳 `HUD.leftPanelBg` |
| 底欄底 1004×70 | `BottomBar` 外層底紋，子層格線轉透明 |
| 圓鈕銅環 72×72＋頂欄 4 圖標 48×48 | `CornerButtons`：出城／探險／情報／音效（無文字、靠 aria/title；出城 active 仍金底） |
| 彈窗外框 256×256 | `CityModal` `border-image` slice 64 |
| 彈窗標題條 512×64 | `UpgradeDialog`、`RecruitPanel`、出征選關頂欄 |
| 主／禁用按鈕 256×56 | 確認升級、立即出戰（禁用態用灰銅版） |
| 建築名牌 140×34 | `V3WorldLayer` 名牌 chip（hover 亮金時改回金底） |
| 關卡橫幅 480×96 | 出征選關三張卡卡頭（`auto 320%` 取中段戰場帶） |

## 3. 驗證
- `npx tsc -b` PASS；`npx vitest run` **22 files／216 passed**（含新增 `tests/wp16-hud-assets.test.ts`：28 檔齊、PNG IHDR 真實像素對登記表、接入位靜態檢查）
- `city-check` PASS（0 overlap）、`ui-check` 全 PASS（無 `rgba(`／`opacity`、hex 白名單）、`v3-check` PASS（15 zones）
- `npm run build` ✓；`check-no-syslog dist` PASS
- 真瀏覽器（無頭 Chromium 1512×982，本地 preview）：主城／升級彈窗／出征選關／徵兵彈窗四張截圖，**回應 0 個 ≥400**（含全部 `/art/ui/*`，即 Pages 子路徑 `asset()` 拼接正確）
- 截圖：`1-hud-1512.jpg`、`2-upgrade-modal.jpg`、`3-expedition-modal.jpg`、`4-recruit-modal.jpg`

## 4. 備註（誠實披露）
- 建築名牌底圖由「主城小牌」母圖取中段牌面裁切（母圖帶園林背景，已裁到牌面本體），非嚴格去背透明；若要純透明版可另開一輪重生成。
- 兵種／資源圖標由橫排母圖等寬切格，個別圖標邊緣有 1–2px 母圖間距殘留，顯示於 16–48px 時不可見。
- 出征選關卡頭橫幅用 `auto 320%` 只取中段戰場帶，避免 9:1 拉伸把上下金邊壓成黑邊。
- 本輪仍以既有 hex 對比：文字色未改語義（標題條上字改 `STYLE.border` 深褐以配淺色卷軸）。


## 5. Kerry 回饋修訂（本輪追加）
回饋原文：「左邊素材圖像太小 和太醜 重做」。處理：

1. **重生成**：資源 7 枚、兵種 7 枚改用**逐張單獨生成**（單一物件、無底托、透明底、主體佔畫面 78–80%、輪廓粗）；頭像框／銅環／彈窗外框／左右欄底／按鈕／名牌／橫幅沿用原批。人口圖標另生成「雙人金色剪影」版本，確保 26px 下仍一眼睇得出係兩個人。
2. **放大顯示**：資源圖標 18×21 → **26×26**（`tokens.ts` `res_*_icon`），兵種圖標 16×16 → **24×24**，兵種名左縮排 36 → 44。字體／數值節點不動。
3. **切圖**：alpha>64 取內容 bbox → 補 4–5% 邊距 → 縮到 96×96（2× 顯示尺寸，縮放更銳）。
4. **修正**：`HUD.res` 鍵名由 `res_population` 改 `res_pop`（對齊 `tokens.ts` `res_pop`），否則人口行會退回單字底托。
5. **`scripts/ui-check.mjs`** 硬編碼 `res_*_icon` 期望值同步 18×21 → 26×26；`tests/b4e3.test.ts` 兵種圖標 16×16 → 24×24。
6. 追加截圖：`5-left-icons-rev-city.jpg`（1512×982 全屏）、`6-left-panel-rev.jpg`（左欄 377×982 實拍）。
