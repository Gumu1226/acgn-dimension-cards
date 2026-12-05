# 项目接手说明

从[项目交接入口](docs/project/README.md)查看当前进度、现行表格和待办。作品门槛、系列补录、关键配角及形态判定见[完整规则](docs/project/overview.md)。[数据摘要](docs/project/data/snapshot.json)给出每张表的行数及卡位核算口径。

- **资料更新。** 以 Bangumi 为主，萌娘百科作补充。新形态保留人物、准确作品版本、定位和证据链接。同一形态跨作共用一个卡位。出演和形态登场用两张表分别记录。
- **数量更新。** 先改有依据的明细，再更新数据摘要、交接页及引用该数字的总览或首页。从仓库根目录运行 `python3 scripts/check-project-data.py`。历期资料在带日期的 GitHub Release 中可回查。
- **游戏更新。** 可玩卡池以 [src/data/neptunia.js](src/data/neptunia.js) 为准。扩池沿用已发布的卡号、`characterId`、`formId` 和旧存档的对应关系。改动抽卡、图鉴或存档后运行 `npm test`。
