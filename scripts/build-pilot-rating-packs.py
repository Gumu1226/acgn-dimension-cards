"""Rebuild the ten first-pass scoring packets from the 500-person roster."""
import csv
import io
import re
from pathlib import Path
from tempfile import NamedTemporaryFile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


DESIGN = Path(__file__).resolve().parents[1] / "docs/project/design"
ROSTER = DESIGN / "首批500人"
AXES = ["战力", "智略", "共情", "魅力", "幸运"]
RETURN_FIELDS = ["顺序", "永久卡号", "角色", "人气", *AXES]


def csv_bytes(fields, rows):
    stream = io.StringIO(newline="")
    writer = csv.DictWriter(stream, fieldnames=fields, extrasaction="ignore")
    writer.writeheader()
    writer.writerows(rows)
    return stream.getvalue().encode("utf-8-sig")


def zip_bytes(files):
    stream = io.BytesIO()
    with ZipFile(stream, "w") as archive:
        for name, data in files.items():
            # Stable metadata makes a rebuild comparable byte for byte.
            entry = ZipInfo(name)
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, data, compress_type=ZIP_DEFLATED)
    return stream.getvalue()


def build():
    rules = (DESIGN / "五档初评规则.md").read_bytes()
    with (ROSTER / "首批500人六维评分名单.csv").open(encoding="utf-8-sig", newline="") as source:
        reader = csv.DictReader(source)
        reference_fields = [key for key in reader.fieldnames if key not in AXES]
        rows = list(reader)

    groups = {f"{n:02d}": [] for n in range(1, 11)}
    ids = set()
    versions = {}
    for row in rows:
        card, group = row["永久卡号"], row["评分分包"]
        if card in ids or card != "bgm-" + row["人物主编号"]:
            raise ValueError(f"重复或无效的永久卡号 {card}")
        if not re.fullmatch(r"\d{1,3}\.\d{2}", row["人气"]) or not 0 <= float(row["人气"]) <= 100:
            raise ValueError(f"{card} 缺少两位小数的归档人气")
        if not row["本作已登记表现"] or versions.setdefault(row["取分作品编号"], group) != group:
            raise ValueError(f"{card} 缺少本作表现或同一版本跨包")
        ids.add(card)
        groups[group].append(row)

    packages = {}
    for group, members in groups.items():
        if len(members) != 50:
            raise ValueError(f"{group} 包有 {len(members)} 人")
        filename = f"五档初评-{group}-回传.csv"
        instructions = f"""# 首批角色五档初评 · 第 {group} 包

请给本包的 50 位角色打分。先读「五档初评规则.md」的五轴锚点，再按「角色资料.csv」的永久卡号、作品版本和形态逐人评定。表中已带入每人的一条本作表现、定位和资料入口，已有双面卡的角色也参加本轮初评。

直接在「{filename}」内填战力、智略、共情、魅力、幸运。每轴取 10、30、50、70、90 中的一个整数。资料不足时，根据对应版本的身份、能力、行为和处境自行选最贴切的一档，战力和幸运也要填。回传只用模板原有列，所有角色均以相同格式给出数值。

提交前核对 50 个永久卡号和原顺序，保留每人的归档人气及两位小数。五项共 250 个单元格，逐格填满。完成后交回这一份 UTF-8 CSV 文件。
"""
        template = [{**row, **dict.fromkeys(AXES, "")} for row in members]
        packages[f"五档初评-{group}-50人.zip"] = zip_bytes({
            "先读-评分与回传.md": instructions,
            "五档初评规则.md": rules,
            "角色资料.csv": csv_bytes(reference_fields, members),
            filename: csv_bytes(RETURN_FIELDS, template),
        })
    return zip_bytes(packages)


if __name__ == "__main__":
    content = build()
    target = ROSTER / "首批500人六维评分分包.zip"
    if not target.exists() or target.read_bytes() != content:
        with NamedTemporaryFile(dir=target.parent, delete=False) as temp:
            temp.write(content)
        Path(temp.name).chmod(0o644)
        Path(temp.name).replace(target)
    print(target)
