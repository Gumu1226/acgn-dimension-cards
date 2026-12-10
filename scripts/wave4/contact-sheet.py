"""把成卡正面拼成总览图，每页 50 张（10×5），卡下印卡号、档位和待看标记。

用法：python3 scripts/wave4/contact-sheet.py <输出目录> [每页张数] [只看待看]
读 <输出目录>/取景清单.csv 与 <输出目录>/成卡，写 <输出目录>/总览/第NN页.jpg。
加第三个参数 flagged 时只拼待看的卡。
"""
import csv, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

out = Path(sys.argv[1])
per = int(sys.argv[2]) if len(sys.argv) > 2 else 50
only_flagged = len(sys.argv) > 3 and sys.argv[3] == 'flagged'
rows = list(csv.DictReader(open(out / '取景清单.csv', encoding='utf-8-sig')))
rows = [r for r in rows if (out / '成卡' / r['永久卡号'] / 'front.png').exists() and (r['待看'] or not only_flagged)]
cols, tw, th, cap = 10, 200, 280, 34
font_paths = ['/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc', '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', '/System/Library/Fonts/PingFang.ttc',
              '/usr/share/fonts/truetype/wqy/wqy-microhei.ttc']
font = next((ImageFont.truetype(p, 13) for p in font_paths if Path(p).exists()), ImageFont.load_default())
(out / '总览').mkdir(exist_ok=True)
for page in range(0, len(rows), per):
    chunk = rows[page:page + per]
    lines = -(-len(chunk) // cols)
    sheet = Image.new('RGB', (cols * tw, lines * (th + cap)), '#2b2b2b')
    draw = ImageDraw.Draw(sheet)
    for i, r in enumerate(chunk):
        x, y = (i % cols) * tw, (i // cols) * (th + cap)
        card = Image.open(out / '成卡' / r['永久卡号'] / 'front.png').convert('RGBA')
        card.thumbnail((tw - 8, th - 8))
        sheet.paste(card, (x + 4, y + 4), card)
        num = page + i + 1
        draw.text((x + 4, y + th), f"{num} {r['永久卡号']} {r['档位']}", fill='#ffffff', font=font)
        if r['待看']:
            draw.text((x + 4, y + th + 16), r['待看'][:14], fill='#ffb347', font=font)
    sheet.save(out / '总览' / f'第{page // per + 1:02d}页.jpg', quality=82)
print(f"{len(rows)} 张，{-(-len(rows) // per)} 页 → {out / '总览'}")
