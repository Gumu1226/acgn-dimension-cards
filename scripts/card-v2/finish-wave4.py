"""第五阶段 5B。用 5A 的 Python 环境运行，默认只生成和核验，--install 后才落到稀疏检出。

只读取基线 v1 正面。禁止联网补取，禁止覆盖已有文件，不改版本、资产清单和 Git 索引。
"""
import argparse
from collections import Counter
from concurrent.futures import ProcessPoolExecutor, as_completed
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import warnings

sys.dont_write_bytecode = True
from PIL import Image
import finish

ROOT = Path(__file__).resolve().parents[2]
BASE = '64a8148315b093bb362ddaff11dc440841e13f53'
OUTPUT = ROOT / 'outputs/受控验收/phase5b'
PROOFS = ROOT / 'outputs/受控验收/phase5a/site/cards'
SAMPLES = {'bgm-' + str(n) for n in (14557, 2353, 8539, 123758, 106926, 22079)}
MASTERS = ROOT / 'assets/card-prints'
MANIFEST = 'docs/project/design/角色卡资产/资产清单.json'
WAVE = 'src/data/pilot-wave4.js'
EXPECT = Counter(SSR=187, UR=59)


def check(ok, reason):
    if not ok:
        raise ValueError(reason)


def git(*args):
    return subprocess.check_output(['git', '--no-lazy-fetch', *args], cwd=ROOT,
                                   env={**os.environ, 'GIT_OPTIONAL_LOCKS': '0'})


def baseline(name):
    return git('cat-file', 'blob', BASE + ':' + name)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def targets():
    # 名册已随 5B 升版，复验仍从批准时的 v1 数据和图层起算。
    check(baseline('scripts/card-v2/finish.py') == (ROOT / 'scripts/card-v2/finish.py').read_bytes(),
          '静态工艺算法与 5A 不同')
    source = baseline(WAVE).decode('utf-8')
    entries = source.partition('export const waveFourCards = [\n')[2].partition('\n];')[0]
    cards = [json.loads(line.strip().removesuffix(',')) for line in entries.splitlines()]
    rows = json.loads(baseline(MANIFEST))['跨作品成卡']
    by_id = {row['卡号']: row for row in rows}
    check(len(by_id) == len(rows) and len({c['id'] for c in cards}) == len(cards) == 977, '名单重复或数量错误')
    result = []
    for card in cards:
        cid, tier = card['id'], card['rarity']
        if tier not in EXPECT:
            continue
        row = by_id[cid]
        check(re.fullmatch(r'bgm-[0-9]+(?:-[a-zA-Z0-9_-]+)?', cid), '卡号格式异常 ' + cid)
        check(card.get('printRevision', 1) == row.get('成卡版本', 1) == 1, '仅接受 v1 正面 ' + cid)
        check(card['characterId'] == 'bgm-' + card['bgmId'] and row['人物主编号'] == card['bgmId']
              and row['形态'] == card['formId'] and row['姓名'] == card['name']
              and row['作品'] == card['works'] and row['稀有度'] == tier
              and row['制作来源'] == card['printOrigin'] == '第四批1000人制卡'
              and row['未裁原图SHA256'] == card['art']['sha256']
              and row['图版'] == card['art']['edition'], '卡位或图稿不一致 ' + cid)
        rel = f'assets/card-prints/{cid}/front.png'
        check(row['front']['文件'] == rel, '清单文件错误 ' + cid)
        result.append(dict(id=cid, rarity=tier, path=rel, before=row['front']['sha256']))
    check(Counter(c['rarity'] for c in result) == EXPECT, '稀有度分布变化')
    check(SAMPLES <= {c['id'] for c in result}, '试样卡不在目标中')
    return result


def guard_install(cards):
    for rel in [WAVE, MANIFEST]:
        check(baseline(rel) == (ROOT / rel).read_bytes(), '工作区已升版或有其他改动，禁止安装 ' + rel)
    check(not MASTERS.parent.is_symlink() and not MASTERS.is_symlink(), '目标目录不可为符号链接')
    for card in cards:
        path = ROOT / card['path']
        check(not path.parent.is_symlink() and not os.path.lexists(path), '已有本地正面或路径异常 ' + str(path))
        check(git('rev-parse', ':' + card['path']) == git('rev-parse', BASE + ':' + card['path']),
              'Git 索引已变更 ' + card['id'])


def render(work, card):
    cid = card['id']
    raw = baseline(card['path'])
    check(sha(raw) == card['before'], '原卡 SHA 不符 ' + cid)
    plain = work / 'plain' / (cid + '.png')
    plain.write_bytes(raw)
    with warnings.catch_warnings(record=True) as messages:
        warnings.simplefilter('always', RuntimeWarning)
        check(finish.one(card) == 1, '输出文件已存在 ' + cid)
    # 某些 Mac 的 NumPy 在亮度矩阵乘法时会给出浮点警告。分别计算三通道确认每个值。
    for event in messages:
        check('encountered in matmul' in str(event.message), str(event.message))
    out = work / '成卡' / cid / 'front.png'
    with Image.open(plain) as a, Image.open(out) as b:
        for im in (a, b):
            check(im.format == 'PNG' and im.size == (1000, 1400) and im.mode == 'RGBA', '尺寸或格式变化 ' + cid)
        check(a.getchannel('A').tobytes() == b.getchannel('A').tobytes(), '轮廓变化 ' + cid)
        check(a.tobytes() != b.tobytes(), '未叠加工艺 ' + cid)
        if card['rarity'] == 'UR':
            np = finish.np
            rgb = np.asarray(a)[..., :3].astype(float) / 255
            foil = finish._G['masks']['UR'][0]
            rgb = finish.dodge(rgb, finish._G['rb'], foil * .4)
            with np.errstate(all='ignore'):
                lum = rgb @ np.array([.3, .59, .11])
            ref = .3 * rgb[..., 0] + .59 * rgb[..., 1] + .11 * rgb[..., 2]
            check(np.isfinite(lum).all() and np.max(np.abs(lum - ref)) < 1e-12, 'UR 亮度异常 ' + cid)
        if cid in SAMPLES:
            with Image.open(PROOFS / cid / 'still.png') as approved:
                check(approved.size == b.size and approved.mode == b.mode and approved.tobytes() == b.tobytes(),
                      '与项目方确认样卡不符 ' + cid)
    plain.unlink()
    return dict(card, after=sha(out.read_bytes()), size=out.stat().st_size, matmulWarnings=len(messages))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--install', action='store_true', help='全部通过后才在稀疏检出中创建正面')
    args = parser.parse_args()
    cards = targets()
    if args.install:
        guard_install(cards)
    OUTPUT.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory(dir=OUTPUT, prefix='render-') as tmp:
        work = Path(tmp)
        (work / 'plain').mkdir()
        assets = work / 'assets'
        assets.mkdir()
        for name in ('SSR框.png', 'UR框.png', '特殊工艺/SSR纹理遮罩.png', '特殊工艺/UR星屑遮罩.png'):
            (assets / Path(name).name).write_bytes(baseline('docs/project/design/卡面改版/' + name))
        print(f'已核对 {len(cards)} 张第四批 v1 卡位，4 进程叠静态工艺', flush=True)
        results = {}
        with ProcessPoolExecutor(max_workers=4, initializer=finish._init, initargs=(str(work),)) as pool:
            jobs = [pool.submit(render, work, card) for card in cards]
            for i, job in enumerate(as_completed(jobs), 1):
                try:
                    result = job.result()
                except BaseException:
                    for task in jobs:
                        task.cancel()
                    raise
                results[result['id']] = result
                if i == 1 or i % 20 == 0 or i == len(cards):
                    print(f'已生成并核验 {i}/{len(cards)}', flush=True)
        ordered = [results[c['id']] for c in cards]
        check(targets() == cards, '处理期间名单发生变化')
        for row in ordered:
            out = work / '成卡' / row['id'] / 'front.png'
            check(sha(out.read_bytes()) == row['after'], '成品变动 ' + row['id'])
        if not args.install:
            live = {r['卡号']: r for r in json.loads((ROOT / MANIFEST).read_text('utf-8'))['跨作品成卡']}
            for row in ordered:
                record = live[row['id']]
                version = record.get('成卡版本', 1)
                check(version in (1, 2), '成卡已另行升版 ' + row['id'])
                expected = row['after'] if version == 2 else row['before']
                check(record['front']['sha256'] == expected, '清单与复算不一致 ' + row['id'])
                path = ROOT / row['path']
                if path.exists():
                    check(sha(path.read_bytes()) == expected, '正面与复算不一致 ' + row['id'])
        if args.install:
            guard_install(cards)
            for row in ordered:
                out = work / '成卡' / row['id'] / 'front.png'
                path = ROOT / row['path']
                path.parent.mkdir(exist_ok=True, parents=True)
                # 硬链接只在目标不存在时创建，工作目录退出时移除临时链接。
                os.link(out, path)
        report = dict(base=BASE, installed=args.install, sampleIds=sorted(SAMPLES), cards=ordered)
        (work / 'report.json').write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
        (work / 'report.json').replace(OUTPUT / ('report.json' if args.install else 'verification.json'))
        print('246 张正面校验通过，6 张与 5A 全像素匹配，', '已落到稀疏检出' if args.install else '只验证，没有落入成卡库')


if __name__ == '__main__':
    main()
