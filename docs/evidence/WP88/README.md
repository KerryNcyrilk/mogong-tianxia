# WP-88 選中建築微高亮

Kerry：「我希望玩家選中建築 有個微高亮」。

## 改動

1. **選中狀態**：`V3WorldLayer` 新增 `selectedId`；`activeId = hoverId ?? selectedId ?? focusId`。
   `CityScreen` 由現有面板狀態推導 `selectedZoneId`（`upgradeKind`、徵兵營、校場、市集、起神壇、書院、酒館、馬廄、工坊、池塘／亭院／寶塔）；
   玩家點擊開面板後，滑鼠移開該棟仍保持微高亮，面板一關即自動熄。
2. **微高亮（唔再係硬邊多邊形）**：提亮遮罩由多邊形硬切改為高斯羽化軟邊
   （`clipPath#v3-hover-clip` 內 `polygon filter="url(#v3-hover-soft)"`，`feGaussianBlur stdDeviation="9"`），
   唔會再露出多邊形直線邊。
3. **力度調低**：`brightness(1.28) drop-shadow 10px` → `brightness(1.16) drop-shadow 8px`（微高亮）。
   零位移、零放大、零縮放（延續 WP-87 唔浮起）；空地貼片維持 `brightness(1.06)` 唔移位。

## 證據

- `a_hover_before_after_market.jpg`：左＝靜態、右＝hover 市集；右圖該棟周圍只係一圈柔和微提亮＋名牌轉金，無硬邊框。
- `b_hover_market_soft_crop.png`：hover 市集局部放大。

實機探針（`out/wp88_probe.mjs`，本地 preview 1600×1000）：
- hover 市集：`#v3-hover-clip polygon` 掛 `filter=url(#v3-hover-soft)`、`feGaussianBlur` 在場、filter 為 `brightness(1.16) drop-shadow(... 8px)`。
- 滑鼠移開：`clip polygon` 消失。
- 點擊市集開面板、滑鼠移到左下：`#v3-hover-clip polygon` 仍在（選中保持微高亮），點座標為市集四邊形。

## 閘門（本地，基底 `efd4b54`）

- `tsc --noEmit`：0 錯
- `vite build`：OK
- `vitest run`：1614 passed／4 skipped（新增 `tests/wp88-select-micro-highlight.test.ts` 4 條）
- `ui-check`：6 項 PASS
- `layout-audit`：78/78 PASS
- `e2e-golden-path`：8/8 PASS
- `visual-qa`：48／48 通過（含 ⑭-B 寬幅 hover 零裁切：4096×2000 @ -800,-280）