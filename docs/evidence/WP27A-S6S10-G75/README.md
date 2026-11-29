# WP-27A：S6–S10 五關擴充 ＋ 75 名戰國武將池

派單：Gemini `TASK-WP27-S6S10-GENERALS75`（2026-11-29 22:25，順序排程 #3）。
本 PR 為「關卡與武將程式」那一半；B3／E 美術另開 PR（WP-27B）。

## 一、S6–S10（新檔 `data/stagesS610.json`，紅線 `data/stages.json` 零改動）

| 關 | id | 敵將 | Lv | 敵兵總 | XP 倍率 | XP | 首通聲望 |
|---|---|---|---|---|---|---|---|
| S6 臨淄書院 | `s_linzi` | 田單 | 8 | 190 | 4 | 760 | +180 |
| S7 垂沙水寨 | `s_chuishui` | 莊蹻 | 10 | 245 | 4 | 980 | +240 |
| S8 閼與奇襲 | `s_queu` | 趙奢 | 13 | 250 | 5 | 1250 | +320 |
| S9 巨鹿堅城 | `s_julu` | 王翦 | 16 | 320 | 5 | 1600 | +420 |
| S10 墨守咸陽 | `s_moshou` | 嬴政親衛 | 20 | 440 | 5 | 2200 | +650 |

- 每關 `briefing` 三句古風戰前對白，出征頁以 `stage_briefing` 面板顯示；`stage_prestige` 顯示首通聲望。
- 敵軍編成全部落在 12×8 盤內、互不重疊、不佔出陣三格（1,2／2,4／1,6），兵力嚴格遞增。
- 合併：`src/demo/stages.ts` 三檔（S1–S3 紅線＋S45＋S610）合併成 10 關，並逐檔校驗出陣位置一致，分岔即 throw。
- 經驗：`src/balance/wp13.ts` 加 `s_linzi 4 / s_chuishui 4 / s_queu 5 / s_julu 5 / s_moshou 5`，恰得派單 XP。
- FieldId 擴 10 項（新增 `linzi／chuishui／queu／julu／moshou`），`fieldSprites`／`bossSprites` 各 10；**S6–S10 圖檔暫借既有五關（B3／WP-27B 交付正式新圖後只改 src，不動 id）**。
- 掉寶階梯：`src/engine/lootTable.ts` 加 `STAGE_TIER_CAP`——S6 上限紅、S7 金、S8+ 解鎖暗金；古塔（`towerFloor > 0`）仍優先按 `towerFrom`；舊五關仍走逐件 `gear.stages` 標註，互不干擾。

## 二、75 名武將池（新檔 `src/config/generals75.ts`）

嚴格五檔，成長倍率與酒館解鎖等級照派單：

| 檔 | 人數 | 成長 | 酒館 |
|---|---|---|---|
| 頂尖暗金 | 10 | 1.00 | Lv.10+ |
| 頂級金 | 10 | 0.85 | Lv.5+ |
| 次要主力紅 | 10 | 0.72 | Lv.3+ |
| 次主力紅 | 15 | 0.65 | Lv.2+ |
| NPC 白 | 30 | 0.50 | Lv.1+ |

- API：`GENERALS75`／`GENERAL75_BY_ID`／`general75Of()`／`general75ByName()`／`byTier75()`／`tierCounts75()`／`pool75ForTavern(level)`／`unlockedAt75(level)`／`stats75Of(entry, level)`。
- 六維與 2009 層同口徑：`BASE_STATS` ＋ `DARKGOLD_GROWTH[system] × growth × (level−1)`。
- 酒館面板加唯讀區 `tavern_roster75`：顯示名冊總數、當前等級解鎖數、下一檔門檻；**不改既有 4 原型招募算法、不動 `data/generals.json`（紅線）**。

## 三、測試

- `tests/wp27a-s6s10.test.ts`（9 條）：關卡序／名稱／等級、敵兵總與 XP 目標、briefing 三句且全不重複、敵格不越界不重疊、FieldId 十項對位與 41 檔精靈 key 唯一、階梯掉寶上限、舊關與古塔不受影響。
- `tests/wp27a-generals75.test.ts`（6 條）：75 人與五檔計數、id／姓名唯一、點名三十人齊、成長與門檻、酒館五級解鎖數（30／45／55／65／75）、六維成長比例。
- 四條既有硬斷言同步由 5 關改 10 關（`b7-demo`、`wp15-battle-entry-hud`、`wp22-sprites` 31→41、`wp25-s45-open` 並加 S6–S10 遞增）。

## 四、七閘（本機）

`tsc -b` ✓ ｜ `vitest 41 files / 399 passed` ｜ `city-check` PASS ｜ `ui-check` 6 項 PASS ｜ `v3-check` PASS ｜ `build` 1.08s ｜ `check-no-syslog` PASS

## 五、待 WP-27B（美術）

1. S6–S10 地貌 5 張（1536×1024）＋敵將立繪 5 張（768×1024 透明），交付後只改 `manifest` 的 src。
2. B3：15 名將頭像＋8 通用頭像＋4 品質頭像框＋16 棟建築插畫。
3. E 批：12 張 HUD PNG 按 alpha-bbox 精準重裁（0 次 AI 生成）。
4. 聲望目前只作顯示與派單記錄，未落 `internal` 資源；若要累積需另拍板加 `prestige` 欄位。
