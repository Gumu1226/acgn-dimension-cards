import sys, numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
src, box, out = sys.argv[1], tuple(map(int,sys.argv[2].split(','))), sys.argv[3]
im = Image.open(src).convert('RGBA')
if 'nb' in src: im.putalpha(255)
im = im.crop(box).resize((1000,1400), Image.LANCZOS)
a = np.array(im).astype(float)
r,g,b,al = a[...,0],a[...,1],a[...,2],a[...,3]
green = (g > 110) & (g > r*1.3) & (g > b*1.3)
lab,_ = ndimage.label(green)
win = lab == lab[700,500]
win = ndimage.binary_fill_holes(win)
allg = (g > 120) & (g > r*1.5) & (g > b*1.5)
win_full = win.copy()
import os
if not os.environ.get('NOALL'): win = win | allg
# soft edge: dilate 2px then blur
soft = ndimage.binary_dilation(win, iterations=2)
m = np.array(Image.fromarray((soft*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))).astype(float)/255
al2 = al*(1-m)
# despill near window edge
edge = ndimage.binary_dilation(win, iterations=6) & ~win
spill = edge & (g > np.maximum(r,b))
a[...,1] = np.where(spill, np.maximum(r,b), g)
a[...,3] = al2
from PIL import ImageDraw
rm=Image.new('L',(1000,1400),0); ImageDraw.Draw(rm).rounded_rectangle((0,0,999,1399),radius=40,fill=255)
if not os.environ.get('NOROUND'): a[...,3]=np.minimum(a[...,3], np.array(rm))
Image.fromarray(a.clip(0,255).astype(np.uint8)).save(out)
ys,xs = np.where(win_full); print(out, 'window', xs.min(), ys.min(), xs.max(), ys.max())
