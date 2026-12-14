#!/usr/bin/env python3
"""WP-74：城市分層切片——空城底圖 + 17 棟帶投影 sprite。

從 `data/cityLayoutV3.json` 的 17 個 zone polygon 出發：
1. 空城底圖：polygon（向質心收 4%）反選做 inpaint，抹走建築只留地面／牆體。
2. 建築 sprite：polygon 外擴 PAD（保留投影與周邊過渡）裁出原像素，邊緣羽化。
3. 座標表寫入 stdout，貼入 `src/demo/citySplit.ts`。

用法：python3 scripts/gen-city-split.py
輸出：public/art/city_split/base_empty.webp、<id>.webp
"""
import json, os
import cv2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LAYOUT = os.path.join(ROOT, "data/cityLayoutV3.json")
OUTDIR = os.path.join(ROOT, "public/art/city_split")
PAD = 40          # sprite 外框留白（不全部填成不透明）
SHRINK = 0.04     # 抹除時向質心收，避免吃進鄰棟
BLUR = 0.8        # sprite 羽化半徑（硬邊，只留抗鋸齒）
# 只抽「獨立建築」；地形與城牆留在空城底圖，抽出來只會多一層重影。
SPLIT_IDS = ["gov", "drill", "market", "barrack", "workshop", "stable", "tavern", "house", "farm", "shrine", "academy", "pavilion"]
INPAINT_R = 6


def main():
    data = json.load(open(LAYOUT, encoding="utf-8"))
    art = data["art"]
    base = cv2.imread(os.path.join(ROOT, "public" + art["src"]))
    H, W = base.shape[:2]
    os.makedirs(OUTDIR, exist_ok=True)

    # ── 1. 空城底圖 ──
    # 抹除區必須「完全落在 sprite 不透明遮罩內」，否則多邊形之間的縫隙會露出 inpaint 糊塊。
    # 所以先用各建築的實心遮罩聯集做 erase，polygon 只用來定位。
    polys = []
    boxes = []
    for zone in data["zones"]:
        if zone["id"] not in SPLIT_IDS:
            continue
        poly = np.array(zone["polygon"], np.int32)
        xs, ys = poly[:, 0], poly[:, 1]
        x0 = max(0, int(xs.min()) - PAD); y0 = max(0, int(ys.min()) - PAD)
        x1 = min(W, int(xs.max()) + PAD); y1 = min(H, int(ys.max()) + PAD)
        polys.append(poly)
        boxes.append((x0, y0, x1, y1))
    erase = np.zeros((H, W), np.uint8)
    for poly, (x0, y0, x1, y1) in zip(polys, boxes):
        local = np.zeros((y1 - y0, x1 - x0), np.uint8)
        cv2.fillPoly(local, [poly - [x0, y0]], 255)
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25))
        local = cv2.dilate(local, kernel, iterations=1)
        local = cv2.GaussianBlur(local, (0, 0), BLUR)
        erase[y0:y1, x0:x1] = np.maximum(erase[y0:y1, x0:x1], (local > 250).astype(np.uint8) * 255)
    empty = cv2.inpaint(base, erase, INPAINT_R, cv2.INPAINT_TELEA)
    cv2.imwrite(os.path.join(OUTDIR, "base_empty.webp"), empty, [cv2.IMWRITE_WEBP_QUALITY, 88])
    print("base_empty.webp", empty.shape[1], empty.shape[0])

    # ── 1b. pano 版空城（4096×2000，核心置中偏移 margin/padTop）──
    pano_path = os.path.join(ROOT, "public/art/v3/city_full_base_v16_pano_4096x2000.jpg")
    MARGIN, PADTOP = 800, 280
    pano = cv2.imread(pano_path)
    if pano is None:
        print("pano missing", pano_path)
    else:
        pe = np.zeros(pano.shape[:2], np.uint8)
        for poly in polys:
            cv2.fillPoly(pe, [poly + [MARGIN, PADTOP]], 255)
        pano_empty = cv2.inpaint(pano, pe, INPAINT_R, cv2.INPAINT_TELEA)
        cv2.imwrite(os.path.join(OUTDIR, "base_empty_pano.webp"), pano_empty, [cv2.IMWRITE_WEBP_QUALITY, 88])
        print("base_empty_pano.webp", pano_empty.shape[1], pano_empty.shape[0])

    # ── 2. 建築 sprite ──
    table = {}
    zones_split = [z for z in data["zones"] if z["id"] in SPLIT_IDS]
    for zone, poly, (x0, y0, x1, y1) in zip(zones_split, polys, boxes):
        zid = zone["id"]
        crop = base[y0:y1, x0:x1]
        mask = np.zeros(crop.shape[:2], np.uint8)
        cv2.fillPoly(mask, [poly - [x0, y0]], 255)
        # 遮罩只比建築輪廓外擴 6px（帶投影尾巴），再羽化 8px——
        # 不能把整塊地面都填不透明，否則 hover 抬升會帶起「地面方塊」。
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25))
        mask = cv2.dilate(mask, kernel, iterations=1)
        mask = cv2.GaussianBlur(mask, (0, 0), BLUR)
        rgba = cv2.cvtColor(crop, cv2.COLOR_BGR2BGRA)
        rgba[:, :, 3] = mask
        cv2.imwrite(os.path.join(OUTDIR, f"{zid}.webp"), rgba, [cv2.IMWRITE_WEBP_QUALITY, 88])
        table[zid] = {"src": f"/art/city_split/{zid}.webp", "x": x0, "y": y0, "w": x1 - x0, "h": y1 - y0}
    print(json.dumps(table, indent=2))


if __name__ == "__main__":
    main()
