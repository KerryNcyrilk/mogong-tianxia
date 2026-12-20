#!/usr/bin/env python3
"""
WP-89：選中微高亮「貼邊剪影遮罩」生成器。

由 v16 原底圖（2496×1440 核心）逐區用 GrabCut（以 cityLayoutV3 polygon 為初值）
抽出真正可見嘅建築輪廓 → 平滑、補小洞、去碎屑 → 輸出半解析度 alpha 遮罩
`public/art/hover_masks/<id>.webp`（RGB 全白、A=遮罩），座標表寫入
`src/demo/hoverMasks.ts`（核心座標，x/y/w/h）。

唔改 data/*.json、唔改 public/art/v3/**；只在 runtime 疊一層遮罩做提亮。

用法：python3 scripts/build-hover-masks.py
"""
import json, os
import cv2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LAYOUT = os.path.join(ROOT, "data/cityLayoutV3.json")
BASE = os.path.join(ROOT, "public/art/v3/city_full_base_v11_2496x1440.jpg")
OUTDIR = os.path.join(ROOT, "public/art/hover_masks")
TS_OUT = os.path.join(ROOT, "src/demo/hoverMasks.ts")
SCALE = 0.5          # 遮罩輸出解析度（相對核心座標）；SVG 放大時 alpha 邊自然抗鋸齒
GROW = 6             # 輪廓輕微外擴（藝術像素）：貼邊但唔會切走屋簷尖端
MIN_PART = 180       # 細過呢個面積嘅碎片當雜訊
MAX_HOLE = 1400      # 細過呢個面積嘅洞自動補返（門窗、陰影暗位）
MARGIN = 24          # GrabCut 裁切外框留白


def keep_components(mask, min_part=MIN_PART):
    n, labels, stats, _ = cv2.connectedComponentsWithStats(mask, 8)
    out = np.zeros_like(mask)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] >= min_part:
            out[labels == i] = 255
    return out


def fill_small_holes(mask, max_hole=MAX_HOLE):
    inv = cv2.bitwise_not(mask)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(inv, 4)
    out = mask.copy()
    h, w = mask.shape
    for i in range(1, n):
        x, y, ww, hh, area = stats[i]
        touches = x == 0 or y == 0 or x + ww >= w or y + hh >= h
        if not touches and area <= max_hole:
            out[labels == i] = 255
    return out


def build(base, zone):
    poly = np.array(zone["polygon"], np.int32)
    H, W = base.shape[:2]
    x0, y0 = max(0, poly[:, 0].min() - MARGIN), max(0, poly[:, 1].min() - MARGIN)
    x1, y1 = min(W, poly[:, 0].max() + MARGIN), min(H, poly[:, 1].max() + MARGIN)
    crop = base[y0:y1, x0:x1].copy()
    pm = np.zeros(crop.shape[:2], np.uint8)
    cv2.fillPoly(pm, [poly - np.array([x0, y0])], 255)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17))
    gc = np.full(crop.shape[:2], cv2.GC_BGD, np.uint8)
    gc[cv2.dilate(pm, k) > 0] = cv2.GC_PR_BGD
    gc[pm > 0] = cv2.GC_PR_FGD
    gc[cv2.erode(pm, k) > 0] = cv2.GC_FGD
    bgd = np.zeros((1, 65), np.float64)
    fgd = np.zeros((1, 65), np.float64)
    cv2.grabCut(crop, gc, None, bgd, fgd, 6, cv2.GC_INIT_WITH_MASK)
    m = (((gc == cv2.GC_FGD) | (gc == cv2.GC_PR_FGD)).astype(np.uint8)) * 255
    # 限制喺 polygon 外擴 14px 之內，避免 GrabCut 漏去隔鄰草地
    lim = cv2.dilate(pm, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (29, 29)))
    m = cv2.bitwise_and(m, lim)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    m = keep_components(m)
    m = fill_small_holes(m)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    # 外擴少少＋羽化 1.2px（抗鋸齒），貼邊但唔鋸
    m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (GROW * 2 + 1, GROW * 2 + 1)))
    m = cv2.GaussianBlur(m, (0, 0), 1.2)
    ys, xs = np.where(m > 8)
    mx0, my0, mx1, my1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    m = m[my0:my1, mx0:mx1]
    ax, ay, aw, ah = int(x0 + mx0), int(y0 + my0), int(mx1 - mx0), int(my1 - my0)
    small = cv2.resize(m, (max(1, round(aw * SCALE)), max(1, round(ah * SCALE))), interpolation=cv2.INTER_AREA)
    rgba = np.zeros((small.shape[0], small.shape[1], 4), np.uint8)
    rgba[:, :, :3] = 255
    rgba[:, :, 3] = small
    return rgba, (ax, ay, aw, ah)


def main():
    data = json.load(open(LAYOUT, encoding="utf-8"))
    base = cv2.imread(BASE)
    os.makedirs(OUTDIR, exist_ok=True)
    rows = []
    for zone in data["zones"]:
        zid = zone["id"]
        rgba, (x, y, w, h) = build(base, zone)
        path = os.path.join(OUTDIR, f"{zid}.webp")
        cv2.imwrite(path, rgba, [cv2.IMWRITE_WEBP_QUALITY, 95])
        rows.append((zid, f"/art/hover_masks/{zid}.webp", x, y, w, h))
        print(f"{zid:9s} {w:4d}×{h:4d} @ {x},{y}  {os.path.getsize(path)//1024}KB")
    lines = [
        "/**",
        " * WP-89：選中微高亮貼邊剪影遮罩表（核心 2496×1440 座標）。",
        " * 由 `scripts/build-hover-masks.py` 用 GrabCut 從 v16 原底圖抽出，唔改 data/*.json。",
        " */",
        "export interface HoverMask { src: string; x: number; y: number; w: number; h: number }",
        "",
        "export const HOVER_MASKS: Readonly<Record<string, HoverMask>> = {",
    ]
    for zid, src, x, y, w, h in rows:
        lines.append(f"  {zid}: {{ src: \"{src}\", x: {x}, y: {y}, w: {w}, h: {h} }},")
    lines += ["}", "", "export function hoverMaskFor(id: string): HoverMask | null {", "  return HOVER_MASKS[id] ?? null", "}", ""]
    open(TS_OUT, "w", encoding="utf-8").write("\n".join(lines))


if __name__ == "__main__":
    main()
