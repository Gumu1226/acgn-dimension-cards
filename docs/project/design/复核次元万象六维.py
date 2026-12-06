"""复核次元万象卡池。读取评分 JSONL、保存的首页 HTML，或省略路径读取线上首页。"""
import argparse
from bisect import bisect_right
from collections import Counter
from hashlib import sha256
from pathlib import Path
import json
import re
from urllib.request import urlopen
from zipfile import ZipFile

SITE = "https://canaangame1.ok.kimi.link/"
SNAPSHOT_SHA256 = "3fc15230ffeb5630c8ff6acdc9e2046c5d08491a7a4e2248b12c8244c6f3027f"
# 对应前端 a 的 0、1、2、4、5 列，人气单算。
AXES = ["战力", "智略", "共情", "魅力", "幸运"]
INDICES = [0, 1, 2, 4, 5]
BASE = [38, 46, 50, 46, 50]
TAGS = [
    {"战斗定位": 24, "战斗职业": 12, "战斗经历": 8, "非战斗描述": -7},
    {"学识设定": 20, "智力描述": 15, "学习经历": 4, "性格描述": -5},
    {"待人方式": 16, "关系与守护": 8, "表达习惯": -4, "冷酷描述": -18},
    {"外形与魅力描述": 16, "公众身份": 10, "性格气质": 7, "自我与外形描述": -5},
    {"幸运设定": 30, "命运描述": 7, "结局描述": -5, "厄运与悲剧描述": -20},
]
# 在本次卡池上拟合的一组天赋权重，不代表作者发布的生成器。
SKILLS = {
    "Geass": [18, 12, 0, 2, 0],
    "交易": [0, 15, 2, 5, 1],
    "仙术": [18, 8, 0, 3, 0],
    "写作": [0, 15, 4, 6, 0],
    "剑术": [24, 4, 0, 4, 0],
    "发明": [7, 20, 0, 2, 0],
    "变身": [20, 2, 0, 4, 0],
    "召唤": [17, 10, 0, 1, 0],
    "围棋": [0, 20, 1, 2, 0],
    "将棋": [0, 20, 1, 2, 0],
    "幸运": [0, 0, 1, 2, 28],
    "弓术": [18, 6, 0, 3, 0],
    "忍术": [20, 4, 0, 4, 0],
    "手工": [2, 10, 5, 5, 0],
    "推理": [1, 25, 3, 2, 0],
    "摄影": [0, 8, 3, 6, 0],
    "教学": [0, 12, 8, 5, 0],
    "料理": [0, 4, 10, 5, 0],
    "时间操作": [16, 14, 0, 1, 3],
    "机甲驾驶": [18, 10, 0, 2, 0],
    "枪械": [20, 7, 0, 2, 0],
    "格斗": [25, 1, 0, 2, 0],
    "棒球": [15, 2, 2, 4, 0],
    "歌唱": [0, 2, 3, 15, 0],
    "治疗": [3, 8, 18, 2, 0],
    "游泳": [15, 1, 2, 3, 0],
    "演技": [0, 7, 6, 13, 0],
    "潜行": [12, 10, 0, 2, 0],
    "灵媒": [9, 10, 2, 2, 2],
    "炼金": [12, 17, 0, 2, 0],
    "生存": [14, 5, 2, 1, 3],
    "科学": [0, 22, 2, 1, 0],
    "空间能力": [20, 8, 0, 2, 0],
    "篮球": [15, 2, 2, 4, 0],
    "绘画": [0, 13, 3, 8, 0],
    "编程": [0, 22, 0, 1, 0],
    "舞蹈": [7, 1, 2, 13, 0],
    "航海": [7, 9, 0, 3, 1],
    "药理": [0, 20, 3, 1, 0],
    "观察": [1, 14, 3, 2, 0],
    "记忆": [0, 15, 0, 2, 0],
    "读心": [8, 12, 10, 2, 0],
    "谋略": [3, 24, 0, 3, 0],
    "超能力": [22, 6, 0, 2, 0],
    "足球": [15, 2, 2, 4, 0],
    "运动": [15, 1, 2, 5, 0],
    "长生": [12, 2, 0, 3, 5],
    "阅读": [0, 9, 2, 3, 0],
    "音乐": [2, 9, 4, 9, 0],
    "预知": [6, 14, 0, 2, 4],
    "领导": [7, 10, 2, 10, 0],
    "飞行": [14, 4, 0, 4, 0],
    "驾驶": [7, 8, 0, 2, 0],
    "魔法": [18, 10, 0, 4, 0],
    "麻将": [0, 16, 1, 2, 4],
}

def nearest_even(n, d):
    """用整数计算最接近 n/d 的整数，正好半分时取偶数。"""
    whole, rest = divmod(n, d)
    return whole + int(2 * rest > d or (2 * rest == d and whole % 2 == 1))

def load_site(raw):
    html = raw.decode("utf-8")
    marker = re.search(r"\bconst\s+BGM_CHARACTERS\s*=\s*", html)
    if not marker:
        raise ValueError("页面没有可识别的 BGM_CHARACTERS 数组")
    cards, _ = json.JSONDecoder().raw_decode(html, marker.end())
    return cards

def get_counts(card):
    tag = card["ae"][3][0]
    match = re.fullmatch(r"Bangumi 评论 (\d+) · 收藏 (\d+)", tag)
    if not match:
        raise ValueError(f"无法读取人物 {card['cid']} 的人气依据 {tag!r}")
    return int(match[1]), int(match[2])

def archived_counts(path, ids):
    out = {}
    with ZipFile(path) as archive:
        member = next(n for n in archive.namelist() if n.rsplit("/", 1)[-1] == "character.jsonlines")
        with archive.open(member) as stream:
            for line in stream:
                person = json.loads(line)
                if person["id"] in ids:
                    out[person["id"]] = person["comments"], person["collects"]
    return out

def verify_cards(cards, archive=None):
    counts = {card["cid"]: get_counts(card) for card in cards}
    heat = sorted(sum(counts[c["cid"]]) for c in cards)
    n = len(cards)
    if archive:
        source = archived_counts(archive, set(counts))
        identical = sum(counts[c["cid"]] == source.get(c["cid"]) for c in cards)
        print("评论、收藏与归档逐卡相同", identical, "/", n)
    popularity_ok = mean_ok = numeric_ok = complete_ok = only_pop = 0
    by_talents = Counter()
    complete_by_talents = Counter()
    provenance = Counter()
    nonempty = Counter()
    for card in cards:
        labels, skills, actual = card["ae"], card["s"], card["a"]
        tier = len(skills)
        by_talents[tier] += 1
        provenance.update(skill[2] for skill in skills)
        only_pop += all(not labels[index] for index in INDICES)
        cumulative = bisect_right(heat, sum(counts[card["cid"]]))
        pop = nearest_even(30*n + 140*cumulative, n)
        popularity_ok += pop == actual[3]
        mismatches = [] if pop == actual[3] else [("人气", pop, actual[3])]
        mean_ok += nearest_even(sum(actual), 6) == card["score"]
        for j, index in enumerate(INDICES):
            nonempty[AXES[j]] += bool(labels[index])
            tag_points = sum(TAGS[j][t] for t in labels[index])
            skill_points = sum(SKILLS[name][j] * (100 if level >= 88 else 72)
                               for name, level, _ in skills)
            expected = BASE[j] + tag_points + nearest_even(skill_points, 100)
            if expected == actual[index]:
                numeric_ok += 1
            else:
                mismatches.append((AXES[j], expected, actual[index]))
        if mismatches:
            print("差异", card["cid"], card["n"], "（维度，复算，站内）", mismatches)
        else:
            complete_ok += 1
            complete_by_talents[tier] += 1
    print("卡片数", n, "天赋条目", sum(provenance.values()), "来源", dict(provenance))
    print("各卡天赋数分布", sorted(by_talents.items()), "其中六维相符", sorted(complete_by_talents.items()))
    print("五项逐轴非空标签卡数", dict(nonempty), "仅人气一轴有标签", only_pop)
    print("人气正确", popularity_ok, "/", n, "其余五项数值正确", numeric_ok, "/", n*5)
    print("六项全对", complete_ok, "/", n, "六维均分与收藏评分相同", mean_ok, "/", n)

def verify(raw, archive=None):
    digest = sha256(raw).hexdigest()
    print("页面 SHA-256", digest, "与核查快照相同" if digest == SNAPSHOT_SHA256 else "与核查快照不同")
    verify_cards(load_site(raw), archive)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", nargs="?", type=Path, help="次元万象首页 HTML 或评分 JSONL")
    parser.add_argument("--archive", type=Path, help="可选，同日期 Bangumi Archive ZIP")
    args = parser.parse_args()
    if args.input and args.input.suffix == ".jsonl":
        raw = args.input.read_bytes()
        print("评分 JSONL SHA-256", sha256(raw).hexdigest())
        verify_cards([json.loads(line) for line in raw.splitlines() if line.strip()], args.archive)
    elif args.input:
        verify(args.input.read_bytes(), args.archive)
    else:
        with urlopen(SITE, timeout=45) as response:
            verify(response.read(), args.archive)
