"""对已裁定的作品证据复算五维，并可对现有角色名册做输入覆盖审计。"""
from argparse import ArgumentParser
from collections import Counter, defaultdict, deque
import csv
from fractions import Fraction
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SPEC = json.loads((ROOT / "五维量表.json").read_text(encoding="utf8"))
AXES = SPEC["axes"]


def nearest(value):
    whole, remainder = divmod(value.numerator, value.denominator)
    return whole + (remainder * 2 >= value.denominator)


def show(bounds):
    if bounds is None or bounds == (0, 100):
        return "待考"
    lo, hi = bounds
    if lo == hi:
        return str(nearest(lo))
    # 向外取整，让显示区间始终包含精确结果。
    return f"{lo.numerator // lo.denominator}～{-(-hi.numerator // hi.denominator)}"


def evidence(record):
    return all(isinstance(record.get(k), str) and record[k].strip()
               for k in ("source", "locator", "fact"))


def luck(record):
    if not record or record.get("status") == "conflict":
        return None
    if not evidence(record):
        raise ValueError("幸运判例缺少来源、位置或可复核事实")
    rules = AXES["幸运"]
    if "setting" in record:
        n = Fraction(rules["setting"][record["setting"]])
        return n, n
    events = record.get("events", [])
    if not record.get("window_locked") or not record.get("window_complete"):
        return None
    ids = set()
    segments = set()
    for event in events:
        if not event.get("id") or event["id"] in ids or not event.get("segment") or not event.get("locator") or not event.get("fact") or type(event.get("valence")) is not int or event["valence"] not in (-1, 0, 1):
            raise ValueError("幸运事件需要唯一编号、位置、段落、事实和方向")
        ids.add(event["id"])
        segments.add(event["segment"])
    if len(ids) < rules["locked_window_min_events"] or len(segments) < rules["locked_window_min_segments"]:
        return None
    balance = sum(e["valence"] for e in events) * rules["threshold_denominator"]
    n = Fraction(75 if balance >= len(ids) else 25 if balance <= -len(ids) else 50)
    return n, n


def bounds(axis, facts):
    if axis == "幸运":
        return luck(facts)
    criteria = AXES[axis]
    if set(facts) - {c["id"] for c in criteria}:
        raise ValueError(f"{axis} 出现未知分项")
    seen = False
    low, high = Fraction(0), Fraction(0)
    for item in criteria:
        limit = len(item["anchors"]) - 1
        lo, hi = 0, limit
        record = facts.get(item["id"])
        if record is not None and record.get("status") == "conflict":
            return None
        if record is not None:
            lo, hi = record.get("bounds", [None, None])
            if not evidence(record) or type(lo) is not int or type(hi) is not int or not 0 <= lo <= hi <= limit:
                raise ValueError(f"{axis}/{item['id']} 的证据或区间无效")
            seen = True
        low += Fraction(item["weight"] * lo, limit)
        high += Fraction(item["weight"] * hi, limit)
    return (low, high) if seen else None


def profile(case):
    facts = case.get("facts", {})
    if set(facts) - AXES.keys() or not case.get("card") or not case.get("scope"):
        raise ValueError("需要卡位、情境及正确的维度名称")
    return {axis: bounds(axis, facts.get(axis, {})) for axis in AXES}


def paths(edges, start, end):
    following = defaultdict(list)
    for left, right in edges:
        following[left].append(right)
    queue = deque([start])
    seen = {start}
    while queue:
        node = queue.popleft()
        for other in following[node]:
            if other == end:
                return True
            if other not in seen:
                seen.add(other)
                queue.append(other)
    return False


def validate_edges(edges):
    grouped = defaultdict(set)
    for e in edges:
        if not evidence(e) or e.get("axis") not in AXES or e.get("status") not in ("confirmed", "editorial") or not all(e.get(key) for key in ("scope","from","to")):
            raise ValueError("关系来源、轴、情境或状态不完整")
        grouped[e["scope"], e["axis"]].add((e["from"], e["to"]))
    for pairs in grouped.values():
        if any(left == right or paths(pairs, right, left) for left, right in pairs):
            raise ValueError("同一情境的强弱关系形成循环，请复核来源或拆分条件")


def compare(q, cases, edges):
    axis, a, b = q["axis"], q["a"], q["b"]
    if a == b:
        return "同一条记录"
    ca, cb = cases[a], cases[b]
    left, right = profile(ca)[axis], profile(cb)[axis]
    protocol = q.get("protocol")
    comparable = bool(protocol and protocol == ca.get("protocol") == cb.get("protocol"))
    selected = [(e["from"], e["to"]) for e in edges if e["scope"] == q["scope"]
                and e["axis"] == axis and e["status"] == "confirmed"]
    if q.get("mode", "hard") not in ("hard", "with_editorial"):
        raise ValueError("未知比较模式")
    only_hard = q.get("mode", "hard") == "hard"
    for soft in ((False,) if only_hard else (False, True)):
        if soft:
            selected += [(e["from"], e["to"]) for e in edges if e["scope"] == q["scope"]
                         and e["axis"] == axis and e["status"] == "editorial"]
        for smaller, larger, answer in ((a,b,"A＜B"),(b,a,"A＞B")):
            if paths(selected, smaller, larger):
                if comparable and left and right:
                    lower, upper = (left, right) if smaller == a else (right, left)
                    if lower[0] > upper[1]:
                        return "关系与同条件指标相反，复核"
                return answer + ("（剧情推定）" if soft else "（有据次序）")
    # 只有对照协议一致，才比较共同标尺。跨作品可用同一协议。
    if not comparable:
        return "条件或证据不足"
    if not left or not right:
        return "条件或证据不足"
    if left[0] > right[1]:
        return "A＞B（项目指标）"
    if right[0] > left[1]:
        return "A＜B（项目指标）"
    if left[0] == left[1] == right[0] == right[1]:
        return "指标同档"
    return "区间重叠，次序未定"


def audit_pool(directory):
    def rows(name):
        with (directory / name).open(encoding="utf-8-sig") as source:
            yield from csv.DictReader(source)
    population = {}
    reasons = Counter()
    for r in rows("characters.csv"):
        key = (r["编号"], "")
        if key in population:
            raise ValueError("重复基础编号")
        reasons[r["入选理由"]] += 1
        population[key] = r["角色"]
    base = len(population)
    folded = 0
    for r in rows("forms.csv"):
        if (r["人物编号"], "") not in population:
            raise ValueError("形态缺少人物记录")
        if r["额外卡位数"] == "0":
            folded += 1
            continue
        key = (r["人物编号"], r["可抽取形态"])
        if r["额外卡位数"] != "1" or key in population:
            raise ValueError("重复或无效的形态卡位")
        population[key] = r["角色"]
    for key in population:
        case = {"card": key,"scope": "输入兼容检查"}
        if any(profile(case).values()):
            raise ValueError("空证据产生了数值")
    print(f"兼容检查通过。基础 {base}，净增形态 {len(population)-base}，合计 {len(population)}，已承接 {folded}。")
    print("基础入选理由",dict(reasons),"。空证据保持待考。")


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("cases", type=Path, nargs="?", default=ROOT/"五维判例.json")
    parser.add_argument("--pool", type=Path, help="本项目 docs/project/data 目录")
    args = parser.parse_args()
    data = json.loads(args.cases.read_text(encoding="utf8"))
    if data["version"] != SPEC["version"]:
        raise ValueError("评分规则版本不匹配")
    cases = {r["id"]: r for r in data["cases"]}
    if len(cases) != len(data["cases"]):
        raise ValueError("重复判例 ID")
    for e in data["relations"]:
        if e["from"] not in cases or e["to"] not in cases:
            raise ValueError("关系缺少人物形态记录")
    validate_edges(data["relations"])
    for case in cases.values():
        print(case["id"], {k:show(v) for k,v in profile(case).items()})
    for q in data["comparisons"]:
        result = compare(q, cases, data["relations"])
        print(q["a"], q["b"], result)
        if "expect" in q and result != q["expect"]:
            raise ValueError(f"判例不匹配 {q['expect']!r}")
    if args.pool:
        audit_pool(args.pool)


if __name__ == "__main__":
    main()
