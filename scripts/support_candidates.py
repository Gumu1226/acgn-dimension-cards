"""按已保存的配角审核批次更新待审候选和数据摘要。"""

import csv
import io
import json
import re
from pathlib import Path
from tempfile import NamedTemporaryFile


PROJECT = Path(__file__).resolve().parents[1] / "docs" / "project"
BATCH_NAME = re.compile(r"\d{4}-\d{2}-\d{2}-第\d+批\.csv")


def reviewed_ids(directory):
    reviewed = {}
    task_ids = set()
    if not directory.exists():
        return reviewed
    for path in sorted(directory.iterdir()):
        if not BATCH_NAME.fullmatch(path.name):
            continue
        with path.open(encoding="utf-8", newline="") as stream:
            reader = csv.DictReader(stream)
            required = {"任务编号", "候选人物编号", "筛查结论"}
            if not required.issubset(reader.fieldnames or []):
                raise SystemExit(f"{path.name} 缺少入池审核字段")
            for row in reader:
                task = row["任务编号"]
                candidate = row["候选人物编号"]
                if not task or not candidate or not candidate.isdecimal() or not row["筛查结论"]:
                    raise SystemExit(f"{path.name} 第 {reader.line_num} 行缺少有效编号或结论")
                if candidate in reviewed:
                    raise SystemExit(f"候选 {candidate} 重复审核，见 {reviewed[candidate]} 与 {path.name}")
                if task in task_ids:
                    raise SystemExit(f"任务编号重复 {task}")
                reviewed[candidate] = path.name
                task_ids.add(task)
    return reviewed


def write_atomic(path, content):
    with NamedTemporaryFile(dir=path.parent, delete=False) as stream:
        temporary = Path(stream.name)
        try:
            stream.write(content.encode("utf-8"))
            stream.close()
            temporary.chmod(path.stat().st_mode & 0o777)
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)


def main():
    reviewed = reviewed_ids(PROJECT / "design" / "配角入池评审")
    snapshot_path = PROJECT / "data" / "snapshot.json"
    snapshot = json.loads(snapshot_path.read_text(encoding="utf-8"))
    name = "support-candidates.csv"
    path = PROJECT / "data" / name
    with path.open(encoding="utf-8", newline="") as stream:
        reader = csv.DictReader(stream)
        fields = reader.fieldnames
        if not fields or "人物编号" not in fields:
            raise SystemExit("配角候选表缺少人物编号")
        rows = list(reader)
    ids = {row["人物编号"] for row in rows}
    if "" in ids or None in ids or len(ids) != len(rows):
        raise SystemExit("配角候选表的人物编号缺失或重复")
    remaining = [row for row in rows if row["人物编号"] not in reviewed]
    removed = len(rows) - len(remaining)
    if removed:
        with io.StringIO(newline="") as output:
            writer = csv.DictWriter(output, fieldnames=fields, lineterminator="\n")
            writer.writeheader()
            writer.writerows(remaining)
            write_atomic(path, output.getvalue())
    if snapshot["tables"][name] != len(remaining):
        snapshot["tables"][name] = len(remaining)
        write_atomic(snapshot_path, json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n")
    print(f"累计审核 {len(reviewed):,} 个，本次移出 {removed:,} 个，待审 {len(remaining):,} 个。")


if __name__ == "__main__":
    main()
