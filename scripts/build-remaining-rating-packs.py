"""Build five-tier scoring packets for graded slots outside the first 500."""
import csv
from collections import Counter, defaultdict
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

from rarity_review import slot_key
from rating_packets import AXES, csv_bytes, write_archive, zip_bytes


PROJECT = Path(__file__).resolve().parents[1] / "docs/project"
DESIGN = PROJECT / "design"
REVIEW = DESIGN / "全池稀有度"
SUPPORT = DESIGN / "配角入池评审"
LIMIT = 50
TIERS = ["N", "R", "SR", "SSR", "UR"]
IDENTITY = ["顺序", "人物主编号", "形态", "角色", "评分作品编号"]
RETURN_FIELDS = [*IDENTITY, "人气", *AXES]
INDEX_FIELDS = ["范围", "分包", *IDENTITY, "名册编号", "卡位来源", "已发行卡号", "评分作品版本", "收藏档位", "人气", "小包路径"]
REF_FIELDS = [*IDENTITY, "评分作品版本", "媒介", "收藏档位", "人气", "原文名", "作品原名",
              "名册编号", "已发行卡号", "卡位来源", "已登记资料摘要", "资料定位", "资料出处",
              "人物资料入口", "作品条目", "出演或视角出处", "本作形态定位", "本作形态出处"]


def read(path):
    with path.open(encoding="utf-8-sig", newline="") as source:
        return list(csv.DictReader(source))


def indexed(rows, key):
    result = {}
    for row in rows:
        k = key(row)
        if k in result:
            raise ValueError(f"归档出现重复记录 {k}")
        result[k] = row
    return result


def popularity(value):
    if not value:
        return ""
    score = Decimal(value) * Decimal("2.5")
    if not 0 <= score <= 100:
        raise ValueError(f"人气越界 {value}")
    return str(score.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def version_fields(work_id, works):
    work = works[work_id]
    return {"评分作品编号": work_id, "评分作品版本": work["作品中文名或原名"], "媒介": work["媒介"],
            "作品原名": work["原名"], "作品条目": work["作品条目链接"]}


def remaining_main(works):
    first = indexed(read(DESIGN / "首批500人/首批500人六维评分名单.csv"), slot_key)
    graded = indexed(read(REVIEW / "已评.csv"), slot_key)
    held = set(map(slot_key, read(REVIEW / "待评.csv")))
    if len(first) != 500 or not first.keys() <= graded.keys() or held & graded.keys():
        raise ValueError("首批、已评与暂缓名册的范围不一致")
    people = indexed(read(PROJECT / "data/characters.csv"), lambda r: r["编号"])
    attention = indexed(read(PROJECT / "data/popularity.csv"), lambda r: r["主编号"])
    judgments = indexed(read(REVIEW / "主观定档.csv"), slot_key)
    form_records = defaultdict(list)
    for r in read(PROJECT / "data/form-evidence.csv"):
        form_records[r["编号"], r["形态"], r["作品编号"]].append(r)

    rows = []
    for (person, form), r in graded.items():
        if (person, form) in first:
            continue
        work_id, fact, loc, url = (r[k] for k in ("取分作品编号", "实际表现", "定位", "表现出处"))
        if not work_id:
            original = judgments[person, form]
            work_id, loc, url = (original[k] for k in ("参照作品编号", "定位", "资料链接"))
            fact = original["证据缺口"]
        form_refs = form_records[person, form, work_id]
        if form != "通常形象" and not form_refs:
            raise ValueError(f"形态缺少本作归属 {person}, {form}, {work_id}")
        if attention[person]["关注分"] != r["关注分A"]:
            raise ValueError(f"关注分与冻结人物表不一致 {person}")
        cast = r["出演或视角出处"]
        rows.append({
            "人物主编号": person, "形态": form, "角色": r["角色"], **version_fields(work_id, works),
            "收藏档位": r["本轮档位"], "人气": popularity(r["关注分A"]), "原文名": people[person]["原文名"],
            "名册编号": r["名册编号"], "已发行卡号": r["发行卡号"], "卡位来源": r["卡位来源"],
            "已登记资料摘要": fact, "资料定位": loc, "资料出处": url,
            "人物资料入口": f"https://bgm.tv/character/{person}" if person.isdigit() else cast or url,
            "出演或视角出处": cast,
            "本作形态定位": " ｜ ".join(dict.fromkeys(x["定位"] for x in form_refs)),
            "本作形态出处": " ｜ ".join(dict.fromkeys(x["证据链接"] for x in form_refs)),
        })
    return rows, set(graded) | held


def graded_support(works, main_slots):
    rows = []
    for path in sorted(SUPPORT.glob("*批-稀有度.csv")):
        batch = path.name.removesuffix("-稀有度.csv")
        decisions = indexed(read(SUPPORT / (batch + ".csv")), lambda r: r["任务编号"])
        evidence = indexed((r for r in read(SUPPORT / (batch + "-逐作依据.csv")) if r["本作状态"] == "可计分"),
                           lambda r: (r["任务编号"], r["作品编号"]))
        for r in read(path):
            task, person, work_id = r["任务编号"], r["人物主编号"], r["取分作品编号"]
            decision = decisions[task]
            if (decision["筛查结论"] != "符合新增入池条件" or decision["候选人物编号"] != person
                    or slot_key(r) in main_slots):
                raise ValueError(f"配角资格或归属不一致 {task}")
            obs = evidence[task, work_id]
            if slot_key(obs) != slot_key(r):
                raise ValueError(f"配角与逐作资料不匹配 {task}")
            rows.append({
                "人物主编号": person, "形态": r["形态"], "角色": r["角色"], **version_fields(work_id, works),
                "收藏档位": r["档位"], "人气": popularity(r["关注分A"]), "原文名": decision["原文名"],
                "名册编号": task, "已发行卡号": "", "卡位来源": "配角审批通过的基础卡位",
                "已登记资料摘要": " ".join(dict.fromkeys((obs["叙事判定"], obs["形象作用判定"]))),
                "资料定位": obs["剧情定位"], "资料出处": obs["表现出处"],
                "人物资料入口": f"https://bgm.tv/character/{person}", "出演或视角出处": obs["出演出处"],
                "本作形态定位": "", "本作形态出处": "",
            })
    indexed(rows, slot_key)
    return rows


def group_versions(rows):
    """Keep a work intact when it fits. Large casts get consecutive packets before smaller casts fill gaps."""
    versions = defaultdict(list)
    for row in rows:
        versions[row["评分作品编号"]].append(row)
    packets = []
    for members in sorted(versions.values(), key=lambda g: (-len(g), int(g[0]["评分作品编号"]))):
        if len(members) <= LIMIT:
            target = next((p for p in packets if len(p) + len(members) <= LIMIT), None)
            if target is None:
                packets.append(list(members))
            else:
                target.extend(members)
            continue
        families = defaultdict(list)
        for row in members:
            families[row["人物主编号"]].append(row)
        part = []
        for family in families.values():
            for start in range(0, len(family), LIMIT):
                chunk = family[start:start+LIMIT]
                if len(part) + len(chunk) > LIMIT:
                    packets.append(part)
                    part = []
                part.extend(chunk)
        packets.append(part)
    return packets


def task_files(label, src, rules):
    filename = label + "-回传.csv"
    count = len(src)
    missing = [r["角色"] for r in src if not r["人气"]]
    fixed = "人气照抄模板，保留两位小数。"
    if missing:
        fixed += "本包的" + "、".join(missing) + "缺本期独立人气归档，其人气栏保留原空值，五项均照常评。"
    instructions = f"""# 角色卡五档初评 · {label}

请给本包 {count} 张卡评分。先读「五档初评规则.md」，再用「角色资料.csv」中的本作记录、定位与出处判断。按人物主编号和形态识别卡位，以本行评分作品编号锁定版本。同名人物、同人的不同形态分别按本行评。

直接在「{filename}」中填写战力、智略、共情、魅力、幸运。每轴从 10、30、50、70、90 中选一个整数。资料不足时，结合这个版本和形态的身份、能力、行为及处境自行选档，战力和幸运也要填。{fixed}

交回这一个 UTF-8 CSV。保留模板原列、{count} 行的顺序及身份信息。五项合计 {count * len(AXES)} 格，每格只写一个数值。
"""
    return {
        "先读-评分与回传.md": instructions, "五档初评规则.md": rules,
        "角色资料.csv": csv_bytes(REF_FIELDS, src), filename: csv_bytes(RETURN_FIELDS, src),
    }


def build():
    works = indexed(read(PROJECT / "data/works.csv"), lambda r: r["Bangumi 编号"])
    main, frozen = remaining_main(works)
    support = graded_support(works, frozen)
    rules = (DESIGN / "五档初评规则.md").read_bytes()
    files, index, inventory = {}, [], []
    seq = 500
    for scope, start, rows in [("主池", 11, main), ("配角", 1, support)]:
        packets = group_versions(rows)
        for number, packet in enumerate(packets, start):
            label = f"{scope}-{number:03}"
            group_start = start + (number-start)//25*25
            group_end = min(group_start+24, start+len(packets)-1)
            folder = f"{scope}/{group_start:03}-{group_end:03}" if scope == "主池" else scope
            name = f"{folder}/{label}-{len(packet)}张.zip"
            for row in packet:
                seq += 1
                row.update({"顺序": seq, "范围": scope, "分包": label, "小包路径": name})
                if row["收藏档位"] not in TIERS or not all(row[k] for k in ("角色", "形态", "已登记资料摘要", "资料定位", "资料出处", "作品条目")):
                    raise ValueError(f"评分资料不全 {slot_key(row)}")
            files[name] = zip_bytes(task_files(label, packet, rules))
            index.extend(packet)
            tiers = Counter(row["收藏档位"] for row in packet)
            inventory.append({"范围": scope, "分包": label, "张数": len(packet),
                              "作品版本数": len({r["评分作品编号"] for r in packet}),
                              **{t: tiers[t] for t in TIERS}, "小包路径": name})
        print(scope, len(rows), "张，", len(packets), "包")
    files["分包目录.csv"] = csv_bytes(["范围", "分包", "张数", "作品版本数", *TIERS, "小包路径"], inventory)
    files["卡位索引.csv"] = csv_bytes(INDEX_FIELDS, index)
    files["先读-如何分发.md"] = (DESIGN / "其余定档卡六维初评/README.md").read_bytes()
    return zip_bytes(files)


if __name__ == "__main__":
    target = DESIGN / "其余定档卡六维初评/其余定档角色五档评分包.zip"
    write_archive(target, build())
