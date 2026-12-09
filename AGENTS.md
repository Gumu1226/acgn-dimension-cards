# 项目接手说明

先读[最新交接](docs/project/交接-2026-12-06.md)。全池已完成本期定档，指定 31 张暂缓。外审回包先全量核对身份、作品、形态并复算，普通记录抽查原出处，具体争议按证据核查。用任务编号和“人物主编号＋形态”去重并归回原卡。[分配与回收](docs/project/design/全池稀有度/协作/README.md)

从[项目交接入口](docs/project/README.md)查看当前进度、现行表格和待办。[制卡与评分入口](docs/project/design/README.md)提供稀有度、六维、用图、试算表和复核命令。作品门槛、系列补录、关键配角及形态判定见[完整规则](docs/project/overview.md)。[数据摘要](docs/project/data/snapshot.json)给出每张表的行数及卡位核算口径。

- **资料更新。** 人物、作品、出演与形态归属以 Bangumi 为主，萌娘百科作补充。新形态保留人物、准确作品版本、定位和证据链接。同一形态跨作共用一个卡位。出演和形态登场用两张表分别记录。
- **数量更新。** 先改有依据的明细，再更新数据摘要、交接页及引用该数字的总览或首页。从仓库根目录运行 `python3 scripts/check-project-data.py`。历期资料在带日期的 GitHub Release 中可回查。
- **评分更新。** 关注分来自[归并人物表](docs/project/data/popularity.csv)。收藏档位按同一作品的 B＋C 加一次 A。海王星已发行卡也按现行规则重评，历史发行档单列。只有经项目方授权作处置的卡位可直接定主观档，保留缺项、版本和理由。[本期主观定档](docs/project/design/全池稀有度/主观定档.csv) 全池分布按完整卡位名册复算，命令为 `python3 scripts/check-project-data.py --rarity-pool`。卡背首轮使用[五档初评规则](docs/project/design/五档初评规则.md)，五项各填一个档位数值，资料不足时直接判断。后续详审按证据记录单点、区间或待考。原作和官方资料不足时，Bangumi 或萌娘百科的具体记载也可用于评分，两站对同一事实有冲突时以 Bangumi 为准。修改比较判例或量表后，在仓库根目录运行 `python3 docs/project/design/五维评分复算.py --pool docs/project/data`。[五项评分的资料来源](docs/project/design/跨作品评分与五档卡面标准.md#五项评分的资料来源)
- **制卡与资产。** 先查[角色卡资产库](docs/project/design/角色卡资产/README.md)，按人物主编号＋形态匹配卡号和画面版本。已有成卡直接复用正反面 PNG，初音等已做过工艺试排的沿用合适图窗。新卡按 v1.4 五档正面及千寻、镜音铃的双面原稿制作。首批 500 人按永久卡号、评分作品和形态取[已回填的六维数值](docs/project/design/首批500人/首批500人六维评分名单.csv)，制卡时把六个数值与雷达图一并印入卡背。第二批 2,000 张按[已发行名单](docs/project/design/第二批2000人/)及[六维总表](docs/project/data/card-scores.csv)取值，逐卡记录本版图源。开包、图鉴、离线版使用同一对文件。
- **用图更新。** 四类媒介都按档位找图。N／R／SR 先查萌娘百科、Bangumi，符合本档即采用。两站无本档合格图时，查官网或 X 等平台的官方账号，符合任一档即可采用。SSR／UR 先查官方或署名画师发表的图，符合 SSR 或 UR 即采用。两档都不符合时，直接查萌娘百科或 Bangumi，符合任一档即可采用。所有档位禁用游戏内画面，包括实况、战斗、对话、菜单和过场截图或截帧。用人物主编号核对角色和卡位形态。通常形象可以采用同一收录角色在其他作品或媒介里的通常造型，独立形态卡用对应形态。评分作品沿用定稿，实际图源的作品、版本、署名、适用范围、发表依据和裁切分别按实登记。项目方已确认公开仓库可展示合成的正反面 PNG，未裁原图存于本机。[五档选图标准](docs/project/design/跨作品评分与五档卡面标准.md#四五档卡面制作标准)
- **游戏更新。** 海王星发行卡以 [neptunia.js](src/data/neptunia.js) 为准，跨作品首测以 [pilot.js](src/data/pilot.js) 和成卡资产库为准。扩池沿用已发布的卡号、`characterId`、`formId` 和旧存档的对应关系。原 here.now 地址发布独立首测，仅接收 ACGN1，发布方法见下节。改动抽卡、图鉴或存档后运行 `npm test`。

## 协作与发布

Claude 和 Codex 都会改这个仓库。两边按同一套规则留痕，互相能看到对方做了什么。

- **开工先读日志。** 先看[操作日志](docs/project/操作日志.md)最上面几条，再 `git pull`。有对方未合并的分支或未完成的待办，先接上或说明。
- **每次推送或发布都记一条。** 在日志最上面加一条：日期、操作者（Claude／Codex／项目方）、改动、提交、发布版本和待办。日志与相关改动放在同一个提交或同一个 PR 里。
- **提交署名。** 每个提交的说明末尾加一行 `Agent: Claude` 或 `Agent: Codex`。查看谁改了什么：`git log --format='%h %ad %(trailers:key=Agent,valueonly,separator=) %s' --date=short`。
- **分支。** Claude 用 `claude/` 开头的分支，Codex 用 `codex/` 开头的分支，经 PR 合并到 main。直接推 main 前须经项目方同意。
- **发布原试玩网址。** 跨作品首测发布在 here.now 站 `unbound-sketch-yeg9`，统一用 `npm run publish:pilot`。默认沿用线上成卡包，只换页面与脚本；卡池、评分或成卡有变时加 `--fresh`（需本机 PNG 和 Pillow）；先看效果加 `--dry-run`。密钥取自环境变量 `HERENOW_API_KEY` 或 `~/.herenow/credentials`，绝不写入仓库。运行前设 `HERENOW_CLIENT=claude-code` 或 `HERENOW_CLIENT=codex`，here.now 后台会记下每个版本由谁发布。脚本会带上当前线上版本号提交，若对方刚发布过会报 409 而不会覆盖，此时先拉取最新代码再发布。
- **自动发布。** main 上 `src/`、`index.html`、看板娘素材或发布脚本有变化时，GitHub Actions 的“发布跨作品首测”会自动执行上面的命令。在没有 here.now 网络的环境（如 Claude 云端）里，合并到 main 或在 Actions 页手动运行即可发布；卡池有变时手动运行并选 `fresh`。发布完成后把 Actions 摘要里的版本号补进日志。
- **GitHub Pages。** 海王星发行版由 main 根目录直接提供，推送到 main 即更新，无需另外发布。
