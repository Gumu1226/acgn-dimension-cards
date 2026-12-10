# SSR／UR 新卡面出卡（试行）

框、纹理和叠法来自 `docs/project/design/卡面改版/`（PR 13，分支 `claude/project-thread-j9abu6`）。只换 SSR／UR 正面，卡背沿用旧版。

1. 准备工作目录：`sample.json`（`[{id, rarity, name, form, work}]`）、`art/<id>.webp`（画面）、`assets/` 放 `SSR框.png`、`UR框.png`、`SSR纹理遮罩.png`、`UR星屑遮罩.png`。
   - 已发行旧卡没有现成裁片时，直接从 `assets/card-prints/<id>/front.png` 裁旧图窗 `(42,42,958,1168)`，比例 0.82，新窗约 0.70，两侧会再裁掉一点。
   - 第四批用 `私人样卡/第四批1000人/卡图/<id>.webp`。
2. `node scripts/card-v2/render-front.mjs <工作目录>` → `plain/<id>.png`（框＋名牌，无工艺层），100 张约 1 分钟。
3. `python3 scripts/card-v2/finish.py <工作目录>` → `成卡/<id>/front.png`（静态工艺层，光在左上），需要 scipy，100 张约 5.5 分钟 CPU。

2026-12-10 试出 100 张（旧卡 SSR 37＋UR 13，第四批 SSR 37＋UR 13），总览在项目文件「新卡面试出100张」。
