# 白间可玛 · N～UR 卡图与美术资产提示词（草案 2026-12-10，已按 Gemini 人设草稿调整）

> **和人设的关系。** 人设草稿里，她在网站界面要趴在横线上，但能完整走进任何一格分镜。卡框也算一格。所以每张卡就是“她乱入某个作品类型时留下的一格”：N～SR 是日常、青春漫画的格子，穿常服；SSR、UR 是她乱入游戏、奇幻等作品，换上那一格的衣服。这一条已写进给 Gemini 的修改意见第 3、4 条，人设定稿后再核对。
>
> 本版改动：N 新增“卡摊横线”（她的招牌姿势，建议考虑当 N 主推）；N-3 雨天改成“墨线画出来的雨”；SR 新增“偷练登场姿势”；第六节新增第 19 幕的“第二页”纪念卡和深夜续画两张。年龄仍按约 22 岁写，等人设定稿再改。

五档都按 SSR／UR 的标准画场景：人物在场景里，和地点、道具有互动。五张各自独立，不连成故事。N、R、SR 穿现在的常服，SSR、UR 换新衣服。每档给一张主推和两三张备选，没被选上的都留作可玛的美术资产。

> 定图前不提交 GitHub。出图后把编号告诉 Claude，再定稿入库。

---

## 〇、先看这里：已经有的东西

翻本机时发现 12-08 已经做过两套新衣装和六张卡面草稿（缩略图：[已有新衣装与卡面草稿.jpg](已有新衣装与卡面草稿.jpg)）：

| 衣装 | 设定立绘 | 已有卡面草稿（竖版 3:4） | 画面 |
|---|---|---|---|
| 街机夜战 | 即梦 `7497`（`~/Documents/即梦/创作/街机夜战衣装立绘生成/`） | `1203`、`2413`、`6293`、`8330` | 靠在街机旁，指尖捏着代币 |
| 装订魔女 | 即梦 `5402`（`~/Documents/` 根目录） | `2971`、`6447` | 书房里甩开斗篷，纸页飞散 |

所以建议 **SSR 用街机夜战，UR 用装订魔女**。装订魔女“纸页飞散、从中抽出一张卡”的画面最贴卡牌游戏主题，又有魔法感，适合 UR。偶像舞台装、星空礼服、午夜放映放在备选里。

已有的六张草稿画面偏“立绘＋背景”，动作和场景关系不够 SSR／UR 的“这一刻发生了什么”。下面的主推提示词把动作做得更完整，也可以拿草稿当底图重新取景（见第五节）。

---

## 一、通用规格（每条提示词都已写进去，这里只是说明）

- **画幅。** 卡是 5:7。即梦用自定义尺寸 **2000×2800**（没有自定义就选 3:4 再裁两边）；Nano Banana 没有 5:7，选 **3:4**，出图后左右各裁约 2.4%。
- **留边。** 头顶留出约 6% 空白，画面下方约 15% 会被姓名栏压住，只放地面和次要背景，不放手、脸或关键道具。人物主体放在中间 70% 宽度里，N 的内嵌窗、R 的拱顶窗都能裁进去。
- **画风。** 沿用可玛自己的漫画画法：粗细有别的墨线、平涂色块、局部印刷网点、暖色调。背景同样用墨线＋平涂，不要写实照片感、不要 3D 渲染。这样和现有卡面里的动画官方插画放在一起不突兀。
- **不要出现**：文字、Logo、水印、边框、卡牌 UI。框由出卡脚本加。
- **档位递进**：N 安静、近；R 有动作；SR 动作大、可以有速度线；SSR 加强光影和场地关系；UR 让环境本身在“发生事情”。

### 发给 AI 的参考图

| 用在 | 上传哪几张（仓库路径 `docs/project/design/看板娘/跳格/`） |
|---|---|
| N、R、SR（常服） | ① `跳格-人设基准板-v1.1.png` ② `跳格-拆包-正式立绘.png`（脸部近景）；有大动作或转身时加 ③ `跳格-三视图-v1.1.png` |
| SSR 街机夜战 | ① 即梦 `7497` 设定立绘 ② `跳格-拆包-正式立绘.png` |
| UR 装订魔女 | ① 即梦 `5402` 设定立绘 ② `跳格-拆包-正式立绘.png` |
| 其他新衣服 | ① `跳格-人设基准板-v1.1.png`（只取脸和发型） ② `跳格-拆包-正式立绘.png` |

**图生图哪里最好用：** 人物身份全靠参考图，所以**每一张都要上传参考图**，不要纯文生图。效果最好的是：
1. **N 和 R**：动作不大，以基准板为主参考，脸和服装几乎都能守住。
2. **SSR、UR 用已定稿的衣装立绘当参考**：服装细节（夹克补丁、斗篷网点内衬、锥子皮套）全靠参考图，文字描述只是补充。
3. **在已有草稿上重新取景**（第五节）：比从零生成稳，适合 SSR／UR 主推。
4. **全新衣服**（偶像、星空礼服等）最容易走样。先单独出一张全身服装设定立绘（第四节的“先出设定”提示词），定稿后再拿它当参考画卡面。

---

## 二、身份锁定前缀（每条提示词最前面都要加，已写在下面每条里）

这段来自动作视频的经验：不加的话，模型会把眉毛改成细弯眉、画风变成别的动画风。

```
保持参考图人物的长相和画风完全不变：她是约22岁的成年女性白间可玛，蓬松略不对称的珊瑚红短卷发，头顶一撮翘起的大卷，额前一道墨黑卷钩；短而粗的红色色块眉毛（不是细弯眉），琥珀色眼睛配粗黑上眼线，鼻梁和双颊有明显雀斑，笑时露出一颗小虎牙，成年女性脸型；红手环戴在她本人左腕。画法是粗细有别的粗墨线、平涂色块、局部印刷网点，不要柔和渐变、腮红或高光变多，不要变成其他动画画风，不要写实或3D。
```

英文版（Nano Banana 用英文更稳）：

```
Keep the character from the reference images exactly the same: Shiroma Koma, an adult woman about 22, fluffy slightly asymmetric coral-red short curly hair with one big curl sticking up on top and a single ink-black curl hook over the forehead; short thick red block eyebrows (NOT thin arched brows), amber eyes with bold black upper lash lines, clear freckles across the nose and cheeks, one small snaggle fang when smiling, adult face proportions; red wristband on HER OWN LEFT wrist. Art style: manga ink lines with strong line-weight variation, flat color fills, partial printed halftone dots, warm palette. No soft gradients, no extra blush or glossy highlights, no other anime style, not realistic, not 3D.
```

### 常服描述（N、R、SR 用，接在前缀后面）

```
服装与参考图一致：墨黑无袖短上衣，白色翻边短裤，红白低帮帆布鞋配黑鞋带，细绳椭圆吊坠垂在胸前；窄柠檬黄腰带在她本人左腰略偏前打结，垂下一长一短两条黄带尾；两片白色软布从后腰黄带下缘接出，外面纸白、内衬网点，贴在臀后。
```

英文：`Outfit exactly as reference: black sleeveless short top, white cuffed shorts, red-and-white low-top canvas sneakers with black laces, thin-cord oval pendant on the chest; narrow lemon-yellow sash knotted at her own left hip slightly forward with one long and one short tail; two soft white cloth flaps hanging from the back of the sash, paper-white outside with halftone lining.`

### 通用收尾（每条最后加）

```
竖版5:7卡面插画，单人，画面里不要出现文字、Logo、水印、边框或卡牌界面。人物主体放在画面中间七成宽度内，头顶留少量空白，画面最下方约15%只放地面和次要背景。背景同样用墨线和平涂网点画法，与人物同一画风。
```

英文：`Vertical 5:7 trading-card illustration, solo character. No text, logos, watermark, border or card UI. Keep the figure within the central 70% of the width, small margin above the head, and only floor or minor background in the bottom 15%. Background drawn in the same ink-line, flat-color and halftone style as the character.`

---

## 三、各档场景提示词

用法：**前缀 ＋（常服或衣装描述）＋ 本条场景 ＋ 通用收尾**，整段粘贴进新会话，附上第一节表里的参考图。每条都能单独用。

### N｜常服

**N-0 卡摊横线（人设招牌姿势，建议考虑当主推）**
```
本次画面：一条粗细不均的漆黑墨线横贯画面中下部，她双肘撑在墨线上、上半身趴在线后探出来，像守着柜台。面前横线上摆着一包银色锡箔卡包，她屈起指节在墨线上轻敲，另一只手捏着卡包顶角朝镜头递过来，歪头露出小虎牙笑。背景是暖象牙色漫画原稿纸，飘着几张卡牌剪影和网点碎片。胸像到腰部，平视。墨线以下只露出线本身，不画她的下半身。
```
EN：`Scene: a thick, uneven black ink line runs across the lower-middle of the image like a shop counter. She leans on it with both elbows, upper body popping up from behind it. A silver-foil card pack sits on the line; she taps the ink line with a knuckle while holding the pack's top corner out toward the viewer, head tilted with a fanged grin. Background is warm ivory manga manuscript paper with floating card silhouettes and halftone flecks. Chest-to-waist shot, eye level. Nothing of her body below the ink line.`

**N-1 街角午后（原主推）**
```
本次画面：午后的街角咖啡店，她坐在窗边的高脚凳上，双手捧着一只冒热气的马克杯，侧过身朝镜头眯眼笑，露出小虎牙。窗外是行人和斜照的暖光，窗玻璃上有淡淡的倒影。中景，膝盖以上，镜头与她视线平齐。安静、亲切。
```
EN：`Scene: a street-corner café on a sunny afternoon. She sits on a tall stool by the window, holding a steaming mug in both hands, turning toward the viewer with a squinting grin showing her fang. Pedestrians and warm slanting light outside, faint reflection on the glass. Medium shot from the knees up, eye level. Calm and friendly.`

**N-2 漫画店书架**
```
本次画面：小小的漫画书店里，她踮脚从高处书架抽出一本漫画，回头看向镜头，像是发现了好东西，眼睛发亮。书架上塞满彩色书脊，暖色灯光。中景，腰部以上，略低机位。
```
EN：`Scene: a tiny manga bookstore. She stands on tiptoe pulling a volume from a high shelf and glances back at the viewer, eyes lit up as if she found something great. Shelves packed with colorful spines, warm lamp light. Medium shot from the waist up, slightly low angle.`

**N-3 墨线雨（呼应人设第 15 幕：她只淋过画出来的雨）**
```
本次画面：她站在一格漫画雨景里，雨是用直尺拉出的又细又密的墨线斜斜落下，地上点着网点水洼。她把一个卡包举在头顶挡雨，仰头伸出另一只手去接雨线，好奇又开心地朝镜头笑。背景是漫画街角，店里透出暖光。中景，大腿以上。
```
EN：`Scene: she stands inside a manga rain panel; the rain is dense, thin diagonal ink lines ruled with a straightedge, with halftone puddles on the ground. Holding a card pack over her head, she reaches up with her other hand to catch the ink-line rain, smiling at the viewer, curious and delighted. Manga street corner with warm shop light behind. Medium shot from mid-thigh up.`

### R｜常服

**R-1 樱花道（主推）**
```
本次画面：春天的樱花小路，她走在前面，转过上半身回头朝镜头挥手（挥她本人左手，红手环可见），笑得很开。花瓣在风里飘，后腰两片白布被风轻轻掀起。镜头在她身后稍远，七分身。
```
EN：`Scene: a cherry-blossom path in spring. She walks ahead, twists her upper body to look back and wave at the viewer with her own left hand (red wristband visible), big open smile. Petals drift in the wind and the two white back flaps lift slightly. Camera a little behind her, three-quarter body shot.`

**R-2 天台放学后**
```
本次画面：夕阳下的天台，她坐在栏杆边，一条腿晃着，把一张卡牌对着夕阳举起来看，侧脸被染成橙色，嘴角上扬。远处是城市天际线和电线。七分身，侧前方机位。
```
EN：`Scene: a rooftop at sunset. She sits on the edge by the railing, one leg swinging, holding a single trading card up against the setting sun to look at it; her profile is tinted orange, a small smile. City skyline and power lines in the distance. Three-quarter body, front-side angle.`

**R-3 夏日冰棒**
```
本次画面：盛夏的老街小卖部门口，她咬着一根冰棒，另一只手把第二根递向镜头，眯眼笑。头顶是蓝天和白云，门口挂着风铃和招牌布帘（不写字）。半身到七分身。
```
EN：`Scene: midsummer, in front of an old corner shop. She bites one popsicle and holds out a second one toward the viewer, squinting with a grin. Blue sky and clouds, a wind chime and a blank cloth shop curtain. Half to three-quarter body.`

### SR｜常服

**SR-1 游乐园（主推）**
```
本次画面：傍晚的游乐园，旋转木马的灯刚亮起，她一手抓着一串气球、一手举着棉花糖，在木马前原地转了半圈，回头朝镜头大笑，后腰白布和黄带尾被转圈甩起来，网点内衬露出来。背景有灯串和摩天轮，画面略带倾斜构图和动感线。全身。
```
EN：`Scene: an amusement park at dusk, the carousel lights just switching on. Holding a bunch of balloons in one hand and cotton candy in the other, she spins half a turn in front of the carousel and laughs back at the viewer; the white back flaps and yellow sash tails swing out showing the halftone lining. String lights and a Ferris wheel behind, slightly tilted composition with motion lines. Full body.`

**SR-2 跳出分镜格**
```
本次画面：她从一格漫画分镜框里纵身跳出来，一只脚还踩在框线上，另一只脚已跨到框外，单手撑着框边，朝镜头伸出另一只手像要拉人进来。框内是黑白网点的漫画画面，框外是暖象牙色纸面，纸页和网点碎片向外飞散。全身，略仰视，强烈透视。
```
EN：`Scene: she leaps out of a manga panel frame, one foot still on the panel border and the other already outside, one hand braced on the frame edge, the other reaching toward the viewer as if to pull them in. Inside the panel is black-and-white halftone manga art; outside is warm ivory paper, with paper scraps and halftone fragments flying outward. Full body, slight low angle, strong perspective.`
（这张最像她“从分镜里翻出来”的人设，适合做备选主推。）

**SR-3 开包瞬间**
```
本次画面：她盘腿坐在堆满卡包的地板上，正撕开一个卡包，一张发光的卡从包里弹出来，她身体后仰、眼睛瞪圆、嘴张成“哇”，周围散着撕开的包装和卡牌。俯视略斜机位，全身。
```
EN：`Scene: she sits cross-legged on a floor covered with card packs, tearing one open; a glowing card pops out and she leans back with wide eyes and an open-mouthed "wow". Torn wrappers and cards scattered around. Slightly tilted high angle, full body.`

**SR-4 偷练登场姿势（人设第 6 幕）**
```
本次画面：她一只脚踩在一道粗黑分格框线上，一手叉腰，另一只手拉起柠檬黄腰带的长带尾迎风甩开，摆出热血漫主角的定格架势，下巴高扬、眼神自信，后腰两片白布页被风掀起。背后是放射状的集中线和网点。全身，仰视。
```
EN：`Scene: one foot planted on a thick black panel-border line, one hand on her hip, the other flinging out the long tail of her lemon-yellow sash in the wind, striking a hot-blooded shonen-hero freeze-frame pose, chin up, confident eyes, the white back flaps blown up. Radial speed lines and halftone behind. Full body, low angle.`

### SSR｜新衣装

**街机夜战衣装描述（SSR 用，替换常服描述）：**
```
服装与参考图1的街机夜战设定一致：钴蓝色短款飞行夹克，袖口和下摆是藏青罗纹，左袖有一块绿色像素补丁；里面是米白背心；炭黑色宽松工装束脚裤，裤脚到小腿、用抽绳收口；腰间挂一个银色圆形代币盒；藏青米白配色高帮运动鞋，柠檬黄鞋带；红手环在她本人左腕。
```
EN：`Outfit exactly as the "Arcade Night" reference: cobalt-blue cropped bomber jacket with navy ribbed cuffs and hem, a green pixel patch on the left sleeve; cream tank top underneath; loose charcoal cargo jogger pants ending at mid-calf with drawstring cuffs; a round silver token case clipped at the hip; navy-and-cream high-top sneakers with lemon-yellow laces; red wristband on her own left wrist.`

**SSR-1 赢下最后一局（主推，Codex 当时的卡面构想）**
```
本次画面：深夜的街机厅，屏幕上刚亮起胜利的光，她单手还按在摇杆上，转身用拇指把一枚金色代币弹向镜头，代币在半空翻转、带一道光痕，她对着镜头得意地挑眉笑、露出小虎牙。身后一排街机屏幕的粉蓝霓虹光打在她身上，地面反光。七分身，略低机位，代币在画面前景。
```
EN：`Scene: a late-night arcade, the cabinet screen just flashing a victory glow. One hand still on the joystick, she turns and flicks a gold token toward the viewer with her thumb; the token spins mid-air with a light trail, and she raises a brow with a smug fanged grin. Pink and blue neon from a row of cabinets rims her figure, reflective floor. Three-quarter body, slightly low angle, token in the foreground.`

**SSR-2 双人对战台**
```
本次画面：街机厅的对战台前，她一脚踩在凳子上，身子前倾猛拍按键，屏幕的光把她的脸照成青色，额前卷发被风扇吹起，眼神专注、嘴角带笑。屏幕外溢出像素火花和碎块。七分身，侧前方。
```
EN：`Scene: at a versus cabinet in the arcade, one foot up on the stool, she leans in slamming the buttons; screen light turns her face cyan, her forelock blown by a fan, focused eyes with a grin. Pixel sparks and blocks burst out of the screen. Three-quarter body, front-side angle.`

**SSR-3 抓娃娃机**
```
本次画面：她趴在抓娃娃机的玻璃上，鼻尖快贴到玻璃，盯着爪子夹起一只像卡包形状的毛绒玩偶，表情紧张又期待。玻璃里外都是彩色灯，玻璃上有她的倒影。半身，平视。
```
EN：`Scene: she presses against a claw machine's glass, nose almost touching it, watching the claw lift a plush shaped like a card pack, tense and hopeful. Colorful lights inside and outside, her reflection on the glass. Half body, eye level.`

**SSR-4 偶像舞台（新衣服，需先出设定）**
```
服装：舞台偶像装，黑色无袖上衣配柠檬黄领结，白色多层荷叶短裙，腰后保留两片白布页做成燕尾，红白高筒靴，左腕红手环换成带亮片的红色腕带，耳边别一个小麦克风。
本次画面：演唱会舞台中央，她单手握话筒、另一只手指向观众席，正唱到高音，眼睛闭着笑。顶上的追光打下来，台下是一片红黄荧光棒的海，彩纸在空中飘。七分身，仰视。
```
EN：`Outfit: idol stage costume — black sleeveless top with a lemon-yellow bow tie, white tiered ruffle mini skirt, the two white back flaps reshaped into tailcoat tails, red-and-white knee-high boots, a sequined red wristband on her own left wrist, small headset mic. Scene: center stage at a concert, mic in one hand, other hand pointing at the crowd, singing a high note with eyes closed and smiling. Spotlights from above, a sea of red and yellow glow sticks below, confetti in the air. Three-quarter body, low angle.`

### UR｜新衣装

**装订魔女衣装描述（UR 用，替换常服描述）：**
```
服装与参考图1的装订魔女设定一致：深紫色带兜帽的短斗篷，内衬是纸白色带印刷网点，领口有一枚黄铜方形扣；白色立领长袖衬衫；深紫色短裙，下面是短裤；棕色皮腰带，侧挂一把装在皮套里的装订锥（锥尖完整收进皮套），腰带上缠着一卷红线；棕色短靴；红手环在她本人左腕。
```
EN：`Outfit exactly as the "Binding Witch" reference: short deep-purple hooded cape with paper-white halftone lining and a square brass clasp at the collar; white high-collared long-sleeve shirt; deep-purple mini skirt over shorts; brown leather belt with a bookbinding awl in a leather sheath at the side (the awl tip fully inside the sheath) and a coil of red thread wound on the belt; brown ankle boots; red wristband on her own left wrist.`

**UR-1 收回散落的画稿（主推）**
```
本次画面：夜里的旧书房，一阵风把满屋画稿吹散成漩涡，她站在漩涡中央，甩开斗篷，用一根红线把飞散的纸页一张张拉回来，纸页沿着红线排成弧形。她另一只手从中捏住一张正在发光的卡牌，转头对镜头狡黠地笑。台灯的暖光和卡牌的冷光交错，书架高耸，纸页上隐约有不同画风的漫画格。全身，略仰视，画面有向外旋转的动势。
```
EN：`Scene: an old study at night. A gust has blown every manuscript page into a whirling vortex; she stands at its center, flaring her cape, drawing the scattered pages back one by one along a red thread so they line up in an arc. With her other hand she plucks out one glowing trading card and looks back at the viewer with a sly grin. Warm desk-lamp light crosses the card's cool glow, towering bookshelves, faint manga panels in different art styles on the pages. Full body, slightly low angle, outward spiraling motion.`

**UR-2 星空礼服（新衣服，需先出设定，呼应 UR 星屑纹理）**
```
服装：深蓝色露肩长礼服，裙摆由深蓝渐暗到墨黑，上面点着细碎星屑和小星座连线（用网点和白点画，不要写实闪粉），腰间仍是窄柠檬黄缎带在她本人左腰打结，后腰两片白布页加长成半透明披纱，红手环在左腕。
本次画面：星河里漂浮着成百上千张卡牌，像星群一样缓缓旋转，她赤脚站在一张放大的卡牌上，伸手轻触一张漂过的卡，卡牌被碰到时亮起。她回头看向镜头，温柔地笑。背景是深蓝星河和金色光尘。全身，画面纵深大。
```
EN：`Outfit: deep-blue off-shoulder long gown fading from navy to ink black, dotted with fine star-dust and small constellation lines (drawn with halftone and white dots, not realistic glitter); the narrow lemon-yellow sash still knotted at her own left hip; the two white back flaps lengthened into sheer trailing veils; red wristband on her left wrist. Scene: hundreds of trading cards float in a galaxy, slowly orbiting like star clusters. Barefoot, she stands on one enlarged card and reaches out to touch a passing card, which lights up as she touches it. She looks back at the viewer with a gentle smile. Deep-blue starfield with golden light dust. Full body, deep perspective.`

**UR-3 午夜放映（Codex 当时设想、还没出过图的第三套衣装）**
```
服装：墨黑高腰阔腿裤，白衬衫，酒红色胶片纹披肩，银色票根形发夹别在黑色卷钩旁，红手环在左腕。
本次画面：空无一人的老电影院，放映机在她身后亮起，光束穿过尘埃打在银幕上，银幕里放的是黑白漫画分镜。她站在光束里回头，把半张票根递向镜头，嘴角带笑。座椅是酒红丝绒，光束里飘着细尘。全身或七分身，逆光。
```
EN：`Outfit: ink-black high-waisted wide-leg trousers, white shirt, wine-red shawl with a film-strip pattern, a silver ticket-stub hair clip next to her black forelock curl, red wristband on her left wrist. Scene: an empty old cinema. The projector lights up behind her, the beam cutting through dust onto a screen showing black-and-white manga panels. Standing in the beam, she turns back and hands half a ticket stub toward the viewer with a smile. Wine-red velvet seats, dust floating in the light. Full or three-quarter body, backlit.`

---

## 四、全新衣服：先出设定立绘

偶像舞台装、星空礼服、午夜放映，以及下面第六节的衣服，第一次出图时**先用这条出一张全身设定立绘**，定稿后再拿它当参考画卡面。

```
（身份锁定前缀）
请根据参考图中的同一位角色，生成一张单人全身服装设定立绘。竖版，全身，平视，正面略侧，站姿自然，浅暖象牙白纯色背景，不要场景、不要文字。服装：【填入衣服描述】。脸、发型、眉毛、雀斑、小虎牙与参考图完全一致。
```

---

## 五、在已有草稿上重新取景（SSR／UR 最稳）

把已有卡面草稿当图1、拆包立绘当图2：

```
（身份锁定前缀）
以图1这张卡面为基础重新绘制：保持同一角色、同一张脸、同一套服装和同一个场景，只改动作和构图。新的动作：【从第三节对应条目里复制“本次画面”】。脸部细节以图2为准。（通用收尾）
```

- 街机夜战：用 `8330`（已去掉鞋侧星形的那版）当图1。
- 装订魔女：用 `6447`（较新的那版）当图1。

---

## 六、额外美术资产（不进卡池也能用）

都用常服或指定衣服，参考图同第一节。前缀和收尾照加。

| 编号 | 用途 | 本次画面 |
|---|---|---|
| X-1 | 市场店员（素材清单 D 项） | 换上柠檬黄围裙，站在摆满卡包的小摊后面，一手拿卡包一手比“1”，朝镜头招揽客人。半身。 |
| X-2 | 升级弹窗 | 双手捧着一只发光的小宝箱，踮脚递向镜头，眼睛笑成弯弧。半身，背景留纯色好抠图。 |
| X-3 | 夏日祭浴衣 | 珊瑚红底白色分镜格纹浴衣，柠檬黄腰带，夜里的庙会，手拿苹果糖回头，背后烟花。 |
| X-4 | 冬装 | 墨黑短款羽绒服配柠檬黄围巾和红毛线帽，雪夜便利店门口呼出白气，捧着热饮。 |
| X-5 | 生日／周年 | 常服，戴纸皇冠，捧着插卡牌形蜡烛的蛋糕，彩带飘下。 |
| X-6 | 404 页 | 常服，从画面边缘的白色空隙里只探出半个身子，一手抓着分镜框线，另一只手朝镜头伸，表情“抓紧！”。纯色背景。 |
| X-7 | 空状态 | 常服，坐在一个空荡荡的大分镜格里，抱着膝盖朝镜头歪头。纯色背景。 |

| X-8 | 「第二页」纪念卡（人设第 19 幕，可做 Lv 里程碑特殊卡） | 常服。阳光照亮的跨次元卡摊，她单手撑在粗黑横线上，另一只手朝镜头用力挥，珊瑚红卷发和黑卷钩被风扬起，背景浮着许多卡牌剪影，鼻尖和左脸颊沾着一点墨迹。画面下方留空，签名「白间可玛 / 白間 コマ」和小虎牙记号后期再加，不让 AI 写字。 |
| X-9 | 深夜续画（人设第 18 幕） | 常服。深夜，她坐在铺满暖象牙色原稿纸的桌前，握着蘸水笔认真画自己的“第二页”，台灯暖光，脚边是七八张揉皱的废稿，脸上蹭了墨。侧前方，半身。 |

X-2、X-6、X-7 要用在网页上，背景请写“纯绿色背景”方便抠图。

---

## 七、出图后

1. 每档挑一张主图，编号告诉 Claude（即梦编号或文件名）。
2. Claude 按各档图窗试排五张成卡，给你看整套梯度。
3. 定稿后再入库：卡号、形态（常服／街机夜战／装订魔女……）、入池方式另行确认。
