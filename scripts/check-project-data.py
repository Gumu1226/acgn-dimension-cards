"""从仓库明细复核项目快照。只使用 Python 标准库。"""

import csv
import json
from collections import Counter, defaultdict
from pathlib import Path


DATA = Path(__file__).resolve().parents[1] / "docs" / "project" / "data"


def check(condition, message):
    if not condition:
        raise SystemExit(message)


def unique_ids(rows, column):
    ids = {row[column] for row in rows}
    check("" not in ids and len(ids) == len(rows), f"{column} 缺失或重复")
    return ids


def main():
    snapshot = json.loads((DATA / "snapshot.json").read_text(encoding="utf-8"))
    tables = {}
    for name, expected in snapshot["tables"].items():
        with (DATA / name).open(encoding="utf-8", newline="") as stream:
            rows = list(csv.DictReader(stream))
        check(len(rows) == expected, f"{name} 实有 {len(rows)} 行，摘要记为 {expected}")
        tables[name] = rows

    works = tables["works.csv"]
    people = tables["characters.csv"]
    work_ids = unique_ids(works, "Bangumi 编号")
    person_ids = unique_ids(people, "编号")
    support_ids = unique_ids(tables["support-candidates.csv"], "人物编号")
    check(person_ids.isdisjoint(support_ids), "已选人物与待核配角编号重叠")
    for table, column, summary_key in [
        (works, "媒介", "works_by_medium"),
        (works, "入选方式", "works_by_admission"),
        (people, "入选理由", "characters_by_admission"),
        (people, "核查状态", "form_review"),
    ]:
        counts = Counter(row[column] for row in table)
        check(counts == snapshot[summary_key], f"{column} 分类统计与摘要不符：{dict(counts)}")

    appearances = tables["appearances.csv"]
    pairs = {(r["编号"], r["收录作品编号"]) for r in appearances}
    check(len(pairs) == len(appearances), "同一人物、作品有多条出演记录")
    for who, work in pairs:
        check(who in person_ids and work in work_ids, f"出演记录引用未知编号 {who}, {work}")

    forms = tables["forms.csv"]
    form_keys = {(r["人物编号"], r["可抽取形态"]) for r in forms}
    check(len(form_keys) == len(forms), "同一人物的同一形态重复")
    new_per_person = Counter()
    reused_slots = 0
    for row in forms:
        who, form, reused = row["人物编号"], row["可抽取形态"], row["原编号承接"]
        check(who in person_ids and form, f"形态表人物或名称有误 {who}, {form}")
        check(not reused or reused in person_ids, f"原卡位编号不在基础名册 {reused}")
        increment = int(row["额外卡位数"])
        check(increment == (0 if reused else 1), f"形态增量与原卡位承接不符 {who}, {form}")
        new_per_person[who] += increment
        reused_slots += bool(reused)
    for row in people:
        who = row["编号"]
        check(int(row["按本编号新增卡位"]) == new_per_person[who], f"人物形态增量不符 {who}")

    form_works = defaultdict(set)
    for row in tables["form-evidence.csv"]:
        key = (row["编号"], row["形态"])
        work = row["作品编号"]
        check(key in form_keys and work in work_ids, f"证据引用未知形态或作品 {key}, {work}")
        check(row["证据链接"] and row["定位"], f"缺少形态出处或定位 {key}, {work}")
        form_works[key].add(work)
    for row in forms:
        key = (row["人物编号"], row["可抽取形态"])
        count = len(form_works[key])
        check(count > 0 and count == int(row["已核作品数"]), f"形态的作品数与证据不符 {key}")

    net = sum(new_per_person.values())
    computed = {
        "reused_slots": reused_slots,
        "net_new_forms": net,
        "planned_cards": len(people) + net,
        "distinct_form_work_associations": sum(map(len, form_works.values())),
    }
    check(computed == snapshot["card_plan"], f"卡位统计与摘要不符：{computed}")
    print(f"{snapshot['as_of']} 核对通过，{len(works):,} 部作品，"
          f"{len(people):,} 个基础卡位，{net:,} 个净增形态，合计 {len(people) + net:,} 个卡位。")


if __name__ == "__main__":
    main()
