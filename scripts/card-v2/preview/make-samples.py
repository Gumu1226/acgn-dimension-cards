"""本机预览 5A。用装有 Pillow、NumPy、SciPy 的环境运行，不写回成卡库。

固定发布档和改版前的 Git 版本。缺少任一原件时中止，不下载或以压缩图替代。
"""
import hashlib
import io
import json
from pathlib import Path
import runpy
import shutil
import subprocess
import tempfile

from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
SITE = ROOT / 'outputs/受控验收/phase5a/site'
DESIGN = ROOT / 'docs/project/design/卡面改版'
FOIL = DESIGN / '特殊工艺'
MANIFEST = 'docs/project/design/角色卡资产/资产清单.json'
CURRENT = '64a8148315b093bb362ddaff11dc440841e13f53'
BEFORE = '714b61ad98dbe682d1ac468f7cfec2c9c6bdf216'
# 第四批各三张，覆盖夜景、亮底、暖调面部与暗调近景。前三批各选一对。
IDS = ['bgm-' + str(n) for n in (
    14557, 2353, 8539, 123758, 106926, 22079,
    10600, 13299, 102127, 12392, 10756, 14373,
)]


def blob(rev, path):
    return subprocess.check_output(['git', '--no-lazy-fetch', 'show', rev + ':' + path], cwd=ROOT)


def records(rev):
    return {a['卡号']: a for a in json.loads(blob(rev, MANIFEST))['跨作品成卡']}


def validated_front(row, rev):
    path = 'assets/card-prints/' + row['卡号'] + '/front.png'
    data = blob(rev, path)
    if row['front']['文件'] != path or hashlib.sha256(data).hexdigest() != row['front']['sha256']:
        raise ValueError('正面与清单不符 ' + path)
    with Image.open(io.BytesIO(data)) as im:
        if im.format != 'PNG' or im.size != (1000, 1400):
            raise ValueError('成卡格式或尺寸不符 ' + path)
        im.verify()
    return data


def snapshot_value(script, name):
    # 两份生成表均以 JSON 字面量导出。随成卡读取同一提交，避免工作区升版污染试样。
    marker = 'export const ' + name + ' = '
    if script.count(marker) != 1:
        raise ValueError('找不到唯一的发行表 ' + name)
    return json.JSONDecoder().raw_decode(script.partition(marker)[2].lstrip())[0]


def catalogue(current):
    draw = blob(CURRENT, 'src/data/pilot-draw.js').decode()
    works = {w['id']: w['name'] for w in snapshot_value(draw, 'pilotWorks')}
    cards = snapshot_value(draw, 'pilotCards')
    waves = snapshot_value(blob(CURRENT, 'src/data/trophy-index.js').decode(), 'trophyWaves')
    batches = [n for n, wave in enumerate(waves, 1) for _ in wave]
    if len(batches) != len(cards) or len(cards) != len(current):
        raise ValueError('发行批次、抽卡表与清单数量不符')
    data = {}
    for card, wave in zip(cards, batches):
        cid = card['id']
        row = current[cid]
        version = card.get('printRevision', 1)
        if (cid in data or version != row.get('成卡版本', 1)
                or card['bgmId'] != row['人物主编号'] or card['formId'] != row['形态']
                or card['name'] != row['姓名'] or card['works'] != row['作品']
                or card['rarity'] != row['稀有度']):
            raise ValueError('发行身份或版本与清单不符 ' + cid)
        data[cid] = dict(id=cid, name=card['name'], work=works[card['works'][0]],
                         rarity=card['rarity'], wave=wave, version=version)
    return data


def generate(work):
    # 全新工作区防止 finish.py 跳过同名旧输出。只安装定稿框与遮罩。
    for name in ('assets', 'plain', 'out'):
        (work / name).mkdir()
    for tier, tile in [('SSR', 'SSR纹理遮罩.png'), ('UR', 'UR星屑遮罩.png')]:
        shutil.copyfile(DESIGN / (tier + '框.png'), work / 'assets' / (tier + '框.png'))
        shutil.copyfile(FOIL / tile, work / 'assets' / tile)
        masks = work / 'out/masks' / tier
        masks.mkdir(parents=True)
        shutil.copyfile(FOIL / tile, masks / 'tile.png')

    finish = runpy.run_path(str(ROOT / 'scripts/card-v2/finish.py'))
    masks_for = runpy.run_path(str(FOIL / '生成工艺层.py'))['main']
    # 限定单进程，直接调用原脚本，避免在 Mac 同时启动所有核心的图像处理任务。
    finish['_init'](str(work))
    current, previous = records(CURRENT), records(BEFORE)
    data = catalogue(current)
    samples, silhouettes = [], {}
    for cid in IDS:
        c, row = data[cid], current[cid]
        tier, wave = c['rarity'], c['wave']
        version = c.pop('version')
        if tier not in ('SSR', 'UR') or not c['work']:
            raise ValueError('样卡档位或作品不符 ' + cid)
        published = validated_front(row, CURRENT)
        folder = work / 'out/cards' / cid
        folder.mkdir(parents=True)
        original, still = folder / 'original.png', folder / 'still.png'
        if wave == 4:
            if version != 1 or cid in previous:
                raise ValueError('禁止重复叠工艺 ' + cid)
            original.write_bytes(published)
            (work / 'plain' / (cid + '.png')).write_bytes(published)
            finish['one'](c)
            (work / '成卡' / cid / 'front.png').replace(still)
            c['originalLabel'] = '原卡'
        else:
            old = previous[cid]
            if (old.get('成卡版本', 1) >= version or
                    any(row[k] != old[k] for k in ('人物主编号', '形态', '稀有度', '未裁原图SHA256'))):
                raise ValueError('历史版本来源不符 ' + cid)
            original.write_bytes(validated_front(old, BEFORE))
            still.write_bytes(published)
            c['originalLabel'] = '改版前'
        c.update(original=f'cards/{cid}/original.png', still=f'cards/{cid}/still.png')

        # 同档共用框、四向法线、轮廓和铺满整卡的纹理。UR 细纹按每张静态成卡提取。
        with Image.open(still) as im:
            alpha = im.getchannel('A').tobytes()
        if wave == 4:
            with Image.open(original) as im:
                if alpha != im.getchannel('A').tobytes():
                    raise ValueError('叠层改变原卡轮廓 ' + cid)
        if tier not in silhouettes or tier == 'UR':
            shared = work / 'out/masks' / tier
            dest = shared if tier not in silhouettes else work / 'scratch'
            masks_for(tier.lower(), DESIGN / (tier + '框.png'), still, dest)
            if tier == 'UR':
                (dest / 'tex.png').replace(folder / 'tex.png')
                c['tex'] = f'cards/{cid}/tex.png'
        silhouettes.setdefault(tier, alpha)
        samples.append(c)
        print(f'{cid} {c["name"]} {tier} 第{wave}批 v{version} {c["originalLabel"]}', flush=True)

    script = 'window.SAMPLES = ' + json.dumps(samples, ensure_ascii=False, indent=2) + ';\n'
    (work / 'out/cards.js').write_text(script, encoding='utf-8')


if __name__ == '__main__':
    SITE.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='.samples-', dir=SITE) as tmp:
        work = Path(tmp)
        generate(work)
        out = work / 'out'
        for f in sorted(out.rglob('*.png')):
            target = SITE / f.relative_to(out)
            target.parent.mkdir(parents=True, exist_ok=True)
            f.replace(target)
        (out / 'cards.js').replace(SITE / 'cards.js')
