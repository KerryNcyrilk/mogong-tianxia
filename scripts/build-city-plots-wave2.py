#!/usr/bin/env python3
"""
WP-86 第二批（wave2）：後期七棟空地貼片合成。

沿用 build-city-plots.py 嘅差異遮罩流程：
  out/plots/src_<id>.png（v16 核心原裁片）＋ out/plots/gen_<id>.png（seedream 5.5 空地重繪）
  → 差異閉合填洞、外擴 r px、高斯羽化 alpha
  → public/art/city_plots/plot_<id>.webp（RGBA）

BOX 座標為核心 2496×1440 座標（取自 scratch boxes.json）；不動既有八張 WP86 貼片。
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
from scipy.ndimage import distance_transform_edt

ROOT = Path(__file__).resolve().parent.parent
CORE = ROOT / "out/core_v16.png"
PLOTS = ROOT / "out/plots"
OUT = ROOT / "public/art/city_plots"

# (x0, y0, w, h)；gen 由 AI 以同一裁片生成，合成前會 resize 回 (w, h)。
BOX = {
    "academy":  (0,   1005, 635, 435),
    "market":   (1120, 365, 340, 305),
    "pavilion": (85,   700, 310, 345),
    "stable":   (175,  435, 385, 300),
    "tavern":   (2080, 845, 416, 330),
    "workshop": (-40,  480, 315, 295),
    "shrine":   (0,    685, 160, 310),
}
# 差異遮罩向外擴（px）＋高斯羽化：包住舊建築同投影，唔留殘影。
DILATE = {
    "academy": 18,
    "market": 14,
    "pavilion": 14,
    "stable": 14,
    "tavern": 14,
    "workshop": 12,
    "shrine": 12,
}
DIFF_T = 38


def build_mask(src: Image.Image, gen: Image.Image, r: int) -> np.ndarray:
    """AI 空地圖同原裁片有明顯差異嘅像素＝舊建築範圍；閉合填洞後外擴 r px 再羽化。"""
    a = np.asarray(src.convert("RGB"), dtype=np.int16)
    b = np.asarray(gen.convert("RGB"), dtype=np.int16)
    diff = np.abs(a - b).max(axis=2) > DIFF_T
    diff = ndimage.binary_closing(diff, iterations=3)
    diff = ndimage.binary_fill_holes(diff)
    grown = distance_transform_edt(~diff) <= r
    soft = ndimage.gaussian_filter(grown.astype(np.float32), sigma=r * 0.42)
    return np.clip(soft * 255, 0, 255).astype(np.uint8)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    core = Image.open(CORE).convert("RGB")
    comp = core.copy()

    for zid, (x0, y0, w, h) in BOX.items():
        src = Image.open(PLOTS / f"src_{zid}.png").convert("RGB")
        gen = Image.open(PLOTS / f"gen_{zid}.png").convert("RGB").resize((w, h), Image.LANCZOS)
        alpha = Image.fromarray(build_mask(src, gen, DILATE[zid]), "L")
        rgba = gen.convert("RGBA")
        rgba.putalpha(alpha)
        dst = OUT / f"plot_{zid}.webp"
        rgba.save(dst, "WEBP", quality=90, method=6)
        comp.paste(gen, (x0, y0), alpha)
        print("wrote", dst.relative_to(ROOT), dst.stat().st_size // 1024, "KB")

    for zid, (x0, y0, w, h) in BOX.items():
        crop = comp.crop((max(0, x0), max(0, y0), min(2496, x0 + w), min(1440, y0 + h)))
        s = min(900 / w, 640 / h, 1.6)
        crop.resize((int(w * s), int(h * s)), Image.LANCZOS).save(
            PLOTS / f"comp_{zid}.jpg", quality=86
        )

    comp.save(PLOTS / "composite_wave2_core.jpg", quality=86)
    comp.resize((1400, 808), Image.LANCZOS).save(PLOTS / "composite_wave2_core_small.jpg", quality=84)


if __name__ == "__main__":
    main()
