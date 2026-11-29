# WP-25 開 S4／S5：函谷關・咸陽宮

**來源**：DEC-03 拍板。Kerry 2026-11-29 回一句「開」，授權把 WP-23 備好的兩 Boss、兩地貌正式接線成第 4、5 關。

## 做了什麼

| 項目 | 檔案 | 說明 |
| --- | --- | --- |
| 新關卡資料 | `data/stagesS45.json`（新增） | 同 `stages.b7.v0.1` schema，只放 S4／S5。**`data/stages.json`（紅線）零改動** |
| 合併載入 | `src/demo/stages.ts` | `STAGE_FILE = { ...base, stages: [...base, ...extra] }`；兩檔出陣位分岔即在建置期 throw |
| 地貌／Boss 接線 | `src/art/manifest.ts` | `FieldId` 擴至五關；`fieldSprites`／`bossSprites` 各加 `hangu`／`xianyang`；`reserveFieldSprites`／`reserveBossSprites` 已併入並移除 |
| 戰場地貌對映 | `src/ui/expedition/ExpeditionView.tsx` | `FIELD_OF_STAGE` 加 `s_hangu: "hangu"`／`s_xianyang: "xianyang"` |
| 選關頁 | `src/ui/expedition/StageMap.tsx` | 去掉 `slice(0, 3)`，grid 改 `repeat(auto-fit, minmax(190px, 1fr))`，文案「三關」→「各關」；**每張關卡卡加敵將立繪（`data-ui-id=stage_boss_<id>`，46×61，lazy）** |
| 獎勵倍率 | `src/balance/wp13.ts` | `s_hangu: 5`、`s_xianyang: 6`（S1–S3 維持 4） |

## 關卡數值（難度遞增，敵兵合計 S4 114／S5 171）

| 關 | 名稱 | Lv | 敵兵 | 部署 |
| --- | --- | --- | --- | --- |
| S4 | 函谷關 | 4 | 114 | 盾36(7,4)、戟30(8,1)、弓20(10,3)、騎14(9,6)、學12(10,0)、獸2(11,5) |
| S5 | 咸陽宮 | 5 | 171 | 刀40(7,3)、盾30(8,6)、戟34(9,1)、弓26(10,5)、騎18(11,2)、學20(10,0)、獸3(11,7) |

敵格全在 12×8 內、互不重疊、不佔出陣位（`tests/wp25-s45-open.test.ts` 逐格驗）。

## 首屏成本

- 不預載 Boss：`combatSpriteSlots(field)` 只多載當前關那張地貌（S4／S5 各一張 1536×1024 jpg）。
- 選關頁每關一張 Boss 縮圖：五關合計約 5×80KB，只進出征頁才拉，且 `loading="lazy"`。
- `allSpriteSlots()` 由 27 增至 31（僅測試用，非預載清單）。

## 驗證

```
npx tsc -b                              # ✓
npx vitest run                          # ✓ 36 files / 339 passed
node scripts/city-check.mjs             # ✓ overlap 0
node scripts/ui-check.mjs               # ✓ 5 項 PASS
node scripts/v3-check.mjs               # ✓ 16 zones / 2496×1440
npm run build                           # ✓ ~938ms
node scripts/check-no-syslog.mjs dist   # ✓ 15 js / 0 hits
```

同步改的硬斷言：`b7-demo.test.ts`（3→5 關）、`wp15-battle-entry-hud.test.ts`（每關 4 → S4 5／S5 6）、`wp22-sprites.test.ts`（27→31）、`wp13-balance.test.ts`（三關合計改為只計 S1–S3 的 616）。`tests/wp23-reserve-art.test.ts`（斷言「預留不接線」）已由 `tests/wp25-s45-open.test.ts` 取代。

## Kerry 線上手測（5 步）

1. 出征 → 選關頁應見 **5 張卡**，第 4、5 張各有函谷關守／咸陽宮衛立繪。
2. 進 S4，戰場底圖應換成函谷關隘（紅土夯道、關樓）。
3. 進 S5，底圖應是咸陽宮庭（灰磚廣場、宮簷）。
4. 兩關敵兵明顯多過 S1–S3，注意手動回合「秦軍行動中」自動還手。
5. 勝場經驗：S4 5／敵、S5 6／敵（選關卡上直接顯示總額）。
