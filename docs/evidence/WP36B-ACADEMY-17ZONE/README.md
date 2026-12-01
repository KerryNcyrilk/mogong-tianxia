# WP-36B-ADD-ACADEMY-HOTSPOT — 墨家書院獨立第 17 區

- 派單：`queue/20261202-0018-…-WP36B-ACADEMY-HOTSPOT.md`（覆寫 #92 的 stable 方案）
- 紅線授權：`[REDLINE-APPROVED]`，僅准改 `data/cityLayoutV3.json`（底圖零像素改動）
- Kerry 指示：書院落在主城中下方空置紅瓦四合院；`stable`（馬廐）還原原樣

## 1. 熱區定位（可重現）

- 參考圖 `refs/ref_academy_building.jpg` 655×496（裁掉底部工具列 → 655×460）。
- 對 `public/art/v3/city_full_base_v11_2496x1440.jpg` 做多尺度歸一化互相關（NCC，scipy fftconvolve）：

| scale | 貼圖尺寸 | NCC | offset |
|---|---|---|---|
| 0.80 | 524×368 | 0.8135 | (43,1050) |
| 0.81 | 530×372 | 0.8351 | (40,1048) |
| **0.83** | **543×381** | **0.8376** | **(36,1041)** |
| 0.85 | 556×391 | 0.7982 | (26,1038) |

採 **s=0.83 / offset (36,1041)**（峰値），並以半透明疊圖目視核對：雙塔、L 形紅瓦長屋、右下小紅瓦房完全對齊。

## 2. 新增第 17 區 `academy`

```json
{
  "id": "academy", "label": "墨家書院", "kind": "academy",
  "levelKind": "academy", "action": "MOCK_書院", "badge": [330, 1120],
  "polygon": [[50,1152],[200,1070],[430,1058],[570,1247],[570,1410],[167,1421],[50,1406]]
}
```

- `v3-check`：**17 zones、overlaps 0、badge 在區內、頂點在畫布內** PASS。
- `stable`：label `馬廐`、action `MOCK_馬廐`、polygon 與 badge `[360,560]` 全部原樣（測試硬斷言鎖死）。
- 底圖 `art.src`／2496×1440 零改動。

## 3. 設施與存檔

`src/config/facilities.ts`：
- 新增 `academy`（墨家書院，`group: special` → 上限＝官府 Lv，`unlockGov: 1`，Lv.15，2600 幣／500 木／100 鐵、200 秒，沿用原書院曲線）。
- `stable` 回滾：`label: 馬廐`、`unlockGov: 4`（`note` 移除）。
- `NEW_BUILDING_KINDS` 加 `academy` → `INTERNAL_CONFIG.buildings` 由 16 → 17 棟，建造隊列與升級彈窗即刻可用。

`src/internal/engine.ts` `deserialize`：舊存檔缺 `levels.academy` 時補 `1`；已有值原樣保留。

## 4. 主城入口

- `zoneName.ts`：`ACADEMY_ZONE_ID = "academy"`；`isAcademyZone` 只認 `academy`／`墨家書院`；移除「馬廐／stable → 墨家書院」映射。
- `CityScreen`：`academy` 熱區 `action: MOCK_書院` → `setTechOpen(true)`；`goZone` 走 `isAcademyZone`；`TechPanel` 收 `academyLevel={facilityLevel(levels,"academy")}`、`academyCap`、`onUpgradeAcademy → openUpgrade("academy")`。
- `TechPanel`：木框山水 `PanelHeader`（`title="墨家書院"`、`level={level}` 顯示 Lv.X），右側「升級書院」＋「關閉」並排；滿級顯示「書院已達上限 Lv.15」。
- `questsAndSiege.ts`：Q13「學宮初研」`zone: "academy"`（派單寫 Q17，實際任務表 Q13，語意一致）。

## 5. 測試

`tests/wp36b-academy-zone.test.ts` 重寫（15 條）：
- 17 區、academy label/action/badge 合法、與全部 16 區 8px 採樣零重疊、座標落在主城中下方；
- stable 四項原樣（label／action／badge／polygon）；
- academy 特殊類上限＝官府 Lv（capFor 1→1、7→7）、unlockGov 1；stable 回復 4；
- 舊存檔補 `academy=1`、已有等級保留；
- `isAcademyZone` 不再認馬廐、`zoneDisplayName` 不映射；
- `CityScreen` 三處契約（等級／上限／升級）；`MOCK_馬廐` 不再開書院；
- `TechPanel` 標題與按鈕；Q13 指向 academy；12 項科技解鎖門檻不變。

基線更新：`wp18-facilities`（16→17 棟、官府 1 可用 10 棟、`rows[3]` 新增 stable、`rows[0]` 改 academy）、`dev-console-v2b`（17 區、滿級批次 16 項）、`wp09`／`wp10`／`wp12`（16→17 區）。

## 6. 七閘

| 閘 | 結果 |
|---|---|
| `npx tsc -b` | PASS |
| `npx vitest run` | PASS 74 files / 735 tests |
| `node scripts/city-check.mjs` | PASS（zones 31、bounds、overlap 0、drill-clear、delivery） |
| `node scripts/ui-check.mjs` | PASS（areas 4 = 1280、六項全 PASS） |
| `node scripts/v3-check.mjs` | PASS（17 zones、overlaps 0、art ok） |
| `npm run build` | PASS |
| `node scripts/check-no-syslog.mjs dist` | PASS（15 js、0 hits） |

## 7. 備註與限制

- 熱區左上／右緣刻意包到青石路邊，確保點擊容錯；與校場（drill）底邊保留 ≥15px，8px 採樣零重疊。
- 名牌 `badge [330,1120]` 落在雙塔之間空地，不遮塔頂。
- vm 無 playwright：無實機截圖，僅模板對位疊圖＋幾何／契約測試＋七閘。
- `stable` 回滾後 Q13 已改指 `academy`，不會再引導玩家去馬廐。
