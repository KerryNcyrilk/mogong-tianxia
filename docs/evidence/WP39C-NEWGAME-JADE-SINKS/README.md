# WP-39C 開局立號創角 ＋ 玉石四大消耗閉環

承接 WP-39B（PR #99）。本包補齊「玩家身份」與「玉石只入不出」兩條斷鏈，單獨 PR、七閘全綠自合併。

## 一、開局立號（首次無存檔）

| 項目 | 內容 |
| --- | --- |
| 觸發條件 | `CityScreen` boot：`!load(INTERNAL_CONFIG) && !loadRoster(GENERAL_CONFIG)` 為真（真·新檔）且 `loadMonarch()` 為空 → `startOpen=true`；重開新檔（`newGame`）亦彈一次 |
| 面板 | `src/ui/city/GameStartPanel.tsx`：`game_start_panel` / `_header` / `_plaque` / `_name_input` / `_name_random` / `_name_count` / `_avatars` / `_avatar_{id}` / `_confirm` / `_skip`（僅 `?dev=1`） |
| 名號 | 1–8 字（`clampMonarchName` 壓空白＋按字符截斷）；預設「墨翟」；「隨機古名」由 `MONARCH_NAME_POOL` 抽 |
| 頭像 | 6 款寫實古風，複用既有專屬立繪 `g75_01`–`g75_06`（非 Q 版、零新增美術） |
| 存檔 | `mogong.monarch.v1`：`{ name, avatarId, system }`；不進 roster／internal 存檔版本，舊檔零影響 |
| 顯示 | 左欄君主區：頭像換成所選立繪（`Portrait`），名字改讀 `monarch.name`（`monarch_name_view`），無 monarch 時回落 `MOCK_LORD` |
| 舊存檔相容 | `resolveMonarch(hasSave)` 無記錄回 `DEFAULT_MONARCH`；`loadMonarch` 遇壞 JSON 回 `null` 不拋 |

## 二、玉石四大消耗

### ① 玉石速成（每 10 分鐘 2 玉，未滿 10 分鐘仍計 2 玉）

- 純函數：`src/config/jadeSink.ts` `jadeRushCost(seconds) = ceil(s/600) × 2`，已完工回 0。
- 營造：底欄每張工程卡加 `works_jade_{id}`「玉速成 N」→ `jadeRushSlot(slotId, seconds)`：扣玉後把該槽 `remaining=0 / elapsed=seconds / status="done"`。
- 徵兵：每張徵兵卡加 `recruit_jade_{id}` → `jadeRushRecruit(jobId, seconds)`：扣玉、取消批次、全數入兵額（受 `troopCapOf` 上限約束，超出部分不入列並在 Toast 說明）。
- 玉不足時按鈕 disabled（以現有 `internal.resources.jade` 判定），點擊亦有二次檢查。

### ② 酒館玉石重金尋訪（30 玉）

- `src/general/tavernRefresh.ts` 新增 `jadeRefresh()`：候選自名冊池抽；`ensureHighTier()` 保證金／暗金至少一格；若整批仍無「紅將以上」則把當前解鎖最高階候選推上首位 —— **必出紅將以上**。
- 照常累計 `tavern.paid` 與 `tavern.pity`，第 10 刷保底旗標（`pityHit`）與刀幣尋訪共用。
- UI：`TavernPanel` 新增 `tavern_jade`「玉石重金尋訪（30 玉）」＋ `tavern_jade_hint` 說明；原刀幣即刷與 4 小時免費尋訪不變。

### ③ 第 2 條建造佇列（100 玉，永久）

- 狀態：`InternalState.buildQueueCap?: number`（舊檔缺項視為 1）。
- 引擎：`tick()` 按 `buildQueueCap` 補滿同時動工的槽（先來先開，不再只 promote 一格）；`enqueue()` 以「現有 building 數 < cap」決定 `building` 或 `queued`。
- UI：底欄 `works_queue_unlock`「增開佇列 100玉」（`queueCap < 2` 時顯示）→ `unlockBuildQueue()` 一次扣 100 玉並寫 `buildQueueCap = 2`。

### ④ 寶庫「珍寶兌換」分頁

`TreasuryPanel` 新增 `treasure` 頁籤（`treasure_good_{id}` / `treasure_buy_{id}`）：

| 珍寶 | 玉價 | 效果 |
| --- | --- | --- |
| 急築令 ×1 | 10 | `grantItems(roster, "item_rush_order", 1)`，沿用既有工期扣減 |
| 回神丹 ×1 | 15 | 清空 `roster.spirit`（`spiritOf` 缺項即滿值）＝全員精神力回滿 |
| 工坊祝福符 ×1 | 25 | `roster.forgeFavor + 1`；`doForge` 有存量時本次強化必成並扣 1 枚 |

## 三、紅線與閘

- `data/*.json`、`public/art/v3/**`、`public/art/ui/**` 零改動。
- `src/ui/city/**` 零 `rgba(`／零 `opacity`，顏色全走 `STYLE` token 或 11 色白名單。
- 零 `console.log`（`check-no-syslog` 覆蓋 dist）。
- 新增測試：`tests/wp39c-newgame-jade-sinks.test.ts`（17 條）：名號邊界／隨機可重現／頭像白名單／存檔回圈／壞檔容錯／舊檔相容、速成算式邊界、`buildQueueCap` 1↔2 的 enqueue 與 tick 行為、玉尋訪必紅與保底、三款珍寶價目、UI 接線與紅線掃描。

## 四、閘門結果

- `npx tsc -b`：PASS
- `npx vitest run`：**79 files / 804 passed**
- `node scripts/city-check.mjs`：PASS
- `node scripts/ui-check.mjs`：areas 4（276+391+455+158=1280）、style PASS、scale PASS（692 values）、safe PASS、typography PASS
- `node scripts/v3-check.mjs`：PASS
- `npm run build`：PASS
- `node scripts/check-no-syslog.mjs dist`：PASS
