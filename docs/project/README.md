# ACGN 角色收藏项目交接

更新于 **2026-12-05**。线上《海王星 · 次元图鉴》可抽 **24 张卡**，对应 18 位角色、3 部游戏。跨作品版已整理 **13,824 部作品**，依当前证据暂列 **13,457 个卡位**。卡位数包含可复用的海王星卡，首批上线名单仍待确定。[试玩海王星版](https://gumu1226.github.io/neptunia-dimension-cards/) · [完整规则、方案和判例](overview.md) · [本期资料发布页](https://github.com/Gumu1226/neptunia-dimension-cards/releases/tag/project-data-2026-12-05)

## 目前做到哪里

| 工作 | 本期结果 | 下一步 |
|---|---|---|
| 作品收录 | 4,031 部自身达标，9,793 部由同系列补入。合计动画 5,201 部、游戏 5,020 部、漫画 3,071 部、轻小说 532 部。成人作品按同一门槛收录并保留标记。 | 核对 1,910 条关系或分类线索，保留带入本作的达标作品编号及依据。 |
| 人物选角 | 基础名册有 13,126 个档案，包括至少一作任主角的 13,116 个、已核关键配角 6 个、补回的既有档案 4 个。另列 40,684 个配角候选、2,636 个纯客串编号和 162 个特殊主角编号。 | 按本作的核心同伴、主要对手或完整个人剧情线核对关键配角。纯客串只登记出演。 |
| 形态核查 | 全名册已做过筛查。273 个档案已证实多形态，8,409 个在已查资料中暂未发现额外形态，4,444 个仍待核。 | 待核名册里，43 个有变形能力记录、499 个有具体线索、2,936 个只有间接线索、966 个资料不足。逐人补证并标明作品版本。 |
| 卡片制作 | 已核 349 条额外形态记录，其中 18 条有原卡位承接，净增 331 张。制作量为 **13,126 ＋ 331 ＝ 13,457**。450 条出处支持 410 组形态与作品的对应关系。 | 选定首批作品及形态、核对卡图使用条件、分配稀有度与卡包，再将选定的卡接入游戏。 |

## 从明细追到证据

表格为 UTF-8 CSV，第一行为中文字段名。克隆仓库后可按编号直接读取。大型表格也可在发布页下载对应 Excel 或证据包。[数据摘要与行数](data/snapshot.json) · [现行作品 Excel](https://github.com/Gumu1226/neptunia-dimension-cards/raw/refs/tags/project-data-2026-12-05/archives/2026-12-05/works.xlsx) · [现行形态 Excel](https://github.com/Gumu1226/neptunia-dimension-cards/raw/refs/tags/project-data-2026-12-05/archives/2026-12-05/character-forms.xlsx)

| 要回答的问题 | 现行表 | 怎样查 |
|---|---|---|
| 这部作品为什么收录？ | [作品主表](data/works.csv) · [作品待核线索](data/work-leads.csv) | 用 Bangumi 作品编号查入选方式、评分日期、带入作品、系列路径和成人标记。分卷对照保存在作品 Excel。 |
| 这个人入选了吗？在具体作品中是什么身份？ | [已选人物](data/characters.csv) · [出演关系](data/appearances.csv) · [配角候选](data/support-candidates.csv) | 先查人物编号与入选理由，再按人物和作品编号查本作的主角、配角、客串或项目核实标记。候选资格与已入选资格分别记录。 |
| 这个形态占几个卡位？在哪一作出现？ | [已核形态](data/forms.csv) · [逐作证据](data/form-evidence.csv) | 用人物编号和形态名连接两表。先看“额外卡位数”和“原编号承接”，再按作品编号取版本、定位和来源。同一部作品可以有多条证据。 |
| 两处资料的说法为什么不同？ | [分歧与适用范围](data/source-differences.csv) · [完整证据包](https://github.com/Gumu1226/neptunia-dimension-cards/raw/refs/tags/project-data-2026-12-05/archives/2026-12-05/evidence-csv.zip) | 区分人物、媒介和版本。两站对同一事实有明确冲突时以 Bangumi 为准。逐人来源、检索记录和待核线索在证据包的 14 份 CSV 中。 |

作品编号和人物编号均按**文本**读取。三个沿用游戏旧档案的人物使用 `older-neptune`、`croire`、`falcom`。作品出演只能证明这个人出现在本作。要把某个形态挂到本作，请查形态证据中的集、卷、章、路线或模式。

例如，查“孙悟空·超级赛亚人 3”时，可先在形态表找到孙悟空的编号与形态名，再用这两个字段查逐作证据。漫画《龙珠》第 40 卷和动画《龙珠 Z》第 245 集分别有出处，总池共用一张卡。[形态表](data/forms.csv) · [逐作证据](data/form-evidence.csv)

## 后续怎样更新

1. **沿用本期口径。** 按四类媒介的排名与票数门槛确定达标作品，再沿有依据的系列关系补录。主角默认制卡，关键配角逐作核实。同一人物的每个明确形态可各占一张，同一形态跨作共用卡号。门槛与《兰斯》《海王星》等判例见[完整规则](overview.md)。
2. **把改动落到具体记录。** 新增作品保留来源、入选原因和带入路径。新角色留入选理由。新形态在形态表填写卡位数，在证据表为每个已证实的作品添加出处。萌娘百科补充身份和形态线索，双方分歧与处理一并保留。本期取 Bangumi 2026-12-01 归档、2026-12-05 公开排名和萌娘百科 2026 年 11 月存档。成人标记作品的候选排名、票数取自 Bangumi 归档。[资料来源及口径](overview.md)
3. **复算后登记版本。** 依据变动后的明细更新 `data/snapshot.json`、本页和总览中对应数字，写清本次增减与仍待核的范围。在仓库根目录运行 `python3 scripts/check-project-data.py` 校验。形成下一期资料时，用新的日期发布原表、证据和校验值，并更新仓库首页和本页的入口。历次发布可按标签回查。[资料版本](https://github.com/Gumu1226/neptunia-dimension-cards/releases)
4. **发布卡牌时另做游戏验收。** 从既有角色表及图鉴索引接入首批卡，沿用已发布卡号、`characterId`、`formId`、本地存档键 `neptunia-community-v1` 和 `NEP1.` 导出格式。用旧收藏和未开卡包检查读取、抽取、跨作点亮和进度，然后运行 `npm test`。现有 24 张卡的官方素材来源已登记，公开转载授权仍待核实。[现版角色表](../../src/data/neptunia.js) · [图鉴索引](../../src/game/neptunia-catalog.js) · [素材表](../neptunia-card-materials.csv) · [开发与部署](../../README.md)

## 本期存档

完整资料包含原始表格、历次核算、参考站作品表、逐人证据、离线游戏、静态发布包和对应的海王星源码快照 `8ba0a25`。原件保存在本期 Git 标签的 `archives/2026-12-05/` 目录中。可从发布页逐项下载，或下载下方的完整资料包。[下载完整资料包](https://github.com/Gumu1226/neptunia-dimension-cards/raw/refs/tags/project-data-2026-12-05/archives/2026-12-05/acgn-project-materials-2026-12-05.zip) · [下载文件的 SHA-256](archives/2026-12-05-SHA256SUMS.txt) · [参考站作品 Excel](https://github.com/Gumu1226/neptunia-dimension-cards/raw/refs/tags/project-data-2026-12-05/archives/2026-12-05/bangumi-reference-works.xlsx)
