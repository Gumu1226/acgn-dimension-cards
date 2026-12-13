# 第五阶段 5A · 卡面工艺室

只在本机生成包含 12 张样卡正面的独立页面。所有生成物留在 `outputs/受控验收/phase5a/`，游戏、存档、资产清单和发布构建均不引用这个目录。

## 看样

- 在 Mac 打开 `outputs/受控验收/第五阶段-iPhone工艺预览.command`。Mac 浏览器打开单卡页，iPhone 连接同一可信局域网后用 Safari 打开终端的 iPhone 网址。结束时在终端按 Control+C。
- 卡面左右切换，手机点「选卡」打开 12 张目录。用「左上光」「右下光」固定光向，也可拖动光源板、在光源板上按方向键或点「扫光一次」。鼠标移入卡面会跟随指针。SSR 扫光 0.8 秒，UR 1.2 秒，结束恢复静态。
- 「倾斜感应」由用户主动开启。局域网 HTTP 通常无法获取传感器授权，仍能用光源板。减少动态模式保留点按、键盘和定格，双指放大时暂停跟随。
- 直接打开 `phase5a/site/compare.html` 可离线看四态。点任意卡面查看 1000 × 1400 PNG。无 WebGL 或直接打开本地 HTML 时使用定格图。
- 第四批可单看工艺差异。前三批的历史卡框、名牌和排版本来就可能不同，评估光效请比较静态与两个光向。

## 取样

| 批次 | SSR | UR | 原卡／改版前 | 静态 |
|---|---|---|---|---|
| 第四批 | 阿良良木月火、杀生丸、梅琳娜 | 西蒙、缇娜夏、艾吉奥 | `64a81483` | 从左列正面用 `finish.py` 叠一次 |
| 第一批 | 镜音铃 | 荻野千寻 | `714b61ad` | `64a81483` 现行正面 |
| 第二批 | 星野爱 | 冈部伦太郎 | 同上 | 同上 |
| 第三批 | 我那霸响 | 白鬼院凛凛蝶 | 同上 | 同上 |

读 Git 对象时关闭按需下载。按资产清单验证正面 SHA-256、形态、人物主编号等，历史样本同时比对未裁原图摘要。正式卡背不参与。生成器复用[原工艺遮罩](../../../docs/project/design/卡面改版/特殊工艺/README.md)，UR 按卡提取细纹，切角读取各自正面的实际透明度。

`light.js` 在单张 WebGL 画布上近似还原固定光照前的颜色，再按光向重打光。图像量化和高光裁切不可完全逆转。光效停下直接显示静态 PNG。两张方向定格用同一套着色器分别在 (0.18, 0.12) 和 (0.82, 0.88) 导出。图鉴、列表不接入本次原型，缩小的 JPG 只用于试样目录。

## 本机复现

从仓库根目录运行。要求两个固定版本的相关 Git 对象齐全、Python 3.9 环境已有 Pillow 11.3 和 NumPy 2.0.2、Node 22 以上及项目 Playwright 浏览器。已有本机生成物时，直接用最后一行预览。

```sh
work=outputs/受控验收/phase5a
python3 -m venv --system-site-packages "$work/venv"
"$work/venv/bin/python" -m pip install --only-binary=:all: scipy==1.13.1
"$work/venv/bin/python" scripts/card-v2/preview/make-samples.py
node scripts/card-v2/preview/proofs.mjs
node scripts/card-v2/preview/verify.mjs
node scripts/card-v2/preview/serve.mjs
```

默认仅监听回环地址，加 `--lan` 才开放一个私网地址并打开 Mac 浏览器。仅允许读取预览页、样卡和指定遮罩。5A 试样已获项目方确认。[5B 本机静态工艺](../README.md)完成后仍以固定的历史发行版本复现本页。5C 的游戏内光效另用 `outputs/受控验收/第五阶段-iPhone游戏预览.command`，详见[游戏内验收](../../../docs/project/验收/2026-12-12-第五阶段工艺验收.md)。
