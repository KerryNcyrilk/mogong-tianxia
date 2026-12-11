# WP-61A — 2.5D 七兵種 Sprite Sheet 序列幀規格

> 狀態：已落地（圖集原圖待補）。本規格為戰鬥前端「序列幀渲染層」的權威文件，
> 與 `src/combat/spriteRig/` 實作一一對應。所有條目以繁體書面語書寫。

## 1. 目標與邊界

- 在既有 12×8 戰棋之上，加入一層可完全關閉的 Sprite Sheet 動畫渲染；
- 既有 `BattleCanvas` 的貼圖渲染路徑必須原樣保留，缺圖即平滑降級；
- 零改 `data/*.json`、零改 `public/art/v3/**`；戰鬥玩法與數值不受影響；
- 圖集原圖由美術側後補，本層先以「缺檔降級」狀態上線。

## 2. 雙層隔離架構

| 層 | 位置 | 職責 |
| --- | --- | --- |
| 旗標層 | `src/combat/spriteRig/spriteRigFlags.ts` | 三態開關：URL 查詢、localStorage、訂閱通知 |
| 清單層 | `src/combat/spriteRig/unitSpriteManifest.ts` | 兵種代碼映射、網格定義、動畫規格、圖集載入與快取 |
| 邏輯層 | `src/combat/spriteRig/squadAnimator.ts` | 純狀態機（零 Pixi 依賴），可單元測試 |
| 繪製層 | `src/combat/spriteRig/MogongSquadSprite.ts` | Pixi Sprite 包裝、錨點、鏡像、Z 排序 |
| 整合層 | `src/ui/BattleCanvas.tsx` | 旗標開啟且有圖時走新層，否則原路徑 |

### 2.1 旗標優先序

1. URL：`?spriteRig=0` 或 `?spriteRig=1`（`0/false/off/no` 與 `1/true/on/yes`），優先級最高，只在首次 hydrate 讀取；
2. localStorage：`mogong.combat.spriteRig.v1`（已登記入 `src/ui/city/newGameReset.ts` 的 `NEW_GAME_KEEP_KEYS`，新局不清除）；
3. 預設值：開啟（`SPRITE_RIG_DEFAULT = true`）。

關閉後即時生效：`paint()` 會銷毀既有序列幀容器並清空登記表，回到原有貼圖繪製，無殘留、無額外開銷。

## 3. 網格軸向裁決（重要）

派單原文同時寫「5 列 × 6 欄（2048×1536、單格 341×307）」與「move／attack 各 6 幀（Col 0–5）」。
5 欄不可能容納 6 幀，且 `6 × 341 = 2046`、`5 × 307 = 1535` 才能對上 2048×1536。

因此裁決為：

- **水平軸 = 幀序（6 欄）**，**垂直軸 = 動作（5 列）**；
- 派單的「5 列 × 6 欄」讀作「5 個動作列 × 6 個幀欄」；
- 列序固定：Row0 idle、Row1 move、Row2 attack、Row3 hit、Row4 die，Row5 保留未用。

此裁決已寫入 `unitSpriteManifest.ts` 註釋、切圖腳本說明與開發控制台文案，需回信追認。

## 4. 動畫狀態機

| 動作 | 列 | 幀數 | animationSpeed | 幀率 | 循環 | 備註 |
| --- | --- | --- | --- | --- | --- | --- |
| idle | 0 | 4 | 0.12 | 7.2 | 是 | 待機呼吸 |
| move | 1 | 6 | 0.18 | 10.8 | 是 | 幀率依移動耗時鎖定 10–12 fps |
| attack | 2 | 6 | 0.22 | 13.2 | 否 | 第 2 幀觸發 `onImpact()`，只發一次 |
| hit | 3 | 2 | 0.16 | 9.6 | 否 | 播畢自動回 idle |
| die | 4 | 4 | 0.14 | 8.4 | 否 | 鎖定末幀，之後拒絕任何狀態切換 |

- 錨點 `anchor.set(0.5, 0.88)`（腳底對齊格子底邊），素材統一面向右，左向以 `scale.x = -1` 鏡像；
- 深度排序：容器 `sortableChildren = true`，`zIndex = floor(y)`，與既有 Y 軸遮擋一致；
- 移動態幀率：`moveFpsFor(ms) = clamp(6 / (ms/1000), 10, 12)`，300ms → 12 fps、600ms → 10 fps；
- 一次性動作（attack／hit）播畢自動 `play("idle", { restart: true })`；
- `impact` 只在一帧內跨界時觸發：`frame` 由小於等於 2 跨到 2 的那次更新。

## 5. 資產落點與命名

- 圖集：`public/art/units/spritesheets/<unitCode>.png`；
- 描述檔：`public/art/units/spritesheets/<unitCode>.json`（PixiJS Spritesheet 格式，幀名 `r{row}c{col}`）；
- 路徑統一經 `asset()` 加上 `BASE_URL` 前綴，Pages 子目錄部署可用；
- 兵種代碼：`ally_blade`、`ally_halberd`、`ally_cavalry`、`ally_archer`、`ally_shield`、`ally_scholar`、`ally_beast`；
- 敵軍：`enemy_<兵種>`，同名圖集共用；敵方缺檔時回退我方鏡像。

同時需要 22 個使用幀（4 + 6 + 6 + 2 + 4），Row5 不輸出。

## 6. 批次切圖工具

`scripts/build-unit-spritesheet.py`（Python 3 + Pillow）：

```
python3 scripts/build-unit-spritesheet.py \
  --input art_src/blade_sheet_2048x1536.png \
  --code ally_blade \
  --out-dir public/art/units/spritesheets
```

- 預設黑底去背：Color Key `#000000`，採 un-premultiply 方式（`alpha = max(r,g,b)`），保留抗鋸齒與半透明邊緣，不會留下黑邊；
- 閾值 `--threshold 6`，低於此值的像素視為全透明；
- 逐格 Alpha Trim 後取全局最大尺寸，統一格徑、水平居中、底部對齊，再加 1px Extrude 防止取樣接縫；
- 只輸出實際使用的 22 幀，附 `meta.grid` 與 `meta.cell` 供前端校驗；
- 合成測試圖（2046×1535 黑底 6×5）實測輸出 22 幀、單格 136×183、圖集 816×915。

## 7. 降級與快取

- `ensureUnitSpriteSet` 先 `fetch(json, { cache: "force-cache" })`，校驗 22 個幀齊備，再 `Assets.load(png)`，逐格以 `new Texture({ source, frame })` 切分；
- 失敗寫入負快取 `missingCodes`，同一兵種不重複請求，避免每回合重畫造成請求風暴；
- `getUnitSpriteSet` 為同步取用：未載入回 `null`，呼叫端即走原有渲染；
- `resetUnitSpriteCacheForTest()` 清空快取、狀態、進行中請求與負快取，供開發控制台「重新探測圖集」使用。

## 8. 開發控制台

`DevConsole` 新增「兵種序列幀」分頁（`data-ui-id="dev_tab_sprite"`），面板內容：

- 開關（`sprite_rig_toggle`）、`?spriteRig=0` 對比提示；
- 七兵種圖集狀態（已載入／缺檔（降級）／待探測）與「重新探測圖集」；
- 6 幀 × 5 動作合成網格預覽，當前幀高亮、attack 的 impact 幀標記，並顯示 `onImpact` 次數；
- 五態切換按鈕與重設、鏡像開關；
- Y-Sorting 示意（A／B／C 依 y 重排）。

## 9. 驗收與證據

- 單元測試：`tests/wp61a-sprite-rig.test.ts`（18 項）覆蓋旗標解析、網格軸向、幀數與 impactFrame、代碼映射、移動幀率鎖定、狀態轉移、die 鎖定、缺檔降級與負快取；
- 全量 Gate：`tsc --noEmit` 0 錯、`lint` 0 錯、`vitest` 1,398 通過、`ui-check` 七行全綠、`city-check` 全 PASS、`v3-check` PASS、`e2e` 5/5、`visual-qa` 38/38；
- 證據圖置於 `docs/evidence/WP61A/`：
  - `wp61a-rig-panel-idle.png`、`wp61a-rig-panel-attack.png`：開發控制台序列幀面板；
  - `wp61a-battle-fallback.png`：圖集缺檔下的既有戰棋渲染（降級正常）；
  - `wp61a-retreat-confirm.png`：撤退二次確認。

> 備註：`visual-qa` 第 ⑮ 項曾因入戰黑幕（`battle_curtain`）在軟體渲染環境需 6–8 秒才揭幕而點擊超時。
> 已將該步驟改為先等待黑幕卸除（30 秒上限）再操作，屬測試腳本健壯性修正，產品行為未變。

## 10. 紅線

- 不改派單原文、不改 `state.rowan.json`、不刪用戶檔案；
- 純繁體書面語（含代碼註釋），不使用粵語字；
- `src/ui/city/**` 禁 `rgba(`／`opacity`，禁 import `/combat/`；
- 舊渲染路徑不得刪改，僅在旗標開啟且有圖時疊加新層。
