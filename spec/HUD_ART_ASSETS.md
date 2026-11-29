# HUD_ART_ASSETS · WP-16 素材登記

來源：Seedream 5.5 生成（2009 古風墨家青銅木紋方向），落盤 `public/art/ui/`，統一經 `src/ui/city/hudAssets.ts` → `asset()` 加 `BASE_URL` 前綴接入。
全部 PNG（帶 alpha 者為透明底）；尺寸即實際檔案像素。

| # | 檔名 | 尺寸 | 接入位 |
|---|---|---|---|
| 1 | `hud_avatar_frame.png` | 128×128 | 左欄君主頭像框（`LeftPanel` avatar） |
| 2 | `hud_res_population.png` | 96×96 | 人口圖標 |
| 3 | `hud_res_jade.png` | 96×96 | 玉圖標 |
| 4 | `hud_res_coin.png` | 96×96 | 刀幣圖標 |
| 5 | `hud_res_food.png` | 96×96 | 糧食圖標 |
| 6 | `hud_res_wood.png` | 96×96 | 木材圖標 |
| 7 | `hud_res_iron.png` | 96×96 | 生鐵圖標 |
| 8 | `hud_res_stone.png` | 96×96 | 石料圖標 |
| 9 | `hud_left_panel_bg.png` | 276×720 | 左欄面板底（`Panel bg`） |
| 10 | `hud_bottom_bar_bg.png` | 1004×70 | 底欄底紋（`BottomBar`） |
| 11 | `hud_top_btn_ring.png` | 72×72 | 右上圓鈕銅環（`CornerButtons`） |
| 12 | `hud_top_exit.png` | 48×48 | 出城圖標 |
| 13 | `hud_top_explore.png` | 48×48 | 探險圖標 |
| 14 | `hud_top_intel.png` | 48×48 | 情報圖標 |
| 15 | `hud_top_sound.png` | 48×48 | 音效圖標 |
| 16 | `hud_modal_frame.png` | 256×256 | 彈窗九宮格外框（`CityModal` border-image，slice 64） |
| 17 | `hud_modal_header.png` | 512×64 | 彈窗卷軸標題條（UpgradeDialog／RecruitPanel／出征選關頂欄） |
| 18 | `hud_btn_primary.png` | 256×56 | 確認升級／立即出戰（可點態） |
| 19 | `hud_btn_disabled.png` | 256×56 | 同上禁用態 |
| 20 | `hud_building_badge.png` | 140×34 | 主城建築名牌底（`V3WorldLayer` chip） |
| 21 | `hud_unit_blade.png` | 96×96 | 刀兵兵符 |
| 22 | `hud_unit_halberd.png` | 96×96 | 戟兵兵符 |
| 23 | `hud_unit_bow.png` | 96×96 | 弓兵兵符 |
| 24 | `hud_unit_shield.png` | 96×96 | 盾兵兵符 |
| 25 | `hud_unit_cavalry.png` | 96×96 | 騎兵兵符 |
| 26 | `hud_unit_scholar.png` | 96×96 | 學者兵符 |
| 27 | `hud_unit_beast.png` | 96×96 | 神獸兵符 |
| 28 | `hud_stage_banner.png` | 480×96 | 出征選關卡條（野村／山口／秦營） |

## 生成與切圖
- 頭像框、銅環、彈窗外框：單張生成後縮放至目標尺寸。
- 資源 7 枚、兵種 7 枚：**逐張單獨生成**（單一物件、無底托、透明底），再按 alpha>64 取內容 bbox、補 4% 邊距、縮到 96×96；顯示尺寸 26×26／24×24（WP-16 修訂：原先 48／64 加 18／16 顯示太細太濁；96 檔按 2× 顯示尺寸出圖）。
- 頂欄 4 枚：先生成一張橫排母圖，再等寬切格＋取正中方形縮到 48×48。
- 彈窗標題條、建築名牌：由母圖取中段横幅／牌面裁切，再縮放至目標尺寸。

## 規範
- 路徑一律相對 `/art/ui/`，經 `asset()` 拼 `BASE_URL`；不得寫死 `/art/...` 絕對路徑（Pages 子路徑會 404）。
- 素材不含任何文字（避免生成字體走樣）；所有文案仍由 DOM 渲染。
- `src/ui/city/**`、`src/ui/expedition/**` 內不得出現 `rgba(`／`opacity` 字樣（`ui-check` 硬規則），本包只用 `backgroundImage` 與 hex 白名單色。
