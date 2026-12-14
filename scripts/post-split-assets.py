#!/usr/bin/env python3
"""WP-74c：AI 生成的綠幕建築 → 乾淨透明 PNG（含統一投影），並算出貼回主城的座標。

輸入：out/wp74/ai_cut/<id>.png（已去背、透明底）
輸出：public/art/city_split_v2/<id>.png + 座標表（stdout，貼入 src/demo/citySplit.ts）
對位：以 data/cityLayoutV3.json 的 zone polygon bbox 為基準，寬度對齊、底部落地。
"""
import json, os
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LAYOUT = os.path.join(ROOT, "data/cityLayoutV3.json")
SRCDIR = os.path.join(ROOT, "out/wp74/ai_cut")
OUTDIR = os.path.join(ROOT, "public/art/city_split_v2")
IDS = ["gov", "drill", "market", "barrack", "workshop", "stable", "tavern", "house", "shrine", "academy", "pavilion"]
WIDTH_SCALE = 0.82      # 建築寬度相對熱區 bbox 的倍率
SCALE = {
    "gov": 0.95, "drill": 0.92, "market": 0.90, "barrack": 0.90,
    "workshop": 0.90, "stable": 0.90, "tavern": 0.90, "house": 0.92,
    "shrine": 0.90, "academy": 0.95, "pavilion": 0.88,
}
# v1（原底圖裁切版）的實際像素位置＝原建築真實位置，新精靈一律對齊這裡。
REF = {
    "gov": (1223, 686, 709, 647), "drill": (362, 723, 687, 376),
    "market": (1172, 376, 272, 287), "barrack": (1380, 294, 469, 211),
    "workshop": (0, 501, 243, 257), "stable": (187, 449, 355, 271),
    "tavern": (2115, 869, 357, 276), "house": (1734, 1229, 762, 211),
    "shrine": (0, 692, 136, 291), "academy": (19, 1025, 579, 415),
    "pavilion": (82, 711, 305, 325),
}
BOTTOM_OFFSET = 6       # 落地時基座壓入地面的像素
OFFSET = {}
SHADOW_DX, SHADOW_DY = 0.05, 0.14
SHADOW_BLUR = 0.075
SHADOW_ALPHA = 0.42


def despill(im: Image.Image) -> Image.Image:
    """綠幕殘邊：把偏綠像素的綠色通道壓回 (r, b) 的較大值。"""
    a = np.array(im).astype(np.int16)
    r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    greenish = (g - r > 18) & (g - b > 18) & (al > 0)
    g2 = g.copy()
    g2[greenish] = np.maximum(r[greenish], b[greenish])
    a[..., 1] = g2
    return Image.fromarray(a.astype(np.uint8), "RGBA")


def with_shadow(im: Image.Image) -> Image.Image:
    pad_x = int(im.width * 0.18)
    pad_y = int(im.height * 0.24)
    canvas = Image.new("RGBA", (im.width + pad_x * 2, im.height + pad_y * 2), (0, 0, 0, 0))
    canvas.alpha_composite(im, (pad_x, pad_y))
    alpha = canvas.split()[3]
    shadow = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    shadow.putalpha(alpha.point(lambda v: int(v * SHADOW_ALPHA)))
    blurred = shadow.filter(ImageFilter.GaussianBlur(max(2, int(canvas.width * SHADOW_BLUR)))
                            ).resize(canvas.size)
    out = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    out.alpha_composite(blurred, (int(canvas.width * SHADOW_DX), int(canvas.height * SHADOW_DY)))
    out.alpha_composite(canvas)
    return out, pad_x, pad_y


def main():
    data = json.load(open(LAYOUT, encoding="utf-8"))
    zones = {z["id"]: z for z in data["zones"]}
    os.makedirs(OUTDIR, exist_ok=True)
    table = {}
    for zid in IDS:
        im = Image.open(os.path.join(SRCDIR, f"{zid}.png")).convert("RGBA")
        im = despill(im)
        bbox = im.getbbox()
        im = im.crop(bbox)
        z = zones[zid]
        rx, ry, rw, rh = REF[zid]
        sc = SCALE.get(zid, WIDTH_SCALE)
        target_w = max(24, int(rw * sc))
        xs = [p[0] for p in z["polygon"]]; ys = [p[1] for p in z["polygon"]]
        bx, by = min(xs), min(ys); bw, bh = max(xs) - bx, max(ys) - by
        scale = target_w / im.width
        im = im.resize((target_w, max(1, int(im.height * scale))), Image.LANCZOS)
        bw_img, bh_img = im.width, im.height
        im, pad_x, pad_y = with_shadow(im)
        im.save(os.path.join(OUTDIR, f"{zid}.png"), optimize=True)
        # 貼圖位置：對齊原建築像素位置（水平居中、底部落地）
        dx, dy = OFFSET.get(zid, (0, 0))
        x = int(bx + bw / 2 - bw_img / 2) - pad_x + dx
        y = int(by + bh - bh_img + BOTTOM_OFFSET) - pad_y + dy
        table[zid] = {"src": f"/art/city_split_v2/{zid}.png", "x": x, "y": y, "w": im.width, "h": im.height}
    print(json.dumps(table, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
