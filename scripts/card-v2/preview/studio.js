const $ = id => document.getElementById(id);
const stage = $('stage'), canvas = $('light'), base = $('base'), pad = $('pad');
const modes = [...document.querySelectorAll('[data-view]')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const compact = matchMedia('(max-width: 1000px)');
const thumbs = [];
let index, fx, controls, revision = 0, ready = false, view = 'still';
const count = n => String(n).padStart(2, '0');
const sample = () => SAMPLES[index];
const directions = {left:[.18,.12], right:[.82,.88]};

for (const [heading, first] of [['第四批', 0], ['前三批', 6]]) {
  const group = document.createElement('section');
  group.innerHTML = '<h2>' + heading + '<small>' + (first ? '已发行' : '本次试样') + '</small></h2>';
  const grid = document.createElement('div');
  group.append(grid);
  for (const card of SAMPLES.slice(first, first + 6)) {
    const button = document.createElement('button');
    button.title = card.name + ' · ' + card.rarity;
    button.setAttribute('aria-label', button.title);
    const image = new Image();
    image.src = 'proofs/' + card.id + '-thumb.jpg';
    image.alt = '';
    button.append(image);
    button.dataset.tier = card.rarity;
    button.addEventListener('click', () => {
      $('drawer').close();
      select(SAMPLES.indexOf(card));
    });
    grid.append(button);
    thumbs.push(button);
  }
  $('library').append(group);
}
function arrange() {
  $('drawer').close();
  $(compact.matches ? 'drawer' : 'rail').append($('library'));
}
arrange();
compact.addEventListener('change', arrange);
$('choose').onclick = () => {
  controls?.stop();
  $('drawer').showModal();
  thumbs[index].focus();
};
$('drawer').onclick = event => {
  if (event.target === $('drawer')) $('drawer').close();
};

function selectMode(name) {
  for (const button of modes) button.setAttribute('aria-pressed', button.dataset.view === name);
}
function showCanvas(active) {
  canvas.hidden = !active;
  base.style.visibility = active ? 'hidden' : '';
}
function showPrint() {
  const card = sample();
  const src = view === 'original' ? card.original : directions[view] && $('lighting').hidden
    ? 'proofs/' + card.id + '-' + view + '.png' : card.still;
  if (base.getAttribute('src') !== src) base.src = src;
  showCanvas(false);
  selectMode(view);
}
function setPoint(x, y) {
  pad.style.setProperty('--x', (100 * x) + '%');
  pad.style.setProperty('--y', (100 * y) + '%');
}
function render(x, y, strength) {
  if (!ready) return;
  if (strength === 0) {
    display();
  } else if (fx.draw(x, y, strength)) {
    setPoint(x, y);
    showCanvas(true);
  } else {
    fallback();
  }
}
function display() {
  showPrint();
  if (ready && directions[view]) render(...directions[view], 1);
  else setPoint(.5, .5);
}
function hint() {
  if (reduced.matches) return '已减少动态效果，可点按光源板定位。';
  if (view === 'original') return sample().wave === 4 ? '当前为第四批现行正面。' : '当前为历史版本，卡框和名牌也有不同。';
  return matchMedia('(hover:hover)').matches ? '移动鼠标照亮卡面，拖动光源板固定光向。' : '拖动光源板控光，双指放大查看纹理。';
}
function resetControls() {
  ready = false;
  controls?.destroy();
  controls = null;
  $('lighting').inert = true;
  $('tilt').setAttribute('aria-pressed', 'false');
}
function fallback() {
  resetControls();
  $('lighting').hidden = true;
  showPrint();
  $('hint').textContent = location.protocol === 'file:'
    ? '已开启四态看图。请从 Mac 启动器进入动态预览。'
    : '实时反光暂不可用，仍可切换四种定格效果。';
}

async function select(i) {
  const request = ++revision;
  resetControls();
  index = (i + SAMPLES.length) % SAMPLES.length;
  const card = sample();
  if (location.protocol !== 'file:') {
    // Safari can limit history updates while the keyboard is held down.
    try { history.replaceState(null, '', '#' + card.id); } catch {}
  }
  $('compare').href = 'compare.html#' + card.id;
  document.body.dataset.tier = card.rarity;
  $('name').textContent = card.name;
  $('rarity').textContent = card.rarity;
  $('work').textContent = card.work;
  $('craft').textContent = card.rarity === 'SSR' ? '浮雕金箔 · 装饰格纹' : '虹彩镭射 · 细纹星屑';
  $('count').textContent = count(index + 1) + '  /  ' + count(SAMPLES.length);
  thumbs.forEach((button, n) => button.setAttribute('aria-pressed', index === n));
  modes[0].textContent = card.originalLabel;
  stage.setAttribute('aria-busy', 'true');
  $('wait').hidden = false;
  $('wait').textContent = '正在取卡…';
  $('hint').textContent = '正在准备光源…';
  base.alt = card.name + ' · ' + card.rarity;
  base.removeAttribute('src');
  showCanvas(false);
  const image = new Image();
  image.src = card.still;
  try {
    await image.decode();
  } catch {
    if (request !== revision) return;
    $('wait').textContent = '载入失败，请重新选卡';
    $('hint').textContent = '请检查与 Mac 的连接。';
    stage.setAttribute('aria-busy', 'false');
    return;
  }
  if (request !== revision) return;
  $('wait').hidden = true;
  stage.setAttribute('aria-busy', 'false');
  showPrint();
  if (location.protocol === 'file:') return fallback();
  try {
    fx ??= createFoil(canvas);
    const loaded = await fx.load(card, image);
    if (request !== revision) return;
    if (!loaded) return fallback();
  } catch {
    if (request === revision) fallback();
    return;
  }
  ready = true;
  $('lighting').hidden = false;
  $('lighting').inert = false;
  $('hint').textContent = hint();
  $('mode').textContent = '手动控光';
  controls = bindLightControls({
    stage, pad,
    onLight: render,
    onState({mode, message}) {
      if (!ready) return;
      const active = mode !== 'idle';
      if (active && mode !== 'hover') view = 'still';
      selectMode(active ? '' : view);
      $('tilt').setAttribute('aria-pressed', mode === 'tilt');
      $('mode').textContent = {idle:'手动控光', pad:'手动定位', sweep:'扫光中', tilt:'倾斜感应', hover:'跟随鼠标'}[mode];
      $('hint').textContent = message || hint();
    }
  });
  display();
}
for (const button of modes) button.onclick = () => {
  controls?.stop();
  view = button.dataset.view;
  display();
  if (ready) $('hint').textContent = hint();
};
$('sweep').onclick = () => controls?.sweep(sample().rarity === 'SSR' ? 800 : 1200);
$('tilt').onclick = () => controls?.toggleTilt();
$('prev').onclick = () => select(index - 1);
$('next').onclick = () => select(index + 1);
document.addEventListener('keydown', e => {
  if (e.target === pad || window.visualViewport?.scale > 1.01) return;
  if (e.defaultPrevented || $('drawer').open || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'ArrowLeft') $('prev').click();
  if (e.key === 'ArrowRight') $('next').click();
});
canvas.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  fx?.destroy();
  fx = null;
  fallback();
});
canvas.addEventListener('webglcontextrestored', () => select(index));
select(Math.max(0, SAMPLES.findIndex(c => '#' + c.id === location.hash)));
