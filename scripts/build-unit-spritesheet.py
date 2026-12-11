#!/usr/bin/env python3
"""
WP-61A 離線批次去黑底切圖工具。

輸入：純黑底（#000000）的 6×5 網格原圖（欄＝幀、列＝動作；美術後補稿）。
輸出：`<code>.png`（RGBA，統一格徑，已 Trim＋1px Extrude）＋ `<code>.json`（PixiJS Spritesheet 格式）。

用法：
    python3 scripts/build-unit-spritesheet.py --input art_src/ally_blade.png --code ally_blade
    python3 scripts/build-unit-spritesheet.py --input art_src/*.png --out-dir public/art/units/spritesheets

去黑底算法（unpremultiply）：
    原像素 = 物件色 × a + 黑 × (1-a)，故 a ≈ 亮度上限；再把 RGB 除以 a 還原真實色，
    這樣抗鋸齒邊緣保留半透明，又不會留下一圈黑邊（黑底素材最常見的瑕疵）。

格徑統一：
    逐格 Trim 到內容邊界後，取全圖最大寬高 + 2px（每邊 1px Extrude），
    所有格以「水平居中、底部對齊」放入同一格徑，令序列幀播放時腳底不浮動。
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from PIL import Image

COLS = 6
ROWS = 5
# 與 src/combat/spriteRig/unitSpriteManifest.ts 的 SQUAD_ANIM 對齊。
ANIM_ROWS = {
    "idle": (0, 4),
    "move": (1, 6),
    "attack": (2, 6),
    "hit": (3, 2),
    "die": (4, 4),
}


def unpremultiply_black(image: Image.Image, threshold: int = 6) -> Image.Image:
    """把黑底圖轉成帶半透明邊緣的 RGBA。"""
    src = image.convert("RGB")
    dst = Image.new("RGBA", src.size)
    src_px = src.load()
    dst_px = dst.load()
    width, height = src.size
    for y in range(height):
        for x in range(width):
            r, g, b = src_px[x, y]
            alpha = max(r, g, b)
            if alpha <= threshold:
                dst_px[x, y] = (0, 0, 0, 0)
                continue
            scale = 255.0 / alpha
            dst_px[x, y] = (
                min(255, int(r * scale)),
                min(255, int(g * scale)),
                min(255, int(b * scale)),
                alpha,
            )
    return dst


def trim_alpha(image: Image.Image) -> Image.Image:
    box = image.getbbox()
    if not box:
        return image
    return image.crop(box)


def extrude(image: Image.Image, pad: int = 1) -> Image.Image:
    """把邊緣像素向外複製 pad 像素，防 WebGL 取樣溢出（texture bleeding）。"""
    width, height = image.size
    out = Image.new("RGBA", (width + pad * 2, height + pad * 2))
    out.paste(image, (pad, pad))
    # 上下左右各複製一行／列，四角沿用角落像素。
    for x in range(width):
        out.putpixel((x + pad, 0), image.getpixel((x, 0)))
        out.putpixel((x + pad, height + pad - 1), image.getpixel((x, height - 1)))
    for y in range(height):
        out.putpixel((0, y + pad), image.getpixel((0, y)))
        out.putpixel((width + pad - 1, y + pad), image.getpixel((width - 1, y)))
    for corner, source in (
        ((0, 0), (0, 0)),
        ((width + pad - 1, 0), (width - 1, 0)),
        ((0, height + pad - 1), (0, height - 1)),
        ((width + pad - 1, height + pad - 1), (width - 1, height - 1)),
    ):
        px = image.getpixel(source)
        for dx in range(pad):
            for dy in range(pad):
                out.putpixel((corner[0] + dx, corner[1] + dy), px)
    return out


def build(source: Path, code: str, out_dir: Path, threshold: int) -> dict:
    image = Image.open(source)
    sheet = unpremultiply_black(image, threshold)
    cell_w = image.width // COLS
    cell_h = image.height // ROWS
    if cell_w <= 0 or cell_h <= 0:
        raise SystemExit(f"原圖過小：{source} {image.size}")

    trimmed: dict[str, Image.Image] = {}
    for state, (row, count) in ANIM_ROWS.items():
        for index in range(count):
            box = (index * cell_w, row * cell_h, (index + 1) * cell_w, (row + 1) * cell_h)
            piece = trim_alpha(sheet.crop(box))
            if piece.getbbox() is None:
                raise SystemExit(f"{source} 第 R{row}C{index} 格為空，無法輸出完整序列")
            trimmed[f"r{row}c{index}"] = piece

    max_w = max(piece.width for piece in trimmed.values()) + 2
    max_h = max(piece.height for piece in trimmed.values()) + 2
    atlas = Image.new("RGBA", (max_w * COLS, max_h * len(ANIM_ROWS)), (0, 0, 0, 0))

    frames: dict[str, dict] = {}
    for key, piece in trimmed.items():
        row = int(key.split("c")[0][1:])
        col = int(key.split("c")[1])
        padded = extrude(piece, 1)
        # 水平居中、底部對齊：站立幀不會浮起，攻擊前傾也不會整體位移。
        ox = (max_w - padded.width) // 2
        oy = max_h - padded.height
        atlas.paste(padded, (col * max_w + ox, row * max_h + oy), padded)
        frames[key] = {
            "frame": {"x": col * max_w + ox, "y": row * max_h + oy, "w": padded.width, "h": padded.height},
            "rotated": False,
            "trimmed": True,
            "spriteSourceSize": {"x": ox, "y": oy, "w": padded.width, "h": padded.height},
            "sourceSize": {"w": max_w, "h": max_h},
        }

    out_dir.mkdir(parents=True, exist_ok=True)
    png_path = out_dir / f"{code}.png"
    atlas.save(png_path, "PNG")

    payload = {
        "frames": frames,
        "meta": {
            "app": "mogong-build-unit-spritesheet",
            "version": "1.0",
            "image": f"{code}.png",
            "format": "RGBA8888",
            "size": {"w": atlas.width, "h": atlas.height},
            "scale": "1",
            "grid": {"cols": COLS, "rows": ROWS},
            "cell": {"w": max_w, "h": max_h},
        },
    }
    json_path = out_dir / f"{code}.json"
    json_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return {"code": code, "frames": len(frames), "cell": [max_w, max_h], "png": str(png_path), "json": str(json_path)}


def main() -> None:
    parser = argparse.ArgumentParser(description="WP-61A 七兵種 Sprite Sheet 去黑底切圖")
    parser.add_argument("--input", nargs="+", required=True, help="原圖路徑（可多張）")
    parser.add_argument("--out-dir", default="public/art/units/spritesheets", help="輸出目錄")
    parser.add_argument("--code", default=None, help="單張輸入時的兵種代碼（預設取檔名）")
    parser.add_argument("--threshold", type=int, default=6, help="低於此亮度視為全透明（0-255）")
    args = parser.parse_args()

    out_dir = Path(args.out_dir)
    results = []
    for raw in args.input:
        source = Path(raw)
        if not source.exists():
            raise SystemExit(f"找不到原圖：{source}")
        code = args.code if args.code and len(args.input) == 1 else source.stem
        results.append(build(source, code, out_dir, args.threshold))

    for item in results:
        print(f"[ok] {item['code']}: {item['frames']} 幀，單格 {item['cell'][0]}×{item['cell'][1]} → {item['png']}")
    print(f"完成 {len(results)} 張；JSON 與 PNG 已寫入 {out_dir}")


if __name__ == "__main__":
    main()
