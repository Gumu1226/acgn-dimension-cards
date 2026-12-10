"""SSR／UR 特殊工艺层生成（2026-12-10 定稿方向）。

用法：python3 生成工艺层.py <档位 ssr|ur> <框.png> <成卡正面.png> <输出目录>
输出（与成卡同尺寸的白色＋alpha 遮罩 PNG）：
  foil.png        框上的箔片区域（SSR 按亮度，UR 按饱和度）
  nL/nR/nU/nD.png 框浮雕四向法线，游戏内按光源方向调透明度
  etch.png        仅 SSR：框上平行刻线
  tex.png         仅 UR：顺插画明暗等高线的细纹（每张卡不同）
  sil.png         整卡轮廓，用来把平铺纹理裁到卡内
平铺纹理（SSR 装饰格纹、UR 细星屑）用 tile_mask() 转成遮罩，不随卡变化。
"""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage


def save_mask(m, path):
    h, w = m.shape
    rgba = np.zeros((h, w, 4), np.uint8)
    rgba[..., :3] = 255
    rgba[..., 3] = (np.clip(m, 0, 1) * 255).astype(np.uint8)
    Image.fromarray(rgba).save(path, optimize=True)


def iso_lines(phase, width=0.8):
    gx, gy = np.gradient(phase, axis=1), np.gradient(phase, axis=0)
    gm = np.hypot(gx, gy) + 1e-6
    return np.clip(1 - np.abs(phase - np.round(phase)) / gm / width, 0, 1)


def tile_mask(src, out, size=512, mirror=False):
    """灰度纹理图 → 可平铺遮罩。mirror=True 时左右、上下各镜像一次以消除接缝。"""
    a = np.array(Image.open(src).convert('L'))
    if mirror:
        a = np.concatenate([a, a[:, ::-1]], 1)
        a = np.concatenate([a, a[::-1]], 0)
    a = np.array(Image.fromarray(a).resize((size, size), Image.LANCZOS)).astype(float)
    lo, hi = np.percentile(a, 5), np.percentile(a, 99.7)
    save_mask((a - lo) / (hi - lo + 1e-6), out)


def main(tier, frame_path, card_path, out):
    os.makedirs(out, exist_ok=True)
    card = Image.open(card_path).convert('RGBA')
    W, H = card.size
    f = np.array(Image.open(frame_path).convert('RGBA').resize((W, H), Image.LANCZOS)).astype(float)
    r, g, b, a = (f[..., i] for i in range(4))
    a /= 255
    lum = (0.3 * r + 0.59 * g + 0.11 * b) / 255
    sat = (np.max(f[..., :3], 2) - np.min(f[..., :3], 2)) / (np.max(f[..., :3], 2) + 1)
    if tier == 'ssr':
        foil = np.clip((lum * 255 - 70) / 140, 0, 1)
    else:
        foil = np.clip(0.25 + 0.9 * sat + 0.4 * np.clip((lum * 255 - 90) / 120, 0, 1), 0, 1)
    save_mask(a * foil, f'{out}/foil.png')

    # 框浮雕：SSR 用亮度起伏＋框体，UR 只用框体轮廓
    s = W / 500
    h = ndimage.gaussian_filter(lum * a, 1.0 * s) + 0.6 * ndimage.gaussian_filter(a, 2.5 * s) if tier == 'ssr' \
        else ndimage.gaussian_filter(a, 1.5 * s)
    gx, gy = ndimage.sobel(h, 1), ndimage.sobel(h, 0)
    k = np.percentile(np.abs(np.r_[gx.ravel(), gy.ravel()]), 99) + 1e-6
    for name, v in (('L', -gx), ('R', gx), ('U', -gy), ('D', gy)):
        save_mask(np.clip(v / k, 0, 1), f'{out}/n{name}.png')

    sil = np.array(card)[..., 3] / 255
    save_mask(sil, f'{out}/sil.png')
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    if tier == 'ssr':
        lab, _ = ndimage.label(a < 0.1)
        d = ndimage.distance_transform_edt(lab != lab[H // 2, W // 2])
        save_mask(iso_lines(d / (2.2 * s), 0.6) * a, f'{out}/etch.png')
    else:
        im = np.array(card.convert('RGB')).astype(float) / 255
        L = 0.3 * im[..., 0] + 0.59 * im[..., 1] + 0.11 * im[..., 2]
        lines = iso_lines(ndimage.gaussian_filter(L, 5 * s) * 14 + (xx * 0.6 + yy * 0.8) / (9.0 * s), 0.9)
        Lf = ndimage.gaussian_filter(L, 1.0 * s)
        e = np.hypot(ndimage.sobel(Lf, 1), ndimage.sobel(Lf, 0))
        e = np.clip(e / np.percentile(e, 98) - 0.3, 0, 1)
        save_mask(np.clip(lines * 0.85 + e * 0.5, 0, 1) * sil, f'{out}/tex.png')


if __name__ == '__main__':
    main(*sys.argv[1:5])
