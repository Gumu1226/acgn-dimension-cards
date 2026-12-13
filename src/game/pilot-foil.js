import { createFoil } from './foil-renderer.js';

// 只复用一张画布、一个上下文。切卡时先撤掉旧任务，短暂保留同档公用纹理。
const canvas = document.createElement('canvas');
canvas.className = 'pc-foil';
canvas.setAttribute('aria-hidden', 'true');
canvas.hidden = true;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const viewport = window.visualViewport;
const zoomed = () => viewport?.scale > 1.01;
const clamp = n => Math.min(1, Math.max(0, n));
let renderer, detach, idleTimer;
function release() {
  clearTimeout(idleTimer);
  renderer?.destroy();
  renderer = null;
}
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  detach?.();
  release();
});

function toolbar(bar) {
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', '卡面反光');
  bar.innerHTML = '<button type="button" data-foil-replay>重播扫光</button>' +
    '<button type="button" data-foil-pad aria-label="拖动或用方向键调节光向">滑动控光</button>' +
    '<button type="button" data-foil-tilt aria-pressed="false">倾斜</button>' +
    '<span role="status"></span>';
}

export function watchFoil(node, image, tier, bar) {
  const dialog = document.getElementById('dialog');
  const preview = node.closest('#dialogBody');
  const result = node.closest('#resultView');
  if (!node.isConnected || !node.contains(image) || reduced.matches ||
      (preview ? !dialog.open : result.hidden)) return bar.remove();
  detach?.();

  const life = new AbortController();
  const listen = (target, type, fn) => target?.addEventListener(type, fn, {signal:life.signal});
  toolbar(bar);
  const pad = bar.querySelector('[data-foil-pad]');
  const tilt = bar.querySelector('[data-foil-tilt]');
  const status = bar.querySelector('[role=status]');
  const observer = new MutationObserver(sync);
  let request, ready = false, first = true, away = false;
  let frame = 0, timer = 0, token = 0, origin, drag, x = .5, y = .5;

  function enter(mode, message = '') {
    token++;
    cancelAnimationFrame(frame);
    frame = 0;
    clearTimeout(timer);
    window.removeEventListener('deviceorientation', orient);
    origin = null;
    if (drag != null && pad.hasPointerCapture(drag)) pad.releasePointerCapture(drag);
    drag = null;
    bar.dataset.mode = mode;
    status.textContent = message;
    tilt.setAttribute('aria-pressed', String(mode === 'tilt'));
    tilt.textContent = mode === 'tilt' ? '停止' : '倾斜';
    if (mode === 'idle' || mode === 'tilt') canvas.hidden = true;
  }

  function stop() { enter('idle'); }
  function cancelLoad() {
    request?.abort();
    request = null;
  }
  function destroy() {
    observer.disconnect();
    life.abort();
    cancelLoad();
    stop();
    canvas.remove();
    bar.remove();
    detach = null;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(release, 5000);
  }
  detach = destroy;
  const front = () => node.dataset.side === 'front' && !node.matches('.hold, .pc-next-print') &&
    !node.closest('.advancing') && (preview || !dialog.open);
  function sync() {
    if (life.signal.aborted) return;
    if (reduced.matches || !node.contains(image) || !node.isConnected ||
        (preview ? !dialog.open : result.hidden)) {
      destroy();
      if (reduced.matches) release();
      return;
    }
    const background = document.hidden || away;
    bar.inert = !front() || background || zoomed() || node.inert || !ready;
    if (background || zoomed() || !front()) {
      cancelLoad();
      stop();
      if (background) {
        ready = false;
        release();
      }
      return;
    }
    if (ready || request || !image.complete || !image.naturalWidth) return;
    const job = request = new AbortController();
    const timeout = setTimeout(() => {
      if (request === job) destroy();
    }, 12000);
    // 开包已有一对解码后的图。全卡预览则等现有的高清图片，绝不另拉一张。
    async function prepare() {
      if (image.naturalWidth !== 1000 || image.naturalHeight !== 1400) return destroy();
      await image.decode();
      if (job.signal.aborted) return;
      clearTimeout(idleTimer);
      renderer ??= createFoil(canvas);
      await renderer.load(tier, image, job.signal);
      if (job.signal.aborted) return;
      image.after(canvas);
      request = null;
      ready = true;
      sync();
      if (first && front() && !zoomed()) {
        first = false;
        sweep();
      }
    }
    prepare().catch(() => {
      if (!job.signal.aborted) {
        destroy();
        release();
      }
    }).finally(() => clearTimeout(timeout));
  }

  function draw(u, v, strength = 1) {
    x = clamp(u);
    y = clamp(v);
    if (!ready || !front() || document.hidden || zoomed() || reduced.matches) return stop();
    if (!renderer?.draw(x, y, strength)) return destroy();
    canvas.hidden = false;
  }
  function follow(u, v) {
    x = clamp(u);
    y = clamp(v);
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      draw(x, y);
    });
  }
  function sweep() {
    enter('sweep');
    const start = performance.now(), duration = tier === 'UR' ? 1200 : 800;
    function tick(now) {
      const t = clamp((now - start) / duration);
      if (t === 1) return stop();
      const s = .5 - .5*Math.cos(Math.PI*t);
      draw(.04 + .92*s, .1 + .8*s, Math.min(1, Math.min(t, 1-t)*6));
      if (bar.dataset.mode === 'sweep') frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }

  function point(target, e) {
    const box = target.getBoundingClientRect();
    if (box.width && box.height) follow((e.clientX-box.left)/box.width, (e.clientY-box.top)/box.height);
  }
  listen(node, 'pointermove', e => {
    if (e.pointerType !== 'mouse' || e.buttons || bar.inert || !['idle','hover'].includes(bar.dataset.mode)) return;
    if (bar.dataset.mode !== 'hover') enter('hover');
    point(node, e);
  });
  for (const event of ['pointerleave','pointercancel','pointerdown']) {
    listen(node, event, () => { if (bar.dataset.mode === 'hover') stop(); });
  }
  listen(bar.querySelector('[data-foil-replay]'), 'click', sweep);
  listen(pad, 'pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || zoomed()) return;
    enter('pad');
    drag = e.pointerId;
    pad.setPointerCapture(drag);
    point(pad, e);
  });
  listen(pad, 'pointermove', e => { if (drag === e.pointerId) point(pad, e); });
  listen(pad, 'pointerup', e => { if (drag === e.pointerId) drag = null; });
  for (const event of ['pointercancel','lostpointercapture']) {
    listen(pad, event, e => { if (drag === e.pointerId) stop(); });
  }
  listen(pad, 'click', e => {
    if (e.detail) return;
    if (bar.dataset.mode === 'pad') return stop();
    enter('pad');
    draw(.5, .5);
  });
  listen(pad, 'keydown', e => {
    const delta = {ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1]}[e.key];
    if (!delta || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    if (bar.dataset.mode !== 'pad') enter('pad');
    draw(x + delta[0]/20, y + delta[1]/20);
  });

  const angle = () => window.screen.orientation?.angle ?? window.orientation ?? 0;
  function orient({beta, gamma}) {
    if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return;
    if (!origin || origin.angle !== angle()) {
      clearTimeout(timer);
      origin = {beta, gamma, angle:angle()};
      return draw(.5, .5);
    }
    const a = origin.angle * Math.PI/180;
    const dx = gamma-origin.gamma, dy = (beta-origin.beta+540)%360-180;
    const u = clamp(.5 + (dx*Math.cos(a) + dy*Math.sin(a))/40);
    const v = clamp(.5 + (dy*Math.cos(a) - dx*Math.sin(a))/40);
    follow(x + (u-x)*.3, y + (v-y)*.3);
  }
  listen(tilt, 'click', async () => {
    if (bar.dataset.mode === 'tilt') return stop();
    const fallback = () => enter('idle', '倾斜不可用，可滑动控光或重播。');
    const api = window.DeviceOrientationEvent;
    if (!window.isSecureContext || !api) return fallback();
    enter('tilt');
    const pending = token;
    if (typeof api.requestPermission === 'function') {
      timer = setTimeout(fallback, 15000);
      let granted = false;
      try { granted = await api.requestPermission() === 'granted'; } catch {}
      if (pending !== token) return;
      clearTimeout(timer);
      if (!granted) return fallback();
    }
    timer = setTimeout(fallback, 3000);
    window.addEventListener('deviceorientation', orient);
  });

  // 翻背、弹窗、跨卡和退到后台均立即停止。缩放时把手势全部交还浏览器。
  listen(image, 'load', sync);
  listen(reduced, 'change', sync);
  listen(viewport, 'resize', sync);
  listen(document, 'acgn:cancel-gesture', stop);
  listen(document, 'visibilitychange', sync);
  listen(window, 'pagehide', () => { away = true; sync(); });
  listen(window, 'pageshow', () => { away = false; sync(); });
  observer.observe(node, {childList:true, attributeFilter:['data-side','class','inert']});
  observer.observe(dialog, {attributeFilter:['open']});
  if (preview) observer.observe(preview, {childList:true});
  else {
    observer.observe(result, {attributeFilter:['hidden']});
    observer.observe(node.parentElement, {attributeFilter:['class']});
  }
  stop();
  sync();
}
