#!/usr/bin/env python3
"""從 v3 主城底圖裁出各建築 sprite（帶羽化 alpha），供 hover 微放大用。

用法：python3 scripts/gen-building-sprites.py
輸出：public/art/v3/sprites/<id>.webp（RGBA）＋ 座標表寫入 stdout（貼進 src/demo/cityV3.ts 的 BUILDING_SPRITES）
遮罩：以 zone polygon 向質心收縮 shrink、再 GaussianBlur 羽化，令放大時邊緣漸變、無硬切雙影。
"""
import json, os, sys
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LAYOUT = os.path.join(ROOT, "data/cityLayoutV3.json")
OUTDIR = os.path.join(ROOT, "public/art/city_sprites")
TARGETS = ["gov", "academy", "drill", "market", "barrack", "tavern"]
PAD = 34          # 外圍留白（羽化空間）
SHRINK = 0.06     # polygon 向質心收縮比例（貼近建築主體，避免把大片地面帶進來）
BLUR = 12         # 羽化半徑


def main():
    data = json.load(open(LAYOUT, encoding="utf-8"))
    art = data["art"]
    base = Image.open(os.path.join(ROOT, "public" + art["src"])).convert("RGB")
    os.makedirs(OUTDIR, exist_ok=True)
    out = {}
    for zone in data["zones"]:
        zid = zone["id"]
        if zid not in TARGETS:
            continue
        poly = [tuple(p) for p in zone["polygon"]]
        xs = [p[0] for p in poly]; ys = [p[1] for p in poly]
        box = (max(0, min(xs) - PAD), max(0, min(ys) - PAD),
               min(base.width, max(xs) + PAD), min(base.height, max(ys) + PAD))
        crop = base.crop(box)
        w, h = crop.size
        cx = sum(xs) / len(xs); cy = sum(ys) / len(ys)
        pts = [((cx + (x - cx) * (1 - SHRINK)) - box[0], (cy + (y - cy) * (1 - SHRINK)) - box[1]) for x, y in poly]
        mask = Image.new("L", (w, h), 0)
        ImageDraw.Draw(mask).polygon(pts, fill=255)
        mask = mask.filter(ImageFilter.GaussianBlur(BLUR))
        sprite = crop.convert("RGBA")
        sprite.putalpha(mask)
        path = os.path.join(OUTDIR, f"{zid}.webp")
        sprite.save(path, "WEBP", quality=92, method=6)
        out[zid] = {"src": f"/art/city_sprites/{zid}.webp", "x": box[0], "y": box[1], "w": w, "h": h}
        print(f"{zid}: {w}x{h} {os.path.getsize(path)//1024}KB", file=sys.stderr)
    print(json.dumps(out, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
