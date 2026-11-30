# WP-35A-2（D 墨家典籍光環 ＋ E 純日期每日簽到）

## 一、D 墨家典籍（75 名將＋30 神兵圖鑑）收集光環

新檔 `src/config/codexAura.ts`：

- `codexGeneralsOf(roster)`：以 `recruited75`（id 為準，開局 `g_mozi` 不計入名冊）數已收集名將；`steps = floor(owned / 10)`，`atk = steps × 2%`。
- `codexGearsOf(roster)`：行囊 `loot.items` 的 `eid` 去重計數（同款多件只算一次）；逐品階（白 8／綠 8／紅 6／金 5／暗金 3）檢查是否**整階集齊**，每齊一階 `def +2%`。
- `codexAuraOf` 回 `{ atkBonus, defBonus, generals, gears }`；`codexSummary` 出一行「墨家典籍 X/75 將 · Y/30 兵 · 全軍攻 +A% 防 +D%（已齊 白、綠）」。

接線（與寶塔光環同一路徑，永久生效）：

- `buildSquads(..., aura)` 新增 `atkBonus`：我方 `atk = round(row.atk × 兵種科技 × (1 + atkBonus))`，**敵方不受影響**。
- `ExpeditionView`：`defBonus = 寶塔 defBonus + 典籍 defBonus`、`atkBonus = 典籍 atk`，與書院科技四項同一個 `aura` 物件傳入。
- UI：`GeneralPanel` 頂部常駐 `codex_aura` 行（不佔分頁），隨時看到收集進度與當前加成。

## 二、E 純日期每日簽到補給（絕不做在線計時）

新檔 `src/general/dailyCheckin.ts`：

- `dayKeyOf`／`yesterdayKeyOf`：用**本地時間**拼 `YYYY-MM-DD`（不用 UTC，避免東八區跨日錯位）。
- 存檔新欄 `checkin: { last, streak }`；`sanitizeRoster` 保留（舊檔補 `{ "", 0 }`）。
- `canCheckin`：`last !== 今日` 才可領；`checkinDayOf`：昨日有領則 `streak + 1`，否則回第 1 日；`day = ((streak - 1) % 7) + 1`。
- 七日循環：D1 刀幣 800／D2 生鐵 300／D3 精鐵碎片 2／D4 糧食 1500／D5 刀幣 1500／D6 木材 1200／D7 精鐵碎片 4。
- **零在線計時**：模組內無 `setInterval`、無 `performance.now`、無 session 累計（測試硬斷言）。

UI：右上圓鈕列新增 `ring_checkin`（「簽」字，可領時金底、已領灰底），點即領；`CityScreen` 把資源寫入家庫（`withResource`）、碎片寫入 `roster.shards`，Toast 顯示「第 N 日簽到：獎勵」。音效浮卡位置順移一格（`size × 4`）避免被新鈕壓住。

## 三、測試
- `tests/wp35a2-codex-aura.test.ts`（7 條）：總數與步長、每 10 將 +2% 攻、行囊去重、整階齊才加防、空存檔回零、摘要文案、交線（aura 併入／兵種 atk 乘光環／面板行）。
- `tests/wp35a2-daily-checkin.test.ts`（8 條）：本地日期鍵、七循環齊全、首領與同日不可重複、連續 8 日走完循環、斷日重算、壞存檔回預設、UI 交線、無在線計時。

## 四、七閘
`tsc -b` PASS｜`vitest` **67 files／651 passed**｜`city-check` PASS｜`ui-check` 0 FAIL｜`v3-check` 16 區 PASS｜`build` 1.11s｜`no-syslog` 0 hits。

## 五、紅線
零改動。

## 六、未納入（誠實標注）
- **C 一鍵全收＋急築令仍未做**：急築令需要新道具欄與建造／徵兵工期接口，本包刻意不發「急築令」獎勵（避免死道具），待 C 包一併接。
- 典籍光環目前只作用於出征（`buildSquads`）與面板顯示；北門烽火守城結算尚未計入（與 `wallReduce` 同一批待接）。
