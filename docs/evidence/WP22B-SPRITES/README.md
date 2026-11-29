# WP-22B · 2.5D 戰棋精靈接入（B1 第一批）

日期 2026-11-29｜分支 `cursor/wp22b-sprites-infield`｜基於 `main@9a6f552`

## 一、這包做了什麼

把 B1 已生成的美術素材真正送上 12×8 棋盤，並補上三關地貌：

1. **我方 7 兵種 ×2 姿態**（待機／攻擊前衝）＝14 檔
2. **敵方 7 兵種**（秦軍配色）＝7 檔
3. **三關戰場地貌**（野村／山口／秦營）＝3 檔
4. **三關敵將立繪**＝3 檔（只登記，不進棋盤首屏預載）

棋盤渲染改為「2.5D 企立」：

- 精靈 `anchor(0.5, 1)`，腳底貼格底線（下沉 4px），高度 `CELL × 1.62`（約 104px），允許向上溢出併疊到上一格；
- 按 `y` 排序繪製（上排先畫、下排後畫），形成層疊遮擋；
- 敵方精靈原圖朝右，繪製時 `scale.x *= -1` 翻成朝左，與左右對峙一致；
- 血條與隊側圓點移到腳下格底，避免被精靈遮住；
- 地貌取代原本 `board/ground.svg` 佔位，關卡 id 對應：
  `s_yecun→yecun`、`s_shankou→shankou`、`s_qinying→qinying`，未知關卡退回野村；
- 舊 SVG 逐兵種 token 保留為 fallback：精靈載入失敗時仍顯示原佔位，不會變空白。

## 二、素材清單（27 檔，全部落 `public/art/`）

| 目錄 | 檔 | 尺寸 | 格式 | 說明 |
|---|---|---|---|---|
| `sprites/` | `ally_<type>_idle.webp` ×7 | 512×768 | WebP q88 | 我方待機（刀／戟／弓／盾／騎／學者／神獸） |
| `sprites/` | `ally_<type>_attack.webp` ×7 | 512×768 | WebP q88 | 我方攻擊姿態（同角色同裝，只改動作） |
| `sprites/` | `foe_<type>.webp` ×7 | 512×768 | WebP q88 | 敵方：同構圖改黑漆甲／暗銅／硃紅 |
| `sprites/` | `boss_{yecun,shankou,qinying}.webp` ×3 | 768×1024 | WebP q88 | 敵將立繪 |
| `fields/` | `{yecun,shankou,qinying}_bg.jpg` ×3 | 1536×1024 | JPEG q90 | 45° 緩透視地貌，畫面中央平坦供格線疊加 |

體積：PNG 原 10.4MB → WebP 1.79MB（−83%）；地貌 JPEG 每張約 490KB。整包 2.3MB。

生成方式：Seedream 5.5 逐張生成（我方以「同角色同裝同光」提示詞骨架保一致；攻擊姿態以對應待機圖為參考；敵方以我方同兵種為參考只改配色）；白底輸出以 MediaKit `remove-image-background`（scene=general）摳圖，再按 alpha bbox 收邊、Lanczos 縮放、貼底對齊 512×768（Boss 為 768×1024）。

## 三、代碼改動

| 檔 | 改動 |
|---|---|
| `src/art/manifest.ts` | `ArtFormat` 加 `"jpg"`；新增 `ArtSprite`、`allySprites`、`foeSprites`、`fieldSprites`、`bossSprites`、`combatSpriteSlots()`、`allSpriteSlots()。**舊 `unitArt`／`boardArt`／`chromeArt` 與 `allArtSlots()` 一字未改**（`anchors.test` 斷言原封不動） |
| `src/ui/BattleCanvas.tsx` | 新增 `field`／`acting` props；載入清單改為 `allArtSlots + combatSpriteSlots(field)`；地貌 sprite 優先、舊 ground 為 fallback；單位改精靈（腳底對齊、y 排序、敵方翻轉）；血條／圓點下移 |
| `src/ui/BattleView.tsx` | `ManualBoard`／`ExpeditionBoard` 接 `field?: FieldId` 並傳入棋盤 |
| `src/ui/expedition/ExpeditionView.tsx` | `FIELD_OF_STAGE` 映射三關 → 地貌，傳 `field` |
| `tests/wp22-sprites.test.ts` | 新增 6 條：我方 7×2 尺寸與 key、敵方 key 不衝突、地貌 1536×1024 JPEG、Boss 768×1024、棋盤只預載 22 slot（Boss 不進首屏）、全部 27 slot key 唯一 |

`acting` 已預留但本包未接線（目前一律待機姿態）；攻擊姿態切換留給 WP-22 正式包接回合事件。

## 四、七閘實錄（本地 cwd＝repo 根）

```
npx tsc -b                                   → 0 errors
npx vitest run                               → 31 files / 292 passed（原 30/286 ＋ 新 6）
node scripts/city-check.mjs                  → overlap 0 conflicts
node scripts/ui-check.mjs                    → 8 項全 PASS（含 typography/combat-live）
node scripts/v3-check.mjs                    → 16 zones, 2496×1440, overlaps 0, art ok
npm run build                                → ✓ built（chunk 774.61kB 僅 warning）
node scripts/check-no-syslog.mjs dist        → PASS（15 js, 0 hits）
```

## 五、紅線

- `data/units.json`、`data/stages.json`、`data/cityLayoutV3.json`：零改動
- `public/art/v3/**`：零改動（未碰底圖）
- `public/art/ui/**`：零改動
- `src/ui/city/**` 禁色規則：未觸及（本包改的是 `src/ui/` 根與 `src/ui/expedition/`，後者只加資料映射與註釋，無 `rgba(`／`opacity`／非白名單色）

## 六、已知缺口

- **無實機截圖**：雲主機缺 playwright（`ERR_MODULE_NOT_FOUND`），本包只有編譯、單元測試與靜態檢查證據；棋盤視覺需 Kerry 在線上 Pages 開戰役驗一眼（重點看：精靈是否貼底、敵方是否朝左、地貌是否換對、血條是否被遮）。
- 擊姿態未接（`acting` prop 已留）。
- 神獸精靈內容只佔畫布 68–72% 高（四足橫寬比例所限），在棋盤上會比人物矮，屬預期。

---

# 第二批：B1 餘下 12 檔（2026-11-29 20:0x）

第一批交付 27／39 後 Kerry 叫停；之後指示「繼續生成其他素材圖」，補齊餘下 12 檔。第二批分兩路線：**幾何類程式繪製**（AI 難做對稱環形與無縫平鋪）、**質感類 AI 生成再精確裁切**。

## 檔案（9 個實體檔／12 個總表行）

| 目錄 | 檔 | 尺寸 | 格式 | 做法 |
|---|---|---|---|---|
| `fields/` | `grid_tile.png` | **64×64** | PNG（帶 alpha 0.34＋墨線加深） | 程式：週期 sin 噪聲宣紙紋（天然無縫）＋左/上 1px 墨線，平鋪即成 64px 格網 |
| `overlays/` | `select_ally.png` | 128×128 | PNG 透明 | 程式：雙圈圓角光環＋四層內發光＋四角尖標（青藍 rgb 74,107,124） |
| `overlays/` | `select_foe.png` | 128×128 | PNG 透明 | 同上改硃紅 rgb 165,52,42 |
| `overlays/` | `range_move.png` | 128×128 | PNG 透明 | 程式：三組正弦水紋＋淡水底（青藍 15% 底） |
| `overlays/` | `range_attack.png` | 128×128 | PNG 透明 | 程式：硃紅斜網＋中央弩機準星（金環＋十字＋紅心） |
| `chrome/` | `initiative.webp` | 480×96 | WebP q88 | AI 生成（3434×686）→ alpha bbox 裁切 → LANCZOS 精確縮放 |
| `chrome/` | `hp.webp` | 256×32 | WebP q88 | 同上（4344×543，並提亮 1.42×／對比 1.08，原槽過暗在深底隱形） |
| `chrome/` | `buttons.webp` | 480×96 | WebP q88 | 同上（3434×686） |
| `chrome/` | `log.webp` | 640×800 | WebP q88 | 同上（1373×1717，含上木軸與下捲紙邊） |

體積：chrome 四件 PNG 909KB → WebP 107KB（−88%）；overlay 四件合計 5KB；tile 12KB。

## 關鍵決策：tile 由 128 改 64

總表原訂 128×128，但棋盤 `CELL=64`——128 的墨線會每 2 格才一條，與 64px 格網必然錯位。已改 64×64（一格一 tile），並回寫總表 B-32 行註明原因。另外 tile 必須**半透明**：首版 alpha 1.0 疊上去把地貌整塊蓋成白紙，改 alpha≈0.34（墨線處 0.47）後地貌紋理透出、格線仍清晰（見 `_demo_tile_1to1.jpg` 1:1 驗證）。

## 接線

- `manifest.ts` 新增 `boardTile`、`overlaySprites`（4）、`chromeSprites`（4）、`uiSpriteSlots()`（9）。**不併入 `allSpriteSlots()`**，`anchors.test` 舊斷言不受影響。
- `BattleCanvas.tsx` 地貌之後用 `TilingSprite` 鋪 `CELL×GRID_COLS × CELL×GRID_ROWS` 的 tile；有 tile 時把舊 `Graphics` 格線由 alpha 0.28 降到 0.12（只作邊界補強），tile 未載入則維持 0.28。
- overlay 與 chrome **只登記、未接線**：選中格／可移動／攻擊範圍目前仍由 `Graphics` 畫（行為已驗），換貼圖需重寫高亮繪製；chrome 用在 DOM 面板與卷軸佈局，換圖要改版面，風險大，留待 WP-22C。

## 七閘

```
npx tsc -b                              → 0 errors
npx vitest run                          → 31 files / 296 passed（＋新 4 條）
node scripts/city-check.mjs             → 31 zones, overlap 0 conflicts
node scripts/ui-check.mjs               → 8 項全 PASS
node scripts/v3-check.mjs               → 16 zones 2496×1440, overlaps 0
npm run build                           → ✓ built in 943ms
node scripts/check-no-syslog.mjs dist   → PASS（15 js, 0 hits）
```

## 缺口

- **B1 現關 36 檔全齊**（第一批 27＋第二批 9）。B-25／B-26 兩張預留 Boss（函谷關、咸陽宮）與兩張預留地貌屬「後續」批次，不在 B1 範圍。
- 仍無實機截圖（vm 缺 playwright）。
