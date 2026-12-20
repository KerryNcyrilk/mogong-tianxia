# WP-90 選中微高亮（方案 2：AI 原位亮版）

Kerry：「全部都差幾遠下 有冇第2個方案」→ 揀「試下用2」。

## 做法

1. **AI 原位打光**：由 v16 核心底圖逐區裁出 17 張原位圖（`out/wp91/crops/<id>.png`，座標記於 `out/wp91/rects.json`），
   用 `image_edit`（seedream_5.5）生成同構圖暖光微亮版（只把該棟建築提亮／加暖金色受光感，背景唔改）。
   17 張生成完喺 `out/wp91/ai/<id>.png`。
2. **合成疊圖**：`scripts/build-hover-lit.py` 逐區
   AI 亮版 resize 回裁圖尺寸 → `sd = 亮度(AI) − 亮度(原圖)` → 平滑 → smoothstep(6..18) 得「真係提亮咗」嘅軟遮罩
   → 與 WP-89 GrabCut 剪影遮罩相乘 → σ1.1 羽化 → 輸出 RGBA `public/art/hover_lit/<id>.webp`（RGB＝AI 亮版、A＝遮罩×提亮量），
   座標表 `src/demo/hoverLit.ts`。總大小約 420KB。
3. **運行時**：`V3WorldLayer` hover／選中（非空地）時原位疊上 `<img data-hover-lit="<id>">`；
   空地貼片（Lv.0）照舊只 `brightness(1.06)`。有亮版時，舊 SVG 格網提亮圖 `filter: none`（只留 DOM 作 visual-qa 契約與後備），
   所以唔會雙重提亮、亦唔會再見到任何多邊形／遮罩硬邊。
4. 紅線零改動：冇改 `data/*.json`、冇改 `public/art/v3/**`；新增資產 `public/art/hover_lit/`。

## 證據

- `a_live_hover_before_after_9zones.jpg`：本地 preview 1600×1000 實機，左＝靜態、右＝hover／選中（市集、酒館、北門塔、池塘、書院、馬廄、工坊、寶塔、亭院）。
- `b_tavern_hover_lit.png`：酒館 hover——屋身、月台、石階、花圃被暖陽打亮，貼住輪廓。
- `c_market_hover_lit.png`：市集 hover——只係貨攤同棚架著燈，石板地幾乎唔變。
- `d_offline_all17_0..5.jpg`：17 區離線合成對照（左原圖／右亮版疊上）：
  官府宮牆屋頂、校場營房圍牆、北門垛口、兵營殿宇、工坊爐火、馬廄棚舍、民居屋脊、農田梯田、池塘水岸、亭院金頂、寶塔、
  森林樹冠陽光、礦山山脊、石窟岩壁、書院院落。

探針（`out/wp90_probe.mjs`）：hover 9 區全部出現 `img[data-hover-lit]` 指向 `/art/hover_lit/<id>.webp`，SVG 提亮圖 `filter: none`。

## 閘門（本地，基底 `a5943a9`）

- `tsc --noEmit`：0 錯
- `vite build`：OK
- `vitest run`：175 files／1620 passed（4 skipped；新增 `tests/wp90-hover-lit.test.ts` 2 條）
- `ui-check`：PASS
- `layout-audit`：78/78 PASS
- `e2e-golden-path`：8/8 PASS
- `visual-qa`：48／48 通過（⑭-B 寬幅 hover 契約保留）