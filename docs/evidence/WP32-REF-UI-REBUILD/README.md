# WP-32 參考圖左欄／官府／建造隊列重排

## 需求

Kerry 貼三張參考圖，要求：

1. 左邊 HUD 改成和圖一樣；
2. 官府升級彈窗改成和圖一樣；
3. 左下角（武將＋兵力）也改；
4. **保持現有寫實古風，不要 Q 版風**。

## 不改的東西

- `tokens.ts` 的 STYLE 11 色白名單（alpha 1.00、邊框 2px/1px）全部保留，新樣式只用既有 token；
- `data/units.json`、`data/stages.json`、`data/generals.json`、`data/cityLayoutV3.json`、`public/art/v3/**`、`public/art/ui/**` 紅線檔零改動；
- `tests/b4e3.test.ts` 的硬契約：`city_name_arrow` 仍 12×20、`general_exp` 仍 204×8、`troop_0..6_icon` 仍 26×26（`ui-check` contentIssues 亦有此斷言）。

## 改動

### 1. `src/ui/city/tokens.ts` — 左欄座標重排

| 節點 | 舊 | 新 |
| --- | --- | --- |
| `avatar` | 12,12 72×72 | 12,10 82×82 |
| `monarch_name` | 92,12 | 108,14 |
| `prestige`／`peerage`／`alliance` | 92,40／60／62 | 108,44／64／84（同一列「標籤＋值」） |
| `salary`／`ranking`／`treasury`／`mail` | 散落右上 | 12/76/140/204,y=114 各 60×30，hit 64×32 |
| `city_name` | 0,112 h32 | 0,148 h30 |
| 資源列 | y=144+32i | y=180+30i（行高 30，七行剛好收在 390） |
| `*_yield` | 產量文字 68×14 | 存量條 42,y+21 110×5 |
| `general_panel` | 0,368 276×352 | 0,390 276×330（貼 720 底） |

`general_*` 卡內節點同步下移 18–20px。資源圖標維持 26×26（`ui-check` contentIssues 硬性要求）。

### 2. `src/ui/city/LeftPanel.tsx` — 照圖 2 重寫

上半：

- 君主區：82×82 頭像框（`HUD.avatarFrame`）＋名（22px）＋聲望／爵位／聯盟三行「標籤 ─── 值」橫排；
- 四粒橫排入口：領俸祿／排行／寶庫／信件，統一 60×30，用 `FaceButton` 走 `HUD.btnPrimary`；
- 城池名列「域城 ▼」+ 12×20 下拉箭頭（SVG，保持 b4e3 契約）；
- 七行資源：偶數行 `panel`／奇數行 `panelRaise` 交替、26px 圖標、12px 名稱、右對齊數值、下方 5px 存量條（有 `/` 分母 → `building` 綠條按比例；刀幣滿條用 `complete` 金）、最右金色圓形 `+`。

下半（390–720）：

- 「武 將」牌匾：黑底金字＋兩側細金線（`SectionPlate`）；
- 4 槽 2×2（122×122，`gridAutoFlow: column`，順序 LV12 → LV8 → ？→ ？，與參考圖一致）＋選中格用 `complete` 內框；
- 右側：姓名（金）／經驗（金條＋%）／狀態（附民心）＋圓形＋鈕／技能＋裝備（各 22 高）；
- 「兵 力」牌匾，右側放**總兵力數字**（WP-29B 派單要求「保持乾淨、不重複堆砌資源」，故不照搬圖 2 的 4 枚小圖標）；
- 兵種 2×4 矩陣：七兵種（刀／戟／弓／盾／騎／學者／神獸）＋「⊕ 補充」，空位顯示 `？` 可點去酒館。

### 3. `src/ui/city/UpgradeDialog.tsx` — 照圖 1 重排官府區塊

- 「人口上限」小字（字距 4）→「+150／級」27px 金字，下方補「現 X → Y」小字；
- 「本級可將其他建築升至 Lv.N」居中；
- 「升級後將解鎖　工坊 · 亭院」居中、金色（`complete`）；
- 四檔對照**去掉金框格線**，改兩行暗條（`background: STYLE.border`），每行兩格「左標籤／右 `a → b`」，中間 1px `panelRaise` 豎分隔；
- 俸祿行：左「亭長 · 第 2 階　今日俸祿 刀幣 550　玉石 3」，右「領取俸祿」金掣；
- 四行成本：`label …… 需 X（右對齊）庫 Y（右對齊）`，去掉逐行分隔線；
- 底部金掣改兩行「確認升級」＋「扣 14,850」（`gov_confirm_sub`），官府專屬字距 3。

### 4. `src/ui/city/BottomBar.tsx` — 建造隊列卡片化

- 每行改圓角小卡（`borderRadius` 3×scale、`margin` 1.5/3、`panelRaise` 底、`inset 0 0 0 1px border`）；
- 左豎條 4px 圓角（`building` 綠／`complete` 金／`queued` 灰）；
- 中欄上「名 + N級（金字）」，下 3px 進度條（`fraction` 優先，其次 `1 - seconds/total`）；
- 右欄時間改用 `building` 綠；`queued` 顯示「排隊中」。

## 驗證（`b9a080a` 基線 → 本包）

| 閘 | 結果 |
| --- | --- |
| `npx tsc -b` | PASS |
| `npx vitest run` | **56 files / 528 passed** |
| `node scripts/city-check.mjs` | overlap 0 |
| `node scripts/ui-check.mjs` | 7/7 PASS（areas 276+391+455+158、style alpha 1.00、scale 692、safe、camera、typography hit 32、combat-live 3） |
| `node scripts/v3-check.mjs` | 16 zones 2496×1440 |
| `npm run build` | 844ms |
| `node scripts/no-syslog.mjs dist` | 15 js／0 hits |

## 測試契約調整

- `tests/wp30-gov-upgrade-ui.test.ts`：「人口上限 X → Y」拆成「人口上限」＋「現 X → Y」；「2×2 grid」改檢查 `gov_cap_row_` 兩行暗條；「需…庫…」拆成兩個 span。
- `tests/p0-settle-ui7.test.ts`：「下級解鎖」字樣改「升級後將解鎖」（與圖 1 文案一致）。

兩者皆為呈現層契約，`data-ui-id` 全部保留，未放寬任何資料或紅線斷言。

## 已知限制

- vm 無 playwright，**零實機截圖**，只能源碼審查＋headless 邏輯測試；
- 參考圖 3 的卡片為 88 高 ×3，實際隊列區只有 158×70（三行各 ~23px），故只做樣式對齊（圓角、豎條、進度條、金字等級、排隊中），未擴區。若 Kerry 要完整卡片高度，需另開 WP 調整 `area_queue` 幾何。
