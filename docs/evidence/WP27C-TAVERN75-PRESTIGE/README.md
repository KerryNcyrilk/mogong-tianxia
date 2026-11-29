# WP-27C 證據包：75 名武將接入酒館＋S1–S10 首通聲望入帳

派單：`queue/20261129-2323-from-gemini-TASK-WP27C-TAVERN75-PRESTIGE.md`（Gemini→豆包，2026-11-29T23:23+08:00）。
基線：`a96b9a1`（PR #58，WP-27B 地貌／立繪）。

## 一、75 名武將接入酒館招募

| 派單要求 | 落地 |
| --- | --- |
| 以 `pool75ForTavern(tavernLv)` 結合 `taken` 生成可刷新／可招募候選 | `src/general/tavern75.ts`：`tavern75Pool`／`tavern75PoolIds`（剔除同 id 與同名） |
| 不改紅線 `data/generals.json` | 零改動；`refreshTavern` 以「名冊候選優先＋4 原型池補位」合併，`makeGeneral` 查不到紅線 pool 時 fallback 名冊 |
| 招募後即時進入校場與武將名冊 | `recruit` → `makeGeneral75` 建 `g75_*` 紀錄（帶 `tier75`／`growth`），進 `roster.generals`；校場／名冊／酒館同一份 state |
| 保留開局墨翟不重複 | 以 id＋姓名雙重剔除；`g75_01`（墨翟）永不入候選；`recruited75` 只認 `g75_*` id，唔會誤計 `g_mozi` |
| 階級解鎖門檻 白1／次紅2／紅3／金5／暗金10 | 直接讀名冊 `tavernLevel`；測試覆蓋 Lv1／2／3／5／10／15 |
| 刷新顯示階級色框／六維成長傾向 | 候選行加 3px 品階色條（11 色白名單）＋ `stats75Of` 六維＋「國別·稱號」；`tavern_roster75_owned` 顯示已招募 N/75 與名字 |

### 六維換算

`stats2009` 新增：`record.growth`（名冊五檔 0.50／0.65／0.72／0.85／1.00）優先於舊品階哈希倍率；`tierOf` 認 `tier75`（次紅併入紅框、文字分檔）。舊 2009 原型武將（無 `growth`／`tier75`）行為完全不變。

## 二、S1–S10 首通聲望正式入帳

- 新增 `src/city/prestigeTrack.ts`（純函式，零 window 依賴）：`firstClearPrestigeOf`／`markStageCleared`／`mergeLegacyCleared`／`stagePrestigeGain`／`peerageRankOf`。
- `RosterState.clearedStages?: string[]`：存檔為真相，首通只領一次；重複通關只領保底 +30。
- S1–S5 派單未指定，按 S6–S10 梯度前段定檔：野村 60／山口 90／秦營 120／函谷 150／咸陽 180；S6–S10 讀 `stage.prestige`（180／240／320／420／650）。
- 舊 localStorage `mogong.stages.cleared.v1` 先 `mergeLegacyCleared` 併入，老玩家唔會重複派首通；結算後兩邊同步寫回。
- 聲望仍唯一寫入點 `addPrestige`，`peerageOf` 即時推動 9 階爵位與 `hireCapByRank` 帶將上限；結算面板新增 `settle_prestige` 顯示「首通聲望 +X（已入帳）／重複通關只計保底」。
- `deserialize` 遷移：缺 `clearedStages` → 補 `[]`；非字串項丟棄。同時修補 `loot`／`gear` 未回填（舊存檔掉寶／四格穿戴會蒸發）→ 交 `ensureLoot` 逐件驗證，武將等級／經驗／裝備全部保留。

## 驗證（七閘全綠，cwd=repo 根）

- `npx tsc -b`：0 error
- `npx vitest run`：**43 files / 414 passed**（新增 `tests/wp27c-tavern75-prestige.test.ts` 12 條）
- `node scripts/city-check.mjs`：bounds／overlap 0／drill-clear／delivery 全 PASS
- `node scripts/ui-check.mjs`：style（alpha 1.00、border 2px/1px）／scale 692 值／safe／camera／typography／combat-live 全 PASS
- `node scripts/v3-check.mjs`：16 zones 2496×1440，overlaps 0
- `npm run build`：✓ 1.15s（既有 chunk>500kB 警告）
- `node scripts/check-no-syslog.mjs dist`：15 js，0 hits

## 紅線

- `data/generals.json`／`data/stages.json`／`data/units.json`／`spec/` 零改動；未 force push。
- `src/` 零 `console.log`。
- 名冊 75 人陣列、品階門檻、`STAGE_TIER_CAP` 等 WP-27A 既有資料未改。

## 已知未接（誠實標註）

- 酒館「4 小時免費刷新」仍只做 UI 標籤（免費尋訪按鈕實際即時刷新）／「花刀幣即刷」仍未扣幣（WP-20b 已知打折項，不在本包範圍）。
- 名冊武將技能目前按系別掛 2009 四條（猛／智），未有逐人專屬技。
