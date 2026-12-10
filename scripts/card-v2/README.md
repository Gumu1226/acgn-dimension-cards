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
