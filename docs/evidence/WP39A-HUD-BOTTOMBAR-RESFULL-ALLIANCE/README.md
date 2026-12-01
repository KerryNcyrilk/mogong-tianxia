# WP-39A 證據包：資源滿倉顯示／底欄拉高齊平／暫時隱藏聯盟

- 基準：`main@f0f6e8d`（WP-37B 已合併）
- 派單：`queue/20261202-0136-from-gemini-TASK-WP39A-HUD-BOTTOMBAR-HIDE-ALLIANCE.md`
- 分支：`wp39a-hud-bottombar-resfull`

## 一、資源滿上限顯示異常（派單 1）

**病因**：`CityScreen` 用 `formatResource(...).replace('/${cap} 滿', "")` 剝走上限字串——滿倉時只剩「51298」單一數字，`stockRatio()` 因找不到 `/` 回 `null`，進度條落到空黑條。

**修法**：
- `resourceView.value` 一律組成 `${現值}/${上限}`，滿倉只在尾加「 滿」；不再截斷。
- 左欄 `LeftPanel` 新增 `data-ui-id="{id}_full"` 與 `{id}_full_tag`：數值右對齊、後綴金色「滿」。
- 進度條：`ratio >= 1` 改亮金（`STYLE.gold`）實色 100%，嚴禁回退空黑條。

## 二、底欄拉高至與「兵力」頂邊齊平（派單 2）

- `cityFrame()`：非窄屏 `barH` 由 `70 * scale` → **`160 * scale`**；1280×720 下主城可視區 `mapH = 560`。
- HUD 四段節點同步：`area_chat` / `area_actions` / `area_queue` 由 `y=650,h=70` → `y=560,h=160`；`safe.h = 560`。
- 左欄縱向重排（720 基準）：資源列 7 行上移至 `y=156`、行高 `28`；武將面板 `general_panel` 改 `y=352,h=208`；HUD 內 4 個 1:1 頭像壓到 **40px**（4×40＋3×3 gap＝169，剛好貼合）。
- 聊天段由「391×70 絕對畫布」改 **flex 縱排**：三頁籤列 → `chat_log` 訊息列表（尾 8 條，最新一條金色）→ 輸入列＋發送鈕；高度隨底欄自適應。
- 隊列段原本已用 `flex/grid 1fr`，拉高後卡片自然舒展，無需改結構。
- 主城底圖 `v3CoverFrame` 用 `min(w,h)` contain：height 560 時改由高度貼滿、左右留漸變帶（1280 寬下左右各約 16.7px），等比零拉伸，17 區熱區與名牌跟隨同一 frame 縮放（v3-check overlaps 0）。

## 三、暫時隱藏聯盟（派單 3）

- 左欄：`const SHOW_ALLIANCE = false` 包裹聯盟行，`MOCK_LORD.alliance` 資料保留。
- 底欄：新增 `VISIBLE_CHAT_TABS`（過濾 `chat_alliance`／`chat_party`），三頁籤「綜合／世界／私聊」等寬排。
- 窄屏 `CompactBar` 兩排精簡格同步移除「聯盟」「組隊」。

## 四、七閘（本地）

| 閘 | 結果 |
|---|---|
| `npx tsc -b` | PASS |
| `npx vitest run` | **77 files／775 passed**（新增 `tests/wp39a-hud-bottombar-resfull.test.ts` 9 條） |
| `node scripts/city-check.mjs` | PASS |
| `node scripts/ui-check.mjs` | PASS（areas 4＝276+391+455+158、style、scale 692、safe、camera、typography、combat-live） |
| `node scripts/v3-check.mjs` | PASS（17 zones，overlaps 0） |
| `npm run build` | PASS（1.24s） |
| `node scripts/check-no-syslog.mjs dist` | PASS（15 js，0 hits） |

## 五、基線變更（已隨語意同步）

- `scripts/ui-check.mjs`：`area.h === 70` → `160`；1920 斷言 `chat.y 975/h 105` → `840/240`；`safe.h 975` → `840`。
- `tests/dev-console-v2b.test.ts`：`mapH 650` → `560`，contain 斷言改動態 `k = min(mapW/2496, mapH/1440)`。
- `tests/wp09-hud-modal.test.ts`：`barH/scale 70` → `160`。
- `tests/wp29-bottomleft-panel.test.ts`：`general_panel.y+h` 由 720 → `560`。
- `tests/wp37b-hud-economy-stable.test.ts`：HUD 頭像 `64` → `40`（底欄拉高後壓縮）。

## 六、已知限制

- VM 無 playwright，零實機截圖；底欄 160 與左欄 40px 頭像的實際觀感需 Kerry 實機確認。
- 160 取派單區間 160–170 的下限，以盡量保留左欄 HUD 高度；如需 170 需再壓 HUD 6px。
- 資源列行高由 30 收到 28（icon 仍 26×26、數值仍 12px），屬 ui-check 硬基線可容範圍。
