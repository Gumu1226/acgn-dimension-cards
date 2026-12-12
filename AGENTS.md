# 项目接手说明

**每次开工先读[当前进度](docs/project/当前进度.md)和[操作日志](docs/project/操作日志.md)最上面几条，收工前改写当前进度。** Codex 重新接手先读[交接给 Codex（2026-12-12）](docs/project/交接-2026-12-12-给Codex.md)，内含 Claude、Grok 两段的经过和 Grok 回传的核对结果。 分工与交接规则见下方「多 AI 分工与交接」。

先读[最新交接](docs/project/交接-2026-12-06.md)。全池已完成本期定档，指定 31 张暂缓。外审回包先全量核对身份、作品、形态并复算，普通记录抽查原出处，具体争议按证据核查。用任务编号和“人物主编号＋形态”去重并归回原卡。[分配与回收](docs/project/design/全池稀有度/协作/README.md)

从[项目交接入口](docs/project/README.md)查看当前进度、现行表格和待办。[制卡与评分入口](docs/project/design/README.md)提供稀有度、六维、用图、试算表和复核命令。作品门槛、系列补录、关键配角及形态判定见[完整规则](docs/project/overview.md)。[数据摘要](docs/project/data/snapshot.json)给出每张表的行数及卡位核算口径。

- **资料更新。** 人物、作品、出演与形态归属以 Bangumi 为主，萌娘百科作补充。新形态保留人物、准确作品版本、定位和证据链接。同一形态跨作共用一个卡位。出演和形态登场用两张表分别记录。
- **数量更新。** 先改有依据的明细，再更新数据摘要、交接页及引用该数字的总览或首页。从仓库根目录运行 `python3 scripts/check-project-data.py`。历期资料在带日期的 GitHub Release 中可回查。
- **评分更新。** 关注分来自[归并人物表](docs/project/data/popularity.csv)。收藏档位按同一作品的 B＋C 加一次 A。海王星已发行卡也按现行规则重评，历史发行档单列。只有经项目方授权作处置的卡位可直接定主观档，保留缺项、版本和理由。[本期主观定档](docs/project/design/全池稀有度/主观定档.csv) 全池分布按完整卡位名册复算，命令为 `python3 scripts/check-project-data.py --rarity-pool`。卡背首轮使用[五档初评规则](docs/project/design/五档初评规则.md)，五项各填一个档位数值，资料不足时直接判断。后续详审按证据记录单点、区间或待考。原作和官方资料不足时，Bangumi 或萌娘百科的具体记载也可用于评分，两站对同一事实有冲突时以 Bangumi 为准。修改比较判例或量表后，在仓库根目录运行 `python3 docs/project/design/五维评分复算.py --pool docs/project/data`。[五项评分的资料来源](docs/project/design/跨作品评分与五档卡面标准.md#五项评分的资料来源)
- **制卡与资产。** 先查[角色卡资产库](docs/project/design/角色卡资产/README.md)，按人物主编号＋形态匹配卡号和画面版本。已有成卡直接复用正反面 PNG，初音等已做过工艺试排的沿用合适图窗。新卡按 v1.4 五档正面及千寻、镜音铃的双面原稿制作。首批 500 人按永久卡号、评分作品和形态取[已回填的六维数值](docs/project/design/首批500人/首批500人六维评分名单.csv)，制卡时把六个数值与雷达图一并印入卡背。第二批 2,000 张按[已发行名单](docs/project/design/第二批2000人/)及[六维总表](docs/project/data/card-scores.csv)取值，逐卡记录本版图源。开包、图鉴、离线版使用同一对文件。
- **用图更新。** 四类媒介都按档位找图。N／R／SR 先查萌娘百科、Bangumi，符合本档即采用。两站无本档合格图时，查官网或 X 等平台的官方账号，符合任一档即可采用。SSR／UR 先查官方或署名画师发表的图，符合 SSR 或 UR 即采用。两档都不符合时，直接查萌娘百科或 Bangumi，符合任一档即可采用。所有档位禁用游戏内画面，包括实况、战斗、对话、菜单和过场截图或截帧。用人物主编号核对角色和卡位形态。通常形象可以采用同一收录角色在其他作品或媒介里的通常造型，独立形态卡用对应形态。评分作品沿用定稿，实际图源的作品、版本、署名、适用范围、发表依据和裁切分别按实登记。认真找过仍没有可用图的卡，标为冷门小众，优先级最低，等全池其余角色上线后再处理；以后同类同样标记。项目方已确认公开仓库可展示合成的正反面 PNG，未裁原图存于本机。[五档选图标准](docs/project/design/跨作品评分与五档卡面标准.md#四五档卡面制作标准)
- **游戏更新。** 海王星发行卡以 [neptunia.js](src/data/neptunia.js) 为准，跨作品首测以 [pilot.js](src/data/pilot.js) 和成卡资产库为准。扩池沿用已发布的卡号、`characterId`、`formId` 和旧存档的对应关系。原 here.now 地址发布独立首测，仅接收 ACGN1，发布方法见下节。改动抽卡、图鉴或存档后运行 `npm test`。

## 协作与发布

Claude、Codex 和 Grok 都可能改这个仓库。各方按同一套规则留痕，互相能看到对方做了什么。

- **Mac 上只留一份本地仓库。** 项目方 Mac 上的本地仓库只有 `~/code/acgn-dimension-cards` 一份，Claude、Codex、Grok 等所有 AI 在 Mac 上干活都共用它，不要另外克隆副本（2026-12-11）。允许并行只读，同一时间只允许一个代理写入。动手前先 `git status` 看有没有别人没提交的改动，有就先问项目方或接上，不要覆盖。云端临时环境里的克隆不算，做完即弃。
- **Codex 总协调。** 简单任务自行完成。对能独立交付的工作，由总协调决定分工，指定子代理负责具体成果，如完成某项实现及测试、撰写可执行的任务单或独立验收并复测。调查和评审可以并行，写入共用仓库时明确交接，上一位交回后下一位再动手。总协调负责整合、处理分歧和汇报验证结果。
- **开工先读日志。** 先 `git pull`，再看[当前进度](docs/project/当前进度.md)和[操作日志](docs/project/操作日志.md)最上面几条。有别人未合并的分支或未完成的待办，先接上或说明。
- **每次改动都记一条。** [操作日志](docs/project/操作日志.md)同时是 Mac 本地的改动记录：推送、发布，本地仓库里还没提交的改动，以及仓库外的本地文件改动（私人样卡、找图 `outputs/`、即梦创作目录等），做完都在最上面加一条：日期时间、操作者（Claude／Codex／Grok／项目方）、改动、位置、推送状态、发布版本和待办。不另设第二份日志。没提交的条目随下一次提交进 PR。
- **提交署名。** 每个提交的说明末尾加一行 `Agent: Claude`、`Agent: Codex` 或 `Agent: Grok`。项目方代为提交 Grok 的产出时也写 `Agent: Grok`。查看谁改了什么：`git log --format='%h %ad %(trailers:key=Agent,valueonly,separator=) %s' --date=short`。
- **分支。** Claude 用 `claude/`、Codex 用 `codex/`、Grok 用 `grok/` 开头的分支，经 PR 合并到 main。直接推 main 前须经项目方同意。
- **发布原试玩网址。** 跨作品首测发布在 here.now 站 `unbound-sketch-yeg9`，统一用 `npm run publish:pilot`。默认沿用线上成卡包，只换页面与脚本；卡池、评分或成卡有变时加 `--fresh`（需本机 PNG 和 Pillow）；先看效果加 `--dry-run`。密钥取自环境变量 `HERENOW_API_KEY` 或 `~/.herenow/credentials`，绝不写入仓库。运行前设 `HERENOW_CLIENT=claude-code` 或 `HERENOW_CLIENT=codex`，here.now 后台会记下每个版本由谁发布。脚本会带上当前线上版本号提交，若对方刚发布过会报 409 而不会覆盖，此时先拉取最新代码再发布。
- **自动发布。** main 上 `src/`、`index.html`、看板娘素材、成卡 PNG 或发布脚本有变化时，GitHub Actions 的“发布跨作品首测”会自动执行上面的命令。push 时若变更触及 `src/data/pilot*.js` 或 `assets/card-prints/`，**自动按 fresh 重打成卡包**；否则沿用线上成卡包（增量）。沿用若仍检测到卡池／评分有变，同一次 job 内自动改走 fresh，**不必再手动 Run workflow**。`workflow_dispatch` 仍保留，仅供排障或 dry-run。发布完成后把 Actions 摘要里的版本号补进日志。
- **智能体若仍要显式触发（可选，非主路径）。** Cursor 云端 GitHub App 令牌即便 Actions=Read and write，对 `workflow_dispatch` 仍可能 403。若需要智能体主动点一次发布，请用 durable 手段之一：把带 `actions:write` 的 classic／fine-grained PAT 存为 Cursor secret 供云端用；或在本机已 `gh auth`、能跑 `gh workflow run` 的 self-hosted worker。主路径仍是上面的仓库自动 fresh，不依赖这些。
- **GitHub Pages 只作归档和旧存档兼容。** 海王星早期测试已结束，不再作为发行站或日常验收目标。新玩家进入[跨作品试玩站](https://unbound-sketch-yeg9.here.now/)。Pages 用 `pages-archive.html` 生成归档说明，用 `pages-pilot.html` 为原来的 `?pool=pilot` 书签提供同源跨作品入口。保留 `pilotOnly=false` 和旧卡资源，避免清理旧档或丢掉混合进度。保留 `_config.yml` 对原始首页与 `assets/card-prints/` 的排除，勿恢复 `.nojekyll`。两个 `pages-*.js` 模板按部署提交读取成卡并支持导出分享图。涉及归档入口或旧档兼容时运行 `node --test test/pages.test.mjs`，再验归档页、旧书签和原存档。

## 多 AI 分工与交接

项目方同时用四个 AI。**2026-12-11 起，Claude、Codex、Grok 三个按额度轮转，谁有额度谁接着干，任何一个都可能做任何事**（查资料、找图、评分、写代码、改网站、写文档、审别人的结果），不再按固定分工派活。Gemini 主要找图和创意讨论（[找图提示词](docs/prompts/gemini-找图.md)、[背景卡](docs/prompts/gemini-创意讨论.md)），它的结论经项目方贴回后才算数。

各家对话互相看不到，项目方在任何一边聊定的事，另一边都不知道，所以**仓库是唯一的共同记忆**。Grok 第一次接手或新开对话时，项目方先把 [Grok 交接](docs/project/Grok交接.md) 整段贴过去。

| 谁 | 擅长（参考，不是限制） | 能否直接改仓库 |
|---|---|---|
| Codex | 大段工程实现：功能、数据管线、脚本、构建与发布 | 能 |
| Claude | 任务单、审 PR、图片与界面终审、维护当前进度与日志 | 能 |
| Grok | 在 X 追官方首发图、批量初稿；其余工作同样可接 | 视所用环境而定；不能时回传文字、CSV 或代码，由项目方或其他 AI 入库并署 `Agent: Grok` |
| Gemini | 找图、创意讨论 | 不能，只回文字和 CSV |

不论谁做，都不自行改卡池、评分口径或已发布卡号，这些由项目方拍板。

- **开工。** `git pull`，读[当前进度](docs/project/当前进度.md)、日志最上面几条、[任务单](docs/project/任务单/)里状态为“待做”或“进行中”的单子。看到别人未合并的分支先接上或说明。Claude Code 里可用 `/handoff` 一步做完（`.claude/skills/handoff/`）。
- **收工。** 改写当前进度页（线上版本、进行中、待办、只在对话里定了的事），在日志顶部加一条，和改动放在同一个 PR。没推送代码但项目方定了事，也要更新当前进度。
- **项目方在别处定的事。** 项目方说“我在 Codex／Grok／Gemini 那边定了……”时，当场写进当前进度的「只在对话里定了」一节，落实成规则或代码后删掉。
- **写任务单。** 交给别的 AI 做的工程活按[任务单模板](docs/project/任务单/模板.md)写单子，提交到 `docs/project/任务单/`，项目方只需对接手的 AI 说“做任务单 xxx”。做完的一方把单子状态改成已完成并写上 PR。
- **交给网页 AI（Gemini，或不能改仓库时的 Grok）。** 用 `python3 scripts/ai-pack.py make` 生成自带背景、规则和回传格式的整份提示词，项目方整段复制过去；回包用 `ai-pack.py check` 查格式，再按上方外审规则抽查后入库。提示词和格式说明在 [docs/prompts](docs/prompts/README.md)。
- **标明推测。** 写进仓库的结论，凡是没核实的都标“推测”或“待核”。

