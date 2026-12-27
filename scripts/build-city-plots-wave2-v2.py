#!/usr/bin/env python3
"""
WP-86 wave2 第二批 v2：微調 stable／workshop／market／tavern 四張空地貼片。

v1 差異遮罩係按「AI 圖 vs 原裁片」有變化嘅像素擴大；部分貼片遮罩偏保守，
原建築殘影由半透明區透出。v2 改用 zones polygon 足跡做底：
  - polygon 範圍內強制不透明（gen 空地覆蓋原建築）
  - polygon 外維持透明（保留鄰居景物）
  - 同 v1 差異遮罩取聯集，再裁到 polygon 外擴 r px 範圍，羽化邊緣。
未動嘅 academy／pavilion／shrine 維持既有 webp，唔重建。
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.ndimage import distance_transform_edt

ROOT = Path(__file__).resolve().parent.parent
CORE = ROOT / "out/core_v16.png"
PLOTS = ROOT / "out/plots"
OUT = ROOT / "public/art/city_plots"

BOX = {
    "market":   (1120, 365, 340, 305),
    "stable":   (175,  435, 385, 300),
    "tavern":   (2080, 845, 416, 330),
    "workshop": (-40,  480, 315, 295),
}
# polygon 足跡外擴 px：包住舊建築圍欄／邊緣殘影，再高斯羽化。
DILATE = {"market": 24, "stable": 36, "tavern": 18, "workshop": 22}
DIFF_T = 38

layout = json.loads((ROOT / "data/cityLayoutV3.json").read_text(encoding="utf-8"))
POLY = {z["id"]: z["polygon"] for z in layout["zones"]}

# 全部七張，用嚟整合成預覽圖（未重建嘅三張讀現有 webp）。
ALL_BOX = {
    "academy":  (0,   1005, 635, 435),
    "market":   (1120, 365, 340, 305),
    "pavilion": (85,   700, 310, 345),
    "stable":   (175,  435, 385, 300),
    "tavern":   (2080, 845, 416, 330),
    "workshop": (-40,  480, 315, 295),
    "shrine":   (0,    685, 160, 310),
}


def poly_mask(poly, w, h, r: int) -> np.ndarray:
    m = Image.new("L", (w, h), 0)
    ImageDraw.Draw(m).polygon(poly, fill=255)
    a = np.asarray(m, dtype=bool)
    a = ndimage.binary_closing(a, iterations=3)
    a = ndimage.binary_fill_holes(a)
    grown = distance_transform_edt(~a) <= r
    soft = ndimage.gaussian_filter(grown.astype(np.float32), sigma=r * 0.42)
    return np.clip(soft * 255, 0, 255)


def diff_mask(src: Image.Image, gen: Image.Image, r: int) -> np.ndarray:
    a = np.asarray(src.convert("RGB"), dtype=np.int16)
    b = np.asarray(gen.convert("RGB"), dtype=np.int16)
    diff = np.abs(a - b).max(axis=2) > DIFF_T
    diff = ndimage.binary_closing(diff, iterations=3)
    diff = ndimage.binary_fill_holes(diff)
    grown = distance_transform_edt(~diff) <= r
    soft = ndimage.gaussian_filter(grown.astype(np.float32), sigma=r * 0.42)
    return np.clip(soft * 255, 0, 255)


def build(zid: str) -> None:
    x0, y0, w, h = BOX[zid]
    r = DILATE[zid]
    src = Image.open(PLOTS / f"src_{zid}.png").convert("RGB")
    gen = Image.open(PLOTS / f"gen_{zid}.png").convert("RGB").resize((w, h), Image.LANCZOS)

    poly = [(px - x0, py - y0) for px, py in POLY[zid]]
    pm = poly_mask(poly, w, h, r)
    dm = diff_mask(src, gen, r)
    # polygon 範圍（外擴 r）內：兩遮罩取聯集；範圍外透明。
    alpha = np.minimum(np.maximum(pm, dm), pm)
    rgba = gen.convert("RGBA")
    rgba.putalpha(Image.fromarray(alpha.astype(np.uint8), "L"))
    dst = OUT / f"plot_{zid}.webp"
    rgba.save(dst, "WEBP", quality=90, method=6)
    print("wrote", dst.relative_to(ROOT), dst.stat().st_size // 1024, "KB",
          f"opaque={100*(alpha>200).mean():.1f}% clear={100*(alpha<30).mean():.1f}%")


def main() -> None:
    for zid in BOX:
        build(zid)

    # 預覽合成：七張全部貼上核心底圖。
    core = Image.open(CORE).convert("RGB")
    comp = core.copy()
    for zid, (x0, y0, w, h) in ALL_BOX.items():
        webp = Image.open(OUT / f"plot_{zid}.webp").convert("RGBA")
        comp.paste(webp, (x0, y0), webp)
    comp.save(PLOTS / "composite_wave2_core.jpg", quality=86)
    comp.resize((1400, 808), Image.LANCZOS).save(PLOTS / "composite_wave2_core_small.jpg", quality=84)
    for zid, (x0, y0, w, h) in BOX.items():
        crop = comp.crop((max(0, x0), max(0, y0), min(2496, x0 + w), min(1440, y0 + h)))
        crop.resize((w, h), Image.LANCZOS).save(PLOTS / f"comp_{zid}.jpg", quality=86)


if __name__ == "__main__":
    main()
