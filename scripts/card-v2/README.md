# SSR／UR 新卡面出卡（试行）

框、纹理和叠法来自 `docs/project/design/卡面改版/`。只换 SSR／UR 正面，卡背沿用旧版。

1. 准备工作目录：`sample.json`（`[{id, rarity, name, form, work}]`）、`art/<id>.webp`（画面）、`assets/` 放 `SSR框.png`、`UR框.png`、`SSR纹理遮罩.png`、`UR星屑遮罩.png`。
   - 已发行旧卡没有现成裁片时，直接从 `assets/card-prints/<id>/front.png` 裁旧图窗 `(42,42,958,1168)`，比例 0.82，新窗约 0.70，两侧会再裁掉一点。
   - 第四批用 `私人样卡/第四批1000人/卡图/<id>.webp`。
2. `node scripts/card-v2/render-front.mjs <工作目录>` → `plain/<id>.png`（框＋名牌，无工艺层），100 张约 1 分钟。
3. `python3 scripts/card-v2/finish.py <工作目录>` → `成卡/<id>/front.png`（静态工艺层，光在左上），需要 scipy，100 张约 5.5 分钟 CPU。

2026-12-10 试出 100 张（旧卡 SSR 37＋UR 13，第四批 SSR 37＋UR 13），总览在项目文件「新卡面试出100张」。

## 2026-12-10 全量

- 旧卡 781 张：775 张用 Mac 打包的原图（`prep-old.py` 按原裁切框），海王星 6 张取 `assets/neptunia/<id>.webp` 上部，透明底补浅紫渐变。
- 第四批 220 张：已有图的 SSR 163＋UR 57。
- 共 1,001 张正面，约 1.9 GB，存在云端工作目录，未入库；总览 21 页在项目文件「新卡面全量」。工艺层 4 核并行约 0.8 秒一张。

## 2026-12-10 底角修复（第二次重出 775 张）

- 问题：SSR 名牌是直角长方形、画在框上面，盖住框底部两个斜切角，名牌底边和框内沿之间还露一条画面；UR 画面方角露出八角框切角外。
- 修法（`render-front.mjs`）：SSR 名牌垫到框下面，四边外扩到 8px，由框切掉四角；整卡用框轮廓做遮罩。工作目录 `assets/` 另需 `SSR轮廓.png`、`UR轮廓.png`（框 alpha 填满内洞，可用 `生成工艺层.py` 的 sil 或 scipy `binary_fill_holes` 生成）。
- `prep-old.py` 比对旧图窗时读环境变量 `OLDFRONT` 指向的旧正面目录（仓库里的正面已换新，要用 714b61a 的旧正面）。
- 原图包在项目文件「旧卡SSR-UR原图.tar.part*」。第四批 220 张上线前也要用修复后的脚本出。

## 2026-12-12 · 第四批静态工艺与复验

[5A 工艺室](preview/README.md)在项目方确认后仍使用批准时的固定清单、抽卡小表和批次索引。5B 以 `64a81483` 的第四批 v1 正面为底稿，按卡号、人物主编号、形态、作品和图源摘要匹配。只给 187 张 SSR 和 59 张 UR 叠一层静态工艺，不重新取景或出卡背。5B 本机成品和 5A 的 6 张第四批试样逐字节一致。

从仓库根目录使用 5A 环境和已经生成的试样复算。需要本机 Git 中有基线 246 个原正面对象，脚本不按需下载。默认模式只在临时目录生成，检查完释放，在 `outputs/受控验收/phase5b/verification.json` 记录结果。复算时核对完整透明度，逐张交叉核算 UR 亮度，并和登记版本的指纹及已落盘的文件核对。

```sh
outputs/受控验收/phase5a/venv/bin/python -B scripts/card-v2/finish-wave4.py
npm run check:pilot
npm test
```

`--install` 仅用于原始 v1 稀疏环境的一次性安装。目标路径必须不存在，卡表、清单及索引必须仍是基线。安装时的报告在 `phase5b/report.json`。本机已经升版，不要再次安装。资产清单的 `成卡版本`、正面 SHA-256、`pilot-wave4.js` 的 `printRevision` 和生成的 `pilot-draw.js` 需要保持一致。

正式站使用的资源按版本目录和分包位置寻址。上传仍须完整检出并重打全部成卡包，局部预演只核验受影响的组。参见[发布与扩池检查](../../docs/project/发布与扩池检查.md)。
