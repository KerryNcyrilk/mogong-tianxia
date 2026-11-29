# WP-23：S4／S5 預留 Boss＋地貌（B-25／B-26／B-30／B-31）

## 交付

| 檔 | 尺寸 | 格式 | 說明 |
|---|---|---|---|
| `public/art/sprites/boss_hangu.webp` | 768×1024 | webp（透明） | 函谷關守·關尉：黑漆札甲＋青銅片、硃紅雲雷紋、長戟＋關防木牌 |
| `public/art/sprites/boss_xianyang.webp` | 768×1024 | webp（透明） | 咸陽宮衛·衛尉：玄黑漆甲外罩深青錦袍、鎏金描線、拄劍＋玉珩虎符 |
| `public/art/fields/hangu_bg.jpg` | 1536×1024 | jpg q82 | 函谷關隘：黃土斷崖夾窄道、夯土關城＋烽燧、轅門拒馬 |
| `public/art/fields/xianyang_bg.jpg` | 1536×1024 | jpg q82 | 咸陽宮前庭：夯土宮牆＋闕樓、石階道、青銅燈柱 |

生成流程：`image_gen`（Boss 用 `transparent=true`）→ 原圖 1254×1881 檢查角點 alpha=0 → PIL 以 alpha bbox 裁切、等比縮至高度 1024（寬 684／563）、置中貼 768×1024 透明畫布 → webp q88 method 6。地貌原圖 1881×1254（3:2）直接 LANCZOS 縮至 1536×1024 → jpg q82 progressive。

## 接線（刻意不接死）

`src/art/manifest.ts` 新增兩個**預留**導出：

```ts
export const reserveFieldSprites = { hangu, xianyang }
export const reserveBossSprites = { hangu, xianyang }
```

- 不擴 `FieldId`（現仍是 `yecun|shankou|qinying`），三關主線未到 S4–S5；
- 不入 `allSpriteSlots()`／`combatSpriteSlots()`／`allArtSlots()`，首屏與棋盤不多拉約 780KB；
- key 沿用 `field.hangu`／`boss.hangu`，他日開 S4／S5 只需把 key 併入 `FieldId`，素材即自動生效。

## 驗證

- `tests/wp23-reserve-art.test.ts` 4 條：檔案存在與大小門檻、尺寸格式、**不入載入清單**、key 命名。
- `spec/MASTER_ART_INVENTORY.md` B-25／B-26／B-30／B-31 轉「已交付」，第 7 節 B1 批次改 43 檔並標「已全數完成」。
- 七閘：`tsc -b` ✓、`vitest 35 files／329 passed`、city-check overlap 0、ui-check 8 項 PASS、v3-check 16 zones、`build ✓ 940ms`、no-syslog 15 js 0 hits。

## 備註

- 此批屬「先備貨」：素材在庫，但 DEC-03（S4–S10 內容擴充）未拍板前不開關卡、不改 `data/stages.json`。
- Boss 立繪沿用既有三關 Boss 的 768×1024 構圖口徑（腳底貼畫布底邊），可直接餵 Boss 條與關卡演出。
