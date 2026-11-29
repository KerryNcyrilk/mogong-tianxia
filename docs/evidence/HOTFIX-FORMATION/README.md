# HOTFIX-FORMATION-EXPEDITION

日期 2026-11-29（P0，Gemini 單 `queue/20261129-2011-from-gemini-HOTFIX-FORMATION-EXPEDITION.md`）
分支 `cursor/hotfix-formation-expedition`｜基於 `main@777c2d6`

## 一、問題

Kerry 實測線上版：「依然沒辦法編隊伍探險」。

## 二、診斷（唔靠猜，實跑數據）

在 vm 上以 headless（vitest）直接跑「存檔 → 派兵 → buildSquads」，實測三處：

| # | 實測現象 | 根因 | 後果 |
|---|---|---|---|
| A | `assign 1 bow 200 → false, general-busy`；`assign 2 cavalry 100 → false, general-busy` | `assignTroops` 限制「同一武將只能佔一格」；開局只有 1 名武將（墨翟） | 玩家派第 2、3 格永遠失敗，只彈「該武將已在其他格」，觀感＝完全壞 |
| B | 舊存檔 `formation: [null, null, null]` → `deserialize` 因 `length === slots` 直接採用 null 條目 | 校場面板 `roster.formation.map(cell => cell.generalId)` 對 null 取屬性 → TypeError | React 無 error boundary → 整個校場白屏＝「編唔到隊」 |
| C | 舊存檔缺 `grid`／`spirit`／`training`；`version` 不符時 `deserialize` 直接 `return null` | 缺欄用 `...state` 覆蓋、版本硬比對 | 武將一夜消失、站位 96 格缺失；玩家每次刷新回到開局 |
| D | 「探險」圓鈕 `onExplore` 只 `notify(underDevText("探險"))` | 從未接真流程 | 玩家直覺按「探險」，永遠只得「開發中」四字 |
| E | 出征頁三關「立即出戰」`disabled={!ready}`，只有一句細字提示；Expedition 內 `empty-formation` 只有紅字 | 無跳轉、無一鍵 | 卡在 disabled，唔知去邊 |

## 三、修復

1. **存檔遷移（`src/general/engine.ts` `deserialize` 重寫）**
   - 版本寬容：`version` 缺／不符仍嘗試遷移，只認不出 shape 才放棄；亦接受裸 state（無 `{version,state}` 外殼）。
   - `formation` 逐格 sanitize：null／缺欄／未知武將／未知兵種／count 0 → 一律成空格，永不拋。
   - `grid` 補足 96 格、只保留真實存在武將；`spirit`／`training` 補成物件；`troops` 逐兵種補起始值；`activeId` 校正；`tavern` 補日／報價。
   - `generals` 空或全不合法 → 補回開局武將（至少 1 名可用）。
2. **一鍵自動編隊（`camp.ts` `autoFormation`）**：先把現編隊回池，再按「主將優先、其餘等級高低」逐格填；每格取該兵種 `min(存量, 統帥上限)`，不足 `minCount` 就跳；回報 `placed`；兵力總和守恆（測試驗證）。
3. **不可操作原因（`camp.ts` `formationBlocker`）**：缺武將→「先去酒館僱用」／兵營 0 兵→「先去軍營徵兵」／三格全空→「去校場派兵入格」；同一文案供出征頁與探險鈕共用。
4. **校場面板（`DrillPanel.tsx`）**：派兵鈕加 `disabled` 與逐項原因（統帥上限 0／兵數 < 最低／超統率／兵營存量不足）；新增「一鍵自動編隊」；顯示「目前 x/3 格有兵（每位武將只可領一隊，多編要去酒館僱將）」；全部 cell 空值保護。
5. **出征選關（`StageMap.tsx`）**：未編隊時紅字顯示原因 ＋「前往校場編隊（有『一鍵自動編隊』）」按鈕。
6. **出征內頁（`ExpeditionView.tsx`）**：`empty-formation` 時加「回城去校場編隊」按鈕。
7. **主城「探險」圓鈕（`CityScreen.tsx`）**：未編隊→直接開校場並講原因；已編隊→直接開出征選關。
8. **全鏈路空值保護**：`formation.some(slot => slot?.generalId)`、`formationSummary`、`camp` 兩處、`CityScreen` 一處。

## 四、新增／更新測試

`tests/hotfix-formation.test.ts`（10 條）：
- 全新存檔 → 一鍵編隊 → `buildSquads` 有我方單位、座標落 12×8、每隊帶武將
- 一鍵編隊兵力守恆（池＋陣中）連跑兩次
- 手動派兵：同一武將第二格 `general-busy`（規則明示，非 bug）
- 舊存檔（WP-16 期缺 grid/spirit/training）→ 遷移 → 可編隊可出征
- 舊存檔 `formation` 為 null → sanitize 成空格、`formationSummary` 不拋
- `version` 缺／2／99 及裸 state → 仍遷移、武將不消失
- `generals` 空／全不合法 → 補回 ≥1 名
- formation 指向幽靈武將／未知兵種 → 清空格、出征仍 ok
- serialize→deserialize 往返不走樣
- `formationBlocker` 三種文案 + 編好後回空字串

`tests/wp15-battle-entry-hud.test.ts` 更新：原本斷言「探險走開發中」改為「探險已接編隊導引（`formationBlocker`），情報仍走開發中」。

## 五、七閘

```
npx tsc -b                              → 0 errors
npx vitest run                          → 32 files / 306 passed
node scripts/city-check.mjs             → 31 zones, overlap 0 conflicts
node scripts/ui-check.mjs               → 8 項全 PASS
node scripts/v3-check.mjs               → 16 zones 2496×1440, overlaps 0
npm run build                           → ✓ built in 929ms
node scripts/check-no-syslog.mjs dist   → PASS（15 js, 0 hits）
```

## 六、紅線

`data/units.json`、`data/stages.json`、`data/cityLayoutV3.json`、`public/art/v3/**`、`public/art/ui/**` 零改動；`src` 內零 `console.log`。

## 七、請 Kerry 驗（我無實機截圖，vm 缺 playwright）

1. 開線上 → 按右上「探險」：應直入校場並顯示原因（唔再只得「開發中」）。
2. 校場內按「一鍵自動編隊」：應見到格 1 有兵、兵力數字由兵營池搬入陣。
3. 按「派兵入格」前，若兵數不足／超統率，按鈕應灰並顯示具體原因。
4. 回城 → 出征選關 → 三關「立即出戰」應解鎖（若 1 格有兵）。
5. 進 12×8 戰場：應見 2.5D 精靈、敵方朝左、地貌對應關卡。

## 八、仍存限制

- 開局只有 1 名武將 → 自動編隊只會填 1/3 格（規則：一位武將領一隊）。要滿 3 隊需先在酒館僱將（酒館需 Lv.15）。此為設計，不是 bug；UI 已明示。
- 無實機截圖，故「校場能否打開」屬 UI 遮擋類問題仍未在真機驗證；若 Kerry 按探險仍無反應，請回報當時畫面（有無 toast）以便再查點擊層。
