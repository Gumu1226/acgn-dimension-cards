"""给 SSR／UR 新卡面正面叠静态工艺层（光固定在左上），出成卡 PNG。

用法：python3 scripts/card-v2/finish.py <工作目录>
  读 <工作目录>/sample.json、plain/<id>.png、assets/{SSR框,UR框,SSR纹理遮罩,UR星屑遮罩}.png
  写 <工作目录>/成卡/<id>/front.png
遮罩算法照搬 docs/project/design/卡面改版/特殊工艺/生成工艺层.py；叠法按该目录 README 的图层顺序，
动态的光源移动在静态图里固定为「光在左上」，强度比样页略低，免得压人物。
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

W, H = 1000, 1400


def iso_lines(phase, width=0.8):
    gx, gy = np.gradient(phase, axis=1), np.gradient(phase, axis=0)
    gm = np.hypot(gx, gy) + 1e-6
    return np.clip(1 - np.abs(phase - np.round(phase)) / gm / width, 0, 1)


def frame_masks(tier, path):
    f = np.array(Image.open(path).convert('RGBA').resize((W, H), Image.LANCZOS)).astype(float)
    r, g, b, a = (f[..., i] for i in range(4))
    a /= 255
    lum = (0.3 * r + 0.59 * g + 0.11 * b) / 255
    sat = (np.max(f[..., :3], 2) - np.min(f[..., :3], 2)) / (np.max(f[..., :3], 2) + 1)
    foil = np.clip((lum * 255 - 70) / 140, 0, 1) if tier == 'SSR' else \
        np.clip(0.25 + 0.9 * sat + 0.4 * np.clip((lum * 255 - 90) / 120, 0, 1), 0, 1)
    s = W / 500
    h = ndimage.gaussian_filter(lum * a, 1.0 * s) + 0.6 * ndimage.gaussian_filter(a, 2.5 * s) if tier == 'SSR' \
        else ndimage.gaussian_filter(a, 1.5 * s)
    gx, gy = ndimage.sobel(h, 1), ndimage.sobel(h, 0)
    k = np.percentile(np.abs(np.r_[gx.ravel(), gy.ravel()]), 99) + 1e-6
    n = {name: np.clip(v / k, 0, 1) for name, v in (('L', -gx), ('R', gx), ('U', -gy), ('D', gy))}
    etch = None
    if tier == 'SSR':
        lab, _ = ndimage.label(a < 0.1)
        d = ndimage.distance_transform_edt(lab != lab[H // 2, W // 2])
        etch = iso_lines(d / (2.2 * s), 0.6) * a
    return a * foil, n, etch


def tiled(path, px):
    m = Image.open(path).convert('RGBA').getchannel('A').resize((px, px), Image.LANCZOS)
    t = np.tile(np.array(m).astype(float) / 255, (H // px + 1, W // px + 1))
    return t[:H, :W]


def ur_tex(card_rgb, sil):
    s = W / 500
    L = card_rgb @ np.array([0.3, 0.59, 0.11])
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    lines = iso_lines(ndimage.gaussian_filter(L, 5 * s) * 14 + (xx * 0.6 + yy * 0.8) / (9.0 * s), 0.9)
    Lf = ndimage.gaussian_filter(L, 1.0 * s)
    e = np.hypot(ndimage.sobel(Lf, 1), ndimage.sobel(Lf, 0))
    e = np.clip(e / np.percentile(e, 98) - 0.3, 0, 1)
    return np.clip(lines * 0.85 + e * 0.5, 0, 1) * sil


def rainbow():
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    t = (xx / W * 0.7 + yy / H * 0.5) * 2 * np.pi
    return np.stack([0.5 + 0.5 * np.cos(t), 0.5 + 0.5 * np.cos(t - 2.1), 0.5 + 0.5 * np.cos(t - 4.2)], -1) * 0.6 + 0.4


def dodge(base, col, amt):
    return base + (np.clip(base / np.maximum(1 - col * 0.85, 0.15), 0, 1) - base) * amt[..., None]


def overlay(base, col, amt):
    o = np.where(base < .5, 2 * base * col, 1 - 2 * (1 - base) * (1 - col))
    return base + (o - base) * amt[..., None]


_G = {}


def _init(work):
    A = os.path.join(work, 'assets')
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    _G.update(work=work, masks={t: frame_masks(t, f'{A}/{t}框.png') for t in ('SSR', 'UR')},
              tile={'SSR': tiled(f'{A}/SSR纹理遮罩.png', 425), 'UR': tiled(f'{A}/UR星屑遮罩.png', 550)},
              glare=np.clip(1 - np.hypot(xx / W - 0.18, yy / H - 0.12) / 0.75, 0, 1) ** 2, rb=rainbow())


def one(c):
    work, tile, glare = _G['work'], _G['tile'], _G['glare']
    gold = np.array([0.95, 0.78, 0.45])
    out = os.path.join(work, '成卡', c['id'])
    if os.path.exists(f'{out}/front.png'):
        return 0
    os.makedirs(out, exist_ok=True)
    im = np.array(Image.open(os.path.join(work, 'plain', c['id'] + '.png')).convert('RGBA')).astype(float) / 255
    rgb, sil = im[..., :3], im[..., 3]
    foil, n, etch = _G['masks'][c['rarity']]
    if c['rarity'] == 'SSR':
        rgb = dodge(rgb, np.broadcast_to(gold, rgb.shape) * (0.6 + 0.4 * glare[..., None]), foil * 0.35)
        rgb = rgb + (gold - rgb) * (tile['SSR'] * sil * 0.16)[..., None]
        rgb = overlay(rgb, np.ones(3) * 0.5 + 0.5 * (etch[..., None] > .5), etch * 0.25)
    else:
        rb = _G['rb']
        rgb = dodge(rgb, rb, foil * 0.4)
        rgb = dodge(rgb, rb, ur_tex(rgb, sil) * 0.75 * 0.22)
        rgb = dodge(rgb, np.ones_like(rgb), tile['UR'] * sil * 0.22)
    # 浮雕：光在左上，左／上棱亮，右／下棱暗
    rgb = overlay(rgb, np.ones_like(rgb), (n['L'] + n['U']) * 0.5 * 0.6)
    rgb = rgb * (1 - ((n['R'] + n['D']) * 0.5 * 0.35)[..., None])
    rgb = overlay(rgb, np.ones_like(rgb), glare * sil * 0.18)
    res = np.dstack([np.clip(rgb, 0, 1), sil])
    Image.fromarray((res * 255).round().astype(np.uint8)).save(f'{out}/front.png', optimize=True)
    return 1


def main(work):
    from multiprocessing import Pool
    work = os.path.abspath(work)
    cards = json.load(open(os.path.join(work, 'sample.json')))
    todo = [c for c in cards if not os.path.exists(os.path.join(work, '成卡', c['id'], 'front.png'))]
    with Pool(os.cpu_count(), _init, (work,)) as pool:
        made = sum(pool.imap_unordered(one, todo))
    print(f'叠工艺层 {made} 张，共 {len(cards)} 张')


if __name__ == '__main__':
    main(sys.argv[1])
