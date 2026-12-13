// Preview only. The card never captures a finger. Pinch, pan and page zoom stay native.
window.bindLightControls = function ({stage, pad, onLight, onState}) {
  const life = new AbortController();
  const listen = (node, type, fn, options) =>
    node?.addEventListener(type, fn, {signal:life.signal, ...options});
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const viewport = window.visualViewport;
  const zoomed = () => viewport?.scale > 1.01;
  const previousAction = pad.style.touchAction;
  const clamp = n => Math.min(1, Math.max(0, n));
  const manual = '可在光源板上手动控光。';
  const lessMotion = '已开启减少动态效果，可点按光源板或用方向键定位。';
  let mode = 'idle', x = .5, y = .5, drag = null;
  let frame = 0, timer = 0, generation = 0, origin = null;

  function light(u, v, strength = 1) {
    x = clamp(u);
    y = clamp(v);
    onLight(x, y, clamp(strength));
  }
  // Multiple sensor readings and pointer moves can land within one display frame.
  function follow(u, v) {
    x = clamp(u);
    y = clamp(v);
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      light(x, y);
    });
  }
  function enter(next, message = '') {
    generation++;
    cancelAnimationFrame(frame);
    frame = 0;
    clearTimeout(timer);
    window.removeEventListener('deviceorientation', orient);
    origin = null;
    const id = drag;
    drag = null;
    if (id !== null && pad.hasPointerCapture(id)) pad.releasePointerCapture(id);
    mode = next;
    onState({mode, message});
  }
  function stop(message) {
    if (life.signal.aborted || (mode === 'idle' && !message)) return;
    const active = mode !== 'idle';
    enter('idle', message);
    if (active) light(.5, .5, 0);
  }
  function canAnimate() {
    if (life.signal.aborted || document.hidden) return false;
    if (reduced.matches) stop(lessMotion);
    else if (zoomed()) stop('请先缩回原大小。');
    else return true;
    return false;
  }

  function sweep(ms) {
    if (!canAnimate()) return;
    enter('sweep');
    const token = generation;
    const start = performance.now(), duration = ms > 0 && Number.isFinite(ms) ? ms : 800;
    function tick(time) {
      const t = clamp((time - start) / duration);
      if (t === 1) return stop();
      const s = .5 - .5 * Math.cos(Math.PI * t);
      light(.04 + .92 * s, .1 + .8 * s, Math.min(t, 1 - t) * 6);
      if (token === generation) frame = requestAnimationFrame(tick);
    }
    tick(start);
  }

  // Recenter on the first usable reading, and again after a screen rotation.
  const angle = () => window.screen.orientation?.angle ?? window.orientation ?? 0;
  function orient({beta, gamma}) {
    if (mode !== 'tilt' || !Number.isFinite(beta) || !Number.isFinite(gamma)) return;
    if (!origin || origin.angle !== angle()) {
      clearTimeout(timer);
      origin = {beta, gamma, angle:angle()};
      onState({mode, message:'轻轻倾斜手机改变光向。'});
      light(.5, .5);
      return;
    }
    const a = origin.angle * Math.PI / 180;
    const dx = gamma - origin.gamma, dy = (beta - origin.beta + 540) % 360 - 180;
    const u = clamp(.5 + (dx * Math.cos(a) + dy * Math.sin(a)) / 40);
    const v = clamp(.5 + (dy * Math.cos(a) - dx * Math.sin(a)) / 40);
    follow(x + (u - x) * .3, y + (v - y) * .3);
  }
  async function toggleTilt() {
    if (mode === 'tilt') return stop();
    if (!canAnimate()) return;
    if (!window.isSecureContext) return stop('当前连接不支持倾斜感应。' + manual);
    const api = window.DeviceOrientationEvent;
    if (!api) return stop('此设备不支持倾斜感应。' + manual);
    enter('tilt', '正在等待倾斜感应。');
    light(.5, .5, 0);
    const token = generation;
    if (typeof api.requestPermission === 'function') {
      timer = setTimeout(() => stop('等待授权超时。' + manual), 15000);
      let granted = false;
      try { granted = await api.requestPermission() === 'granted'; } catch {}
      if (token !== generation) return;
      clearTimeout(timer);
      if (!granted) return stop('未获得倾斜感应权限。' + manual);
    }
    timer = setTimeout(() => stop('未收到有效倾斜数据。' + manual), 3000);
    window.addEventListener('deviceorientation', orient);
  }

  function point(target, e) {
    const box = target.getBoundingClientRect();
    const draw = e.type === 'pointermove' ? follow : light;
    if (box.width && box.height) draw((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height);
  }
  listen(stage, 'pointermove', e => {
    if (e.pointerType !== 'mouse' || e.buttons || drag !== null || reduced.matches || zoomed()) return;
    if (mode === 'sweep' || mode === 'tilt') return;
    if (mode !== 'hover') enter('hover');
    point(stage, e);
  });
  for (const type of ['pointerleave', 'pointerdown', 'pointercancel']) {
    listen(stage, type, () => { if (mode === 'hover') stop(); });
  }
  listen(pad, 'pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || zoomed()) return;
    enter('pad');
    point(pad, e);
    if (reduced.matches) return;
    drag = e.pointerId;
    pad.setPointerCapture(drag);
  });
  listen(pad, 'pointermove', e => { if (e.pointerId === drag) point(pad, e); });
  listen(pad, 'pointerup', e => { if (e.pointerId === drag) drag = null; });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    listen(pad, type, e => { if (e.pointerId === drag) stop(); });
  }
  const arrows = {ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1]};
  listen(pad, 'keydown', e => {
    if (e.key === 'Escape') return stop();
    const direction = arrows[e.key];
    if (!direction || zoomed() || e.altKey || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    if (mode !== 'pad') enter('pad');
    light(x + direction[0] / 20, y + direction[1] / 20);
  });

  function pause() {
    if (mode !== 'idle') stop(mode === 'tilt' ? '倾斜感应已暂停，点按按钮可重新开启。' : '');
  }
  function syncPad() {
    pad.style.touchAction = zoomed() || reduced.matches ? 'manipulation' : 'pinch-zoom';
    if (zoomed()) pause();
  }
  listen(viewport, 'resize', syncPad);
  listen(reduced, 'change', () => { stop(reduced.matches ? lessMotion : ''); syncPad(); });
  listen(window, 'pointerdown', e => { if (e.pointerType === 'touch' && !e.isPrimary) pause(); }, {capture:true});
  listen(window, 'touchstart', e => { if (e.touches.length > 1) pause(); }, {capture:true, passive:true});
  listen(window, 'blur', pause);
  listen(window, 'pagehide', pause);
  listen(document, 'visibilitychange', () => { if (document.hidden) pause(); });
  syncPad();

  return {
    sweep, toggleTilt, stop:() => stop(),
    destroy() {
      stop();
      life.abort();
      pad.style.touchAction = previousAction;
    }
  };
};
