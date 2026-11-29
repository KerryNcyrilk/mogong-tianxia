# WP-27B 第 3 包：美術批次 B3 ＋ E 批 HUD 重切

## B3（46 檔，全 WebP 透明）
| 類別 | 檔數 | 路徑 | 尺寸 |
|---|---|---|---|
| 四品階框（白／朱紅／鎏金／暗金） | 4 | `public/art/portraits/tier_*.webp` | 256×256 |
| 系別角標（猛＝青銅戈／智＝竹簡） | 2 | `public/art/portraits/sys_*.webp` | 64×64 |
| 共用原型（猛 4／智 4） | 8 | `public/art/portraits/proto_{brawler,strategist}_{a..d}.webp` | 512×512 |
| 主力專屬立繪（墨翟…商鞅，g75_01–15） | 15 | `public/art/portraits/named_g75_*.webp` | 512×512 |
| 16 區建築插畫（等軸 45° 水墨小景） | 16 | `public/art/buildings/{zoneId}.webp` | 512×512 |
| 載入／過場墨色城樓剪影 | 1 | `public/art/buildings/loading.webp` | 1536×952 |

生成：`image_gen`（seedream_5.5，`transparent=true` 整批生效）→ 1536×1536 原圖 → PIL 以 alpha bbox 裁切＋方形補位＋Lanczos 落目標尺寸 → WebP q88–90（`alpha_quality=100`）。總 2.9MB（頭像 1.6MB／建築 1.3MB，單檔最大 94KB）。

## 接入（不改紅線）
- `src/art/portraits.ts`：`portraitOf(id, system)`＝15 主力走 `named_<id>`，其餘按穩定雜湊於 4 套原型擇一（刷新不跳臉）；`tierFrameOf(tier)` 四階框（`red2` 沿用紅框）。
- `src/art/buildings.ts`：`buildingArt(zoneId)` 16 區映射＋`LOADING_ART`。
- `src/ui/city/Portrait.tsx`：徽件＝框圖鋪底、立繪內縮 14%，酒館候選卡（40px）＋麾下（32px）就地顯示。
- `UpgradeDialog` 標頭加 44px 建築插畫（`buildingArt(building.kind)`，`kind` 即 zone id）。
- `data/cityLayoutV3.json`、`public/art/v3/**` 零改；`public/art/ui/**` 只做 E 批重切（WP-16 已授權目錄 ＋ 本包指定）。

## E 批（12–13 件，0 AI 生成）
從母圖重取 alpha bbox（alpha<32 視為透明，去 1–2px 鄰格殘留）→ 內容縮放至畫布 96% 居中 → Lanczos，覆蓋同名檔：

`hud_top_btn_ring`（收邊）、`hud_top_{exit,explore,intel,sound}`（內容放大 1.36–1.40×，四枚圖標在 48px 內視覺變大 36–40%）、`hud_building_badge`（左右端底圖殘留收掉）、`hud_unit_{blade,bow,cavalry,halberd,scholar,shield,beast}`（外緣深色描邊以 alpha 門檻清零，1.02× 貼邊）。

對照圖（左原／右新）：`docs/evidence/WP27B-ART-B3/e-hud/*.png`。

## 驗證
`tsc -b` 0 error｜`vitest` 48 files／456 passed（新增 `tests/wp27b-art-b3.test.ts` 7 條，含素材在位、映射穩定、體積上限）｜city-check｜ui-check 6 項｜v3-check｜build 1.13s｜no-syslog 0 hits｜dist 內 portraits 29／buildings 17 檔齊。
