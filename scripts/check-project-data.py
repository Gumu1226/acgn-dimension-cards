"""从仓库明细复核项目快照。只使用 Python 标准库。"""

import argparse
import csv
import json
from bisect import bisect_left, bisect_right
from collections import Counter, defaultdict
from decimal import Decimal
from hashlib import sha256
from math import expm1, log1p
from pathlib import Path

from rarity_review import check_rarity_review, report_review
from rarity_workers import load_local_reviews, slot
from support_candidates import reviewed_ids


DATA = Path(__file__).resolve().parents[1] / "docs" / "project" / "data"
DESIGN = DATA.parent / "design"


def check(condition, message):
    if not condition:
        raise SystemExit(message)


def unique_ids(rows, column):
    ids = {row[column] for row in rows}
    check("" not in ids and len(ids) == len(rows), f"{column} 缺失或重复")
    return ids


def check_popularity(rows, summary, people, works):
    by_id = {r["主编号"]: r for r in rows}
    check(len(rows) == len(by_id) == summary["popularity_groups"], "人气分组数量不符")
    members = [i for r in rows for i in r["合并的人物编号"].split(" / ")]
    check(len(members) == len(people) and set(members) == people, "人气分组应覆盖每个名册编号恰好一次")
    groups = defaultdict(list)
    for r in rows:
        medium, work = r["基准媒介"], r["代表作品编号"]
        check(r["主编号"] in r["合并的人物编号"].split(" / "), "人气主编号未列入本组")
        check((not work and not medium) or (work in works and works[work] == medium), f"人气表作品媒介错误 {work}")
        if medium and r["人物收藏数"] != "":
            count = int(r["人物收藏数"])
            check(count >= 0, "收藏数为负数")
            groups[medium].append(count)
    for values in groups.values():
        values.sort()
    check({k: len(v) for k, v in groups.items()} == summary["popularity_scored_by_medium"], "人气媒介分母不符")
    missing = 0
    for r in rows:
        values = groups[r["基准媒介"]]
        check(int(r["同媒介对照人数"]) == len(values), "人气对照人数错误")
        if not values or r["人物收藏数"] == "":
            check(r["关注分"] == "", "缺少比较组或收藏数时应当留空")
            missing += 1
            continue
        count = int(r["人物收藏数"])
        expected = 40 * (bisect_left(values, count) + bisect_right(values, count)) / (2 * len(values))
        check(r["关注分"] != "" and abs(float(r["关注分"]) - expected) < 1e-10, f"关注分不符 {r['主编号']}")
    check(missing == summary["popularity_missing"], "人气缺项数不符")
    return by_id


def rarity_grade(score, meaning):
    if score >= 90 and meaning == 25:
        return "UR"
    for threshold, grade in [(75, "SSR"), (60, "SR"), (45, "R")]:
        if score >= threshold:
            return grade
    return "N"


def check_design(summary, audience, work_ids):
    reference = summary["reference_scoring_snapshot"]
    frozen = (DESIGN / "次元万象评分快照.jsonl").read_bytes()
    check(len(frozen.splitlines()) == reference["cards"] and sha256(frozen).hexdigest() == reference["jsonl_sha256"],
          "参考站评分记录与本期指纹不符")
    with (DESIGN / "稀有度判例.csv").open(encoding="utf-8", newline="") as stream:
        examples = list(csv.DictReader(stream))
    with (DATA.parents[1] / "neptunia-card-materials.csv").open(encoding="utf-8-sig", newline="") as stream:
        issued = {r["卡片ID"]: r for r in csv.DictReader(stream)}
    check({r["发行卡号"] for r in examples if r["发行卡号"]} == set(issued), "海王星发行卡重评名册不完整")
    check(Counter(r["状态"] for r in examples) == summary["rarity_examples_by_status"], "试评状态数不符")
    for r in examples:
        person = audience.get(r["人物主编号"])
        check(person and person["关注分"] == r["关注分A"], "试评未沿用本人的原始关注分")
        check(r["评审理由"] and r["出处"].startswith("https://"), "试评缺理由或来源")
        check(not r["作品编号"] or r["作品编号"] in work_ids, "试评引用未知作品")
        if r["发行卡号"]:
            old = issued[r["发行卡号"]]
            check(r["历史发行档"] == old["稀有度（设计）"], "历史发行档须与旧版记录相符")
            check(issued[old["角色ID"]]["中文名"] == person["人物"], "发行卡号与角色不符")
            check(r["形态"] == ("通常形象" if old["形态ID"] == "base" else old["中文名"]), "发行卡号与形态不符")
        else:
            check(not r["历史发行档"], "无发行卡号的判例不应有历史发行档")
        if r["状态"] == "待补证":
            check(not r["试评总分"] and not r["本作试评档"], "缺少作品证据时不能定档")
            continue
        b, c = int(r["叙事B"]), int(r["形象意义C"])
        check(r["作品编号"] and b in (5, 12, 24, 35) and c in (0, 8, 17, 25), "单作试评的作品或分项有误")
        if r["状态"] == "待补关注分":
            check(not r["关注分A"] and not r["试评总分"] and not r["本作试评档"], "缺关注分时只保留同作 B、C")
            continue
        check(r["状态"] == "单作试评" and r["关注分A"], "试评状态或关注分有误")
        score = Decimal(r["关注分A"]) + b + c
        check(score == Decimal(r["试评总分"]) and rarity_grade(score, c) == r["本作试评档"], "试评总分或档位不符")

    cases = json.loads((DESIGN / "五维判例.json").read_text(encoding="utf-8"))
    rubric = json.loads((DESIGN / "五维量表.json").read_text(encoding="utf-8"))
    check(cases["version"] == rubric["version"] == summary["axis_version"], "五维资料的版本不符")
    for name in ("cases", "relations", "comparisons"):
        check(len(cases[name]) == summary["axis_" + name], f"五维 {name} 数量不符")
    art = json.loads((DESIGN / "卡面选图与裁切.json").read_text(encoding="utf-8"))
    check(art["artVersion"] == summary["art_version"] and art["cardRatio"] == [5, 7], "卡面版本或比例不符")
    windows = {(p["cardId"], p["displayTier"]) for p in art["prints"]}
    ids = {p["cardId"] for p in art["prints"]}
    check(len(ids) == summary["art_sample_characters"] and ids <= audience.keys(), "样卡人物不符")
    check(len(windows) == len(art["prints"]) == summary["art_sample_windows"], "样卡工艺重复或数量不符")
    check(windows == {(i, t) for i in ids for t in ("N", "R", "SR", "SSR", "UR")}, "样卡工艺缺项")
    for p in art["prints"]:
        source = art["sources"][p["source"]]
        x, y, width, height = p["crop"]
        sw, sh = source["size"]
        check(p["window"] == p["displayTier"] and p["window"] in art["windows"], "样卡图窗档位不符")
        check(width > 0 and height > 0 and 0 <= x <= sw - width and 0 <= y <= sh - height, "裁切框超出原图")
    return examples


def report_reference_scenarios(people, forms, audience, examples):
    weights = {"N": 10, "R": 7, "SR": 4, "SSR": 2, "UR": 1}
    a_by_id = {i: Decimal(r["关注分"]) if r["关注分"] else None
               for r in audience.values() for i in r["合并的人物编号"].split(" / ")}
    base = {(r["编号"], "通常形象"): a_by_id[r["编号"]] for r in people}
    slots = dict(base)
    reused = {}
    for r in forms:
        key = (r["人物编号"], r["可抽取形态"])
        if r["原编号承接"]:
            reused[key] = (r["原编号承接"], "通常形象")
        else:
            slots[key] = a_by_id[r["人物编号"]]

    best = {}
    for r in examples:
        if not r["叙事B"] or not r["形象意义C"]:
            continue
        key = (r["人物主编号"], r["形态"])
        key = reused.get(key, key)
        check(key in slots, f"稀有度判例引用未知卡位 {key}")
        b, c = int(r["叙事B"]), int(r["形象意义C"])
        if key not in best or b + c > sum(best[key]):
            best[key] = (b, c)

    print("范围 | 未评级卡的 B/C 假设 | N | R | SR | SSR | UR | 待评 | 已计分卡中的 N+R | N+R 基础抽率 | 出率前两档 | 前100抽期望重复的N/R张数")
    for label, pool in [("基础", base), ("全池含形态", slots)]:
        for scenario in [None, (24, 8), (24, 17), (35, 8), (35, 17), (35, 25)]:
            counts = Counter()
            for key, a in pool.items():
                pair = best.get(key, scenario)
                if a is None or pair is None:
                    continue
                b, c = pair
                counts[rarity_grade(a + b + c, c)] += 1
            scored = sum(counts.values())
            pending = len(pool) - scored
            low = counts["N"] + counts["R"]
            masses = {g: weights[g] * counts[g] for g in weights}
            mass = sum(masses.values())
            odds = top = repeats = "—"
            if scenario and mass:
                odds = f"{(masses['N'] + masses['R']) / mass:.2%}"
                top = "、".join(sorted((g for g in weights if counts[g]), key=masses.get, reverse=True)[:2])
                # 单卡期望重复张数 = 期望抽中张数 - 至少抽中一次的概率。
                duplicates = 0
                for g in ("N", "R"):
                    if counts[g]:
                        p = weights[g] / mass
                        distinct = -expm1(100 * log1p(-p)) if p < 1 else 1
                        duplicates += counts[g] * (100 * p - distinct)
                repeats = f"{duplicates:.2f}"
            case = f"{scenario[0]}/{scenario[1]}" if scenario else "仅有完整评分"
            share = f"{low/scored:.2%}" if scored else "—"
            print(" | ".join([label, case, *(str(counts[g]) for g in weights), str(pending),
                              share, odds, top, repeats]))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rarity-pool", action="store_true", help="按逐卡逐作明细复算五档与待评数量")
    parser.add_argument("--rarity-workers", action="store_true", help="查看本地各组已核查、入表及待核数量")
    parser.add_argument("--rarity-scenarios", action="store_true", help="查看早期判例的统一假设试算")
    args = parser.parse_args()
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
    reviewed_support = reviewed_ids(DESIGN / "配角入池评审")
    support_overlap = support_ids.intersection(reviewed_support)
    check(not support_overlap, f"{len(support_overlap)} 个已审配角仍在待审表，请先同步配角候选")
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
    design = snapshot["card_design"]
    audience = check_popularity(tables["popularity.csv"], design, person_ids,
                                {r["Bangumi 编号"]: r["媒介"] for r in works})
    examples = check_design(design, audience, work_ids)
    scored, pending, observations, judgment_count = check_rarity_review(
        people, forms, appearances, tables["form-evidence.csv"], audience, examples, rarity_grade
    )
    actual = {"by_tier": dict(Counter(r["本轮档位"] for r in scored)),
              "pending": len(pending), "card_work_scores": observations, "subjective_tier_cards": judgment_count}
    check(actual == design["pool_rarity_review"], "全池评分明细与摘要不符")
    scored_keys = {slot(r) for r in scored}
    assigned, judged, worker_counts = load_local_reviews(
        DESIGN / "全池稀有度", scored_keys | {slot(r) for r in pending}, pairs,
        {(r["编号"], r["形态"], r["作品编号"]) for r in tables["form-evidence.csv"]},
    )
    for r in pending:
        if r["待评类别"] == "已核部分作品，较高线索仍待复核":
            note = judged.get(slot(r), {})
            check(note.get("status") == "待评" and note.get("gap") in r["已知事实或待核问题"],
                  f"缺少说明较高档线索的逐卡评审 {slot(r)}")
    print(f"{snapshot['as_of']} 核对通过，{len(works):,} 部作品，"
          f"{len(people):,} 个基础卡位，{net:,} 个净增形态，合计 {len(people) + net:,} 个卡位。")
    print(f"制卡资料核对通过，{len(audience):,} 组人物，{design['art_sample_windows']} 个工艺位置。")
    if args.rarity_pool:
        report_review(scored, pending, observations, judgment_count)
    if args.rarity_workers:
        print("小组  历史领取  已核查  已核且已定档入表  已查缺证  转交外审  尚待本地核查")
        for name, label in (("animation", "动画"), ("books", "漫画及轻小说"), ("games", "游戏")):
            cards = {key for key, group in assigned.items() if group == name}
            reviewed = cards.intersection(judged)
            local_remaining = len(cards - reviewed) - worker_counts[name, "未查转交外审"]
            print(label, len(cards), len(reviewed), len(reviewed & scored_keys), worker_counts[name, "待评"],
                  worker_counts[name, "转交外审"], local_remaining, sep="  ")
    if args.rarity_scenarios:
        report_reference_scenarios(people, forms, audience, examples)


if __name__ == "__main__":
    main()
