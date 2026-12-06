"""读取并核对本地并行评审记录。"""

import csv
import json
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit


def read_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def require(condition, message):
    if not condition:
        raise ValueError(message)


def slot(row):
    return row["人物主编号"], row["形态"]


def is_source(value):
    url = urlsplit(str(value or ""))
    return url.scheme in ("https", "http") and bool(url.hostname)


def load_local_reviews(review_dir, roster, appearances, form_works):
    folder = Path(review_dir) / "本地分工"
    assigned = {}
    held = {}
    for path in (folder.parent / "协作").glob("*-占用清单.csv"):
        for row in read_csv(path):
            key = slot(row)
            require(key in roster and key not in held, f"{path.name} 中的卡位重复或不在全池 {key}")
            held[key] = (path.name[:-len("-占用清单.csv")], row["任务编号"], row["名册编号"])

    transfers = {}
    transfer_path = folder / "转交外审.csv"
    if transfer_path.is_file():
        for row in read_csv(transfer_path):
            key = slot(row)
            receiver = (row["新外审任务"], row["外审任务编号"], row["名册编号"])
            require(key not in transfers and held.get(key) == receiver, f"转交记录缺正确的外审卡位 {key}")
            transfers[key] = (row["小组"], row["组内编号"])
    for row in read_csv(folder / "领取.csv"):
        key = slot(row)
        require(key in roster and key not in assigned, f"本地领取卡位无效或重复 {key}")
        if key in held:
            require(transfers.get(key) == (row["小组"], row["组内编号"]), f"本地与外审重复领取且缺转交记录 {key}")
        assigned[key] = row["小组"]
    require(transfers.keys() <= assigned.keys(), "外审接手的原本地卡位缺少历史领取记录")

    checked = {}
    team_counts = Counter()
    for path in sorted(folder.glob("*-判读.jsonl")):
        group = path.name[:-len("-判读.jsonl")]
        with path.open(encoding="utf-8-sig") as stream:
            for number, line in enumerate(stream, 1):
                if not line.strip():
                    continue
                row = json.loads(line)
                key = row["p"], row["form"]
                where = f"{path.name} 第 {number} 行 {key}"
                require(assigned.get(key) == group and key not in checked, f"{where} 重复或不属于本组")
                require(row.get("status") in ("已评", "待评") and row.get("checks"), f"{where} 缺状态或核查记录")
                complete = []
                seen = set()
                for check in row["checks"]:
                    work = check["w"]
                    require(work not in seen, f"{where} 同作记录重复 {work}")
                    seen.add(work)
                    if key[1] == "通常形象":
                        require((key[0], work) in appearances, f"{where} 评分作品与出演表不符 {work}")
                    else:
                        require((*key, work) in form_works, f"{where} 缺本形态在本作的登场依据 {work}")
                    b, c = check.get("b"), check.get("c")
                    require(b is None or type(b) is int and b in (5, 12, 24, 35), f"{where} B 越界")
                    require(c is None or type(c) is int and c in (0, 8, 17, 25), f"{where} C 越界")
                    require(bool(check.get("fact")) and bool(check.get("loc")) and is_source(check.get("url")),
                            f"{where} 缺事实、定位或表现出处")
                    require(b is None or is_source(check.get("roleurl")), f"{where} 缺身份出处")
                    if b is not None and c is not None:
                        complete.append(b + c)
                if row["status"] == "已评":
                    require(complete, f"{where} 未取得完整同作 B、C")
                else:
                    require(bool(row.get("gap")), f"{where} 缺具体待补项")
                checked[key] = row
                team_counts[(group, row["status"])] += 1
    for key, (group, _) in transfers.items():
        team_counts[group, "转交外审"] += 1
        if key not in checked:
            team_counts[group, "未查转交外审"] += 1
    return assigned, checked, team_counts
