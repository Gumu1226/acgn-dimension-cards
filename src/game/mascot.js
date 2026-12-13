// 看板娘白间可玛（原名跳格）趴在主页、图鉴、奖杯、市场的标题栏上。显隐偏好只留本机，阅读记录随 ACGN1 导出。
import { createClipPlayer } from './mascot-player.js';
import { createKomaMemory, komaEcho } from './koma-memory.js';
export const MASCOT_LINES = {
  zh: {
    empty: '包拆完啦，去市场看看？',
    chest: '宝箱在闪哦～点开看看！',
    levelUp: '升级啦！宝箱给你备好了。',
    trophy: '新奖杯到手，厉害！',
    welcome: '欢迎回来！还有 {n} 包没拆。',
    welcomeNone: '欢迎回来！存档已经接上了。',
    packUR: 'UR！让我也沾沾运气！',
    packSSR: '出 SSR 了，不错嘛～',
    tips: ['抓到你啦！我是白间可玛，叫我可玛吧。', '翻个面？我偷看一眼卡背的六维图。', '咦，眼熟？重复卡会变成星屑哦。', '想找谁？来，我陪你翻图鉴。', 'SSR 和 UR，拖着晃一晃会反光！', '星屑能在市场换包。我陪你挑？'],
    hide: '隐藏看板娘', show: '显示看板娘', name: '看板娘白间可玛',
  },
  'zh-Hant': {
    empty: '包拆完啦，去市場看看？',
    chest: '寶箱在閃喔～點開看看！',
    levelUp: '升級啦！寶箱幫你備好了。',
    trophy: '新獎盃到手，厲害！',
    welcome: '歡迎回來！還有 {n} 包沒拆。',
    welcomeNone: '歡迎回來！存檔已經接上了。',
    packUR: 'UR！讓我也沾沾運氣！',
    packSSR: '出 SSR 了，不錯嘛～',
    tips: ['抓到你啦！我是白間可瑪，叫我可瑪就行～', '卡背印著六維圖，翻過來看看！', '抽到重複的卡會變成星屑。', '圖鑑裡能查到每張卡的出處。'],
    hide: '隱藏看板娘', show: '顯示看板娘', name: '看板娘白間可瑪',
  },
  en: {
    empty: 'All out of packs! Check the Market?',
    chest: 'The chest is glowing. Open it!',
    levelUp: 'Level up! Your chest is ready.',
    trophy: 'New trophy! Nice one!',
    welcome: 'Welcome back! {n} packs still sealed.',
    welcomeNone: 'Welcome back! Your save is loaded.',
    packUR: 'A UR! Let me borrow some of that luck!',
    packSSR: 'An SSR! Not bad at all~',
    tips: ["Gotcha! I'm Koma Shiroma. Just call me Koma.", 'Flip a card to see its stat chart on the back!', 'Duplicate cards turn into stardust.', 'The Collection shows where every card comes from.'],
    hide: 'Hide guide', show: 'Show guide', name: 'Koma, the guide',
  },
  ja: {
    empty: 'パック切れだね。マーケットを見てみる？',
    chest: '宝箱が光ってるよ～開けてみて！',
    levelUp: 'レベルアップ！宝箱を用意したよ。',
    trophy: '新しいトロフィー、すごい！',
    welcome: 'おかえり！未開封のパックが {n} 個あるよ。',
    welcomeNone: 'おかえり！セーブを引き継いだよ。',
    packUR: 'UR！その運、ちょっと分けて！',
    packSSR: 'SSR が出たね、やるじゃん～',
    tips: ['つかまえた！白間コマだよ、コマって呼んでね。', 'カードの裏には六角チャートがあるよ！', 'ダブったカードは星屑になるよ。', '図鑑では各カードの出典が見られるよ。'],
    hide: '看板娘を隠す', show: '看板娘を表示', name: '看板娘・白間コマ',
  },
  ko: {
    empty: '팩을 다 열었네. 마켓 가 볼래?',
    chest: '상자가 반짝여~ 열어 봐!',
    levelUp: '레벨 업! 상자 준비해 뒀어.',
    trophy: '새 트로피 획득, 대단해!',
    welcome: '어서 와! 아직 안 뜯은 팩이 {n}개 있어.',
    welcomeNone: '어서 와! 저장 데이터를 이어 왔어.',
    packUR: 'UR! 나도 그 운 좀 나눠 줘!',
    packSSR: 'SSR이 나왔네, 제법인데~',
    tips: ['잡았다! 난 시로마 코마, 코마라고 불러줘.', '카드 뒷면에 육각 차트가 있어!', '중복 카드는 별가루가 돼.', '도감에서 카드마다 출처를 볼 수 있어.'],
    hide: '가이드 숨기기', show: '가이드 보이기', name: '가이드 코마',
  },
  es: {
    empty: 'Sin sobres. ¿Vamos al Mercado?',
    chest: '¡El cofre brilla! Ábrelo.',
    levelUp: '¡Subiste de nivel! Tu cofre está listo.',
    trophy: '¡Nuevo trofeo, genial!',
    welcome: '¡Bienvenido de nuevo! Quedan {n} sobres por abrir.',
    welcomeNone: '¡Bienvenido de nuevo! Tu partida está cargada.',
    packUR: '¡Una UR! ¡Pásame un poco de esa suerte!',
    packSSR: '¡Una SSR! Nada mal~',
    tips: ['¡Te pillé! Soy Koma Shiroma, llámame Koma.', '¡Gira una carta para ver su gráfico al dorso!', 'Las cartas repetidas se vuelven polvo estelar.', 'La Colección muestra el origen de cada carta.'],
    hide: 'Ocultar guía', show: 'Mostrar guía', name: 'Koma, la guía',
  },
  fr: {
    empty: 'Plus de paquets ! On va au Marché ?',
    chest: 'Le coffre brille ! Ouvre-le.',
    levelUp: 'Niveau supérieur ! Ton coffre est prêt.',
    trophy: 'Nouveau trophée, bravo !',
    welcome: 'Bon retour ! Encore {n} paquets à ouvrir.',
    welcomeNone: 'Bon retour ! Ta sauvegarde est chargée.',
    packUR: 'Une UR ! Prête-moi un peu de ta chance !',
    packSSR: 'Une SSR, pas mal du tout~',
    tips: ['Je t’ai eu ! Je suis Koma Shiroma, appelle-moi Koma.', 'Retourne une carte pour voir son graphique au dos !', 'Les doublons se changent en poussière d’étoile.', 'La Collection indique la source de chaque carte.'],
    hide: 'Masquer la guide', show: 'Afficher la guide', name: 'Koma, la guide',
  },
  de: {
    empty: 'Keine Packs mehr. Zum Markt?',
    chest: 'Die Truhe leuchtet! Mach sie auf.',
    levelUp: 'Level-up! Deine Truhe ist bereit.',
    trophy: 'Neue Trophäe, stark!',
    welcome: 'Willkommen zurück! Noch {n} Packs ungeöffnet.',
    welcomeNone: 'Willkommen zurück! Dein Spielstand ist geladen.',
    packUR: 'Eine UR! Gib mir was von dem Glück ab!',
    packSSR: 'Eine SSR, gar nicht schlecht~',
    tips: ['Erwischt! Ich bin Koma Shiroma – nenn mich einfach Koma.', 'Dreh eine Karte um – hinten ist ihr Werte-Diagramm!', 'Doppelte Karten werden zu Sternenstaub.', 'In der Sammlung steht die Quelle jeder Karte.'],
    hide: 'Begleiterin ausblenden', show: 'Begleiterin einblenden', name: 'Begleiterin Koma',
  },
  it: {
    empty: 'Bustine finite! Andiamo al Mercato?',
    chest: 'Lo scrigno brilla! Aprilo.',
    levelUp: 'Livello su! Il tuo scrigno è pronto.',
    trophy: 'Nuovo trofeo, grande!',
    welcome: 'Bentornato! Hai ancora {n} bustine da aprire.',
    welcomeNone: 'Bentornato! Il salvataggio è caricato.',
    packUR: 'Una UR! Passami un po’ di fortuna!',
    packSSR: 'Una SSR, niente male~',
    tips: ['Preso! Sono Koma Shiroma, chiamami Koma.', 'Gira una carta per vedere il grafico sul retro!', 'Le carte doppie diventano polvere di stelle.', 'La Collezione mostra la fonte di ogni carta.'],
    hide: 'Nascondi guida', show: 'Mostra guida', name: 'Koma, la guida',
  },
  pt: {
    empty: 'Acabaram os pacotes! Vamos ao Mercado?',
    chest: 'O baú está brilhando! Abra.',
    levelUp: 'Subiu de nível! Seu baú está pronto.',
    trophy: 'Novo troféu, mandou bem!',
    welcome: 'Bem-vindo de volta! Ainda há {n} pacotes fechados.',
    welcomeNone: 'Bem-vindo de volta! Seu progresso foi carregado.',
    packUR: 'Uma UR! Me empresta essa sorte!',
    packSSR: 'Uma SSR, nada mal~',
    tips: ['Te peguei! Sou a Koma Shiroma, pode me chamar de Koma.', 'Vire a carta para ver o gráfico no verso!', 'Cartas repetidas viram poeira estelar.', 'A Coleção mostra a fonte de cada carta.'],
    hide: 'Ocultar guia', show: 'Mostrar guia', name: 'Koma, a guia',
  },
  ru: {
    empty: 'Пакеты кончились. Заглянем на рынок?',
    chest: 'Сундук светится! Открой его.',
    levelUp: 'Новый уровень! Сундук уже готов.',
    trophy: 'Новый трофей, здорово!',
    welcome: 'С возвращением! Нераспечатанных пакетов: {n}.',
    welcomeNone: 'С возвращением! Сохранение загружено.',
    packUR: 'UR! Поделись со мной удачей!',
    packSSR: 'SSR! Очень неплохо~',
    tips: ['Попался! Я Сирома Кома, зови меня просто Кома.', 'Переверни карту — сзади её диаграмма!', 'Повторные карты превращаются в звёздную пыль.', 'В коллекции указан источник каждой карты.'],
    hide: 'Скрыть гида', show: 'Показать гида', name: 'Гид Кома',
  },
  ar: {
    empty: 'نفدت الحزم! هل نزور السوق؟',
    chest: 'الصندوق يلمع! افتحه.',
    levelUp: 'ارتقيت مستوى! صندوقك جاهز.',
    trophy: 'كأس جديدة، رائع!',
    welcome: 'أهلًا بعودتك! لديك {n} حزم لم تُفتح.',
    welcomeNone: 'أهلًا بعودتك! تم تحميل حفظك.',
    packUR: 'UR! أعرني شيئًا من حظك!',
    packSSR: 'SSR! ليس سيئًا أبدًا~',
    tips: ['أمسكتك! أنا شيروما كوما، ناديني كوما.', 'اقلب البطاقة لترى مخططها في الخلف!', 'البطاقات المكررة تتحول إلى غبار نجوم.', 'المجموعة تعرض مصدر كل بطاقة.'],
    hide: 'إخفاء المرشدة', show: 'إظهار المرشدة', name: 'المرشدة كوما',
  },
  hi: {
    empty: 'पैक खत्म! मार्केट देखें?',
    chest: 'संदूक चमक रहा है! खोलो।',
    levelUp: 'लेवल अप! तुम्हारा संदूक तैयार है।',
    trophy: 'नई ट्रॉफी, शाबाश!',
    welcome: 'फिर से स्वागत है! अभी {n} पैक खोलने बाकी हैं।',
    welcomeNone: 'फिर से स्वागत है! तुम्हारा सेव लोड हो गया।',
    packUR: 'UR! थोड़ी किस्मत मुझे भी दो!',
    packSSR: 'SSR! बढ़िया~',
    tips: ['पकड़ लिया! मैं शिरोमा कोमा हूँ, मुझे कोमा बुलाओ।', 'कार्ड पलटो, पीछे उसका चार्ट है!', 'दोहराए कार्ड स्टारडस्ट बन जाते हैं।', 'कलेक्शन में हर कार्ड का स्रोत दिखता है।'],
    hide: 'गाइड छिपाएँ', show: 'गाइड दिखाएँ', name: 'गाइड कोमा',
  },
  id: {
    empty: 'Paketnya habis! Mampir ke Pasar?',
    chest: 'Petinya bersinar! Buka, yuk.',
    levelUp: 'Naik level! Petimu sudah siap.',
    trophy: 'Trofi baru, keren!',
    welcome: 'Selamat datang kembali! Masih ada {n} paket belum dibuka.',
    welcomeNone: 'Selamat datang kembali! Simpananmu sudah dimuat.',
    packUR: 'UR! Bagi sedikit keberuntunganmu!',
    packSSR: 'SSR! Lumayan juga~',
    tips: ['Ketahuan! Aku Koma Shiroma, panggil saja Koma.', 'Balik kartunya untuk melihat grafik di belakang!', 'Kartu ganda berubah jadi debu bintang.', 'Koleksi menunjukkan sumber setiap kartu.'],
    hide: 'Sembunyikan pemandu', show: 'Tampilkan pemandu', name: 'Pemandu Koma',
  },
  th: {
    empty: 'ซองหมดแล้ว ไปดูที่ตลาดไหม?',
    chest: 'หีบกำลังเรืองแสง เปิดดูสิ!',
    levelUp: 'เลเวลอัป! เตรียมหีบไว้ให้แล้ว',
    trophy: 'ได้ถ้วยรางวัลใหม่ เก่งมาก!',
    welcome: 'ยินดีต้อนรับกลับ! ยังมีซองที่ยังไม่เปิด {n} ซอง',
    welcomeNone: 'ยินดีต้อนรับกลับ! โหลดเซฟเรียบร้อยแล้ว',
    packUR: 'UR! แบ่งโชคให้หน่อยสิ!',
    packSSR: 'SSR! ไม่เลวเลยนะ~',
    tips: ['จับได้แล้ว! ฉันชิโรมะ โคมะ เรียกว่าโคมะก็ได้', 'พลิกการ์ดดูกราฟด้านหลังสิ!', 'การ์ดซ้ำจะกลายเป็นละอองดาว', 'ในสมุดสะสมดูที่มาของการ์ดแต่ละใบได้'],
    hide: 'ซ่อนไกด์', show: 'แสดงไกด์', name: 'ไกด์โคมะ',
  },
  tr: {
    empty: 'Paketler bitti! Pazara bakalım mı?',
    chest: 'Sandık parlıyor! Aç bakalım.',
    levelUp: 'Seviye atladın! Sandığın hazır.',
    trophy: 'Yeni kupa, harika!',
    welcome: 'Tekrar hoş geldin! Açılmamış {n} paketin var.',
    welcomeNone: 'Tekrar hoş geldin! Kaydın yüklendi.',
    packUR: 'UR! Biraz şansını bana da ver!',
    packSSR: 'SSR! Hiç fena değil~',
    tips: ['Yakaladım! Ben Shiroma Koma, bana Koma de.', 'Kartı çevir, arkasında grafiği var!', 'Tekrarlanan kartlar yıldız tozuna dönüşür.', 'Koleksiyonda her kartın kaynağı yazar.'],
    hide: 'Rehberi gizle', show: 'Rehberi göster', name: 'Rehber Koma',
  },
  vi: {
    empty: 'Hết gói rồi! Ghé Chợ xem nhé?',
    chest: 'Rương đang sáng kìa! Mở thử đi.',
    levelUp: 'Lên cấp! Rương đã sẵn sàng.',
    trophy: 'Cúp mới, giỏi quá!',
    welcome: 'Chào mừng trở lại! Còn {n} gói chưa mở.',
    welcomeNone: 'Chào mừng trở lại! Đã tải bản lưu.',
    packUR: 'UR! Chia chút may mắn cho tớ với!',
    packSSR: 'SSR! Không tệ đâu~',
    tips: ['Bắt được rồi! Tớ là Shiroma Koma, cứ gọi tớ là Koma nhé.', 'Lật thẻ để xem biểu đồ ở mặt sau!', 'Thẻ trùng sẽ biến thành bụi sao.', 'Bộ sưu tập ghi nguồn của từng thẻ.'],
    hide: 'Ẩn hướng dẫn viên', show: 'Hiện hướng dẫn viên', name: 'Hướng dẫn viên Koma',
  },
};

// 第二轮新增台词：先写简、繁、英、日四种，其他语言缺项时用英文。
const EXTRA_LINES = {
  zh: {
    dupe: '这张你已经有了，换成星屑吧～',
    sameWork: '又是《{work}》！你跟这部很有缘嘛。',
    streak: '连着三包都是{group}角色呢。',
    newCard: '《{work}》的{name}，收下啦！',
    milestone: '已经拆了 {n} 包！是老手了呢。',
    morning: '早呀！今天也来拆一包？',
    noon: '午休时间，拆一包提提神？',
    evening: '晚上好～今天过得怎么样？',
    night: '还不睡？再拆一包就去睡哦。',
    poke1: '嗯？怎么啦？',
    poke2: '别、别戳啦！',
    poke3: '哼，不理你了。',
    sleep: 'Zzz……',
    wake: '啊，你回来啦！',
    sfxUR: '哇——！', sfxSSR: '哦！', sfxLevel: '噔噔！', sfxPoke: '！？',
    groups: { 动画: '动画', 漫画: '漫画', 游戏: '游戏', 轻小说: '轻小说' },
  },
  'zh-Hant': {
    dupe: '這張你已經有了，換成星屑吧～',
    sameWork: '又是《{work}》！你跟這部很有緣嘛。',
    streak: '連著三包都是{group}角色呢。',
    newCard: '《{work}》的{name}，收下啦！',
    milestone: '已經拆了 {n} 包！是老手了呢。',
    morning: '早呀！今天也來拆一包？',
    noon: '午休時間，拆一包提提神？',
    evening: '晚上好～今天過得怎麼樣？',
    night: '還不睡？再拆一包就去睡喔。',
    poke1: '嗯？怎麼啦？',
    poke2: '別、別戳啦！',
    poke3: '哼，不理你了。',
    sleep: 'Zzz……',
    wake: '啊，你回來啦！',
    sfxUR: '哇——！', sfxSSR: '哦！', sfxLevel: '噔噔！', sfxPoke: '！？',
    groups: { 动画: '動畫', 漫画: '漫畫', 游戏: '遊戲', 轻小说: '輕小說' },
  },
  en: {
    dupe: 'You already have this one. Stardust it is~',
    sameWork: '{work} again! You two must be fated.',
    streak: 'Three packs of {group} characters in a row!',
    newCard: '{name} from {work}. Welcome aboard!',
    milestone: '{n} packs opened! You’re a pro now.',
    morning: 'Morning! Open a pack to start the day?',
    noon: 'Lunch break? A pack will perk you up.',
    evening: 'Evening~ How was your day?',
    night: 'Still up? One more pack, then bed!',
    poke1: 'Hm? What is it?',
    poke2: 'H-hey, quit poking!',
    poke3: 'Hmph. Not talking to you.',
    sleep: 'Zzz…',
    wake: 'Oh, you’re back!',
    sfxUR: 'WOW!!', sfxSSR: 'OH!', sfxLevel: 'TA-DA!', sfxPoke: '!?',
    groups: { 动画: 'anime', 漫画: 'manga', 游戏: 'game', 轻小说: 'light novel' },
  },
  ja: {
    dupe: 'これはもう持ってるね。星屑にしよっか～',
    sameWork: 'また『{work}』！ よっぽど縁があるんだね。',
    streak: '3パック連続で{group}のキャラだね。',
    newCard: '『{work}』の{name}、ゲット！',
    milestone: 'もう {n} パック開けたの！ ベテランだね。',
    morning: 'おはよ！ 今日も一パックどう？',
    noon: 'お昼休み？ 一パック開けて元気出そ！',
    evening: 'こんばんは～ 今日はどうだった？',
    night: 'まだ起きてるの？ あと一パックで寝ようね。',
    poke1: 'ん？ どうしたの？',
    poke2: 'ちょ、つつかないでってば！',
    poke3: 'ふん、もう知らない。',
    sleep: 'Zzz…',
    wake: 'あ、おかえり！',
    sfxUR: 'わぁ——！', sfxSSR: 'おっ！', sfxLevel: 'ジャーン！', sfxPoke: '！？',
    groups: { 动画: 'アニメ', 漫画: 'マンガ', 游戏: 'ゲーム', 轻小说: 'ラノベ' },
  },
};
for (const [code, lines] of Object.entries(EXTRA_LINES)) Object.assign(MASCOT_LINES[code], lines);

// 图鉴、奖杯、市场的专属台词
const PAGE_LINES = {
  zh: {
    binderProgress: '已经收了 {n} 张，离全图鉴还差 {left} 张～',
    binderEmpty: '这一格现在空荡荡的呢，先去拆一包，抓几个角色进来吧！',
    trophyNear: '「{name}」只差 {left} 就到手了！',
    trophyIdle: '奖杯都在这儿，慢慢攒～',
    marketFree: '有 {n} 份免费包能领，快去！',
    marketNone: '货架在补货，过会儿再来看看～',
  },
  'zh-Hant': {
    binderProgress: '已經收了 {n} 張，離全圖鑑還差 {left} 張～',
    binderEmpty: '這一格現在空蕩蕩的呢，先去拆一包，抓幾個角色進來吧！',
    trophyNear: '「{name}」只差 {left} 就到手了！',
    trophyIdle: '獎盃都在這兒，慢慢攢～',
    marketFree: '有 {n} 份免費包能領，快去！',
    marketNone: '貨架在補貨，過會兒再來看看～',
  },
  en: {
    binderProgress: '{n} cards collected. {left} to go for a full set~',
    binderEmpty: 'Your collection is empty. Open a pack first!',
    trophyNear: 'Just {left} more for “{name}”!',
    trophyIdle: 'All your trophies live here. Keep at it~',
    marketFree: '{n} free packs to claim. Go go!',
    marketNone: 'The shelves are restocking. Check back soon~',
  },
  ja: {
    binderProgress: 'もう {n} 枚集めたね。コンプまであと {left} 枚～',
    binderEmpty: '図鑑はまだ空っぽ。まずは一パック開けよう！',
    trophyNear: '「{name}」まであと {left}！',
    trophyIdle: 'トロフィーはここ。コツコツいこう～',
    marketFree: '無料パックが {n} 個もらえるよ、急いで！',
    marketNone: '棚は補充中。また後で見に来てね～',
  },
};
for (const [code, lines] of Object.entries(PAGE_LINES)) Object.assign(MASCOT_LINES[code], lines);

// 常触发的台词轮换使用，同一场合不会连着说同一句。
const VARIANTS = {
  zh: {
    dupe: ['老熟人！这回带了星屑来。', '叮铃。猜猜？星屑又多了！', '又见面啦。星屑我替你接住！', '重复卡变星屑，我负责听响。'],
    sameWork: ['又是《{work}》！你俩约好的？', '连着见两次《{work}》，眼熟了吧？', '《{work}》又来啦，我刚好记得！', '《{work}》又找你！这次我坐中间。'],
    streak: ['连着三包见到{group}角色啦！', '{group}三连！这一排可真整齐。', '又是{group}！三回，我可没数错。'],
    newCard: ['新面孔！{name}，欢迎光临！', '{name}！呼，抢在你前面喊了。', '《{work}》来人啦！往这边坐。', '就看一眼。……好吧，再看一眼。', '你看卡，我偷看你笑没笑。'],
    milestone: ['{n} 包啦！来，跟我击个掌！', '拆到 {n} 包！我拍得手都红了。', '{n} 包！允许我替你得意一小会儿。'],
    packUR: ['UR！我先看！……好好好，一起。', 'UR！这回算它赢。就赢一点点！', '哇，UR！我刚才是不是破音了？', '这张 UR 给我瞧瞧，我学学怎么登场！', 'UR！我喊得比你快吧？'],
    packSSR: ['SSR！给我留条缝，我也想看！', 'SSR！我差点把脸贴上去了。', '哇，SSR！我想再看它闪一下。', 'SSR！我也想来个这么帅的出场。'],
    chest: ['宝箱在我手边。你开，我探头！', '宝箱亮了，照得我雀斑都发光。', '看这边！宝箱旁边有个我。', '宝箱！好想开。忍住，手收好。'],
    empty: ['包拆完啦。要不要一起逛市场？', '没包啦。正好，两只手捧着看图鉴！', '没包也能来找我。凳子分你一半？'],
    levelUp: ['升级！我先跳一下，宝箱归你！', '升级宝箱在这儿！空着那只手，击掌？', '又升级了！等我把彩带捋顺。', '升级啦！看我蹦得比你还高。'],
    trophy: ['新奖杯！我能站旁边蹭张合影吗？', '奖杯到手！来，摆个得意的表情。', '新奖杯！嘿，你这回可得意了吧。'],
    welcome: ['回来啦！{n} 包，我一包都没偷拆。', '存档接上啦，还有 {n} 包。数两遍了！', '{n} 包没拆！这回我坐你旁边看。'],
    welcomeNone: ['接上存档啦！还认得我这撮头发吗？', '存档找着啦！猜猜谁探头最快？', '存档接好喽！我往里挪挪，一起玩。'],
    morning: ['早！你看，我这撮头发比我先醒。', '早……啊，哈欠也会传给你吗？', '我先说的早！今天这局算我赢。'],
    noon: ['吃饱没？我这儿刚好有个空位。', '午休！先借你半张凳子，挤得下。', '中午好！今天我跟瞌睡打了个平手。'],
    evening: ['我刚想找人说话。你来得正好！', '今天怎么样？你说，我托着脸听。', '坐这儿！我挪过了，真能坐下。'],
    night: ['嘘，我这撮头发都睡着了。', '困了就去睡，卡包可跑不过我。', '我把摊子收小点，陪你坐一会儿。'],
    poke1: ['嗯？我在。你找哪颗雀斑？', '戳对啦！这里是白间可玛。', '哎，我刚梳好的那一撮！', '干嘛，想跟我比谁手快？'],
    poke2: ['好痒！数雀斑不许上手！', '等会儿，换我戳你两下！', '哈哈，停！我虎牙都藏不住了。'],
    poke3: ['我躲。……头发也得躲！', '这里没人。……糟，笑出声了。', '先躲一会儿。露馅了算你赢。'],
    sleep: ['再眯一小会儿……', '呼……这包我来递……', '嗯……我才没输……'],
    wake: ['我刚才眨了个有点长的眼。', '醒了醒了！脸上没印字吧？', '嗯？我刚梦见自己赢你三局！'],
    binderProgress: ['点名喽！{n} 张到，空位 {left} 个。', '{n} 张，空 {left} 格。你翻，我扶着！', '数完啦！收了 {n} 张，空 {left} 格。'],
    binderEmpty: ['第一格留给谁？我先举个手。', '第一页还空着，猜猜谁会先来？', '图鉴还空着，我先探个头。'],
    trophyIdle: ['奖杯柜借我照一下。头发翘了没？', '哪一座最好看？咱俩一起指！', '你看奖杯，我练练颁奖的姿势。'],
    trophyNear: ['「{name}」差 {left}！我记着呢。', '「{name}」差 {left}，我先练练鼓掌！', '哎，「{name}」就差 {left} 啦！'],
    marketFree: ['这边！免费能领 {n} 份，我数过了。', '免费包有 {n} 份！我替你数了两遍。', '{n} 份可免费领。嘿，我先发现的！'],
    marketNone: ['这会儿没免费包。陪我逛一圈？', '免费包暂时没啦。咱们随便看看。', '等货架换新？我陪你看倒计时。'],
    aside: ['今天这撮头发听话吗？我问它不理我。', '我刚想喊你。哎，你又抢先了！', '先说好，我画你，你可不许偷笑。', '我一笑你也跟着笑。发现了吧？', '教你个帅气的出场。咳……重来！', '我给你留了个好位子。就在我旁边。', '偷看？我都探出半个身子了！', '比谁先笑？……哎呀，这局不算！', '给你个机会，夸夸我今天的发型！', '我就笑一下。虎牙露出来没有？'],
  },
  'zh-Hant': {
    dupe: ['這張你已經有了，換成星屑吧～', '撞卡啦！星屑 +1，不虧不虧。', '又是老熟人……那就拆成星屑攢著吧。', '重複了？星屑罐子又滿了一點。'],
    sameWork: ['又是《{work}》！你跟這部很有緣嘛。', '《{work}》連著來，這是在暗示什麼嗎？', '《{work}》的角色好像特別喜歡你的卡包。', '又一位《{work}》的角色翻進來了！'],
    streak: ['連著三包都是{group}角色呢。', '三連{group}！今天是{group}日嗎？', '{group}角色排著隊來找你了。'],
    newCard: ['《{work}》的{name}，收下啦！', '{name}從《{work}》那一格翻過來了！', '新面孔！《{work}》的{name}，可瑪幫你夾進圖鑑了。', '歡迎{name}！《{work}》又多一位熟人。'],
    milestone: ['已經拆了 {n} 包！是老手了呢。', '第 {n} 包達成！可瑪給你鼓掌——啪啪啪！', '{n} 包了！你的卡冊越來越厚了。'],
    packUR: ['UR！讓我也沾沾運氣！', 'UR——！快、快讓我摸一下！', '是 UR！今天的你閃閃發光！', '天哪 UR！這一格我要裱起來！'],
    packSSR: ['出 SSR 了，不錯嘛～', 'SSR！手氣熱起來了喔。', '哦——SSR！這張很能打呢。', 'SSR 到手，再來一包試試？'],
    chest: ['寶箱在閃喔～點開看看！', '寶箱就在我手邊，快來開！', '叮——寶箱可以領了！', '別讓寶箱等太久，它會鬧脾氣的～'],
    empty: ['包拆完啦，去市場看看？', '卡包空了……市場那邊說不定有免費的喔。', '手上沒包了，去市場補點貨吧！'],
    levelUp: ['升級啦！寶箱幫你備好了。', '等級 UP！寶箱已經在閃了！', '又升一級！快去開寶箱～'],
    trophy: ['新獎盃到手，厲害！', '叮！解鎖新獎盃！', '獎盃櫃又多一座，帥氣！'],
    welcome: ['歡迎回來！還有 {n} 包沒拆。', '回來啦！你還攢著 {n} 包呢。'],
    morning: ['早呀！今天也來拆一包？', '早安～第一包運氣最好喔（可瑪亂說的）。', '早！今天想從哪一格翻進去？'],
    noon: ['午休時間，拆一包提提神？', '午安～吃飽了就來拆一包！', '午間特供：一包好運，現拆現開。'],
    evening: ['晚上好～今天過得怎麼樣？', '傍晚啦，拆一包犒勞自己？', '歡迎回來～今天也辛苦了！'],
    night: ['還不睡？再拆一包就去睡喔。', '夜深了……最後一包，說好了喔！', '這麼晚還來找可瑪？那就陪你一包～'],
    poke1: ['嗯？怎麼啦？', '有事找可瑪？', '幹嘛幹嘛～'],
    poke2: ['別、別戳啦！', '再戳要變形了啦！', '哎呀！很癢的！'],
    poke3: ['哼，不理你了。', '可瑪生氣了，躲起來！', '……（裝作沒看見）'],
    wake: ['啊，你回來啦！', '唔……我沒睡，真的！', '哇！嚇我一跳……歡迎回來！'],
    binderProgress: ['已經收了 {n} 張，離全圖鑑還差 {left} 張～', '收了 {n} 張！剩下 {left} 張還在分鏡外面遊蕩呢。', '{n} 張到手，再抓 {left} 張就滿啦！'],
    trophyNear: ['「{name}」只差 {left} 就到手了！', '「{name}」近在眼前，還差 {left}！', '衝啊！再 {left} 就能拿下「{name}」！'],
    marketFree: ['有 {n} 份免費包能領，快去！', '{n} 份免費包在排隊等你！', '免費的！{n} 份！不領白不領！'],
    marketNone: ['貨架在補貨，過會兒再來看看～', '暫時沒有免費包，等一下就補貨啦。', '貨還在路上，可瑪幫你盯著！'],
  },
  en: {
    dupe: ['You already have this one. Stardust it is~', 'A repeat! +1 stardust, not bad at all.', 'An old friend again… into the stardust jar it goes.', 'Duplicate? Your stardust jar just got a little fuller.'],
    sameWork: ['{work} again! You two must be fated.', '{work} keeps showing up. Is that a sign?', 'The {work} crew really likes your packs.', 'Another one from {work} just climbed in!'],
    streak: ['Three packs of {group} characters in a row!', 'Triple {group}! Is today {group} day?', 'The {group} characters are lining up for you.'],
    newCard: ['{name} from {work}. Welcome aboard!', '{name} just hopped over from {work}!', 'New face! Koma tucked {name} from {work} into your Collection.', 'Welcome, {name}! One more friend from {work}.'],
    milestone: ['{n} packs opened! You’re a pro now.', 'Pack number {n}! Koma’s clapping for you!', '{n} packs! Your binder keeps getting thicker.'],
    packUR: ['A UR! Let me borrow some of that luck!', 'UR!! Quick, let me touch it!', 'It’s a UR! You’re sparkling today!', 'No way, a UR! I’m framing this one!'],
    packSSR: ['An SSR! Not bad at all~', 'SSR! Your luck’s heating up.', 'Ooh, an SSR! This one’s a fighter.', 'SSR get! Try one more?'],
    chest: ['The chest is glowing. Open it!', 'The chest is right by my elbow. Open it!', 'Ding! Your chest is ready!', 'Don’t keep the chest waiting, it gets grumpy~'],
    empty: ['All out of packs! Check the Market?', 'No packs left… the Market might have free ones.', 'Empty-handed? Restock at the Market!'],
    levelUp: ['Level up! Your chest is ready.', 'Level UP! The chest is already glowing!', 'Another level! Go open that chest~'],
    trophy: ['New trophy! Nice one!', 'Ding! Trophy unlocked!', 'One more for the trophy shelf. Cool!'],
    welcome: ['Welcome back! {n} packs still sealed.', 'You’re back! You’ve still got {n} packs saved up.'],
    morning: ['Morning! Open a pack to start the day?', 'Good morning~ The first pack is the luckiest (Koma made that up).', 'Morning! Which panel are we jumping into today?'],
    noon: ['Lunch break? A pack will perk you up.', 'Afternoon~ Eat up, then open a pack!', 'Lunch special: one pack of luck, freshly opened.'],
    evening: ['Evening~ How was your day?', 'It’s evening. Treat yourself to a pack?', 'Welcome back~ You worked hard today!'],
    night: ['Still up? One more pack, then bed!', 'It’s late… last pack, promise?', 'Visiting Koma this late? Fine, one pack together~'],
    poke1: ['Hm? What is it?', 'Need something from Koma?', 'What, what~?'],
    poke2: ['H-hey, quit poking!', 'Keep poking and I’ll lose my shape!', 'Eek! That tickles!'],
    poke3: ['Hmph. Not talking to you.', 'Koma’s mad. Hiding now!', '…(pretending not to see you)'],
    wake: ['Oh, you’re back!', 'Mm… I wasn’t sleeping, honest!', 'Whoa! You scared me… welcome back!'],
    binderProgress: ['{n} cards collected. {left} to go for a full set~', '{n} collected! {left} are still wandering outside the panels.', '{n} down, {left} more and it’s complete!'],
    trophyNear: ['Just {left} more for “{name}”!', '“{name}” is right there. {left} to go!', 'Go go! {left} more and “{name}” is yours!'],
    marketFree: ['{n} free packs to claim. Go go!', '{n} free packs are lining up for you!', 'Free! {n} of them! Grab them!'],
    marketNone: ['The shelves are restocking. Check back soon~', 'No free packs right now. More are on the way.', 'The stock’s still coming. Koma’s keeping watch!'],
  },
  ja: {
    dupe: ['これはもう持ってるね。星屑にしよっか～', 'かぶった！星屑 +1、悪くないね。', 'また会ったね……星屑にして貯めとこ。', 'ダブり？星屑のビンがまた少し満たされたよ。'],
    sameWork: ['また『{work}』！ よっぽど縁があるんだね。', '『{work}』が続くね。何かのお告げかな？', '『{work}』のキャラ、キミのパックがお気に入りみたい。', '『{work}』からまた一人やってきた！'],
    streak: ['3パック連続で{group}のキャラだね。', '{group}の3連続！今日は{group}の日？', '{group}のキャラが列を作って会いに来てるよ。'],
    newCard: ['『{work}』の{name}、ゲット！', '{name}が『{work}』のコマから飛び出してきた！', '新顔！『{work}』の{name}、コマが図鑑に挟んでおいたよ。', 'ようこそ{name}！『{work}』の仲間がまた増えたね。'],
    milestone: ['もう {n} パック開けたの！ ベテランだね。', '{n} パック目達成！コマが拍手しちゃう、パチパチ！', '{n} パック！カード帳がどんどん厚くなってくね。'],
    packUR: ['UR！ わたしにも運を分けて！', 'UR——！は、早く触らせて！', 'UR だ！今日のキミ、キラキラしてる！', 'うそ、UR！このコマは額に入れて飾る！'],
    packSSR: ['SSR が出た！ やるじゃん～', 'SSR！運が温まってきたね。', 'おっ、SSR！このカードは頼れるよ。', 'SSR ゲット！もう一パックいってみる？'],
    chest: ['宝箱が光ってるよ～ 開けてみて！', '宝箱ならわたしの手元にあるよ、開けて！', 'チーン！宝箱が受け取れるよ！', '宝箱を待たせすぎると、すねちゃうよ～'],
    empty: ['パックがなくなったよ。マーケットを見てみる？', 'パックが空っぽ……マーケットに無料のがあるかも。', '手持ちゼロ？マーケットで補充しよ！'],
    levelUp: ['レベルアップ！ 宝箱を用意したよ。', 'レベル UP！宝箱がもう光ってる！', 'またレベルアップ！宝箱を開けに行こ～'],
    trophy: ['新しいトロフィー、すごい！', 'チーン！トロフィー解放！', 'トロフィー棚がまた一つ増えたね、かっこいい！'],
    welcome: ['おかえり！未開封のパックが {n} 個あるよ。', 'おかえり！まだ {n} パック残ってるよ。'],
    morning: ['おはよ！ 今日も一パックどう？', 'おはよう～最初の一パックが一番運がいいんだよ（コマの適当）。', 'おはよ！今日はどのコマから飛び込む？'],
    noon: ['お昼休み？ 一パック開けて元気出そ！', 'こんにちは～ご飯のあとは一パック！', 'お昼の特製：幸運一パック、開けたてだよ。'],
    evening: ['こんばんは～ 今日はどうだった？', '夕方だね。一パック開けて自分にご褒美？', 'おかえり～今日もお疲れさま！'],
    night: ['まだ起きてるの？ あと一パックで寝ようね。', '夜も遅いし……最後の一パック、約束だよ！', 'こんな時間にコマに会いに来たの？じゃあ一パックだけ付き合うね～'],
    poke1: ['ん？ どうしたの？', 'コマに用事？', 'なになに～？'],
    poke2: ['ちょ、つつかないでってば！', 'これ以上つついたら形が変わっちゃう！', 'ひゃっ！くすぐったいよ！'],
    poke3: ['ふん、もう知らない。', 'コマ怒った、隠れちゃう！', '……（見なかったことにする）'],
    wake: ['あ、おかえり！', 'ん……寝てないよ、ほんとだよ！', 'わっ！びっくりした……おかえり！'],
    binderProgress: ['もう {n} 枚集めたね。コンプまであと {left} 枚～', '{n} 枚集めた！残り {left} 枚はまだコマの外をうろうろしてるよ。', '{n} 枚ゲット、あと {left} 枚でコンプだよ！'],
    trophyNear: ['「{name}」まであと {left}！', '「{name}」はもう目の前、あと {left}！', 'がんばれ！あと {left} で「{name}」が手に入るよ！'],
    marketFree: ['無料パックが {n} 個もらえるよ、急いで！', '無料パックが {n} 個、キミを待ってるよ！', 'タダだよ！{n} 個も！もらわなきゃ損！'],
    marketNone: ['棚は補充中。また後で見に来てね～', '今は無料パックがないみたい。もうすぐ補充されるよ。', '品物はまだ届いてないの。コマが見張っとくね！'],
  },
};
for (const [code, lines] of Object.entries(VARIANTS)) Object.assign(MASCOT_LINES[code], lines);

// 网站加载的动作视频：素材放进 assets/mascot/tiaoge-lean-<名字>.mp4 后把名字加到这里，下面两张表里写到的就会自动进轮换
export const MASCOT_CLIPS = ['idle', 'talk', 'point', 'surprise', 'poke', 'sleep', 'look', 'hum', 'wink', 'sigh', 'yawn', 'wave', 'cheer'];

// 每种台词能配哪几段动作、各占多少权重。没做的动作自动跳过；同一段不连着播；
// 惊喜、小欢呼这类起身的大动作，除 UR 外 45 秒内只用一次。升级每一两分钟就有一次，只用小欢呼、眨眼、说话，惊喜留给 UR 和里程碑。表里没有的台词按头像表情挑：指路、惊喜，其余说话
const CLIP_CHOICES = {
  packUR: { surprise: 1 },
  packSSR: { surprise: 1, cheer: 2, wink: 2, talk: 1 },
  milestone: { surprise: 1, cheer: 2 },
  levelUp: { cheer: 2, wink: 1, talk: 1 },
  trophy: { cheer: 2, wink: 1, talk: 1 },
  newCard: { talk: 2, wink: 2, point: 1 },
  sameWork: { talk: 2, wink: 2, nod: 1 },
  streak: { talk: 2, wink: 1, nod: 1 },
  dupe: { talk: 1, poke: 1, sigh: 3 },
  empty: { point: 2, sigh: 2 },
  marketNone: { talk: 1, sigh: 2 },
  trophyIdle: { talk: 1, nod: 1 },
  binderProgress: { talk: 2, wink: 1, nod: 1 },
  tips: { talk: 2, poke: 1, wink: 1, wave: 1 },
  aside: { talk: 2, look: 1, hum: 1, wink: 1 },
  echo: { talk: 2, wink: 2, look: 1 },
  welcome: { wave: 3, point: 1, talk: 1 },
  welcomeNone: { wave: 3, talk: 1 },
  morning: { wave: 2, talk: 1 },
  noon: { wave: 1, talk: 1 },
  evening: { wave: 2, talk: 1 },
  night: { yawn: 2, talk: 1 },
};
// 待机时每隔三到六轮（15～30 秒）穿插一段不说话的小动作；一段都没做时就一直循环待机。打哈欠只在玩家 30 秒没操作后出现
const IDLE_EXTRAS = ['look', 'hum', 'yawn'];
const BIG_CLIP_MS = 45000, BIG_CLIPS = ['surprise', 'cheer'], YAWN_AFTER = 30000;

const SLEEP_HOLD = 2.1, SHOW_MS = 4800, SHOUT_MS = 5600, SLEEP_AFTER = 75000, POKE_WINDOW = 2600, SULK_MS = 9000;

// Q 版头像：标题栏滚出屏幕时，台词改从顶部提示条冒出来，按台词换表情
const FACE_OF = {
  chest: 'point', empty: 'point', marketFree: 'point', trophyNear: 'point', binderEmpty: 'point',
  packUR: 'surprised', packSSR: 'surprised', levelUp: 'surprised', poke2: 'surprised',
  milestone: 'wink', newCard: 'wink', sameWork: 'wink', streak: 'wink', trophy: 'wink', binderProgress: 'wink',
  sleep: 'sleepy', poke3: 'sleepy',
};

// slots：页面名 → 她要趴的那个标题元素。没有登记的页面她就不出现。
export function createMascot({ slots, storeKey, lang, image, faces = {}, clips = {}, reducedMotion, preview = false }) {
  const memory = createKomaMemory({ preview });
  let lastEcho = '', asideNext = true;
  let prefs = { hidden: false, introduced: false };
  try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem(storeKey)) }; } catch {}
  delete prefs.edge; delete prefs.pos;
  const persist = () => { try { localStorage.setItem(storeKey, JSON.stringify(prefs)); } catch {} };
  const pick = key => MASCOT_LINES[lang()]?.[key] ?? MASCOT_LINES.en[key] ?? MASCOT_LINES.zh[key];

  // 结构：.mascot 贴在标题栏的线上；.mascot-clip 的下沿就是那条线，她缩下去时会藏到线后面。
  const root = document.createElement('div');
  root.className = 'mascot';
  root.dataset.i18n = 'manual';
  root.dataset.pose = 'rest';
  root.hidden = true;
  root.innerHTML = `<div class="mascot-clip"><button type="button" class="mascot-figure"><span class="mascot-body"><img alt="" width="165" height="122" decoding="async" draggable="false"></span></button></div><p class="mascot-bubble" role="status" aria-live="polite" hidden><b class="mascot-sfx" aria-hidden="true" hidden></b><span></span></p>`;
  const bubble = root.querySelector('.mascot-bubble'), bubbleText = bubble.querySelector('span'), sfx = root.querySelector('.mascot-sfx');
  const figure = root.querySelector('.mascot-figure'), img = figure.querySelector('img'), bodyEl = figure.querySelector('.mascot-body');
  const toast = document.createElement('div');
  toast.className = 'mascot-toast';
  toast.dataset.i18n = 'manual';
  toast.hidden = true;
  toast.innerHTML = '<img alt="" width="44" height="44" decoding="async"><p role="status" aria-live="polite"></p>';
  document.body.append(toast);
  const toastFace = toast.querySelector('img'), toastText = toast.querySelector('p');
  // 标题栏还在屏幕里吗？顶部留给状态栏，底部留给导航栏
  function inView() {
    const r = figure.getBoundingClientRect();
    return r.bottom - r.height * .35 > 0 && r.top < innerHeight * .82;
  }

  let page = null, current = null, timer = 0, sleepTimer = 0, tiltTimer = 0, sulkUntil = 0, onPoke = null;
  let tipIndex = Math.floor(Math.random() * 3), pokes = [];
  const lastPick = {};
  const active = () => !!page;
  const still = () => reducedMotion.matches;
  const label = () => figure.setAttribute('aria-label', pick('name'));
  label();

  // ---- 动态立绘（趴姿视频做好后接入）：待机循环，其他状态播一次再回待机。没有视频时用静态图 ----
  let player = null;
  const visible = () => active() && !prefs.hidden && !document.hidden && !document.body.classList.contains('fresh');
  const animated = () => visible() && !still() && root.classList.contains('animated');
  let lastInput = Date.now(), lastClip = null, lastBig = 0, idleLoops = 0, idleNext = 3, lastExtra = null;
  function idle() {
    if (!visible() || still() || !player) return;
    idleLoops = 0;
    idleNext = 3 + Math.floor(Math.random() * 4);
    player.play('idle', { loop: true, onLoop: idleTick });
  }
  function idleTick() {
    if (!animated() || !active() || player.name !== 'idle') return;
    if (++idleLoops < idleNext || current || root.classList.contains('asleep')) return;
    let extras = IDLE_EXTRAS.filter(name => player.has(name) && (name !== 'yawn' || Date.now() - lastInput >= YAWN_AFTER));
    if (extras.length > 1) extras = extras.filter(name => name !== lastExtra);
    if (!extras.length) { idleLoops = 0; return; }
    lastExtra = extras[Math.floor(Math.random() * extras.length)];
    player.play(lastExtra, { onEnd: idle });
  }
  function clip(name) {
    if (!animated() || !player.has(name)) return false;
    lastClip = name;
    if (BIG_CLIPS.includes(name)) lastBig = Date.now();
    root.classList.toggle('reach', name === 'point');      // 指路时手会伸到线下
    return player.play(name, { onEnd: () => { root.classList.remove('reach'); idle(); } });
  }
  // 没指定动作时按台词挑：提醒类指路，惊喜类起身，其余就是说话
  const CLIP_OF_FACE = { point: 'point', surprised: 'surprise' };
  function chooseClip(id, extra) {
    const table = CLIP_CHOICES[id];
    if (!table || !player) return extra.clip ?? CLIP_OF_FACE[FACE_OF[id]] ?? 'talk';
    let options = Object.entries(table).filter(([name]) => player.has(name));
    if (id !== 'packUR' && Date.now() - lastBig < BIG_CLIP_MS) {
      const calm = options.filter(([name]) => !BIG_CLIPS.includes(name));
      if (calm.length) options = calm;
    }
    if (options.length > 1) options = options.filter(([name]) => name !== lastClip);
    if (!options.length) return extra.clip ?? 'talk';
    let roll = Math.random() * options.reduce((sum, [, w]) => sum + w, 0);
    for (const [name, w] of options) if ((roll -= w) < 0) return name;
    return options[options.length - 1][0];
  }
  function stopClip() {
    player?.stop();
    root.classList.remove('animated', 'reach');
  }
  function useClip() {
    if (!visible()) { stopClip(); return; }
    if (!img.hasAttribute('src')) img.src = image;
    if (!clips.idle || still()) { stopClip(); return; }
    if (!player) {
      const canvas = document.createElement('canvas');
      canvas.className = 'mascot-video';
      player = createClipPlayer(canvas, clips, ready => root.classList.toggle('animated', ready));
      if (!player) return;
      img.after(canvas);
    }
    if (root.classList.contains('asleep') && player.has('sleep')) player.play('sleep', { holdAt: SLEEP_HOLD });
    else idle();
  }
  reducedMotion.addEventListener?.('change', useClip);
  document.addEventListener('visibilitychange', useClip);
  window.addEventListener('pagehide', stopClip);
  window.addEventListener('pageshow', event => { if (event.persisted) useClip(); });
  // 首包之前整行由 body.fresh 隐藏，首次解除后再创建播放器，不轮询或请求隐藏素材。
  if (document.body.classList.contains('fresh')) {
    const observer = new MutationObserver(() => {
      if (document.body.classList.contains('fresh')) return;
      observer.disconnect();
      useClip();
    });
    observer.observe(document.body, { attributes:true, attributeFilter:['class'] });
  }

  function pose(name) { root.dataset.pose = name; }
  function hop() { if (!still()) { bodyEl.classList.remove('hop'); void bodyEl.offsetWidth; bodyEl.classList.add('hop'); } }
  function render() {
    if (!current) return;
    const line = current.text ?? pick(current.id);
    const group = current.group ? (pick('groups')?.[current.group] ?? current.group) : '';
    bubbleText.textContent = (Array.isArray(line) ? line[current.index % line.length] : String(line))
      .replaceAll('{n}', current.n ?? '').replaceAll('{left}', current.left ?? '').replaceAll('{work}', current.work ?? '')
      .replaceAll('{name}', current.name ?? '').replaceAll('{group}', group);
    sfx.textContent = current.sfx ? pick(current.sfx) : '';
    sfx.hidden = !current.sfx;
    toastText.textContent = bubbleText.textContent;
  }
  function close() {
    clearTimeout(timer);
    current = null;
    bubble.classList.remove('in');
    bubble.hidden = true;
    sfx.hidden = true;
    toast.classList.remove('in');
    toast.hidden = true;
    if (Date.now() >= sulkUntil && !root.classList.contains('asleep')) pose('rest');
  }
  function say(id, extra = {}) {
    if (!visible() || Date.now() < sulkUntil) return false;
    clearTimeout(timer);
    const kind = extra.kind ?? 'say';
    if (kind !== 'think') root.classList.remove('asleep');
    current = { id, ...extra, kind };
    // 有多种说法时随机挑一句，和这个场合上一次说的不一样
    const choices = pick(id);
    if (current.index == null && Array.isArray(choices) && choices.length) {
      let i = Math.floor(Math.random() * choices.length);
      if (choices.length > 1 && i === lastPick[id]) i = (i + 1 + Math.floor(Math.random() * (choices.length - 1))) % choices.length;
      current.index = lastPick[id] = i;
    }
    render();
    bubble.dataset.kind = kind;
    const face = faces[FACE_OF[id] ?? 'happy'];
    if (!inView() && face && kind !== 'think' && id !== 'trophy') {
      // 奖杯另有自己的横幅，这里不重复
      toastFace.src = face;
      toast.dataset.kind = kind;
      toast.hidden = false;
      toast.classList.remove('in');
      void toast.offsetWidth;
      toast.classList.add('in');
    } else {
      bubble.hidden = false;
      bubble.classList.remove('in');
      void bubble.offsetWidth;
      bubble.classList.add('in');
    }
    pose(kind === 'think' && !(animated() && id === 'sleep') ? 'tucked' : animated() ? 'rest' : 'up');
    if (kind !== 'think' && extra.clip !== false && !clip(chooseClip(id, extra))) clip('talk');   // 缺这段动作时用说话顶替
    if (kind !== 'think' && !animated()) hop();
    timer = setTimeout(close, kind === 'shout' ? SHOUT_MS : SHOW_MS);
    if (kind !== 'think') nudge();
    return true;
  }

  // ---- 待机：很久没动静就趴着打瞌睡，玩家一碰屏幕就醒 ----
  function nudge() {
    clearTimeout(sleepTimer);
    sleepTimer = setTimeout(() => {
      if (!active() || prefs.hidden || current) { nudge(); return; }
      say('sleep', { kind: 'think' });
      clearTimeout(timer);
      root.classList.add('asleep');
      if (animated() && player.has('sleep')) player.play('sleep', { holdAt: SLEEP_HOLD });
    }, SLEEP_AFTER);
  }
  function wake() {
    if (!root.classList.contains('asleep')) { nudge(); return; }
    root.classList.remove('asleep');
    close();
    // 接着播打瞌睡的后半段（抬头、揉眼睛），不要被说话动作盖掉
    const dozing = animated() && player.name === 'sleep';
    say('wake', dozing ? { clip: false } : {});
    if (dozing) { lastClip = 'sleep'; player.resume(idle); }
  }
  document.addEventListener('pointerdown', event => { lastInput = Date.now(); if (!root.contains(event.target)) wake(); }, { passive: true });

  // 静态图时偶尔歪一下头
  function tilt() {
    clearTimeout(tiltTimer);
    tiltTimer = setTimeout(() => {
      if (active() && !still() && !root.classList.contains('animated') && !root.classList.contains('asleep')) {
        img.classList.add(Math.random() < .5 ? 'tilt-l' : 'tilt-r');
        setTimeout(() => img.classList.remove('tilt-l', 'tilt-r'), 1700);
      }
      tilt();
    }, 7000 + Math.random() * 8000);
  }

  // ---- 戳一戳：第一下说这一页的情况，连戳会换台词，戳多了缩到线后面躲起来 ----
  figure.addEventListener('click', () => {
    if (root.classList.contains('asleep')) { wake(); return; }
    if (Date.now() < sulkUntil) return;
    const now = Date.now();
    pokes = pokes.filter(t => now - t < POKE_WINDOW);
    pokes.push(now);
    const n = pokes.length;
    if (n >= 7) {
      say('poke3', { kind: 'think' });
      sulkUntil = Date.now() + SULK_MS;
      pokes = [];
      setTimeout(() => { if (Date.now() >= sulkUntil && !current) pose('rest'); }, SULK_MS + 50);
      return;
    }
    if (n === 5) { say('poke2', { kind: 'shout', sfx: 'sfxPoke', clip: 'poke' }); return; }
    if (n === 3) { say('poke1', { clip: 'poke' }); return; }
    if (n > 1) { hop(); return; }
    if (current && current.kind !== 'think') { close(); return; }
    if (onPoke?.(page)) return;
    // 玩家主动来聊天才提起剧场。听过的那句只接一次，再点就在闲话与实用提示之间轮换。
    if (page === 'home' && lang() === 'zh') {
      const record = memory.read();
      const echo = komaEcho(record);
      if (echo && echo !== lastEcho) {
        if (say('echo', { text: echo })) { lastEcho = echo; asideNext = false; }
        return;
      }
      if (record.visited && asideNext) {
        if (say('aside')) asideNext = false;
        return;
      }
      asideNext = true;
    }
    // 第 0 句是首次自我介绍。
    say('tips', { index: 1 + tipIndex++ % (pick('tips').length - 1) });
  });
  bubble.addEventListener('click', close);
  toast.addEventListener('click', close);
  bodyEl.addEventListener('animationend', event => { if (event.animationName === 'mascot-hop') bodyEl.classList.remove('hop'); });
  document.addEventListener('langchange', () => { label(); render(); });

  function paint() { root.hidden = prefs.hidden || !active(); if (root.hidden) { toast.hidden = true; toast.classList.remove('in'); } }
  return {
    memory,
    say,
    close,
    get page() { return page; },
    get hidden() { return prefs.hidden; },
    get speaking() { return current && current.kind !== 'think' ? current.id : null; },
    set onPoke(fn) { onPoke = fn; },
    // 换页时把她搬到新页面的标题栏上；没有标题栏的页面就收起来
    mount(name) {
      const slot = slots[name] ?? null;
      const next = slot ? name : null;
      if (next === page) return;
      close();
      root.classList.remove('asleep');
      page = next;
      if (slot) { slot.classList.add('mascot-slot'); slot.append(root); root.dataset.page = name; nudge(); tilt(); }
      else { clearTimeout(sleepTimer); clearTimeout(tiltTimer); }
      paint();
      useClip();
    },
    setHidden(value) {
      prefs.hidden = value;
      persist();
      if (value) close();
      paint();
      useClip();
    },
    toggleLabel() { return pick(prefs.hidden ? 'show' : 'hide'); },
    // 第一次露面先自我介绍，之后不再重复
    introduce() {
      if (prefs.introduced || !say('tips', { index: 0 })) return false;
      prefs.introduced = true;
      persist();
      return true;
    },
  };
}
