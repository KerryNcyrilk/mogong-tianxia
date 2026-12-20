#!/usr/bin/env python3
"""
WP-90：選中微高亮「AI 原位亮版」生成器（方案 2）。

輸入（唔入 repo，工作檔）：
  out/wp91/crops/<id>.png      原位裁圖（v11 核心底圖，2496×1440）
  out/wp91/ai/<id>.png         image_edit（seedream）生成嘅同構圖暖光微亮版
  public/art/hover_masks/<id>.webp  WP-89 GrabCut 剪影遮罩
輸出：
  public/art/hover_lit/<id>.webp  RGBA：RGB=AI 亮版、A=遮罩 × 提亮量（只喺「真係亮咗」嘅剪影像素顯示）
  src/demo/hoverLit.ts            座標表（核心座標）
運行時 hover／選中時原位疊上，建築物本身由 AI 打光，唔再靠多邊形或濾鏡。

用法：python3 scripts/build-hover-lit.py
"""
import json, os, re
import numpy as np
import cv2

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CROPS = os.path.join(ROOT, "out/wp91/crops")
AI = os.path.join(ROOT, "out/wp91/ai")
RECTS = os.path.join(ROOT, "out/wp91/rects.json")
OUTDIR = os.path.join(ROOT, "public/art/hover_lit")
TS_OUT = os.path.join(ROOT, "src/demo/hoverLit.ts")
MASK_TS = os.path.join(ROOT, "src/demo/hoverMasks.ts")

LO = 6.0    # 亮度提升低閾（0..255）：低過當「冇亮到」
HI = 18.0   # 高閾：夠亮就全開


def main():
    rects = json.load(open(RECTS, encoding="utf-8"))
    mts = open(MASK_TS, encoding="utf-8").read()
    masks = {
        m.group(1): (m.group(2), int(m.group(3)), int(m.group(4)), int(m.group(5)), int(m.group(6)))
        for m in re.finditer(r'(\w+): \{ src: "([^"]+)", x: (\d+), y: (\d+), w: (\d+), h: (\d+) \}', mts)
    }
    os.makedirs(OUTDIR, exist_ok=True)
    rows = []
    for zid, (x, y, w, h) in rects.items():
        O = cv2.imread(os.path.join(CROPS, f"{zid}.png"), cv2.IMREAD_COLOR).astype(np.float32)
        A = cv2.resize(cv2.imread(os.path.join(AI, f"{zid}.png"), cv2.IMREAD_COLOR), (w, h), interpolation=cv2.INTER_AREA).astype(np.float32)
        la = O.mean(axis=2)
        lb = A.mean(axis=2)
        sd = cv2.GaussianBlur(lb - la, (0, 0), 1.0)
        d = np.clip((sd - LO) / (HI - LO), 0, 1)
        d = d * d * (3 - 2 * d)
        # 剪影遮罩：由 hover_masks 貼回裁圖座標
        msrc, mx, my, mw, mh = masks[zid]
        mk = cv2.imread(os.path.join(ROOT, "public", msrc.lstrip("/")), cv2.IMREAD_UNCHANGED)
        ma = mk[:, :, 3] if mk.shape[2] == 4 else mk[:, :, 0]
        big = np.zeros((h, w), np.float32)
        sx0, sy0 = mx - x, my - y
        rx0, ry0 = max(0, sx0), max(0, sy0)
        rx1, ry1 = min(w, sx0 + mw), min(h, sy0 + mh)
        up = cv2.resize(ma, (mw, mh), interpolation=cv2.INTER_LINEAR).astype(np.float32) / 255.0
        big[ry0:ry1, rx0:rx1] = up[ry0 - sy0:ry1 - sy0, rx0 - sx0:rx1 - sx0]
        alpha = d * big
        alpha = cv2.GaussianBlur(alpha, (0, 0), 1.1)
        alpha = np.clip(alpha, 0, 1)
        rgba = np.zeros((h, w, 4), np.uint8)
        rgba[:, :, :3] = np.clip(A, 0, 255).astype(np.uint8)
        rgba[:, :, 3] = (alpha * 255).astype(np.uint8)
        out = os.path.join(OUTDIR, f"{zid}.webp")
        cv2.imwrite(out, rgba, [cv2.IMWRITE_WEBP_QUALITY, 92])
        rows.append((zid, f"/art/hover_lit/{zid}.webp", x, y, w, h))
        print(f"{zid:9s} {w:4d}×{h:4d} @ {x},{y}  {os.path.getsize(out)//1024}KB  cover {float((alpha>0.3).mean()):.2f}")
    lines = [
        "/**",
        " * WP-90：選中微高亮「AI 原位亮版」（方案 2）座標表（核心 2496×1440 座標）。",
        " * 由 `scripts/build-hover-lit.py` 生成；RGB＝AI 同構圖暖光微亮版，A＝剪影 × 實際提亮量。",
        " */",
        "export interface HoverLit { src: string; x: number; y: number; w: number; h: number }",
        "",
        "export const HOVER_LIT: Readonly<Record<string, HoverLit>> = {",
    ]
    for zid, src, x, y, w, h in rows:
        lines.append(f"  {zid}: {{ src: \"{src}\", x: {x}, y: {y}, w: {w}, h: {h} }},")
    lines += ["}", "", "export function hoverLitFor(id: string): HoverLit | null {", "  return HOVER_LIT[id] ?? null", "}", ""]
    open(TS_OUT, "w", encoding="utf-8").write("\n".join(lines))


if __name__ == "__main__":
    main()
