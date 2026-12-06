"""核对全池卡位、逐作评分及待评原因。"""

import csv
from collections import Counter, defaultdict
from decimal import Decimal
from pathlib import Path


REVIEW = Path(__file__).resolve().parents[1] / "docs/project/design/全池稀有度"
TIERS = ("N", "R", "SR", "SSR", "UR")


def read_rows(filename):
    with (REVIEW / filename).open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def require(ok, message):
    if not ok:
        raise SystemExit(message)


def slot_key(row):
    return row["人物主编号"], row["形态"]


def score_pair(row):
    return int(row["叙事B"]), int(row["形象意义C"])


def has_appearance(key, work, work_roles, special):
    if key[1] == "通常形象":
        return (key[0], work) in work_roles
    return (*key, work) in special


def subjective_grades(work_roles, special):
    """核对项目方授权直接定档的卡位和判定依据。"""
    assignments = {
        slot_key(row): row["任务编号"]
        for path in (REVIEW / "协作").glob("*-占用清单.csv")
        for row in read_rows(path)
    }
    decisions = {}
    for row in read_rows("主观定档.csv"):
        key, work = slot_key(row), row["参照作品编号"]
        require(key not in decisions and row["最终档位"] in TIERS
                and row["任务编号"] and assignments.get(key) == row["任务编号"],
                f"主观档位的任务号或卡位有误 {key}")
        require(has_appearance(key, work, work_roles, special), f"主观定档缺本作归属 {key}, {work}")
        require(row["证据缺口"] and row["定档理由"] and row["定位"]
                and row["资料链接"].startswith("https://"), f"主观定档缺核查记录 {key}")
        require(row["已知叙事B下限"] in ("", "5", "12", "24", "35")
                and row["已知形象意义C"] in ("", "0", "8", "17", "25"), f"主观定档的已知分项越界 {key}")
        decisions[key] = row
    return decisions


def external_holds():
    """保留回包中有具体争议、尚未获采纳的较高组合。"""
    holds = defaultdict(list)
    for audit in (REVIEW / "协作/回收").glob("*/逐作验收.csv"):
        for row in read_rows(audit):
            if row["逐作结论"] != "需补证" or not (row["申报B"] and row["申报C"]):
                continue
            b, c = int(row["申报B"]), int(row["申报C"])
            require(b in (5, 12, 24, 35) and c in (0, 8, 17, 25), f"外审申报分项越界 {row['任务编号']}")
            holds[slot_key(row), row["作品编号"]].append((b + c, row))
    return holds


def check_rarity_review(people, forms, appearances, form_evidence, audience, examples, grade):
    reused = {row["原编号承接"] for row in forms if row["原编号承接"]}
    slots = {(r["编号"], "通常形象"): (r["编号"], "基础卡位")
             for r in people if r["编号"] not in reused}
    for row in forms:
        key = row["人物编号"], row["可抽取形态"]
        original = row["原编号承接"]
        require(key not in slots, f"形态占用已有卡位 {key}")
        slots[key] = (original or key[0], "原编号承接" if original else "净增形态")

    work_roles = {(r["编号"], r["收录作品编号"]): r["原资料的出演标记"] for r in appearances}
    special = {(r["编号"], r["形态"], r["作品编号"]) for r in form_evidence}
    historical = {slot_key(r): (r["发行卡号"], r["历史发行档"]) for r in examples if r["发行卡号"]}
    observations = read_rows("逐作依据.csv")
    by_slot = defaultdict(dict)
    for row in observations:
        key, work = slot_key(row), row["作品编号"]
        require(key in slots and work not in by_slot[key], f"判读卡位、作品重复或无效 {key}, {work}")
        require(has_appearance(key, work, work_roles, special), f"评分作品或形态归属不符 {key}, {work}")
        b, c = score_pair(row)
        require(b in (5, 12, 24, 35) and c in (0, 8, 17, 25), f"分项越界 {key}, {work}")
        require(row["实际表现"] and row["定位"] and row["表现出处"].startswith("https://")
                and row["出演或视角出处"].startswith("https://"), f"缺少本作依据 {key}, {work}")
        by_slot[key][work] = row

    scored, pending = read_rows("已评.csv"), read_rows("待评.csv")
    temporary_grades = {}
    for decision in read_rows("项目方暂定档.csv"):
        key = slot_key(decision)
        require(key not in temporary_grades and decision["暂定档位"] in TIERS, f"暂定档重复或无效 {key}")
        temporary_grades[key] = decision
    judgments = subjective_grades(work_roles, special)
    judgment_count = len(judgments)
    require(not judgments.keys() & temporary_grades.keys(), "同一卡位同时登记了主观档和项目方暂定档")
    all_rows = scored + pending
    keys = [slot_key(r) for r in all_rows]
    require(len(keys) == len(set(keys)) and set(keys) == set(slots), "已评和待评须无重叠且覆盖整个卡位名册")
    for row in all_rows:
        key = slot_key(row)
        require(slots[key] == (row["名册编号"], row["卡位来源"]), f"原编号或卡位类型不符 {key}")
        require(row["关注分A"] == audience[key[0]]["关注分"], f"关注分未沿用本人的完整精度 {key}")
        require((row["发行卡号"], row["历史发行档"]) == historical.get(key, ("", "")), f"发行记录不符 {key}")
    for row in scored:
        key, work = slot_key(row), row["取分作品编号"]
        entries = by_slot[key]
        judgment = judgments.pop(key, None)
        if judgment:
            require(row["角色"] == judgment["角色"], f"主观定档的角色名不符 {key}")
        require(int(row["可复核作品数"]) == len(entries), f"评分作品数不符 {key}")
        if entries:
            require(work in entries, f"缺少取分作品 {key}")
            b, c = score_pair(entries[work])
            require((b, c) == score_pair(row) and b + c == max(sum(score_pair(r)) for r in entries.values()),
                    f"未取同作最高组合 {key}")
            require(all(row[k] == entries[work][k] for k in ("实际表现", "定位", "表现出处", "出演或视角出处")),
                    f"卡位未沿用取分作品的证据 {key}")
        else:
            require(judgment and not any(row[k] for k in ("取分作品编号", "取分作品", "叙事B", "形象意义C",
                                                         "实际表现", "定位", "表现出处", "出演或视角出处")),
                    f"缺少完整逐作依据的卡须登记主观档，实评分项留空 {key}")
        if entries and row["关注分A"]:
            total = Decimal(row["关注分A"]) + b + c
            require(row["总分（原精度）"] and total == Decimal(row["总分（原精度）"]), f"总分错误 {key}")
            expected_grade = grade(total, c)
        else:
            require(judgment and not row["总分（原精度）"], f"原始分项不全须登记主观档，实评总分留空 {key}")
            expected_grade = judgment["最终档位"]
        if judgment:
            expected_grade = judgment["最终档位"]
        decision = temporary_grades.pop(key, None)
        if decision:
            review_work = decision["复评作品编号"]
            review_appearance = ((key[0], review_work) in work_roles if key[1] == "通常形象"
                                 else (*key, review_work) in special)
            require(decision["角色"] == row["角色"] and decision["取分作品编号"] == work
                    and review_work != work and review_appearance and decision["任务编号"] and decision["复评条件"],
                    f"暂定档缺少匹配的取分作品或复评依据 {key}")
            expected_grade = decision["暂定档位"]
        require(row["本轮档位"] == expected_grade, f"档位错误 {key}")
    require(not temporary_grades, f"暂定档缺少已评卡位 {list(temporary_grades)}")
    require(not judgments, f"主观档缺少已评卡位 {list(judgments)}")
    holds = external_holds()
    for row in pending:
        key = slot_key(row)
        require(row["待评类别"] and row["资料链接"].startswith(("https://", "http://")), f"待评缺少原因或出处 {key}")
        if row["关注分A"] and by_slot[key]:
            work = row["定位作品编号"]
            if row["待评类别"] == "外审已核部分作品，较高的申报组合待补证":
                best = max(sum(score_pair(r)) for r in by_slot[key].values())
                require(any(total > best and evidence["任务编号"] in row["已知事实或待核问题"]
                            and evidence["复核事实或缺口"] in row["已知事实或待核问题"]
                            and (row["已知叙事B下限"], row["已知形象意义C"])
                            == (evidence["已核B下限"], evidence["已核C"])
                            for total, evidence in holds[key, work]),
                        f"外审待评缺少与较高申报组合对应的验收记录 {key}, {work}")
                continue
            if row["待评类别"] == "已核部分作品，较高线索仍待复核":
                require(row["已知事实或待核问题"] and row["定位"], f"已有部分作品评分的卡须保留争议定位 {key}")
                continue
            roles = {work_roles.get((person, work)) for person in (key[0], row["名册编号"])}
            require(row["待评类别"] == "另一作品的已核叙事下限超过当前完整组合"
                    and row["已知叙事B下限"] == "24" and "主角" in roles
                    and (key[1] == "通常形象" or (*key, work) in special)
                    and 24 > max(sum(score_pair(r)) for r in by_slot[key].values()),
                    f"有 A 和完整同作组合的卡须有可验证的更高分项才能待评 {key}")
            continue
        if by_slot[key]:
            point = by_slot[key].get(row["定位作品编号"])
            require(point and score_pair(point) == (int(row["已知叙事B下限"]), int(row["已知形象意义C"])),
                    f"待补 A 的卡没有保留同作 B、C {key}")
    return scored, pending, len(observations), judgment_count


def report_review(scored, pending, observations, judgment_count):
    counts = Counter(r["本轮档位"] for r in scored)
    total = len(scored) + len(pending)
    print("档位  " + "  ".join(TIERS) + "  待评  合计")
    print("卡数  " + "  ".join(str(counts[g]) for g in TIERS) + f"  {len(pending)}  {total}")
    print(f"已定档 {len(scored):,} 张，其中主观定档 {judgment_count:,} 张。完整逐作评分 {observations:,} 条。")
    if scored:
        low = counts["N"] + counts["R"]
        print(f"N＋R 共 {low:,} 张，占已评 {low / len(scored):.2%}。")
    for reason, count in Counter(r["待评类别"] for r in pending).most_common():
        print(f"  {reason}  {count:,}")
