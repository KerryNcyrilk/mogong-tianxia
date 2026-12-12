#!/usr/bin/env python3
"""
WP-61B：戰場精靈 PNG → WebP 瘦身。

背景：出征黑幕「兵馬整備 xx%」是逐張真實載圖，原先 22 張 1024×768 無損 PNG
（我方 14、敵方 7、沙場底圖 1）合計約 18MB。首次冷啟動（無 HTTP 快取）在慢速
寬頻上要幾分鐘，玩家會以為卡死。

本工具把同一批素材轉成 q90 WebP（alpha 保留），實測單張由 600–900KB 降到
90–150KB，整批約 3MB，畫面無可見損失。

用法：python3 scripts/optimize-battle-art.py
輸出：public/art/sprites/*_2x.webp、public/art/fields/sand_field_1536x1024.webp
      原 PNG 一律保留（其他工具／舊存檔仍可能引用）。
"""
from __future__ import annotations

import sys
from pathlib import Path

try:
    from PIL import Image
except ImportError:  # pragma: no cover
    sys.exit("需要 Pillow：pip install pillow")

ROOT = Path(__file__).resolve().parent.parent
SPRITES = ROOT / "public" / "art" / "sprites"
FIELDS = ROOT / "public" / "art" / "fields"

QUALITY = 90
METHOD = 6


def convert(src: Path, dst: Path) -> tuple[int, int, tuple[int, int]]:
    before = src.stat().st_size
    image = Image.open(src)
    had_alpha = image.mode in ("RGBA", "LA") or "transparency" in image.info
    image = image.convert("RGBA" if had_alpha else "RGB")
    dst.parent.mkdir(parents=True, exist_ok=True)
    image.save(dst, "WEBP", quality=QUALITY, method=METHOD)
    return before, dst.stat().st_size, image.size


def main() -> int:
    targets: list[tuple[Path, Path]] = []
    for png in sorted(SPRITES.glob("ally_*.png")) + sorted(SPRITES.glob("foe_*.png")):
        targets.append((png, png.with_name(png.stem + "_2x.webp")))
    sand = FIELDS / "sand_field_1536x1024.png"
    if sand.exists():
        targets.append((sand, sand.with_suffix(".webp")))

    if not targets:
        sys.exit("找不到來源 PNG")

    total_before = total_after = 0
    for src, dst in targets:
        before, after, size = convert(src, dst)
        total_before += before
        total_after += after
        print(f"{src.name:32s} {size[0]}x{size[1]}  {before/1024:7.0f}KB -> {after/1024:5.0f}KB  ({after/before:.0%})")

    print(f"\n合計 {len(targets)} 張：{total_before/1024/1024:.1f}MB -> {total_after/1024/1024:.1f}MB ({total_after/total_before:.0%})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
