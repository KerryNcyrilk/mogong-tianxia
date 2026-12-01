# WP-36B（二）UI 精修第一批：校場無兵提示＋修煉倒數、墨門卷宗防遺失

派單 `20261201-2305-from-gemini-TASK-WP36B-V12-POLISH.md` 第 3、4 項。
第 1、2、5 項另議（見文末「未做與原因」）。

## 一、第 3 項：點兵校場

**無兵提示**：新增 `src/general/drillHints.ts` 純函數 `hasAnyTroops(roster)`（兵營未編入 + 各將麾下 + 編隊格三處皆 0），DrillPanel 於面板頂顯示紅框提示 `drill_no_troops`：「目前城中與武將麾下皆無兵力，請先前往徵兵營募卒」，右側附 `drill_goto_recruit`「前往徵兵營」一鍵關校場並開徵兵營。

**掛機修煉實時倒數**：DrillPanel 接主城 `now`（每 250ms tick），修煉行文案改由 `trainLine(since, now)` 產生：

- 未滿 1 小時：`修煉中　可領倒數 HH:MM:SS`
- 滿 1 小時：`已可領取（已修煉 HH:MM:SS）`

`hms()` 秒向上取整，避免顯示 `00:00:00` 卻仍不可領；門檻 `TRAIN_MIN_MS` 與 `trainCollect` 的 too-short 判定同值（1 小時）。

## 二、第 4 項：墨門卷宗唔見修復

排查結論：卷宗本身無 zIndex 問題（`zIndex: 60`），位置亦有 `clampPanelPos` 夾緊；真正會「永久唔見」的是 **關閉後寫入 `mogong.sect.v1=closed`，之後再無任何入口重開**（收合掣只收起成 44 高小按鈕，關閉掣則整塊移除）。

修法（不改原拖曳邏輯）：

1. 主城地圖左上新增常駐 `sect_dock`「墨門卷宗」小牌（118×34，`zIndex 61`），只在卷宗關閉時出現；點擊即重開並清除 `mogong.sect.v1`。
2. SectPanel 標題列新增 `sect_reset_pos`「復位」：一鍵回 `DEFAULT_SECT_POS (12, 96)` 並解除釘住，解決拖出界／釘在離屏的情況。
3. 原有「收」（collapse）與「釘住」行為不變。

## 三、測試

`tests/wp36b-ui.test.ts`（11 條）：

- 開局名冊有兵 → 不提示；兵營與編隊清零 → `hasAnyTroops=false`；提示文案含「徵兵營」；面板源碼含 `drill_no_troops`／`drill_goto_recruit`／`trainLine`。
- 倒數：剛派遣 `01:00:00`、過 30 分 30 秒 `00:29:30`、滿 1 小時轉「已可領取」、2 小時顯示 `02:00:00`、`hms` 邊界（0／59:59／99 小時）、無 since 不可領。
- 卷宗：SectPanel 有 `sect_reset_pos`／`DEFAULT_SECT_POS`，CityScreen 有 `sect_dock` 與 `mogong.sect.v1` 清理。

## 四、七閘

| 閘 | 結果 |
| --- | --- |
| `npx tsc -b` | 過 |
| `npx vitest run` | 71 files／697 passed |
| `node scripts/city-check.mjs` | 全 PASS |
| `node scripts/ui-check.mjs` | 7 行 PASS |
| `node scripts/v3-check.mjs` | 16 zones 2496×1440，overlaps 0 |
| `npm run build` | ✓ 625ms |
| `node scripts/check-no-syslog.mjs dist` | 15 js／0 hits |

## 五、未做與原因（需 Gemini／Kerry 拍板）

1. **第 1 項 書院獨立熱區 `academy`**：要改 `cityLayoutV3.json`（紅線，已授權）＋ `V3WorldLayer` 名牌／插畫＋`TechPanel` 接入，並需新插畫資產。本輪 VM 無 playwright，**零截圖能力**，新增熱區無法目視驗位置；建議先出一張 2496×1440 標註圖確認空置屋宇座標，再落 JSON。暫未動 `cityLayoutV3.json`（保持 16 zones，v3-check 仍 16 zones PASS）。
2. **第 2 項 徵兵營單行倒數**：現時徵兵隊列以 `RecruitCard` 列表在底欄顯示、面板下單後鎖整塊。改成「逐行滑桿區換成倒數」要重排徵兵面板內部版面（滑桿 + 進度 + 取消），屬整塊重寫；且 `ui-check` 對底欄 `area.h === 70` 有硬斷言，改版面必先改閘門基線。建議另開 `WP-36B-2b` 專包。
3. **第 5 項 底欄整體拉高**：同理，`UI_1280` 的 `area_*`（y 650／h 70）與 `ui-check` 的 `area.h === 70`、`safe` 高度 650 全部綁死；拉高 14px 要同步改 tokens、rects、BottomBar 三區內部座標與閘門基線，無截圖驗證下有機會令左欄武將卡或隊列卡被截。建議先拍板「底欄 70 → 84 並接受 safe 高度降至 636」，我再一次性改基線。
4. 底圖「嚴格等比」：現 `v3CoverFrame` 在 zoom=0.4 時會 stretch 到 safe 框（源碼註釋已承認），要改真等比只能 cover（裁 5.4% 邊緣 zone）或 contain（四周露草色邊）。兩者都改變既有構圖，需拍板。
