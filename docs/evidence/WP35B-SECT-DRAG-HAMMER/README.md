# WP-35B 墨門卷宗可拖可釘＋建築升級錘仔動畫

## 1. 墨門卷宗（`SectPanel`）可拖動＋可釘住

- 新檔 `src/ui/city/panelDrag.ts`（純函數）：`PanelPos`／`SECT_POS_KEY = mogong.sect.pos.v1`／`clampPanelPos`／`dragPanelPos`／`decodePanelPos`／`encodePanelPos`。
- 標題列（`data-ui-id="sect_drag"`）pointer 拖曳：`pointerdown` 起手，`pointermove` 逐格位移、`pointerup` 收筆並落 `localStorage`；`touchAction: none` 防手機捲頁搶手勢。
- 夾緊：面板本體 `300 × (展開 360／收合 44)`，留 8px 邊距；視窗比面板窄時貼左上，不會出負座標或反方向彈飛。
- 釘住鍵（`data-ui-id="sect_pin"`）：`釘住 ⇄ 解鎖`，釘住後標題列 `cursor: default` 且 `beginDrag` 直接 return；狀態寫入同一 JSON（`pinned`）。
- 收合態（`sect_collapsed`）沿用同一座標，位置不跳；原本「收」與「×」功能保留，`data-pinned` 供測試與除錯讀取。
- 壞 JSON／非數字／私隱模式寫不入：一律回預設 `{12, 96, false}` 或只失去跨次記憶，不拋錯。

## 2. 建築升級中錘仔敲擊動畫

- 位置：`V3WorldLayer` 名牌（CHIP）右上側，`data-ui-id="build_hammer_<zoneId>"`，`aria-hidden`、`pointerEvents: none`，不搶點擊。
- 觸發條件：`slot.status === "building" && slot.remaining > 0`（已完工／排隊中不出錘）。
- 造型：inline SVG，青銅錘頭（`#C8A96B`）＋深褐木柄（`#3A2A1C`）＋墨線（`#1A120C`）＋受光面（`#9C8F78`），全部落在 `ui-check` 11 色白名單，零 `rgba`／零 `opacity`，寫實古風、無 Q 版。
- 動畫：`src/index.css` 新增 `@keyframes mg-hammer-swing`（-34° → +28° 落錘回彈，1.15s ease-in-out infinite），`transform-origin: 46% 88%`；`prefers-reduced-motion: reduce` 時停用。
- **名牌與下方倒數／進度條完整保留**：集合點仍在 CHIP 文字、進度條仍是原本 `slot.status === "done" ? complete : building` 的寫法，只加不減。

## 3. 測試
新增 `tests/wp35b-sect-drag-hammer.test.ts`（10 條）：夾緊四角與窄視窗、拖曳位移保 `pinned`、壞資料回預設、編碼往返取整、SectPanel 交線（熱區／釘住鍵／持久化／收合仍存／釘住不拖）、錘仔只在施工中出、CSS keyframes 與減少動效、錘仔零 `rgba` 且四色白名單。

## 4. 七閘
`tsc -b` PASS｜`vitest` **64 files／620 passed**｜`city-check` PASS｜`ui-check` 7 項全 PASS｜`v3-check` 16 區 PASS｜`build` 1.03s｜`no-syslog` 15 js／0 hits。

## 5. 紅線
零改動。

## 6. 說明
- 拖曳只掛在卷宗；其他彈窗（徵兵營／校場／酒館／工坊／市集）仍為固定居中，若之後要一併可拖，`panelDrag.ts` 可直接複用。
- 錘仔尺寸隨 `scale` 縮放（≥12px），極小視窗不會糊成一點。
