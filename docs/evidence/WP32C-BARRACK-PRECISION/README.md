# WP-32C 徵兵營五項精修

## 1. 步長改 1
- `RECRUIT_STEP = 1`；`recruitTroops` 由「向下對齊 100 倍」改為按實際輸入徵召
  （`Math.max(0, Math.floor(amount))`，上限仍以 `min(requested, room)` 收口）。
- 滑桿與數字框 `step={1}`；快捷鈕改 10%／50%／最大，全部按 1 對齊。

## 2. 多兵種即時預扣
- 新 `heldOf(picks, exclude)`：把其他兵種已輸入的 men 合成一份成本（刀幣／糧／鐵／人口）。
- `recruitLimits(roster, internal, config, internalConfig, barrackLevel, unit, held)`
  以「扣預付後」的資源與人口計 `max`；拉刀兵 800，戟兵可徵上限即時收窄。
- 面板每行 `short*` 判斷亦改用「資源 − held」，不足即硃紅。

## 3. 下單即鎖定、轉倒數
- `RecruitPanel` 新增 `jobs`；有 `seconds > 0` 的批次即 `locked`：
  顯示 `recruit_timer_card`（兵種×數量、`recruit_timer_remain` 倒數、`recruit_progress` 進度條），
  所有滑桿／輸入／快捷／確認鈕 `disabled`，禁止二次下單。
- 到期由 CityScreen 每秒 `takeReadyRecruits` 自動入兵額（或按「一鍵收兵」），批次離隊即解鎖。

## 4. 頂欄補「升級徵兵營」
- `recruit_upgrade_barrack` 按鈕，兩個入口都接 `onUpgradeBarrack`：關閉徵兵面板 → 開官府式升級彈窗（`upgradeKind="barrack"`）。

## 5. 七兵種各自獨立上限
- 新檔 `src/config/troopCaps.ts`（非紅線）：
  - 基礎兵（刀／戟／弓／盾）：`base + Lv × 200`
  - 精銳兵（騎／學者）：`base + Lv × 80`
  - 神獸：固定 `20`
  - `base = max(規格值, 開局兵力)` —— 開局已預置 3,961 兵（刀 1,200／戟 800／弓 960／盾 640／騎 320／學者 40／獸 1），
    若硬用 400 會令 Lv.1 五個兵種一開局即超編、完全無法徵兵，故以開局兵力作截距：
    刀 Lv.1 1,400 → Lv.25 6,200；學者 Lv.1 230（與規格一致）。
- 徵兵營每級縮 3% 工期，`barrackSpeedMul` 封頂 0.5（Lv.18 起）；`recruitSeconds(unit, men, drill, barrack)` 已接。
- 取消全軍共用「兵營總上限」（`barrackCapFor` 不再參與徵兵判斷）；官府升級彈窗改顯示七兵種上限對比。
- 刪除 `src/ui/city/BarrackPanel.tsx`（已無入口），`tests/p0-settle-ui7.test.ts` 改讀 `RecruitPanel.tsx?raw`。

## 影響面
- `troopCapOf` 簽名改 `(config: GeneralConfig, unit, barrackLevel)`；呼叫點：`CityScreen.collectReadyIntoRoster`、
  `recruitTroops`、`recruitLimits`。舊存檔無需遷移（上限是純計算，不落盤）。
- `pushRecruitQueue(unit, men, drill, barrack, now)`；`recruitSeconds` 加第 4 參。

## 測試
- 改寫 `tests/wp32-recruit-slider.test.ts`（9 條）：步長 1、七兵種公式（含開局保底）、三限取最小、
  多兵種預扣收窄、heldOf 加總、工期 −3%／封頂、面板倒數卡＋鎖定＋升級鈕、CityScreen 接線、零 console／rgba。
- 同步 `tests/wp13-balance.test.ts`（簽名）、`tests/wp19-economy.test.ts`（push 簽名）、
  `tests/dev-overrides.test.ts`（騎兵上限需 Lv.3 才夠 100 兵）、`tests/p0-settle-ui7.test.ts`（BarrackPanel 已刪）。

## 七閘
- `tsc -b` PASS
- `vitest` 60 files／574 passed
- `city-check` overlap 0／drill-clear／delivery PASS
- `ui-check` 7 項全 PASS
- `v3-check` 16 zones PASS
- `build` 1.06s
- `no-syslog` 15 js／0 hits

## 紅線
`data/units.json`、`data/stages.json`、`data/generals.json`、`data/cityLayoutV3.json`、`public/art/v3/**`、
`public/art/ui/**` 全部零改動。上限參數住 `src/config/troopCaps.ts`（方案 1：唔改任何 JSON）。
