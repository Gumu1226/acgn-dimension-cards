# 海王星 · 次元图鉴

《海王星》系列的非官方角色收藏游戏。拆开卡包可收集 18 位角色的 24 张卡片，再按三部游戏作品查看收藏进度。[开始抽卡](https://gumu1226.github.io/neptunia-dimension-cards/)

游戏把进度保存在当前浏览器。更换设备或网址时，先在原站选择「存档 → 导出存档」并复制存档码。第一次打开新站时，先开一包并返回首页，随后选择「存档 → 粘贴存档码」。确认导入后，原站进度会替换新站进度。

## 跨作品扩充与项目交接

跨作品资料已整理 13,824 部作品与 13,457 个规划卡位。现版海王星可抽 24 张。跨作品收藏稀有度已定档 6,827 张，待评 6,630 张。资料包含全池明细、外审验收、关注分底表、六维规则、抽卡试算和双面卡设计。

[2026-12-06 接续交接](docs/project/交接-2026-12-06.md) · [项目资料索引](docs/project/README.md) · [完整规则与方案](docs/project/overview.md) · [制卡与评分资料](docs/project/design/README.md) · [上次交接快照](https://github.com/Gumu1226/neptunia-dimension-cards/releases/tag/project-handoff-v2) · [首版原始资料](https://github.com/Gumu1226/neptunia-dimension-cards/releases/tag/project-data-2026-12-05)

## 本地运行

使用 Node.js 22 或更高版本，在仓库根目录运行 `npm run dev`，然后打开 <http://127.0.0.1:5173/>。运行 `npm test` 可检查卡池、作品归属和存档格式。

GitHub Pages 从 `main` 分支根目录发布。要部署到其他静态托管服务，可运行 `npm run build` 并上传 `dist/` 内的文件。执行 `npm run build:offline` 可生成单文件版 `dist/neptunia-offline.html`。

## 角色与素材

卡片编号、角色形态、稀有度和作品归属记录在角色表中。卡图位于 `assets/neptunia/`，逐卡素材表列有 Compile Heart 的角色页和原图地址。[角色表](src/data/neptunia.js) · [逐卡素材表](docs/neptunia-card-materials.csv)

抽卡玩法改编自神户小德（双双最乖）创作的《1000 亿分之一》及其社区维护版，作品收藏集的设计参考了《次元万象 · Bangumi 角色收藏》。[上游社区源码](https://github.com/qiyongzheng/100bcards) · [改版说明](docs/neptunia-theme-study.md)
