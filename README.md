# ACGN 角色收藏卡牌

这个项目为动画、漫画、游戏和轻小说中的角色制作双面收藏卡。同一角色在多部作品中以相同形态登场时共用一张卡，形态有实质变化时可另设卡位。每张卡的收藏稀有度都能追到人物、形态、取分作品和评审依据。[项目资料索引](docs/project/README.md) · [收录与形态规则](docs/project/overview.md) · [制卡与评分](docs/project/design/README.md)

## 跨作品首测与角色卡资产

原试玩网址现有 4,077 张双面角色卡，含前三批 3,100 张和第四批 977 张。第四批剩余 23 张暂缓。原有卡号、卡包和 ACGN1 玩家存档继续使用。图鉴支持按六维数值升降序排列。自抽卡可生成礼物码和分享图，玩家达到 3 级后每天可领取 3 张好友赠卡。每个卡号都有一对可直接查看的 1000 × 1400 成卡 PNG。五档工艺沿用 v1.4，未裁原图保存在本机。[第三批名单与图源](docs/project/design/第三批600人/) · [第四批记录](docs/project/design/第四批1000人/) · [进入跨作品首测](https://unbound-sketch-yeg9.here.now/) · [查看全部成卡与标准](docs/project/design/角色卡资产/README.md) · [卡包与功能验收](docs/project/design/跨作品首测与功能验收.md)

主页的卡包栏可横滑切换所有已有卡包。市场的「卡包一览」按常驻、本期和收藏展示 17 款卡包。「本期供货」直接展示新卡实装、当周主题和图鉴补完计划。卡包可从当期供货、免费货架或星屑兑换获得。[查看 17 款包面](docs/project/design/乱入企划卡包封面.webp)

2026-12-08，白间可玛上线原试玩网址。她会在主页等级条及图鉴、奖杯和市场的标题栏上互动。「存档」菜单可隐藏看板娘，开启系统的「减少动态效果」时使用静态立绘。[原址上线与验收记录](docs/project/design/跨作品首测与功能验收.md)

## 本期角色池

截至 2026-12-06，已整理 **13,824 部作品**。冻结名册包含 13,126 个基础卡位和 331 个净增形态，共 **13,457 张规划卡**。其中 **13,426 张已定档并完成六维五档初评**，另有 31 张暂缓。六维评分总表还收录 145 张已审批配角卡，共 **13,571 张**。首批可玩卡池覆盖五档和 280 个评分作品版本，含跨作归属的图鉴共 282 项。[六维总表 CSV](docs/project/data/card-scores.csv) · [六维总表 Excel](docs/project/data/card-scores.xlsx) · [逐卡档位](docs/project/design/全池稀有度/已评.csv) · [暂缓清单](docs/project/design/全池稀有度/待评.csv) · [数据摘要](docs/project/data/snapshot.json)

| N | R | SR | SSR | UR |
|---:|---:|---:|---:|---:|
| 2,347 | 3,478 | 4,248 | 2,485 | 868 |

九份外审包均已验收。最后一轮处理 717 张，其中 691 张按证据定档，26 张由项目方授权作主观定档。另有 3 张按已发行版本暂定为 R，已计入上表。[逐作依据](docs/project/design/全池稀有度/逐作依据.csv) · [本轮收尾](docs/project/design/全池稀有度/协作/项目收尾/说明.md) · [主观定档明细](docs/project/design/全池稀有度/主观定档.csv) · [暂定 R 明细](docs/project/design/全池稀有度/项目方暂定档.csv)

配角扩池另设候选名册。前四批已审 400 人，305 张基础卡通过并完成定档与六维初评，40,284 名候选仍待审。本页五档数量按上面的冻结名册统计。[配角评审与定档](docs/project/design/配角入池评审/) · [待审配角候选](docs/project/data/support-candidates.csv)

## 资料与制卡

| 想了解什么 | 从这里开始 |
|---|---|
| 哪些作品、人物和形态能入池 | [项目总览](docs/project/overview.md) · [作品名册](docs/project/data/works.csv) · [出演关系](docs/project/data/appearances.csv) |
| 一张卡为什么得到这个稀有度 | [稀有度规则与卡包试算](docs/project/design/制卡方案.md) · [人物关注分](docs/project/data/popularity.csv) · [外审记录](docs/project/design/全池稀有度/协作/README.md) |
| 卡面、卡背六维和用图如何制作 | [六维量表与五档卡面标准](docs/project/design/跨作品评分与五档卡面标准.md) · [双面卡模板](docs/project/design/双面卡模板.html) · [图源与裁切](docs/project/design/卡面选图与裁切.json) |
| 如何继续维护项目 | [最新交接](docs/project/交接-2026-12-06.md) · [维护约定](AGENTS.md) · [历史资料版本](docs/project/README.md#资料版本) |

## 海王星试玩

《海王星 · 次元图鉴》是早期小规模测试，已于 2026-12-12 归档。原型包含 18 位角色、24 张卡和 3 部游戏的图鉴。[已发行卡表](src/data/neptunia.js) · [新旧档对照](docs/project/design/稀有度判例.csv) · [素材出处](docs/neptunia-card-materials.csv)

现在请前往[跨作品试玩站](https://unbound-sketch-yeg9.here.now/)。以前在 GitHub Pages 玩过跨作品版的玩家，可用原设备和浏览器[打开旧档](https://gumu1226.github.io/acgn-dimension-cards/?pool=pilot)。两站进度不会自动同步。请先分别备份。试玩站只接受兼容的 ACGN1 存档，导入会覆盖当前进度。海王星 NEP1 存档或含旧版专属卡片、卡包的混合存档请保留原件。

试玩的抽卡玩法改编自神户小德（双双最乖）创作的《1000 亿分之一》及其社区维护版，作品图鉴参考了《次元万象 · Bangumi 角色收藏》。[上游社区源码](https://github.com/qiyongzheng/100bcards) · [改版说明](docs/neptunia-theme-study.md)

## 本地校验与运行

在仓库根目录运行 `python3 scripts/check-project-data.py --rarity-pool --rarity-workers` 可复算卡位与各档数量。试玩需要 Node.js 22 或更高版本。运行 `npm run dev` 后打开 <http://127.0.0.1:5173/>，用 `npm test` 检查抽取、图鉴和存档。

扩池或改动发布流程时，另跑 `npm run check:pilot` 和 `npm run check:pilot-browser`。环境准备、自动发布范围、稀疏检出与正式站只读验收见[发布与扩池检查](docs/project/发布与扩池检查.md)。

跨作品首测在原 here.now 网址独立发布。用 `npm run publish:pilot` 构建并发布到 `unbound-sketch-yeg9`，main 上相关改动合并后也会由 GitHub Actions 自动发布。卡池或评分有变时加 `--fresh`，用 `node scripts/build-pilot-site.mjs --webp` 重新生成带版本目录、缩略图和双面图的成卡包。该站只装入首测卡表、卡包和成卡，浏览器打开新版时清理原海王星存档，使用 ACGN1 导入导出。

离线首测版运行 `node scripts/offline.mjs --pilot --webp`，在 `私人样卡/首批500人/跨作品首测.html` 打开。两条命令的 `--webp` 选项使用 Python 3 和 Pillow，可通过 `PILOT_IMAGE_PYTHON` 选择解释器。

[GitHub Pages](https://gumu1226.github.io/acgn-dimension-cards/) 默认显示归档说明。Pages 专用模板保留原站的跨作品存档入口。海王星的历史代码、素材及离线构建仍可用于本地回查。
