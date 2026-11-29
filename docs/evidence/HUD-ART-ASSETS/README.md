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
