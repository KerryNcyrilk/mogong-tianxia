# WP-89 微高亮「貼邊剪影遮罩」

Kerry 回饋 WP-88：「唔夠貼邊」。

## 做法

之前提亮範圍係用 `cityLayoutV3.json` 嘅手繪多邊形切，多邊形鬆 → 提亮溢出到旁邊路面／草地。
WP-89 改為**逐區由 v16 原底圖用 GrabCut 抽出真正可見嘅建築輪廓**，做成 alpha 遮罩切提亮：

1. `scripts/build-hover-masks.py`（新增）：以該區 polygon 做初始種子（內＝ probable FG、外擴 17px 內＝ probable BG、外＝ sure BG），
   `cv2.grabCut` 6 輪 → 限制喺 polygon 外擴 14px 內 → close → 去細碎屑 → 補細洞（≤1400px）→ 外擴 6px → σ1.2 羽化 → 0.5 倍解析度輸出
   `public/art/hover_masks/<id>.webp`（RGB 白、A＝剪影），座標表 `src/demo/hoverMasks.ts`。
2. `V3WorldLayer.tsx`：SVG 加 `<mask id="v3-hover-mask" maskUnits="userSpaceOnUse" style={{ maskType: "alpha" }}>`，
   hover／選中嗰棟嘅提亮 `<image>` 加 `mask="url(#v3-hover-mask)"`；filter 改 `brightness(1.2) saturate(1.04)`（無位移、無放大）。
   多邊形 `clipPath#v3-hover-clip`（軟邊）保留作後備＋維持 visual-qa 契約；空地貼片維持 `brightness(1.06)`。
3. 紅線零改動：冇改 `data/*.json`、冇改 `public/art/v3/**`；新遮罩係新增資產 `public/art/hover_masks/`。

## 證據

- `a_live_hover_before_after_9zones.jpg`：本地 preview 1600×1000 實機，左＝靜態、右＝hover／選中（市集、酒館、北門塔、池塘、書院、馬廄、工坊、寶塔、亭院）。
- `b_tavern_hover_tight.png`：酒館 hover 提亮貼住屋頂、月台、石梯同花圃邊。（左靜態／右 hover）
- `c_market_hover_tight.png`：市集 hover 提亮只覆蓋貨攤群，唔會再染到旁邊石板路同草地。

探針（`out/wp89_probe.mjs`）：hover 9 區全部 `#v3-hover-mask image` 指向對應 `/art/hover_masks/<id>.webp`，提亮 `<image>` 掛 `mask=url(#v3-hover-mask)`。

## 閘門（本地，基底 `dc4d02e`）

- `tsc --noEmit`：0 錯
- `vite build`：OK
- `vitest run`：174 files／1618 passed（4 skipped；新增 `tests/wp89-silhouette-hover-masks.test.ts` 4 條）
- `ui-check`：PASS
- `layout-audit`：78/78 PASS
- `e2e-golden-path`：8/8 PASS
- `visual-qa`：48／48 通過（⑭-B 寬幅 hover 零裁切保留：4096×2000 @ -800,-280；`<mask>` 刻意放喺 hover `<image>` 之後，唔會被誤認成提亮圖）