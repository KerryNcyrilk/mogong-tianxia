#!/usr/bin/env python3
"""
WP-86 wave3：修正 工坊／民居 兩張空地貼片，並為 醫館／起神壇 兩座特殊建築補做空地貼片。

背景：
  - v2 用官方 zones polygon 外擴做遮罩；民居官方 polygon 只係村落底部一條橫帶，
    貼片只蓋到中段，村落其餘房屋仍由底圖透出；工坊 gen 右側被 AI 多畫了一個石院建築，
    又落在 polygon 外擴帶內，疊上地圖後變成一座唔屬於原圖嘅屋。
  - 醫館／起神壇唔喺 CITY_PLOTS（唔入 17 熱區登記表），formal 開局底圖仍然畫住建成嘅
    醫館大殿與神壇祭殿群，同其他 Lv.0 設施「待建空地」唔一致。

做法同 v2：seedream 5.5 以原位裁片重繪成空地，再以手繪足跡 polygon 外擴＋高斯羽化做 alpha。
  - workshop：沿用 box (-40,480,315,295)，polygon 改為包住整座工坊廠院（含右側附屋），r=10。
  - house：box 擴大到 (1560,1100,936,430)（連 pano 下方村落一併覆蓋），polygon 沿屋頂線
    包住整個聚落，r=12。
  - infirmary：box (1740,280,320,200)，polygon 包住青綠主殿＋左側附屋＋殿前院地，r=10。
  - altar：box (1900,365,445,235)，polygon 包住紅瓦配殿／大殿＋石台欄杆＋下沉祭台青銅鼎，r=10。
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.ndimage import distance_transform_edt

ROOT = Path(__file__).resolve().parent.parent
PLOTS = ROOT / "out/plots/w3"
OUT = ROOT / "public/art/city_plots"

SPEC = json.loads((PLOTS / "spec.json").read_text(encoding="utf-8"))
BOX = {k: tuple(v) for k, v in SPEC["boxes"].items()}
POLY = SPEC["polys"]
DILATE = {"workshop": 10, "house": 12, "infirmary": 10, "altar": 10}


def poly_mask(poly, w, h, r: int) -> np.ndarray:
    m = Image.new("L", (w, h), 0)
    ImageDraw.Draw(m).polygon(poly, fill=255)
    a = np.asarray(m, dtype=bool)
    a = ndimage.binary_closing(a, iterations=3)
    a = ndimage.binary_fill_holes(a)
    grown = distance_transform_edt(~a) <= r
    soft = ndimage.gaussian_filter(grown.astype(np.float32), sigma=r * 0.42)
    return np.clip(soft * 255, 0, 255)


def build(zid: str) -> None:
    x0, y0, w, h = BOX[zid]
    r = DILATE[zid]
    gen = Image.open(PLOTS / f"gen_{zid}.png").convert("RGB").resize((w, h), Image.LANCZOS)
    poly = [(px - x0, py - y0) for px, py in POLY[zid]]
    alpha = poly_mask(poly, w, h, r)
    rgba = gen.convert("RGBA")
    rgba.putalpha(Image.fromarray(alpha.astype(np.uint8), "L"))
    dst = OUT / f"plot_{zid}.webp"
    rgba.save(dst, "WEBP", quality=90, method=6)
    print("wrote", dst.relative_to(ROOT), dst.stat().st_size // 1024, "KB",
          f"opaque={100*(alpha>200).mean():.1f}% clear={100*(alpha<30).mean():.1f}%")


def preview() -> None:
    # 用 pano 做底：house 貼片延伸到核心下方（pano 280px padding），核心圖會裁走。
    pano = Image.open(ROOT / "public/art/v3/city_full_base_v16_pano_4096x2000.jpg").convert("RGBA")
    ox, oy = 800, 280
    comp = pano.copy()
    for zid, (x0, y0, w, h) in BOX.items():
        webp = Image.open(OUT / f"plot_{zid}.webp").convert("RGBA")
        layer = Image.new("RGBA", comp.size, (0, 0, 0, 0))
        layer.paste(webp, (ox + x0, oy + y0))
        comp = Image.alpha_composite(comp, layer)
    core = comp.crop((ox, oy, ox + 2496, oy + 1440)).convert("RGB")
    core.save(PLOTS / "preview_core.jpg", quality=88)
    core.resize((1400, 808), Image.LANCZOS).save(PLOTS / "preview_core_small.jpg", quality=84)
    for zid, (x0, y0, w, h) in BOX.items():
        c = comp.crop((ox + max(0, x0), oy + y0, ox + min(2496, x0 + w), oy + y0 + h)).convert("RGB")
        c.save(PLOTS / f"preview_{zid}.jpg", quality=90)


def main() -> None:
    for zid in BOX:
        build(zid)
    preview()


if __name__ == "__main__":
    main()