"""按本项目名册、出演关系和给定 Bangumi 归档重建人物关注分 CSV。"""

import argparse
import csv
import json
import re
from bisect import bisect_left, bisect_right
from collections import defaultdict
from pathlib import Path
from zipfile import ZipFile

DATA = Path(__file__).resolve().parents[1] / "docs" / "project" / "data"
ROLE_PRIORITY = {"主角": 0, "配角": 1, "项目已核": 1}
HEADERS = ["主编号", "人物", "合并的人物编号", "基准媒介", "代表作品编号", "人物收藏数", "同媒介对照人数", "关注分"]


def table(directory, name):
    with (directory / name).open(encoding="utf-8-sig", newline="") as stream:
        yield from csv.DictReader(stream)


def release_date(raw):
    match = re.fullmatch(r"(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?", str(raw or ""))
    if not match or int(match[1]) == 0:
        return 9999, 13, 32
    year, month, day = (int(value or 0) for value in match.groups())
    return year, month if 1 <= month <= 12 else 13, day if 1 <= day <= 31 else 32


def people_groups(labels, forms):
    parents = {r["原编号承接"]: r["人物编号"] for r in forms if r["原编号承接"]}
    canonical = {}
    members = defaultdict(list)
    for person in labels:
        root = person
        seen = set()
        while root in parents:
            if root in seen:
                raise ValueError(f"形态承接形成循环 {person}")
            seen.add(root)
            root = parents[root]
        if root not in labels:
            raise ValueError(f"找不到承接编号 {root}")
        canonical[person] = root
        members[root].append(person)
    return canonical, members


def archive_fields(archive, entry, wanted, field):
    with archive.open(entry) as stream:
        for line in stream:
            record = json.loads(line)
            key = str(record["id"])
            if key in wanted and record.get(field) is not None:
                yield key, record[field]


def build(directory, archive_path):
    labels = {r["编号"]: r["角色"] for r in table(directory, "characters.csv")}
    media = {r["Bangumi 编号"]: r["媒介"] for r in table(directory, "works.csv")}
    canonical, members = people_groups(labels, table(directory, "forms.csv"))
    with ZipFile(archive_path) as archive:
        counts = dict(archive_fields(archive, "character.jsonlines", labels, "collects"))
        dates = dict(archive_fields(archive, "subject.jsonlines", media, "date"))

    best = {}
    for r in table(directory, "appearances.csv"):
        priority = ROLE_PRIORITY.get(r["原资料的出演标记"])
        if priority is None:
            continue
        person, work = canonical[r["编号"]], r["收录作品编号"]
        candidate = priority, release_date(dates.get(work)), int(work)
        if person not in best or candidate < best[person]:
            best[person] = candidate

    base = {}
    cohorts = defaultdict(list)
    for person, ids in members.items():
        work = str(best[person][2]) if person in best else ""
        medium = media.get(work, "")
        count = max((counts[i] for i in ids if i in counts), default=None)
        base[person] = (work, medium, count)
        if medium and count is not None:
            cohorts[medium].append(count)
    for values in cohorts.values():
        values.sort()
    for person in sorted(base, key=lambda key: (not key.isdigit(), int(key) if key.isdigit() else key)):
        work, medium, count = base[person]
        group = cohorts[medium]
        score = None
        if group and count is not None:
            score = 40 * (bisect_left(group, count) + bisect_right(group, count)) / (2 * len(group))
        yield [person, labels[person], " / ".join(members[person]), medium, work, count, len(group), score]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, help="含 character.jsonlines 和 subject.jsonlines 的 Bangumi ZIP")
    parser.add_argument("output", type=Path, help="输出 CSV 文件")
    parser.add_argument("--data", type=Path, default=DATA, help="作品、角色、形态与出演表所在目录")
    args = parser.parse_args()
    rows = list(build(args.data, args.archive))
    with args.output.open("w", encoding="utf-8", newline="") as target:
        writer = csv.writer(target, lineterminator="\n")
        writer.writerow(HEADERS)
        writer.writerows(rows)
    print(f"已写入 {len(rows):,} 组人物。")
