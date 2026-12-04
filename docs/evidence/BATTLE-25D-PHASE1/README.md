# Phase 1 戰場 2.5D

官方 main `4ed74805` 上的戰場渲染接上已鎖定的沙地、地形物件、軍陣與指揮台。沒有改 `data/units.json`、`data/stages.json`、`data/generals.json`、`data/cityLayout*.json`，也沒有改戰鬥公式。

## 接線

- 軍陣 21 張 1024×768 PNG 放在 `public/art/sprites/`，檔名與舊 WebP 同 stem。`allySprites`／`foeSprites` 改指 PNG。舊 512×768 WebP 仍留在庫內。`unitArt` 佔位 SVG 的 key 與 `status: "placeholder"` 沒動。
- 顯示高維持 `figHeight = CELL * 1.62`。顯示寬 `figWidth = figHeight * (1024/768)` ≈ 138.24px ≈ 2.16 格。錨點 (0.5, 1)，腳底在格下緣 +4px，守方 `scale.x *= -1`。
- 戰場底圖用無格線 `public/art/fields/sand_field_1536x1024.png`。十關 `fieldSprites` 都指這張，格線仍由 `grid_tile.png` 與程式 12×8 疊上。含格線母圖沒有入庫。舊十張 `*_bg.jpg` 留著，不再當現場底圖。
- 地形六種 2× 在 `public/art/terrain/terrain_{kind}_2x.png`。`BattleCanvas` 按當前關卡的 `STAGE_MODIFIERS` 格子來畫，錨點與部隊相同。懸停 `title` 用 `TERRAIN[kind].label`／`.note`。色塊與「高／樓／拒／河／林／火」貼紙已拿掉。沒有 4× 選擇路徑，所以 4× 主檔沒有入庫。
- 指揮台 `command-podium-2x.png`（1520×373）與 1× 以 `image-set` 鋪在手動棋盤底部，`pointer-events: none`。既有 `battle_objective`、`battle_toolbar`、`battle_info_card`、`battle_action_bar` 仍是活的 HTML。`*-labeled.png` 只作參考，執行路徑不引用。演武舊版仍用 `chrome/buttons.webp`。

## 已接受的殘留

- 軍陣顯示寬約 2.16 格，相鄰列的透明區會重疊。沒有改鎖定 JSON。
- 指揮台 2× 高 373px（版面按 1520:373 拉滿寬度），比舊約 55px 指令條更高，可能蓋住棋盤近列。沒有裁薄。
- 無字指揮台圖內仍有烘焙的圓框肖像與怒氣／技能銅板，活的文字與按鈕疊在上面。沒有覆蓋 `named_g75_*` 肖像。
- 沙場底邊 col 0、row 7 仍留一小簇鼓旗。近景與中景的沙粒不完全同一筆。
