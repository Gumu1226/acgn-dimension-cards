"""第四批制卡准备：读已验收原图，自动取景，生成卡位数据和待审清单。

用法（仓库根目录）：
  python3 scripts/wave4/prepare.py --raw <原图目录> --out <输出目录> \
      --accept <验收或已采用 CSV> [--accept ...] [--limit 100] [--ids bgm-1,bgm-2]

原图目录里的文件名是永久卡号（bgm-123.jpg）。取景规则：
  1. 验收表有「校样裁切提示」框 [x, y, 宽, 高] 时，以该框为焦点。
  2. 否则用动漫脸检测（lbpcascade_animeface）找脸，按档位决定取多大。
  3. 都没有时取上方居中，并在清单里标「无脸无框」。
取景框按各档图窗的实际宽高比扩成最大可用框，卡面再按 object-fit: cover 填满。
"""
import argparse, csv, hashlib, json, os, re, sys, urllib.request
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[2]
data = root / 'docs/project/data'
design = root / 'docs/project/design'

# 各档图窗宽高比，由 card-faces.css 在 400px 卡宽下实测。
ASPECT = {'N': .9741, 'R': .9185, 'SR': .8406, 'SSR': .8026, 'UR': .8021}
# 窗口在 1000×1400 成卡里的像素高度，用于估算放大倍数。
WINDOW_PX = {'N': 851, 'R': 938, 'SR': 1143, 'SSR': 1153, 'UR': 1150}
# 有脸无框时，取景高度为脸高的倍数；None 表示整图（SSR/UR 要场景）。
FACE_SPAN = {'N': 3.2, 'R': 4.6, 'SR': 6.5, 'SSR': None, 'UR': None}
CASCADE = 'https://raw.githubusercontent.com/nagadomi/lbpcascade_animeface/master/lbpcascade_animeface.xml'


def read_csv(path):
    with open(path, encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f))


def load_scores():
    rows = read_csv(data / 'card-scores.csv')
    scores = {(r['人物主编号'], r['形态']): r for r in rows}
    for f in sorted((design / '配角入池评审').glob('*-六维初评.csv')):
        for r in read_csv(f):
            scores.setdefault((r['人物主编号'], r['形态']), {**r, '收藏档位': r['收藏档位'], '媒介': r['媒介']})
    return scores


def load_evidence():
    ev = {}
    for r in read_csv(design / '全池稀有度/已评.csv'):
        ev[(r['人物主编号'], r['形态'])] = {'表现': r['实际表现'], '定位': r['定位'], '出处': r['表现出处'], '作品': r['取分作品编号']}
    for f in sorted((design / '配角入池评审').glob('*-逐作依据.csv')):
        for r in read_csv(f):
            key = (r['人物主编号'], r['形态'])
            old = ev.get(key)
            if old and old['作品'] == r['作品编号']:
                continue
            if not old or r['作品编号']:
                ev.setdefault(key + (r['作品编号'],), {'表现': r['形象作用判定'], '定位': r['剧情定位'], '出处': r['表现出处'].split(' / ')[0], '作品': r['作品编号']})
    return ev


def normalise(row):
    """把 01 份验收表和找图工具的已采用表整理成同一套字段。"""
    card = row['永久卡号']
    if '校样原图' in row:  # 第四批 01 份逐卡验收
        hint = re.findall(r'\[(\d+),\s*(\d+),\s*(\d+),\s*(\d+)\]', row.get('校样裁切提示', ''))
        return dict(card=card, person=row['人物主编号'], name=row['角色名'], form=row['形态'], work=row['评分作品编号'],
                    rarity=row['收藏档位'], page=row['图源复核页面'] or row['回包图源页面'], original=row['图源复核直链'] or row['回包候选直链'],
                    kind=row['图像类型核实'] or row['回包图像类型自报'], credit=row.get('已核画师或发行方') or row['回包作者及权利方自报'],
                    edition=row['实际图稿版本核实'] or row['回包图稿版本自报'], hint=[int(v) for v in hint[-1]] if hint else None,
                    note=row.get('验收原因', ''))
    return dict(card=card, person=card.removeprefix('bgm-'), name=row['角色名'], form='通常形象', work='', rarity=row['收藏档位'],
                page=row['图源页面'], original=row['原图直链'], kind=row['图像类型'], credit=row['作者或发布方'],
                edition='', hint=None, note=row.get('备注', ''))


def face_detector(cache):
    import cv2
    xml = cache / 'animeface.xml'
    if not xml.exists():
        xml.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(CASCADE, xml)
    cascade = cv2.CascadeClassifier(str(xml))

    def faces(path):
        img = cv2.imread(str(path))
        if img is None:  # webp 等 OpenCV 读不了时改用 Pillow
            import numpy as np
            img = cv2.cvtColor(np.array(Image.open(path).convert('RGB')), cv2.COLOR_RGB2BGR)
        gray = cv2.equalizeHist(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY))
        side = min(gray.shape)
        found = cascade.detectMultiScale(gray, scaleFactor=1.08, minNeighbors=4, minSize=(max(16, side // 14),) * 2)
        return sorted(([int(v) for v in f] for f in found), key=lambda f: -f[2] * f[3])
    return faces


def fit_box(cx, cy, h, aspect, W, H):
    """以 (cx, cy) 为中心取给定高度、给定宽高比的框，超出原图时先缩小再平移。"""
    h = min(h, H, W / aspect)
    w = h * aspect
    x = min(max(cx - w / 2, 0), W - w)
    y = min(max(cy - h / 2, 0), H - h)
    return [round(x), round(y), round(x + w), round(y + h)]


def choose_crop(size, rarity, hint, faces):
    W, H = size
    a = ASPECT[rarity]
    flags = []
    if hint:
        # 验收表的提示框写作 [x, y, 宽, 高]，按 5:7 卡面估的。
        x1, y1, x2, y2 = hint[0], hint[1], hint[0] + hint[2], hint[1] + hint[3]
        x1, y1, x2, y2 = max(0, x1), max(0, y1), min(W, x2), min(H, y2)
        hw, hh = x2 - x1, y2 - y1
        h = max(hh, hw / a)
        box = fit_box((x1 + x2) / 2, (y1 + y2) / 2, h, a, W, H)
        # 提示框比图窗更窄或更宽时，cover 会裁掉提示框的一部分。
        lost = 1 - ((min(box[2], x2) - max(box[0], x1)) * (min(box[3], y2) - max(box[1], y1))) / (hw * hh)
        if lost > .12:
            flags.append(f'提示框被裁{lost:.0%}')
        return box, '提示框', flags
    # 竖长全身图上，脸检测常把衣服花纹误认成脸；脸落在下半部时改取上方。
    if faces and H > 1.4 * W and faces[0][1] + faces[0][3] / 2 > .4 * H:
        faces = []
    if faces:
        fx, fy, fw, fh = faces[0]
        span = FACE_SPAN[rarity]
        if span is None:
            h = H
        else:
            h = fh * span
        # 脸放在取景框上方约 35% 处。
        cy = fy + fh / 2 + h * .15
        box = fit_box(fx + fw / 2, cy, h, a, W, H)
        if len(faces) > 1 and faces[1][2] > faces[0][2] * .7:
            flags.append('多张脸')
        return box, '脸检测', flags
    flags.append('无脸无框')
    # 宽图取全高；竖长图框高受宽度限制，要贴着顶部取，不能按全高居中。
    h = min(H, W / a)
    return fit_box(W / 2, h / 2, h, a, W, H), '上方居中', flags


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--raw', required=True, type=Path)
    ap.add_argument('--out', required=True, type=Path)
    ap.add_argument('--accept', action='append', required=True, type=Path)
    ap.add_argument('--limit', type=int)
    ap.add_argument('--ids')
    ap.add_argument('--override', type=Path, help='手动取景表：永久卡号,x1,y1,x2,y2（看总览后只填有问题的卡）')
    args = ap.parse_args()

    files = {p.stem: p for p in args.raw.iterdir() if p.suffix.lower() in ('.jpg', '.jpeg', '.png', '.webp', '.gif')}
    rows, seen = [], set()
    for path in args.accept:
        for r in read_csv(path):
            if r.get('验收结论', '可进制卡校样') != '可进制卡校样' or r['永久卡号'] in seen:
                continue
            if r['永久卡号'] in files:
                seen.add(r['永久卡号'])
                rows.append(normalise(r))
    if args.ids:
        want = args.ids.split(',')
        rows = [r for r in rows if r['card'] in want]
    rows = rows[:args.limit] if args.limit else rows

    scores, evidence = load_scores(), load_evidence()
    works = {r['Bangumi 编号']: r for r in read_csv(data / 'works.csv')}
    faces = face_detector(args.out / '.cache')
    crops = args.out / '卡图'
    crops.mkdir(parents=True, exist_ok=True)

    manual = {}
    if args.override and args.override.exists():
        manual = {r['永久卡号']: [int(r[k]) for k in ('x1', 'y1', 'x2', 'y2')] for r in read_csv(args.override)}
    cards, report = [], []
    for r in rows:
        s = scores.get((r['person'], r['form']))
        flags = []
        if not s:
            report.append({**r, 'flags': '缺六维'}); continue
        if s['收藏档位'] != r['rarity']:
            flags.append(f"档位不符(表{s['收藏档位']})")
        work_id = r['work'] or s['评分作品编号']
        if r['work'] and r['work'] != s['评分作品编号']:
            flags.append('评分作品不符')
        ev = evidence.get((r['person'], r['form'])) or evidence.get((r['person'], r['form'], work_id)) or {}
        work = works.get(work_id, {})
        src = files[r['card']]
        im = Image.open(src)
        im.load()
        im = im.convert('RGB')
        if r['card'] in manual:
            x1, y1, x2, y2 = manual[r['card']]
            box, method, crop_flags = fit_box((x1 + x2) / 2, (y1 + y2) / 2, y2 - y1, ASPECT[r['rarity']], *im.size), '手动', []
        else:
            box, method, crop_flags = choose_crop(im.size, r['rarity'], r['hint'], faces(src))
        flags += crop_flags
        bw, bh = box[2] - box[0], box[3] - box[1]
        scale = WINDOW_PX[r['rarity']] / bh
        if scale > 3.2:
            flags.append(f'放大{scale:.1f}倍')
        im.crop(tuple(box)).save(crops / f"{r['card']}.webp", quality=92, method=4)
        sha = hashlib.sha256(src.read_bytes()).hexdigest()
        card = {
            'id': r['card'], 'characterId': r['card'], 'formId': 'base' if r['form'] == '通常形象' else r['form'],
            'bgmId': r['person'], 'slot': r['person'], 'name': s.get('角色') or r['name'], 'group': s['媒介'], 'rarity': r['rarity'],
            'works': [work_id], 'title': '作品片段', 'description': ev.get('表现', ''), 'location': ev.get('定位', ''),
            'popularity': float(s['人气']), 'source': ev.get('出处', ''), 'printOrigin': '第四批1000人制卡',
            'art': {'title': f"{s.get('角色') or r['name']} · {r['edition'] or s['评分作品版本']}", 'kind': r['kind'], 'credit': r['credit'],
                    'page': r['page'], 'original': r['original'], 'edition': r['form'], 'alt': f"{s.get('角色') or r['name']} · {r['form']}",
                    'size': list(im.size), 'crop': [box[0], box[1], bw, bh], 'sha256': sha},
        }
        cards.append({'card': card, 'scores': {k: (float(s[k]) if k == '人气' else int(float(s[k]))) for k in ('战力', '智略', '共情', '人气', '幸运', '魅力')},
                      'work': {'id': work_id, 'short': s['评分作品版本'], 'name': s['评分作品版本'], 'medium': s['媒介'],
                               'english': work.get('原名', ''), 'source': work.get('作品条目链接', '')}})
        report.append({**r, 'method': method, 'box': box, 'size': im.size, 'scale': round(scale, 2), 'flags': '；'.join(flags)})

    (args.out / 'cards.json').write_text(json.dumps(cards, ensure_ascii=False, indent=1), encoding='utf-8')
    with open(args.out / '取景清单.csv', 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f)
        w.writerow(['永久卡号', '角色', '档位', '原图尺寸', '取景方式', '取景框x1y1x2y2', '放大倍数', '待看'])
        for r in report:
            w.writerow([r['card'], r['name'], r['rarity'], '×'.join(map(str, r.get('size', ''))), r.get('method', ''),
                        json.dumps(r.get('box', '')), r.get('scale', ''), r['flags']])
    flagged = sum(1 for r in report if r['flags'])
    print(f'取景 {len(cards)} 张，待看 {flagged} 张，清单：{args.out / "取景清单.csv"}')


if __name__ == '__main__':
    main()
