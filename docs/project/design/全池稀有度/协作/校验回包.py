"""核对全池外审回包，并按原精度生成各卡档位。Python 3.8+，仅使用标准库。"""

import argparse
import csv
import hashlib
import io
import json
import re
import sys
import zipfile
from collections import Counter, defaultdict
from decimal import Decimal
from pathlib import Path
from urllib.parse import urlsplit


TIERS = ("N", "R", "SR", "SSR", "UR")
STATES = ("已评", "缺证待评", "未评")
ASSIGNMENTS = {
    "1fe54c9aca74c43264fe55b2b7a4a4cd442965a91de2df18e5e4429a211ba4a0": ("Grok-01", "G01", 2000),
    "bcac79482a985c95e3854da950178eace68a9d5b6032a46979332ee3b7fc2eee": ("DeepSeek-01", "DS01", 2000),
    "87685397e8f1c315b0a1a6baf938cb60765f923df26d6d6203bc48a968f481be": ("Gemini-01", "GM01", 500),
    "b20e1cf68014c6e86a0945d48604b67a0267d0961d91d7d86d0941b254ccf3dd": ("Gemini-02", "GM02", 1011),
    "2f77fb043f3e19f3c2882091b3e4ea4e4c669eaaa7b2f9d0656db0c263e87a1b": ("Gemini-03", "GM03", 1011),
    "9971b95b2c7cce643989465dc834e8a33bd2201b48abb523f8db6f50f5240a8f": ("DeepSeek-02", "DS02", 1011),
    "cc6dd8b9865f998b47c1335add8fefb5a1df8ff849d71e6e8522f322f89fa4c4": ("DeepSeek-03", "DS03", 1011),
    "65c08dbb636d63e22ee3086763e9b8b848b6b3e377b10e7818e55739cb0f811c": ("Grok-02", "G02", 1011),
    "42a762ac14e33bf939c48482b6814af9d5c9ef9c647e94848352340973a1c7f1": ("Grok-03", "G03", 1011),
}
STATUS_FIELDS = ("任务编号", "人物主编号", "形态", "状态", "已查范围及待补项")
EVIDENCE_FIELDS = ("任务编号", "人物主编号", "形态", "作品编号", "叙事B", "B事实", "B定位", "B出处",
                   "形象意义C", "C事实", "C定位", "C出处", "仍缺的证据")
RESULT_FIELDS = ("任务编号", "名册编号", "人物主编号", "角色", "形态", "状态", "关注分A",
                 "取分作品编号", "取分作品", "叙事B", "形象意义C", "总分（原精度）", "档位",
                 "有完整分项的作品数", "已查范围及待补项")


def require(condition, message):
    if not condition:
        raise ValueError(message)


class Files:
    """读取解压目录或 ZIP；允许 ZIP 的文件多包一层目录。"""

    def __init__(self, path):
        self.path = Path(path)
        self.archive = None
        if self.path.is_dir():
            return
        require(self.path.is_file(), f"文件或目录不存在 {self.path}")
        self.archive = zipfile.ZipFile(self.path)

    def close(self):
        if self.archive is not None:
            self.archive.close()

    def read(self, name):
        if self.archive is None:
            return (self.path / name).read_bytes()
        matches = [n for n in self.archive.namelist()
                   if (n == name or n.endswith("/" + name)) and "__MACOSX/" not in n]
        require(len(matches) == 1, f"{self.path} 中需要且仅能有一份 {name}，找到 {len(matches)} 份")
        return self.archive.read(matches[0])


def csv_rows(content, fields=()):
    reader = csv.DictReader(io.StringIO(content.decode("utf-8-sig"), newline=""), strict=True)
    header = reader.fieldnames or []
    require(len(header) == len(set(header)) and set(fields).issubset(header), f"CSV 表头不符 {header}")
    rows = []
    for row in reader:
        require(None not in row and all(v is not None for v in row.values()), f"CSV 第 {reader.line_num} 行列数不符")
        rows.append({k: v.strip() for k, v in row.items()})
    return rows


def load_assignment(source, batch):
    data = source.read("任务清单.csv")
    digest = hashlib.sha256(data).hexdigest()
    require(digest in ASSIGNMENTS, "请使用对应批次首次分发的原始任务清单")
    team, prefix, expected = ASSIGNMENTS[digest]
    cards = {r["任务编号"]: r for r in csv_rows(data)}
    require(len(cards) == expected, f"领取清单应包含 {expected:,} 个卡位")
    all_batches = [f"{i:02}" for i in range(1, (expected + 99) // 100 + 1)]
    require(batch is None or batch in all_batches, f"{team} 的批次范围为 01～{all_batches[-1]}")
    batches = [batch] if batch else all_batches
    selected = {tid: card for tid, card in cards.items() if card["批次"] in batches}
    works = {}
    for number in batches:
        data = source.read("逐卡资料/" + prefix + "-" + number + ".jsonl").decode("utf-8-sig")
        for line in data.splitlines():
            card = json.loads(line)
            tid = card["任务编号"]
            require(tid in selected and tid not in works and selected[tid]["批次"] == number,
                    f"资料包的任务编号错误 {tid}")
            items = {w["作品编号"]: w for w in card["候选作品"]}
            require(len(items) == int(selected[tid]["候选作品数"]), f"候选作品数不符 {tid}")
            works[tid] = items
    require(works.keys() == selected.keys(), "逐卡资料未覆盖选定的任务")
    return team, selected, works


def verify_identity(row, cards):
    tid = row["任务编号"]
    require(tid in cards, f"任务编号不在本次所选范围 {tid}")
    card = cards[tid]
    for key in ("人物主编号", "形态"):
        require(row[key] == card[key], f"{tid} 的{key}与领取清单不一致")
    return tid


def is_link(value):
    parsed = urlsplit(value)
    return parsed.scheme in ("http", "https") and bool(parsed.hostname) and not re.search(r"\s", value)


def check_axis(row, column, prefix, options, location):
    raw = row[column]
    url = row[prefix + "出处"]
    if url:
        require(is_link(url), f"{location} {prefix}出处须填单个完整网页链接")
    if raw == "":
        return None
    require(raw in tuple(map(str, options)), f"{location} {column}取值错误 {raw}")
    require(all(row[prefix + f] for f in ("事实", "定位", "出处")), f"{location} 给出{prefix}分须同时填写事实、定位、出处")
    return int(raw)


def tier(total, c):
    if total >= 90 and c == 25:
        return "UR"
    if total >= 75:
        return "SSR"
    if total >= 60:
        return "SR"
    if total >= 45:
        return "R"
    return "N"


def recalculate(cards, works, result_source, final):
    status = {}
    for row in csv_rows(result_source.read("卡位状态.csv"), STATUS_FIELDS):
        tid = verify_identity(row, cards)
        require(tid not in status, f"卡位状态重复 {tid}")
        require(row["状态"] in STATES, f"{tid} 状态错误")
        if row["状态"] != "未评":
            require(row["已查范围及待补项"], f"{tid} 缺已查范围或缺证说明")
        status[tid] = row
    require(status.keys() == cards.keys(), f"缺少 {len(cards.keys() - status.keys())} 张卡的状态；未开始的须保留为未评")

    records = defaultdict(dict)
    for row in csv_rows(result_source.read("逐作依据.csv"), EVIDENCE_FIELDS):
        tid = verify_identity(row, cards)
        wid = row["作品编号"]
        where = f"{tid} 作品 {wid}"
        require(wid in works[tid], f"{where} 不在该卡位的作品或形态对应表")
        require(wid not in records[tid], f"{where} 重复，请合并同作证据")
        b = check_axis(row, "叙事B", "B", (5, 12, 24, 35), where)
        c = check_axis(row, "形象意义C", "C", (0, 8, 17, 25), where)
        if b is None or c is None:
            require(row["仍缺的证据"], f"{where} 请写明缺哪一项")
            require((row["B定位"] and row["B出处"]) or (row["C定位"] and row["C出处"]),
                    f"{where} 缺已核查的来源和位置")
        records[tid][wid] = (b, c)

    results = []
    for tid, card in cards.items():
        state = status[tid]["状态"]
        require(not final or state != "未评", f"终稿还有未评卡位 {tid}。阶段回传请省略 --终稿")
        require(state != "缺证待评" or records[tid], f"{tid} 缺证待评须写入已查材料与缺口")
        row = {k: card[k] for k in ("任务编号", "名册编号", "人物主编号", "角色", "形态", "关注分A")}
        row.update({k: status[tid][k] for k in ("状态", "已查范围及待补项")})
        complete = [(b + c, c, -int(wid), wid, b)
                    for wid, (b, c) in records[tid].items() if b is not None and c is not None]
        row["有完整分项的作品数"] = len(complete)
        if state == "已评":
            require(card["关注分A"] and complete, f"{tid} 已评须有关注分及至少一组同作 B、C")
            pair, c, _, wid, b = max(complete)
            # An explicitly documented partial score can rule out the proposed best work.
            require(all((bb or 0) + (cc or 0) <= pair for bb, cc in records[tid].values()),
                    f"{tid} 另有作品已知分项超过取分作，请补证或保留待评")
            total = Decimal(card["关注分A"]) + pair
            row.update({"取分作品编号": wid, "取分作品": works[tid][wid]["作品"], "叙事B": b, "形象意义C": c,
                        "总分（原精度）": str(total), "档位": tier(total, c)})
        results.append(row)
    return results, sum(map(len, records.values()))


def main():
    here = Path(__file__).resolve().parent
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--任务包", type=Path, default=here, help="对应的原始任务 ZIP 或解压目录")
    parser.add_argument("--结果", type=Path, default=here / "回传模板", help="含两张已填写 CSV 的目录或 ZIP")
    parser.add_argument("--批次", metavar="NN", help="仅验收指定批次，按清单核对该批的实际行数")
    parser.add_argument("--终稿", action="store_true", help="要求选定的所有卡均已评或有可定位的缺证记录")
    parser.add_argument("--输出", type=Path, help="将定档明细及汇总写入指定目录")
    args = parser.parse_args()
    assignment = Files(args.任务包)
    try:
        team, cards, works = load_assignment(assignment, args.批次)
    finally:
        assignment.close()
    evidence = Files(args.结果)
    try:
        result, observations = recalculate(cards, works, evidence, args.终稿)
    finally:
        evidence.close()
    counts = Counter(r["状态"] for r in result)
    grades = Counter(r.get("档位") for r in result if r["状态"] == "已评")
    summary = {"任务": team, "批次": args.批次 or "全部", "卡位数": len(result),
               "状态": {s: counts[s] for s in STATES}, "档位": {g: grades[g] for g in TIERS},
               "逐作记录": observations}
    contents = json.dumps(summary, ensure_ascii=False, indent=2)
    print(contents)
    if args.输出:
        args.输出.mkdir(parents=True, exist_ok=True)
        with (args.输出 / "定档明细.csv").open("w", newline="", encoding="utf-8-sig") as f:
            writer = csv.DictWriter(f, fieldnames=RESULT_FIELDS)
            writer.writeheader()
            writer.writerows(result)
        (args.输出 / "汇总.json").write_text(contents + "\n", encoding="utf-8")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, KeyError, csv.Error, zipfile.BadZipFile) as error:
        sys.exit("校验未通过：" + str(error))
