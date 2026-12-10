#!/usr/bin/env python3
"""生成发给 Gemini／Grok 的整份提示词，并检查它们回传的 CSV。

  python3 scripts/ai-pack.py make 找图 名单.csv -o 发送.md
  python3 scripts/ai-pack.py make 配角初筛 --候选 --起 0 --数 100 -o 发送.md
  python3 scripts/ai-pack.py check 找图 回传.txt --名单 名单.csv -o 回传-干净.csv

名单是 UTF-8 CSV，第一列是回传时要照抄的键（任务编号或人物编号），整表原样排进提示词。
回传可以直接贴 AI 的整段回复，脚本会去掉代码块标记和「继续」后重复的表头。
用法详见 docs/prompts/README.md。
"""
import argparse
import csv
import io
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROMPTS = ROOT / "docs" / "prompts"
TIERS = {"N", "R", "SR", "SSR", "UR"}
IMG_HEADER = "任务编号,永久卡号,角色名,收藏档位,结论,符合构图档,图像类型,图源页面,原图直链,作者或发布方,备注"
BANNED = ("reddit.", "note.com", "suruga-ya", "amazon.", "youtube.", "youtu.be", "steamcommunity",
          "pinterest", "zerochan", "danbooru", "gelbooru", "safebooru", "wallpaper")
RELAY = ("fandom.com", "namu.wiki", "wikipedia.org")

TYPES = {
    "找图": dict(prompt="gemini-找图.md", header=IMG_HEADER, key="任务编号"),
    "X图源": dict(prompt="grok-X首发图源.md", header=IMG_HEADER, key="任务编号"),
    "配角初筛": dict(prompt="grok-配角初筛.md", key="人物编号",
                 header="人物编号,角色,结论,剧情定位,依据作品,依据,出处链接,把握"),
    "六维初稿": dict(prompt="grok-六维初稿.md", key="任务编号",
                 header="任务编号,永久卡号,角色,战力,智略,共情,魅力,幸运,依据,出处链接"),
}


def read_csv(path):
    with open(path, encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def fixed_part(kind):
    text = (PROMPTS / TYPES[kind]["prompt"]).read_text(encoding="utf-8")
    m = re.search(r"<!-- START -->\n(.*?)<!-- END -->", text, re.S)
    return m.group(1).rstrip() + "\n"


def cell(v):
    return (v or "").replace("|", "／").replace("\n", " ").strip()


def make(args):
    if args.候选:
        rows = read_csv(ROOT / "docs/project/data/support-candidates.csv")
        rows = rows[args.起: args.起 + args.数]
        cols = ["人物编号", "角色", "原文名", "代表作品", "来源链接"]
        rows = [{c: r.get(c, "") for c in cols} for r in rows]
    else:
        if not args.名单:
            sys.exit("需要名单 CSV，或配角初筛用 --候选")
        rows = read_csv(args.名单)
        cols = list(rows[0].keys()) if rows else []
    if not rows:
        sys.exit("名单为空")
    lines = [fixed_part(args.type), f"\n## 本份名单（共 {len(rows)} 条）\n",
             "| " + " | ".join(cols) + " |", "|" + "---|" * len(cols)]
    lines += ["| " + " | ".join(cell(r[c]) for c in cols) + " |" for r in rows]
    out = "\n".join(lines) + "\n"
    if args.o:
        Path(args.o).write_text(out, encoding="utf-8")
        print(f"已写 {args.o}：{len(rows)} 条，{len(out)} 字")
    else:
        sys.stdout.write(out)


def parse_return(text, header):
    keep = []
    fenced = "```" in text
    inside = False
    for ln in text.splitlines():
        s = ln.strip()
        if s.startswith("```"):
            inside = not inside
            continue
        if not s or (fenced and not inside):
            continue
        if s.replace(" ", "") == header:
            if not keep:
                keep.append(header)
            continue
        if keep:
            keep.append(ln)
    if not keep:
        sys.exit(f"没找到表头：{header}")
    return list(csv.DictReader(io.StringIO("\n".join(keep))))


def check_row(kind, r):
    err, warn = [], []
    cols = TYPES[kind]["header"].split(",")
    if None in r or any(r.get(c) is None for c in cols):
        err.append("列数不对（多半是备注里用了英文逗号）")
        return err, warn
    if kind in ("找图", "X图源"):
        tier, ok, fit = r["收藏档位"], r["结论"], r["符合构图档"]
        if tier not in TIERS:
            err.append(f"收藏档位「{tier}」")
        if ok not in ("找到合格本人图", "兜底降档图", "暂缺本人图"):
            err.append(f"结论「{ok}」")
        elif ok in ("找到合格本人图", "兜底降档图"):
            encyclopedia = any(d in (r["图源页面"] + " " + r["原图直链"]).lower()
                               for d in ("bgm.tv", "bangumi.tv", "moegirl"))
            if fit not in TIERS:
                err.append(f"符合构图档「{fit}」")
            elif tier in ("SSR", "UR") and fit not in ("SSR", "UR"):
                # 选图标准：SSR／UR 找不到官方场景图时，可用萌娘百科、Bangumi 或官方单人角色立绘的任一档图，须标「兜底降档图」
                if not encyclopedia and "立绘" not in r["图像类型"]:
                    err.append(f"SSR／UR 用 {fit} 图：低档图只能取自萌娘百科、Bangumi 或官方单人角色立绘")
                elif ok != "兜底降档图":
                    warn.append(f"SSR／UR 用了 {fit} 档的兜底图，结论应标「兜底降档图」")
            elif ok == "兜底降档图" and tier not in ("SSR", "UR"):
                err.append("「兜底降档图」只用于 SSR／UR 卡")
            elif tier in ("N", "R", "SR") and ["N", "R", "SR", "SSR", "UR"].index(fit) < ["N", "R", "SR", "SSR", "UR"].index(tier) and encyclopedia:
                warn.append(f"萌娘百科／Bangumi 的图须达本档，{tier} 卡用了 {fit} 图")
            url = r["原图直链"]
            if not url.startswith("http"):
                err.append("缺原图直链")
            low = (url + " " + r["图源页面"]).lower()
            if any(b in low for b in BANNED):
                err.append("禁用来源")
            elif any(b in low for b in RELAY):
                warn.append("转载站，需核官方首发")
            if re.search(r"thumbnail|[?&][hw]=\d", url):
                warn.append("直链像缩略图")
            if kind == "X图源" and not re.search(r"(x|twitter)\.com/[^/]+/status/\d+", r["图源页面"]):
                warn.append("图源不是 X 帖子")
    elif kind == "配角初筛":
        if not r["人物编号"].isdigit():
            err.append(f"人物编号「{r['人物编号']}」")
        if r["结论"] not in ("疑似关键配角", "不是关键配角", "资料不足"):
            err.append(f"结论「{r['结论']}」")
        if r["结论"] == "疑似关键配角" and r["剧情定位"] not in ("核心同伴", "主要对手", "独立个人线"):
            err.append(f"剧情定位「{r['剧情定位']}」")
        if r["把握"] not in ("高", "中", "低"):
            err.append(f"把握「{r['把握']}」")
        if not r["出处链接"].startswith("http"):
            warn.append("没有出处链接")
    elif kind == "六维初稿":
        for c in ("战力", "智略", "共情", "魅力", "幸运"):
            if r[c] not in ("10", "30", "50", "70", "90"):
                err.append(f"{c}「{r[c]}」")
        if not r["出处链接"].startswith("http"):
            warn.append("没有出处链接")
    return err, warn


def check(args):
    spec = TYPES[args.type]
    text = Path(args.回传).read_text(encoding="utf-8-sig") if args.回传 != "-" else sys.stdin.read()
    rows = parse_return(text, spec["header"])
    key = spec["key"]
    bad = 0
    seen = {}
    good = []
    for i, r in enumerate(rows, 2):
        err, warn = check_row(args.type, r)
        k = (r.get(key) or "").strip()
        if k in seen:
            err.append(f"与第 {seen[k]} 行重复")
        seen.setdefault(k, i)
        if err:
            bad += 1
        else:
            good.append(r)
        for m in err:
            print(f"错误 {k or '第%d行' % i}：{m}")
        for m in warn:
            print(f"提醒 {k or '第%d行' % i}：{m}")
    if args.名单:
        want = [(r.get(key) or next(iter(r.values()))).strip() for r in read_csv(args.名单)]
        miss = [k for k in want if k not in seen]
        extra = [k for k in seen if k not in set(want)]
        if miss:
            print(f"漏回 {len(miss)} 条：{'、'.join(miss)}")
        if extra:
            print(f"名单外 {len(extra)} 条：{'、'.join(extra)}")
    print(f"共 {len(rows)} 行，{bad} 行有错误。")
    if args.o:
        with open(args.o, "w", encoding="utf-8-sig", newline="") as f:
            w = csv.DictWriter(f, fieldnames=spec["header"].split(","), extrasaction="ignore")
            w.writeheader()
            w.writerows(good)
        print(f"已写 {args.o}：{len(good)} 行无错误")
    sys.exit(1 if bad else 0)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    m = sub.add_parser("make", help="生成整份提示词")
    m.add_argument("type", choices=TYPES)
    m.add_argument("名单", nargs="?")
    m.add_argument("--候选", action="store_true", help="配角初筛：直接取 support-candidates.csv")
    m.add_argument("--起", type=int, default=0)
    m.add_argument("--数", type=int, default=100)
    m.add_argument("-o")
    c = sub.add_parser("check", help="检查回传 CSV")
    c.add_argument("type", choices=TYPES)
    c.add_argument("回传", help="回传文本文件，- 读标准输入")
    c.add_argument("--名单")
    c.add_argument("-o", help="写出去掉坏行的干净 CSV")
    a = p.parse_args()
    make(a) if a.cmd == "make" else check(a)


if __name__ == "__main__":
    main()
