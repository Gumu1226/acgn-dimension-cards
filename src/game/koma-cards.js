// 档案内的画册试样。它不参与抽卡、星屑结算、图鉴计数或 ACGN1。
const prints = [
  { tier: 'N', art: 'N-0', title: '卡摊横线',
    text: '咚、咚！听得见吧？摊子这么长，我试了好几回，就这儿敲起来最好听。' },
  { tier: 'R', art: 'R-1', title: '樱花道',
    text: '有一瓣掉进了书缝。别抖！明年翻到这儿，春天还能再来一小会儿。' },
  { tier: 'SR', art: 'SR-2', title: '跳出分镜格',
    text: '这一格太窄，画不下两个人。我就把边往外推了一点。来，脚抬高，别绊着！' },
  { tier: 'SSR', art: 'SSR-1', title: '赢下最后一局',
    text: '我赢啦！本来想潇洒地转个身，结果一看见你，嘴角就不听话了。' },
  { tier: 'UR', art: 'UR-1', title: '收回散落的画稿',
    text: '哎，那张先别翻！……好吧，是我画的你。笑起来的样子，我还想再画一遍。' },
];
const gift = {
  tier: 'gift', title: '第二页',
  text: '给我的第一位读者。你刚才读到哪一格笑了呀？我明明坐得这么近，偏偏那会儿不敢看你。',
};

// 插画里的小物件。正面作书花，翻面当作可玛盖的手帐章。
const emblems = {
  N: '<path d="M12 7h22v30H12zM12 12h22M12 32h22M17 5v4m6-4v4m6-4v4M17 35v4m6-4v4m6-4v4M17 24l5-5 6 5M5 13 2 9m4 10H1"/>',
  R: Array.from({ length: 5 }, (_, i) => `<path transform="rotate(${i * 72} 22 22)" d="M22 19C13 13 15 6 19 3l3 3 3-3c5 3 6 11-3 16Z"/>`).join('') + '<circle cx="22" cy="22" r="2"/>',
  SR: '<path d="M33 20v18H5V6h20M6 25l13-5M16 6l-2 15M22 28 39 9M30 9l10-1-1 11M20 14l6-5M26 33l4-6"/>',
  SSR: '<circle cx="22" cy="23" r="12"/><path d="M10 19 1 15l3 9 6 3M34 19l9-4-3 9-6 3M22 15l5 8-5 8-5-8zM22 6V2M11 10 8 6M33 10l3-4"/>',
  UR: '<path d="M5 39 11 18l13-4 6 6-4 13zM6 38l10-10M22 12 32 22M26 11l7-7 7 7-7 7M10 3v10M5 8h10M36 28v12M30 34h12"/><circle cx="18" cy="26" r="2.5"/>',
};
function emblem(tier) {
  return `<svg class="kp-emblem" aria-hidden="true" viewBox="0 0 44 44" fill="none"
    stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${emblems[tier]}</svg>`;
}

// 一笔一画写在页脚的「白间可玛」和小虎牙。
const signature = `<svg class="kp-sign" aria-hidden="true" viewBox="0 0 245 62" fill="none"
    stroke="currentColor" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
  <path d="M27 4L17 17 M9 16L11 48 M11 18Q28 15 43 14L41 46 M13 30L33 28 M12 45L41 42"/>
  <path d="M59 8L65 14 M57 21L55 49 M74 12L98 9Q98 27 95 49L88 45 M68 22L69 40 M69 23L85 21L83 39 M70 31L80 30 M69 39L84 37"/>
  <path d="M107 14Q132 10 156 10 M116 24L116 37 M116 24L132 22L131 33L116 35 M145 12L144 47L135 43"/>
  <path d="M164 16L181 13 M164 28L179 25 M172 15L171 37 M162 41L181 34 M186 12L208 9L204 28 M190 19L188 31L213 27L208 48L200 45 M184 41L202 36"/>
  <path d="M8 58Q64 49 153 54T224 50" stroke-width="2"/>
  <path d="M219 25Q231 28 242 19Q241 32 232 40L225 26M222 13l-2-6M231 12l3-7" stroke="#b13226"/>
</svg>`;
const hand = `<svg aria-hidden="true" class="kp-seal" viewBox="0 0 74 74" fill="currentColor">
  <circle cx="37" cy="37" r="34" fill="none" stroke="currentColor" stroke-width="2.5" stroke-dasharray="116 2 58 1 26 1"/>
  <path d="M25 53C19 49 18 39 11 34C9 30 14 28 17 31L24 37L18 20Q18 14 23 17L31 32L27 13Q29 7 33 12L39 31L39 12Q42 6 45 13L46 31L51 19Q57 16 56 23L54 38C56 55 39 64 25 53ZM28 60Q40 65 50 56Q43 69 28 60Z"/>
</svg>`;
const packet = `<span class="kp-envelope" aria-hidden="true">
  <span class="kp-letter">
    <span>给翻页的</span><strong>第二页</strong>
    <span class="kp-byline">${signature}</span>
  </span>
  <span class="kp-fold">${hand}</span>
</span>`;

// 复用卡摊、墨线雨、跳出分镜格三张已确认的画面，保留原文件。
const panel = id => `<img data-art="${id}" draggable="false" alt="" decoding="async">`;
const comic = `<span class="kp-comic">
  <span class="kp-knock">${panel('N-0')}<strong>咚<span>咚</span></strong></span>
  <span class="kp-rain">${panel('N-3')}</span>
  <span class="kp-reach">${panel('SR-2')}<strong>走啦，<br>翻页的！</strong></span>
  <span class="kp-colophon"><span>第二页<small lang="ja">白間 コマ</small></span>${signature}</span>
</span>`;

function cardFaces(print) {
  const faces = document.createElement('span');
  faces.className = 'kp-faces';
  const front = print === gift ? comic : `
    <span class="kp-frame">${panel(print.art)}<span class="kp-grade">${print.tier}</span></span>
    <span class="kp-title">${emblem(print.tier)}<strong>白间可玛</strong><span>${print.title}</span></span>`;
  faces.innerHTML = `<span class="kp-front">${front}</span>
    <span class="kp-back">
      <span class="kp-notehead">可玛的手记</span>
      <span class="kp-stamp" aria-hidden="true">${print === gift ? hand : emblem(print.tier)}</span>
      <strong>${print.title}</strong>
      <span class="kp-note">${print.text}</span>${signature}
    </span>`;
  return faces;
}

async function loadArtwork(faces, artUrl) {
  let timer;
  try {
    const images = Array.from(faces.querySelectorAll('img'), async image => {
      image.src = artUrl(image.dataset.art);
      await image.decode();
    });
    await Promise.race([Promise.all(images), new Promise((_, reject) => {
      timer = setTimeout(reject, 18000);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

export function mountKomaCards(host, { artUrl, unlocked = false, opened = false, onOpen = () => {}, initial = 'N' }) {
  const book = document.createElement('section');
  book.className = 'kp-book';
  book.setAttribute('aria-label', '白间可玛画册');
  book.innerHTML = `<div class="kp-index" role="group" aria-label="选一张画册卡">
    ${prints.map(p => `<button type="button" data-tier="${p.tier}" aria-label="${p.tier} · ${p.title}">${p.tier}</button>`).join('')}
    </div>
    <button type="button" class="kp-sheet"></button>
    <span role="status" class="kp-hint"></span>
    <button type="button" class="kp-gift"></button>`;
  const sheet = book.querySelector('.kp-sheet');
  const line = book.querySelector('.kp-hint');
  const tab = book.querySelector('.kp-gift');
  const tabs = book.querySelectorAll('[data-tier]');
  host.replaceChildren(book);
  let selected, request = 0;

  function status(mode, label, hint) {
    sheet.dataset.state = mode;
    sheet.setAttribute('aria-label', label);
    sheet.setAttribute('aria-busy', String(mode === 'loading'));
    line.textContent = hint;
    const here = selected === gift;
    tab.disabled = !unlocked || (here && mode === 'loading');
    tab.textContent = !unlocked ? '读完第 19 幕，拆开《第二页》'
      : !here ? (opened ? '回看《第二页》' : '查看可玛的纸包')
      : mode === 'error' ? '重新载入'
      : mode === 'loading' ? '正在载入画稿…'
      : opened ? '重播拆封' : '拆开纸包';
  }

  function face(back, turn = false) {
    const faces = sheet.querySelector('.kp-faces');
    faces.classList.toggle('kp-turned', turn);
    faces.classList.toggle('kp-reverse', back);
    const info = selected === gift ? '纪念样张' : '画册样张';
    const scene = selected === gift ? '咚、咚。可玛在雨里抬起头，伸手喊你「走啦，翻页的！」' : selected.tier;
    status('card', back ? `${selected.title}，${selected.text} 轻点翻回正面`
      : `白间可玛，${selected.title}，${scene}，轻点翻面读手记`, `${info} · 轻点${back ? '翻回正面' : '翻面读手记'}`);
  }

  async function reveal(tear = false) {
    const token = ++request;
    const current = () => token === request && book.isConnected;
    status('loading', '正在载入画稿', '正在载入画稿…');
    const faces = cardFaces(selected);
    try {
      await loadArtwork(faces, artUrl);
    } catch {
      if (!current()) return;
      if (!tear) sheet.textContent = '轻点重试';
      status('error', '画稿未能载入，轻点重试', '画稿未能载入，轻点重试');
      return;
    }
    if (!current()) return;
    if (tear) {
      const paper = sheet.querySelector('.kp-envelope');
      sheet.append(faces);
      sheet.classList.add('kp-opening');
      line.textContent = '咚、咚。请进！';
      if (!opened) {
        opened = true;
        onOpen();
      }
      if (sheet.getAnimations && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        await Promise.allSettled(sheet.getAnimations({ subtree: true }).map(a => a.finished));
      }
      if (!current()) return;
      paper.remove();
      sheet.classList.remove('kp-opening');
    } else {
      sheet.replaceChildren(faces);
    }
    face(false);
  }

  function select(print, replay = false) {
    ++request;
    selected = print;
    tabs.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.tier === print.tier)));
    sheet.dataset.print = print.tier;
    sheet.classList.remove('kp-opening');
    if (print === gift && (!opened || replay)) {
      sheet.innerHTML = packet;
      status('sealed', '拆开可玛的纸包', '封口的红手印还没干。');
      if (replay) reveal(true);
    } else {
      sheet.textContent = '正在载入画稿…';
      reveal();
    }
  }

  function activate() {
    switch (sheet.dataset.state) {
      case 'error': case 'sealed': reveal(!!sheet.querySelector('.kp-envelope')); break;
      case 'card': face(!sheet.querySelector('.kp-reverse'), true); break;
    }
  }
  tabs.forEach((btn, i) => btn.addEventListener('click', () => select(prints[i])));
  sheet.addEventListener('click', activate);
  tab.addEventListener('click', () => {
    if (!unlocked) return;
    if (selected !== gift) select(gift);
    else if (sheet.dataset.state === 'card') select(gift, true);
    else activate();
  });
  select(initial === 'gift' && unlocked ? gift : prints.find(p => p.tier === initial) || prints[0]);
}
