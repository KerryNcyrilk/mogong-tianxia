#!/usr/bin/env python3
"""
WP-86：開局零建築「空地」貼片管線。

問題：正式局八棟基礎設施（官府、民居、農田、林場、礦山、石窟、徵兵營、點兵校場）開局 Lv.0，
但 v16 底圖係「全城建好」嘅畫，熱區寫「待建」而底圖畫住完整宮殿。
做法：用 AI 局部重繪（seedream 5.5 image-edit）將每棟原位改畫成「舊基／荒地」，
      再以熱區 polygon 向外擴 r px＋高斯羽化做成 alpha 貼片，運行時只喺 Lv.0 先疊上底圖。
輸入：out/plots/src_<id>.png（v16 核心區原位裁片 2496×1440）、out/plots/gen_<id>.png（AI 空地圖）
輸出：public/art/city_plots/plot_<id>.webp（RGBA）、out/plots/composite_core.jpg（預覽）
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
from scipy.ndimage import distance_transform_edt

ROOT = Path(__file__).resolve().parent.parent
CORE = ROOT / "out/core_v16.png"
PLOTS = ROOT / "out/plots"
OUT = ROOT / "public/art/city_plots"

# 裁片左上角（核心 2496×1440 座標）＋尺寸；gen 由 AI 以同一裁片生成，比例一致。
BOX = {
    "gov": (1020, 600, 1150, 840),
    "drill": (310, 680, 790, 460),
    "barrack": (1330, 250, 580, 320),
    "house": (1720, 1230, 776, 210),
    "farm": (1250, 40, 550, 300),
    "forest": (195, 185, 310, 260),
    "mine": (1090, 0, 320, 195),
    "quarry": (500, 140, 300, 260),
}
# 差異遮罩向外擴（px）＋高斯羽化：包住舊建築同佢嘅投影，唔留殘影；周邊無改動嘅像素保留原底圖。
DILATE = {"gov": 18, "drill": 16, "barrack": 14, "house": 14, "farm": 12, "forest": 12, "mine": 10, "quarry": 12}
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
    layout = json.loads((ROOT / "data/cityLayoutV3.json").read_text(encoding="utf-8"))
    zones = {z["id"]: z for z in layout["zones"]}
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
        crop = comp.crop((x0, y0, x0 + w, y0 + h))
        s = min(900 / w, 640 / h, 1.6)
        crop.resize((int(w * s), int(h * s)), Image.LANCZOS).save(PLOTS / f"comp_{zid}.jpg", quality=86)

    comp.save(PLOTS / "composite_core.jpg", quality=86)
    comp.resize((1400, 808), Image.LANCZOS).save(PLOTS / "composite_core_small.jpg", quality=84)


if __name__ == "__main__":
    main()