# WP-36B（一）書院熱區定案：指派 `stable`（馬廐）為「墨家書院」

派單 `20261202-0000-from-gemini-TASK-WP36B-ACADEMY-ZONE.md`。總指揮與 Kerry 拍板：不另開第 17 區，直接把既有 16 區中無專屬玩法的 `stable`（馬廐／驛站）熱區指派為「墨家書院」，**紅線 `data/cityLayoutV3.json` 零改動**（維持 16 區零重疊、`label` 仍為「馬廐」、`action` 仍為 `MOCK_馬廐`）。

## 一、顯示層（零改紅線）

`src/ui/city/zoneName.ts`

- `ZONE_DISPLAY_NAME` 新增 `馬廐`／`馬廄`／`stable` → **墨家書院**，與「校場 → 點兵校場」、「兵營倉庫 → 徵兵營」走同一顯示出口；主城名牌（`V3WorldLayer` 的 `zoneDisplayName(zone.label)`）、hover 提示、`notify` 全部統一顯示「墨家書院」。
- 新增常量 `ACADEMY_ZONE_ID = "stable"`、`ACADEMY_NAME = "墨家書院"` 與 `isAcademyZone()`，供點擊分流與任務導引共用。

## 二、設施註冊

`src/config/facilities.ts`

- `stable` 的 `label` 由「馬廐」改「墨家書院」，新增 `note`：「研習內政、軍事、城防 12 項墨經科技，書院等級決定高階科技解鎖門檻」。
- **升級曲線不動**：`maxLevel 15`、`cost {coin 2600, wood 500, iron 100}`、`seconds 200` 全部沿用，舊存檔零遷移。
- **一處主動調整（請追認）**：`unlockGov` 由 4 下調至 1。理由——書院是 12 項墨經唯一入口，原本 tech 面板掛在寶塔面板的「墨家書院」按鈕（不受 `locked` 檢查），實際任何官府等級都可研習；若照舊 `unlockGov 4`，新手主線 Q13「學宮初研」會卡到官府 4 才能做。書院仍受 `special` 組上限（＝官府等級）限制，官府 1 只可升到書院 Lv.1。

## 三、主城點擊與升級聯動

`src/ui/city/CityScreen.tsx`

- `goZone()`：`isAcademyZone(zone)` → 開 `TechPanel`；`shrine` 由原本開 tech 改回開寶塔 `ScenicPanel`（單一職責）。
- `onAction` 新增 `MOCK_馬廐` / `MOCK_墨家書院` 分支 → `setTechOpen(true)`，Toast「墨家書院 · 研習墨經」。
- `TechPanel` 傳 `academyLevel={facilityLevel(internal.levels, "stable")}`、`academyCap`（取 `FACILITIES` 的 `maxLevel`）、`onUpgradeAcademy`（關面板 → `openUpgrade("stable")`）。
- `closeModals()` 補 `setTechOpen(false)`，避免書院面板與其他主城彈窗疊層。
- `studyTech()` 加 UI 層二次守門：書院等級 < `techUnlockLevel(def)` 直接 Toast「XX 需書院 Lv.N（現 Lv.M）」，不扣資源。

## 四、科技樹面板

`src/ui/city/TechPanel.tsx`

- 頂欄改用統一木框山水 `PanelHeader`：牌匾「墨家書院」＋`Lv.{academyLevel}`＋「已研 x / 12 · 書院等級決定高階墨經解鎖」；右側並排 `tech_upgrade_academy`「升級書院」與 `tech_close`「關閉」。
- 卡片按書院等級分已解鎖／未解鎖：未解鎖行改暗底（`STYLE.border`，不用 opacity，符合 ui-check 禁半透明），說明欄顯示「需書院 Lv.X」，按鈕顯示「需 Lv.X」且不可點。
- 解鎖門檻 `techUnlockLevel()`（`src/config/techTree.ts`）：按組內序位——內政 Lv.1–4、軍事 Lv.1–5、城防 Lv.1–3，滿 12 項需書院 Lv.5；另附 `techUnlockedAt(def, level)` 純函數。

## 五、移除舊臨時入口

`src/ui/city/ScenicPanel.tsx`

- 刪除寶塔面板的 `shrine_tech_entry`「墨家書院」按鈕及 `onOpenTech` prop，古塔只留 15 層幻兵爬塔與升級，避免雙入口。

## 六、任務導引

`src/config/questsAndSiege.ts`

- Q13「學宮初研」`zone` 由 `shrine` 改 `stable`；卷宗「前往」即 `goZone("stable")` → 直接開墨家書院面板。
- 註：派單原文寫「Q17（研習墨經）」，但現行任務表 Q17 為「連戰三勝」，真正對應者為 Q13「學宮初研」。已按語意落在 Q13，Q17 未動。

## 七、測試

`tests/wp36b-academy-zone.test.ts`（15 條）：顯示名映射（馬廐／stable→墨家書院）、`isAcademyZone`、映射表條目數、紅線 16 區零新增與 `stable` label/action 未變、facilities 更名與曲線不變、`unlockGov 1`、12 項門檻分佈 1–4／1–5／1–3、`techUnlockedAt` 邊界（Lv.1 開 3 項、Lv.3 開 9 項、Lv.5 全開、Lv.0 視為 1）、CityScreen 入口與二次守門、TechPanel 契約、寶塔入口已撤、Q13 指向 stable、無 `console.log`。

`tests/wp18-facilities.test.ts` 依授權更新兩處基線：官府 1 可用設施 9 → 10（含 stable）、`rows[0].newlyUnlocked` 加 `stable`。

## 八、七閘

| 閘 | 結果 |
| --- | --- |
| `npx tsc -b` | 過 |
| `npx vitest run` | 72 files／712 passed |
| `node scripts/city-check.mjs` | zones 31、bounds／overlap 0／drill-clear／delivery 全 PASS |
| `node scripts/ui-check.mjs` | 7 行 PASS（areas 4 / style / scale / safe / camera / typography / combat-live） |
| `node scripts/v3-check.mjs` | PASS（16 zones、2496×1440、overlap 0） |
| `npm run build` | 過（~1.0s） |
| `node scripts/check-no-syslog.mjs dist` | PASS（15 js、0 hits） |

## 九、未做／待拍板

- 本包只做第 1 點（書院熱區）。第 2 點（徵兵營單行倒數）與第 5 點（底欄 70→84＋底圖等比）仍待拍板，見前一封 `[MERGED] WP36B-1-2` 信所列問題。
- `unlockGov 4→1` 屬主動調整，請 Rowan 追認；若否，回復 4 後書院入口會晚至官府 4 才開，Q13 需同步後移。
- VM 無 playwright，本包仍為源碼審查＋headless 邏輯測試，零實機截圖。
