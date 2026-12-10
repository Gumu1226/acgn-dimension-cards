"""旧卡 SSR／UR 按原图＋原裁切框准备画面，供 render-front.mjs 用。

用法：python3 scripts/card-v2/prep-old.py <原图目录> <meta.json> <工作目录>
  meta.json：[{id, rarity, name, form, work, crop, size}]，由 src/data/pilot.js 导出。
  art.crop 多数是 [x, y, 宽, 高]，少数是 [x1, y1, x2, y2]。脚本两种都试，再加整张原图，
  与现有成卡的旧图窗 (42,42,958,1168) 比对，取最像的一种，然后居中裁成新图窗比例。
  2026-12-10 全量：[x,y,宽,高] 681 张，[x1,y1,x2,y2] 32 张，整张原图 62 张。
"""
import json, os, glob, sys
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
ASP = {'SSR': 930 / 1332, 'UR': 938 / 1327}
ROOT = os.path.join(os.path.dirname(__file__), '..', '..')


def cover(im, a):
    w, h = im.size
    if w / h > a:
        nw = round(h * a); return im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    nh = round(w / a); return im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))


def small(im):
    return np.array(cover(im, 920 / 1126).convert('L').resize((46, 56))).astype(float)


def main(src, meta_path, work):
    meta = json.load(open(meta_path))
    files = {os.path.basename(p).split('.')[0]: p for p in glob.glob(os.path.join(src, '*'))}
    os.makedirs(os.path.join(work, 'art'), exist_ok=True)
    out = []
    for c in meta:
        im = Image.open(files[c['id']]).convert('RGB'); W, H = im.size
        ref = small(Image.open(os.path.join(ROOT, 'assets/card-prints', c['id'], 'front.png')).convert('RGB').crop((42, 42, 958, 1168)))
        cands = {'nocrop': (0, 0, W, H)}
        if c.get('crop'):
            x, y, a, b = c['crop']
            if x + a <= W + 2 and y + b <= H + 2 and a > 0 and b > 0: cands['xywh'] = (x, y, min(W, x + a), min(H, y + b))
            if a > x and b > y and a <= W + 2 and b <= H + 2: cands['xyxy'] = (x, y, min(W, a), min(H, b))
        best = min(cands, key=lambda k: ((small(im.crop(cands[k])) - ref) ** 2).mean())
        cover(im.crop(cands[best]), ASP[c['rarity']]).save(os.path.join(work, 'art', c['id'] + '.webp'), quality=92)
        out.append({k: c[k] for k in ('id', 'rarity', 'name', 'form', 'work')})
    json.dump(out, open(os.path.join(work, 'sample.json'), 'w'), ensure_ascii=False)


if __name__ == '__main__':
    main(*sys.argv[1:4])
