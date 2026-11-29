# WP-18 FACILITIES 證據

## 落地內容
1. `src/config/facilities.ts`：全城 **16 棟**設施單一登記表 — 解鎖官府等級、上限公式、成本／工期基準、四資源產出曲線、聲望獎勵、`govUnlockTable()`（官府 Lv.1–15 解鎖總覽）、`exportFacilitiesConfig()`。
2. `data/cityLayoutV3.json`：新增第 16 區 **quarry（石窟）**（森林 x≤456 與礦山 x≥1150 之間，x 560–745／y 190–350，與 15 個既有 zone 包圍盒零相交），並為 8 棟設施補 `levelKind`；北門塔保留唔跟等級。
3. `V3WorldLayer`：所有 zone 名牌改用 `facilityLevel()`（未接線一律 Lv.1），全城 16 個 `Lv.X` 名牌齊。
4. `src/internal/config.ts`：森林／礦山／石窟原本唔喺 `data/internal.json`，由 `facilityBuildings()` 生成後併入 `INTERNAL_CONFIG`（唔改紅線檔，亦唔改 data 檔）。
5. `src/internal/engine.ts`：`enqueue()` 加兩道閘 — `locked`（官府未解鎖）與 `max-level`（已達官府聯動上限）。
6. `UpgradeDialog`：四項資源顯示「現 Lv → 下 Lv（+Δ/時）」；其餘設施顯示人口 +N／級與「上限 Lv.X（官府 Lv.Y 支撐）」。
7. 聲望底座：`addPrestige()` 存 `mogong.prestige.v1`；升級 +4×目標級、關卡勝場 +30、首通再 +60（`mogong.stages.cleared.v1`）；左欄聲望數字實時跟隨。
8. 開發控制台新增「設施」分頁：16 棟一表（Lv／上限／解鎖／產出／升級聲望）＋官府 Lv.1–15 解鎖總覽＋一鍵匯出 `facilities-config.json`。

## 實機（1512×982，無頭 Chromium，console 0 error）
- `1-city-16-zones.jpg`：16 個 zone 全部有名牌，石窟 Lv.1 在森林與礦山之間。
- `2-upgrade-forest.jpg`：森林「現 Lv.1 +120／時 → 下 Lv.2 +164／時（+44/時）」。
- `3-dev-facilities.jpg`：`?dev=1&v2tab=facilities` 的設施表與解鎖總覽。

## 已知限制（誠實記錄）
- 石窟只有熱區＋名牌，**未有獨立建築美術**：`public/art/v3/**` 係紅線零改，要真建築貼圖需另開授權單。
- 官府 Lv.1 時上限極緊（民居 2、校場 1、城牆 1）— 完全按信內公式 `min(25, 官府×2)`／`min(20, floor(×1.5))`，未做人手寬限。
- 建設等級仍由存檔 `internal.levels` 決定；未接線的 10 棟一律顯示 Lv.1（殿堂級設施真升級流程待 WP-19 底欄／收稅包一併接線）。
