# 从《1000亿分之一》到《海王星 · 次元图鉴》

海王星版直接从社区维护仓库的 `107785b` 建立分支。改版保留撕包、逐张揭晓、批量开包、库存、升级宝箱和存档备份，用固定角色卡替换了原来按人物和月龄生成卡片的机制。当前收录 24 张卡，覆盖三部游戏。下文中的社区版源码链接指向改动前的副本，方便并排核对。[社区维护仓库](https://github.com/qiyongzheng/100bcards) · [次元万象 · Bangumi 角色收藏](https://canaangame1.ok.kimi.link/)

## 一张卡怎样从卡池进入存档

1. **社区版先生成一个人，再决定抽到他人生中的哪个月。** 历史人物表有 2,000 行原始记录，加载时还会筛选并补入特例。普通人由出生时间、地区和姓名等规则生成。每个阶段可能有不同职业、愿望、属性和稀有度。存档只记类似 `12345:120` 的键，读档时重建这位人物十岁时的卡片。单独修改人物表会留下普通人、地理卡包、历史 UR 和月龄变体。[人物表](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/data/history.js#L4) · [人生快照和读档入口](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game.js#L975)
2. **玩家开始撕包时，整包内容就已确定。** `createPending` 保存第一张和其余预抽结果。多张包会模拟前一张对保底的影响。切换卡包时，`parkPending` 把原包放回对应的库存位置。撕完后，`collectPendingPack` 才正式记入图鉴、扣一包、发经验并清掉待开状态。一包三张相同角色依然会展示三次，作品进度只增加一张。[预抽](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game.js#L4793) · [暂存和切包](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game.js#L4942) · [正式结算](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game.js#L5144)
3. **海王星版用固定卡号贯穿抽取、图鉴、收藏和读档。** 例如，`nepgear` 和 `purple-sister` 是两张卡，都归属角色 `nepgear`。大人涅普缇努是另一位角色，使用 `older-neptune`。普通形态和女神形态可以分别集卡，同一张卡也可以属于多部作品。以后调整卡表顺序或改译名，已获得的卡仍指向原记录。[本版卡表](../src/data/neptunia.js) · [大人涅普缇努的官方设定](https://www.compileheart.com/neptune/v2/characters/?page=adult_neptune) · [Purple Sister 的作品角色页](https://www.compileheart.com/neptune/nepsis/chara/nepgear.php)

## 《次元万象》提供了什么参照

以下数字来自公开网页实际载入的角色表、作品表及其关联，站内标注的数据日期为 2026-12-01。可核对的是浏览器端交付的代码和数据，作者用于采集、选角、打分和清洗数据的后台工程未公开在该页面中。[参考站](https://canaangame1.ok.kimi.link/)

| 观察项目 | 在参考站读到的实现 | 海王星版的处理 |
|---|---|---|
| 角色与作品 | 3,076 张角色卡，1,436 个有成员的作品集，5,406 条归属关系。1,110 张卡属于多部作品。站方说明中的 1,883 是筛选阶段的候选作品数。 | 作品表和角色卡表分开。图鉴总数按不同卡号计算，每张卡向其所属的每部作品各计一次。 |
| 角色卡内容 | `bgmPerson` 从角色记录读取图片、时期、作品、六项属性、属性依据、天赋和可选台词。3,076 张卡均有内嵌 WebP，138 张有非空台词。 | 首版用角色名、英文名、形态、简述、作品和图像。属性、天赋和台词可以在逐项找到设定依据后补充。 |
| 卡包 | 14 种包。基础池五档权重为 10∶10∶5∶2∶1。动画、游戏等主题包先从关联作品筛角色，再按稀有度取卡。 | 基础包参考同一组权重。作品包用 `works` 筛选，形态包用 `formId` 筛选。过滤后没有候选的档位权重归零，其他合格档位维持原有相对权重。 |
| 重复卡 | N、R、SR、SSR、UR 对应 1、3、8、20、50 星屑。星屑可换卡包。收藏按钮上的爱心独立于“已经获得”。 | 沿用五档星屑。30 星屑兑换三张稀有角色包，120 星屑兑换一张 SSR／UR 女神形态包。重复卡和爱心都不增加作品进度。 |
| 资料与性能 | 参考页解压后约 42 MiB，卡图编码在 HTML 内。图片按需解码并限制缓存，角色条目有来源 ID。 | 24 张 WebP 跟随静态站点分文件提供。卡表不内嵌图片编码，浏览器按页面需要读取图片。资料表保留出处，游戏运行时无需访问官方站或 Bangumi。 |

### 两个能直接影响玩家的差异

- **首包刷新。** 我在本地副本用固定抽样复现了一个路径。全新存档首次撕包，预抽首张为 UR，随即在扣包前刷新，参考站的启动逻辑会重新抽整包。在测试中首张变成了 N。社区版的同一段代码用于保证普通新手首张为 N。海王星分支移除了这条启动重抽规则。[社区版对应位置](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game.js#L6748) · [参考站](https://canaangame1.ok.kimi.link/)
- **概率说明。** 参考站的 `drawFromPack` 使用固定基础权重和当前保底，`showOdds` 仍调用历史版的 `levelWeights`。在一级状态调用弹窗时，UR 显示 0.0020%，固定基础池的 UR 权重实际为 1/28，约 3.5714%。海王星分支让抽卡和概率弹窗共用 `packOdds`，显示当前所选包、当前加成下的单张概率。[社区版概率窗口](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game.js#L6393) · [参考站](https://canaangame1.ok.kimi.link/)

## 替换卡池和主题要动哪些代码

| 改动位置，按改版前路径定位 | 要处理的依赖 |
|---|---|
| [历史人物和普通人](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game.js#L952)、[出生与属性数据](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/data/generation.js#L1)、[名称数据](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/data/names.js) | 接管 `personKey`、`loadPerson`、`drawFromPack` 的玩家入口。历史姓名、寿命、地理、同名包和名人专包都不适用于固定角色。旧算法中另有直接抽历史 UR 的分支。 |
| [卡包定义](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game/pack-rules.js#L1)、[抽卡分支](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game.js#L4757)、[等级权重](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game/level-rules.js#L3) | 原版定义了 89 种包。新包要给出包 ID、名称、可抽角色、五档权重、货架档位和每包张数。抽取、包面稀有度标签、概率弹窗和保底共用合格候选。原版名字包、黄金赠包和升级宝箱另有写死的包 ID。 |
| [预抽与结算](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game.js#L4783)、[市场](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game.js#L5638)、[升级宝箱](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game.js#L6414) | 保留撕包时序、库存与货架刷新。模拟第二、第三张时允许读取前一张结果，星屑只在真正撕开后发放。市场、宝箱和兑换的每个包都必须有可抽卡。 |
| [详情卡](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game.js#L4535)、[像素肖像](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game.js#L2249)、[卡包绘制](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game.js#L2637)、[卡背](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game.js#L1651) | 详情里的生卒、剩余寿命、历史愿望和排名改成角色资料。主卡、图鉴缩略图、包面正反、2D 备用封面、市场和宝箱缩略图都有绘制入口。WebGL 撕包的动画和材质可保留。礼物图原来绕过主肖像函数，直接调用 `pxBuild`。 |
| [图鉴索引](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game/collection.js#L4)、[筛选栏](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game.js#L4357)、[图鉴列表](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game.js#L5312)、[奖杯](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game.js#L6571) | 地区、年代、职业、寿命筛选分别换成作品、角色组、形态或稀有度。作品详情列已获得和缺卡。按有限卡池重新定奖杯目标，当前卡池有六张女神形态，对应奖杯的最高档设为六张。 |
| [存档规范化](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game.js#L3743)、[主副本恢复](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game/save-storage.js#L2)、[导出格式](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game/archive-code.js#L1)、[礼物编码](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game.js#L5880) | 给新主题单独的浏览器存档键、导出前缀和格式标识，并统一校验卡号、爱心、待拆包和寄存包。原版礼物编码内含人物数字 ID、月龄和愿望，海王星分支暂未开放赠卡。 |
| [页面与导航](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/index.html#L7)、[主题样式](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/styles/archive.css)、[运行时改标题](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/src/game.js#L3980)、[静态资源服务](https://github.com/qiyongzheng/100bcards/blob/107785b2dfb1410c47c14c231ff9020e0640d448ed6007efba33deb8a37dc80c/scripts/serve.mjs#L7) | 页面标题还会在语言初始化时重写。包面和卡背由 Canvas 绘制，更换 CSS 无法覆盖它们。分支采用中文文案，给静态服务器补了 WebP 类型。原版音效由浏览器合成，可以沿用。 |

## 下一张卡要准备什么

| 内容 | 本版约定 |
|---|---|
| 稳定身份 | 每张可抽卡有一个永久 `id`，一个角色共用一个 `characterId`，用 `formId` 区分通常与变身。字段随卡表发布，收藏、爱心与待拆包都使用永久卡号。 |
| 角色资料 | 中文展示名、原文或英文名、角色组、简介、至少一个已核对的游戏作品 ID、作品角色资料页。多作品关联逐项填写。阵营、组别和作品分别记录。 |
| 游戏设计数据 | N～UR 的收藏稀有度、是否可进限定池、主题包和权重。稀有度是本版设计，角色的官方战力、受欢迎程度和抽取概率分别有自己的含义。 |
| 一张可辨认的卡图 | 资源放入 `assets/neptunia/<卡片ID>.webp`。记录原图地址、对应角色和形态。在窄屏详情卡及图鉴两个尺寸检查裁切。角色缺图时可先用有角色名的占位图测试数据。 |
| 整体视觉 | 站名、主题色、包面正反、标志、卡背、稀有度外框和必要界面文案。货架、3D 卡包、低性能设备的 2D 封面共用同一套包面绘制。 |
| 可扩充内容 | 人物引语记录说话人、原文、版本及出处，译文标注来源。六维评分和天赋分别准备定义、证据与项目自己的评分尺度。当前卡面只展示有资料支持的字段。 |

首批 24 张卡来自 18 位独立角色，其中另列 6 张女神形态卡。已在三部作品的官方角色页核对 55 条归属。《海王星 VII》对应 20 张，《Re★Verse》22 张，《Sisters vs Sisters》13 张。表中数字只统计本次选取的卡片。法尔康采用官方角色目录里单列的通常版，少女版有自己的条目。[24 张卡素材底表](neptunia-card-materials.csv) · [VII 官方角色表](https://www.compileheart.com/neptune/v2/characters/) · [Re★Verse 官方角色表](https://www.compileheart.com/neptune/gogo/chara/) · [Sisters vs Sisters 官方角色表](https://www.compileheart.com/neptune/nepsis/chara/)

每行记录角色页和卡图原地址。20 张卡使用《VII》的角色立绘，另外 4 张采用《Re★Verse》官方角色目录图，适合先检验对应关系和卡面。公开发行所需的图像使用授权尚未核实。既有独立原型中的五个组在本版用作角色筛选，作品收藏集则来自上述三份官方角色表。[素材底表](neptunia-card-materials.csv)

## 本地运行与验收

在仓库根目录执行 `npm run dev`，静态服务的默认地址为 `http://127.0.0.1:5173/`。执行 `npm run build` 可得到 `dist/`。游戏使用本地角色表、图片和浏览器存档，静态网页运行时没有 GPT 账号、API 密钥或后端服务依赖。开发入口采用 ES 模块，通过 HTTP 打开。单文件版由 `npm run build:offline` 生成，输出为 `dist/neptunia-offline.html`，可以保存到电脑后直接用现代浏览器打开。独立原型和社区分支的存档各自独立。

验收可从一个三张包开始。在撕开前刷新，待开卡号顺序应保持一致，库存和星屑不变。若三张都是同一张 UR，正式撕开后应消耗一包，图鉴新增一张，获得 100 星屑。切到作品收藏集，该卡所属作品各增加一张，爱心的开关不会改变完成度。继续检查作品包、形态包的抽取范围，以及导出、导入和手机窄屏的卡图显示。

### 本次验证记录

| 检查 | 实际结果 |
|---|---|
| 社区版基线 | 成功构建。三张包在撕开前刷新后恢复相同卡序，结算一次，图鉴数量与该包的不同卡数一致。 |
| 参考站 | 用固定抽样在已有一张普通卡的存档中抽出三张鲁路修，增加两次重复和 100 星屑。两部关联作品各增加一张。另在全新存档中复现了首包重抽。 |
| 海王星分支 | 全新存档预抽三张绀紫之心，刷新后卡序相同。正式开包后扣一包，卡库只有一张，两次重复共 100 星屑。三个作品集分别为 1/20、1/22、1/13。 |
| 其他功能 | 浏览器验证了角色图片、作品缺卡列表、爱心、中英文检索、市场兑换、奖杯、当前卡包概率，以及导出并重新导入存档。历史版前缀被拒绝。 |
| 显示与离线 | 在窄屏下分别走通了 WebGL 和 2D 备用开包。单文件在禁用网络的 Chromium 中完成抽卡和刷新恢复，没有向外部站点发请求。云端 Chromium 限制直接导航本地文件，单文件验证使用测试浏览器从内存载入同一份 HTML。 |

单元测试可用 `npm test` 重跑。测试覆盖所有卡包的候选与稀有度、角色到作品的关联、素材文件，以及存档格式的往返。[回归用例](../test/neptunia.test.mjs)
