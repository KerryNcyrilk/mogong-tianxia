# P0-CORE-LOOP-4BUGS — 核心閉環四 BUG ＋ 人口純增量

- 來源派單：`queue/20261202-0035-…-P0-FIX-CORE-LOOP-4BUGS.md`、`queue/20261202-0040-…-P0-ADD-POP-UPSIDE.md`
- 分支：`fix/p0-core-loop-4bugs`（base `722ba9e`）
- 紅線：**未改任何紅線檔**（`data/*.json`、`public/art/**` 全部原樣）
- 驗收：七閘全綠（見末節）

## 1. 市集「確認兌換」失效

**真因**：`MarketPanel` 初始 `amount = 500`，而玩家實際持倉可能只有百餘（刀幣 163）→ `canTrade = amount >= MARKET_MIN_AMOUNT && receive > 0` 用原始量算，`receive` 直接歸 0 → 按鈕永久 `disabled`，玩家觀感就是「撳確認冇反應」。

**修法**：加派生 `safeAmount = min(max(0, floor(amount)), holding)`，`receive`、`canTrade`、輸入框 `value`、預覽、`onTrade` 全部改用 `safeAmount`；持倉 < 1 才顯示不足。`CityScreen.tradeMarket` 本身無誤，未改。

## 2. 「編隊格已滿，先遣返其他武將」卡死

**真因**：`roster.formation` 舊設計全軍共用 3 格（`config.formation.slots = 3`，`generals.json` 屬紅線不能改），`freeSlot < 0` 就 `blocked`——第二個武將永遠編不進去。

**修法**：
- `camp.assignTroops` 支援 `slotIndex = -1` → `formation.push(EMPTY_SLOT)` 動態擴充；指定格仍照舊校驗。
- `fillGeneral` 無空格時 push 新格；`autoFormation` 保留 `max(slots, 舊長度)` 格但整表清空重填（兵先回池，不重複計）。
- `engine.deserialize` 的 formation 長度放寬為 `min(generals × troops, max(slots, rawFormation.length))`，舊 3 格存檔照讀，已擴充存檔不壓縮。
- `DrillPanel` 移除 `freeSlot` 判斷與「編隊格已滿」文案，`target = slotIndex`（-1 即擴充）。

## 3. 徵兵全顯示「可徵 0／已達上限」

**真因**：`recruitLimits` 的 `popRoom = popCap − resources.pop − held.pop`。開局兵力 3,961 已遠超人口上限（約 320）→ `popRoom` 為負 → `max = 0`，七兵種全鎖。

**修法（連同人口規則定案「純增量、永不扣減」）**：
- `troopCaps.ts` 新增 `popCapBonus(unit, pop)`：每 100 人口基礎兵 +50、精銳（騎／學）+20、神獸恆 0；`popSpeedReduction(pop)`：每 500 人口 −5%，封頂 −40%。
- `troopCapFor(config, unit, barrackLevel, pop)` 上限加入人口加成。
- `recruit.ts` 刪除人口門檻與 `pop` 扣減（`RECRUIT_COST.pop` 保留常數不動，只不再套用）；`recruitLimits(..., pop)` 只算兵種上限與資源。
- `recruitQueue.pushRecruitQueue(..., popReduction)`：`seconds = max(ceil(base × 0.35), round(base × (1 − cut)))`，同徵兵營加速疊加後仍保底 35%。
- `CityScreen` 徵兵接線傳 `pop` 與 `popSpeedReduction(pop)`；文案去人口、加「人口加速 −X%」。
- `RecruitPanel` 移除 `shortPop` 與「人口 X」成本項；上限 0 時按真因分「已達兵種上限／刀幣不足／糧食不足／生鐵不足／無可徵額度」；頂部新增「當前人口 N（加成：徵兵加速 −X%・基礎兵上限 +N・精銳 +M）」。

## 4. 左下角兵力混入兵營庫存

**真因**：`camp.troopLinesWithCap` 沿用 WP-32 方案 A，`count = state.troops[unit] + 麾下`，即兵營池全軍共用庫存也計入左欄，看上去像「當前武將帶了幾千兵」。

**修法**：改回只讀 `troopsOf(state, activeId)`，切換武將即時切換；兵營庫存只在徵兵營／校場查看。

## 測試

新增 `tests/p0-core-loop-4bugs.test.ts`（17 條）：
- 市集 `safeAmount` 派生、`canTrade`／`onTrade`／輸入框全部食安全量，舊 `canTrade = amount` 不再存在。
- 編隊 −1 擴充兩次 → 3→5 格；雙將互不搶格；遣返不壓縮他格；deserialize 保留擴充格、舊 3 格照讀。
- 開局超人口下七兵種 `max > 0`；徵兵前後 `pop` 不變；`pop = 0` 仍可徵；`popCapBonus`／`popSpeedReduction`／`troopCapFor` 公式；隊列工期保底 35% 與封頂 40%；`RecruitPanel` 正向提示存在且 `shortPop` 已除。
- 左欄只讀麾下、切換武將即時切換。

基線更新（行為已按派單改變）：`tests/b7-demo.test.ts`（人口不扣）、`tests/dev-overrides.test.ts`（人口不扣）、`tests/wp20b-camp.test.ts`（左欄開局為 0，只讀麾下）。

## 七閘結果（本地）

| 閘 | 結果 |
|---|---|
| `npx tsc -b` | PASS（0 error） |
| `npx vitest run` | PASS 73 files / 729 tests |
| `node scripts/city-check.mjs` | PASS（zones 31、bounds、overlap 0、drill-clear、delivery） |
| `node scripts/ui-check.mjs` | PASS（areas 4 = 1280、style/scale/safe/camera/typography/combat-live 全 PASS） |
| `node scripts/v3-check.mjs` | PASS（16 zones、2496×1440、overlap 0、art ok） |
| `npm run build` | PASS（1.03s） |
| `node scripts/check-no-syslog.mjs dist` | PASS（15 js、0 hits） |

## 已知未涵蓋

- 徵兵營「單行倒數」版式（WP-36B 餘項）與底圖 contain 另包處理，不在此 PR。
- vm 無 playwright，仍為源碼審查＋headless 邏輯測試，無實機截圖。
