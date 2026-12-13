// 可玛的个人册。仅点开时加载，日常阅读独立保存，导出时随存档码带走。
import { KOMA_SCENES as scenes } from './koma-story.js';
import { mountKomaCards } from './koma-cards.js';
import { artUrl, KOMA_PROFILE, KOMA_PROFILE_WEBP } from './koma-art.js';

const chapters = [
  [1, '横线后面'], [6, '偷师笔记'], [11, '摊主的心事'], [16, '属于我的第二页'],
];
const two = n => String(n).padStart(2, '0');
const read = (state, id) => Object.hasOwn(state.choices, id);
export function available(scene, state, level, preview = false) {
  return preview || read(state, scene.id) ||
    (level >= scene.level && (scene.id === 1 || read(state, scene.id - 1)));
}

function picture(alt, y = 25) {
  return `<figure class="kj-art" style="--kj-y:${y}%" aria-busy="true">
    <img alt="${alt}" hidden>
    <span role="status">正在载入画稿…</span>
    <button type="button" data-kj="retry" hidden>画稿没载入，点此重试</button>
  </figure>`;
}

async function showPicture(art, src, warm) {
  const placeholder = art.querySelector('img');
  // WebKit 对刚失败的节点再次 decode 可能仍返回上一次的失败，重试换新节点。
  const img = warm || new Image();
  const retry = art.querySelector('[data-kj=retry]');
  const expand = art.parentElement.querySelector('.kj-expand');
  retry.hidden = img.hidden = true;
  if (expand) expand.hidden = true;
  art.setAttribute('aria-busy','true');
  img.alt = placeholder.alt;
  if (!warm) img.src = src;
  placeholder.replaceWith(img);
  try {
    await img.decode();
  } catch {
    if (!img.isConnected) return;
    if (src === KOMA_PROFILE_WEBP && KOMA_PROFILE_WEBP !== KOMA_PROFILE) {
      return showPicture(art,KOMA_PROFILE);
    }
    art.setAttribute('aria-busy','false');
    retry.hidden = false;
    return;
  }
  if (!img.isConnected) return;
  art.setAttribute('aria-busy','false');
  img.hidden = false;
  if (expand) expand.hidden = false;
}

export function mountJournal(host, { memory, level, preview, sound, portrait }) {
  const initial = memory.visit();
  host.innerHTML = `
    <nav class="kj-nav" aria-label="可玛的册子">
      <button type="button" data-kj="profile">人物档案</button>
      <button type="button" data-kj="index">小剧场</button>
      <button type="button" data-kj="cards">画册</button>
    </nav>
    <section class="kj-page" tabindex="-1"></section>
    <div class="kj-local"></div>`;
  const page = host.querySelector('.kj-page');
  const scroller = host.parentElement;
  const hint = state => {
    host.querySelector('.kj-local').textContent = preview ? '全幕试读 · 选择只在这次浏览中保留' :
      state.persistent ? '已读进度、首次选择和纪念卡拆封记录可随存档码带走' : '浏览器无法保存，离开前请导出存档码';
  };
  hint(initial);
  let upcoming;
  const nav = (name, html, src) => {
    for (const button of host.querySelectorAll('.kj-nav button')) {
      if (button.dataset.kj === name) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    page.innerHTML = html;
    scroller.scrollTop = 0;
    if (host.contains(document.activeElement) || document.activeElement === document.body) page.focus({preventScroll:true});
    const warm = name === 'profile' ? portrait :
      upcoming?.getAttribute('src') === src ? upcoming : null;
    portrait = upcoming = null;
    if (src) showPicture(page.querySelector('.kj-art'),src,warm);
  };

  // 回答后才低优先级预取可直达的下一幕。只留一张，不替未解锁的插画占流量。
  function warmNext(next) {
    const src = artUrl(next.art);
    const net = navigator.connection;
    if (src.startsWith('data:') || !navigator.onLine || document.hidden ||
        net?.saveData || /2g$/.test(net?.effectiveType) || upcoming?.getAttribute('src') === src) return;
    const img = new Image();
    upcoming = img;
    img.fetchPriority = 'low';
    img.src = src;
    img.decode().catch(() => { if (upcoming === img) upcoming = null; });
  }

  function profile() {
    const state = memory.read();
    const next = scenes.find(s => !read(state, s.id));
    const ready = next && available(next, state, level, preview);
    const greeting = state.opened ? '「签名旁边的小虎牙，看见没？」' :
      read(state, 3) ? '「这边，这边！帮我翻一页嘛。」' :
        read(state, 1) ? '「咚、咚。就知道是你！」' : '「嘿咻！没踩着你吧？」';
    const action = ready ? 'scene' : (read(state, 19) && !state.opened ? 'gift' : 'index');
    const label = ready ? (next.id === 1 ? '翻开第一幕' : '继续读第 ' + next.id + ' 幕') :
      (action === 'gift' ? '拆开可玛的纸包' : '翻翻小剧场');
    nav('profile', `
      <div class="kj-cover">
        ${picture('白间可玛一脚跨出漫画分镜，笑着露出小虎牙')}
        <span class="kj-edition">乱入企划！ &nbsp; / &nbsp; 01</span>
        <div class="kj-name"><small>SHIROMA KOMA</small><h3>白间可玛</h3><span>白間 コマ &nbsp; · &nbsp; 卡摊摊主</span></div>
      </div>
      <div class="kj-bio">
        <strong>${greeting}</strong>
        <p>可玛从一本没画完的漫画里跑了出来，顺手拆了条分镜线。往这儿一架，嘿，正好开个卡摊！</p>
        <dl><div><dt>年纪</dt><dd>约 22 岁</dd></div><div><dt>小习惯</dt><dd>递包前敲两下横线</dd></div></dl>
        ${read(state, 16) ? '<p class="kj-note">「白间可玛」这四个字，是她自己取的。</p>' : ''}
        <button type="button" class="kj-primary" data-kj="${action}" data-id="${next?.id || 1}">${label}<span aria-hidden="true">→</span></button>
      </div>`, KOMA_PROFILE_WEBP);
  }

  function index(restoreId) {
    const state = memory.read();
    const rows = scenes.map(scene => {
      const {id, level:need, title} = scene;
      const group = chapters.find(([start]) => start === id);
      const done = read(state, id);
      const can = available(scene, state, level, preview);
      const label = done ? '重读' : can ? (preview ? '试读' : '可读') : level < need ? 'Lv.' + need : '先读上幕';
      return (group ? `<h4>${group[1]}</h4>` : '') +
        `<button type="button" class="kj-row" data-kj="scene" data-id="${id}" ${can ? '' : 'disabled'}>
          <span>${two(id)}</span><strong>${can ? title : '未翻开的画稿'}</strong><small>${label}</small></button>`;
    }).join('');
    const count = scenes.filter(s => read(state, s.id)).length;
    const next = scenes.find(s => !read(state, s.id));
    const resume = preview && next
      ? `<button type="button" class="kj-primary" data-kj="scene" data-id="${next.id}">${next.id === 1 ? '从第一幕连读' : '继续读第 ' + next.id + ' 幕'}<span aria-hidden="true">→</span></button>` : '';
    nav('index', `<div class="kj-contents"><div class="kj-count"><h3>属于我的第二页</h3><span>已读 ${count} / 19</span></div>
      <p>${preview ? '可以连着读，也可以从下面任选一幕。' : '当前 Lv.' + level + ' · 达到等级后，按顺序翻开新的一幕。'}</p>
      ${read(state, 19) ? '<button type="button" class="kj-primary" data-kj="gift">' + (state.opened ? '重温《第二页》' : '拆开可玛的纸包') + '</button>' : ''}
      ${resume}${rows}</div>`);
    if (restoreId) {
      const target = page.querySelector('.kj-row[data-id="' + restoreId + '"]');
      if (target) { target.focus({ preventScroll:true }); target.scrollIntoView({block:'nearest'}); }
    }
  }

  function sceneView(id, choice) {
    const scene = scenes[id-1];
    if (!scene || !available(scene, memory.read(), level, preview)) return index();
    const answer = scene.choices[choice];
    const state = answer ? memory.finish(id, choice) : memory.read();
    hint(state);
    const next = scenes[id];
    const canContinue = next && available(next, state, level, preview);
    const after = !next ? `<button type="button" class="kj-primary" data-kj="gift">${state.opened ? '看《第二页》' : '接过纸包'}<span aria-hidden="true">→</span></button>` :
      canContinue ? `<button type="button" class="kj-primary" data-kj="scene" data-id="${id+1}">下一幕<span aria-hidden="true">→</span></button>` :
        `<button type="button" class="kj-primary" data-kj="index" data-id="${id}">回到目录 · 下一幕 Lv.${next.level}</button>`;
    const dialogue = answer ? `
      <div class="kj-player">你 &nbsp; / &nbsp; ${answer.text}</div>
      <div class="kj-speech"><p>${answer.reply}</p></div>
      <p class="kj-end">${scene.ending}</p>
      ${after}
      <button type="button" class="kj-replay" data-kj="scene" data-id="${id}">换个回答</button>` : `
      <div class="kj-speech">${scene.lines.map((line, i) => {
        const greeting = i === 0 && scene.earlyGreeting && level < scene.level;
        return '<p>' + (greeting ? scene.earlyGreeting : line) + '</p>';
      }).join('')}</div>
      <div class="kj-choices" role="group" aria-label="你想怎么回答">
        ${scene.choices.map(({text}, i) => `<button type="button" data-kj="answer" data-id="${id}" data-choice="${i}"><span aria-hidden="true">${i ? 'B' : 'A'}</span>${text}</button>`).join('')}
      </div>`;
    // 回答、换答只切换对白，保留同一张插画和正在加载中的请求。
    const current = page.querySelector('.kj-read');
    if (current?.dataset.scene === String(id)) {
      current.querySelector('.kj-words').innerHTML = dialogue;
      scroller.scrollTop = 0;
      page.focus({preventScroll:true});
      if (answer && canContinue && current.querySelector('.kj-art img:not([hidden])')) warmNext(next);
      return;
    }
    nav('index', `<div class="kj-read" data-scene="${id}">
      <div class="kj-heading">
        <button type="button" class="kj-back" data-kj="index" data-id="${id}">‹ 目录</button>
        <h3>${scene.title}</h3>
        <span class="kj-folio">第 ${two(id)} 幕<span> · Lv.${scene.level}</span></span>
      </div>
      <div class="kj-panel${scene.tall ? ' kj-tall' : ''}">${picture(scene.title, scene.focusY)}
        <button type="button" class="kj-expand" data-kj="expand" aria-expanded="false" aria-label="展开完整插画" hidden><span aria-hidden="true">全图</span></button>
        <span>${scene.stage}</span></div>
      <div class="kj-words" aria-live="polite">${dialogue}</div>
    </div>`, artUrl(scene.art));
  }

  function album(gift) {
    const state = memory.read();
    nav('cards', '<div class="kj-album"></div>');
    mountKomaCards(page.firstElementChild, {
      artUrl, unlocked:read(state, 19), opened:state.opened,
      initial:gift && read(state, 19) ? 'gift' : 'N',
      onOpen() { hint(memory.openPack()); sound('sheet'); },
    });
  }

  host.addEventListener('click', event => {
    const hit = event.target.closest('button[data-kj]');
    if (!hit || hit.disabled || !host.contains(hit)) return;
    const {kj, id, choice} = hit.dataset;
    sound('nav');
    switch (kj) {
      case 'profile': profile(); break;
      case 'index': index(Number(id)); break;
      case 'scene': sceneView(Number(id)); break;
      case 'answer': sceneView(Number(id), Number(choice)); break;
      case 'cards': case 'gift': album(kj === 'gift'); break;
      case 'expand': {
        const full = hit.parentElement.classList.toggle('kj-full');
        hit.setAttribute('aria-expanded', String(full));
        hit.setAttribute('aria-label', full ? '收起完整插画' : '展开完整插画');
        hit.firstElementChild.textContent = full ? '收起' : '全图';
        hit.parentElement.scrollIntoView({block:'nearest'});
        break;
      }
      case 'retry': {
        const art = hit.closest('.kj-art');
        showPicture(art,art.closest('.kj-cover') ? KOMA_PROFILE_WEBP : art.querySelector('img').getAttribute('src'));
        break;
      }
    }
  });
  profile();
}
