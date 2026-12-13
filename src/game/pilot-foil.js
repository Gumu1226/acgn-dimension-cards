import { createFoil } from './foil-renderer.js';
import { watchOrientation, requestCardMotion } from './foil-motion.js';

// 同一时间只有一张可交互的单卡。快速换卡复用上下文与同档公用纹理。
const canvas = document.createElement('canvas');
canvas.className = 'pc-foil';
canvas.setAttribute('aria-hidden', 'true');
canvas.hidden = true;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const viewport = window.visualViewport;
const zoomed = () => viewport?.scale > 1.01;
const clamp = n => Math.min(1, Math.max(-1, n));
const angle = () => window.screen.orientation?.angle ?? window.orientation ?? 0;
let renderer, detach, idleTimer, demonstrated = false;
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

export function watchFoil(node, image, tier) {
  const dialog = document.getElementById('dialog');
  const preview = node.closest('#dialogBody');
  const result = node.closest('#resultView');
  if (!node.isConnected || !node.contains(image) || reduced.matches ||
      (preview ? !dialog.open : result.hidden)) return;
  detach?.();

  const life = new AbortController();
  const listen = (target, type, fn) => target?.addEventListener(type, fn, {signal:life.signal});
  const observer = new MutationObserver(sync);
  const hint = preview ? node.nextElementSibling : result.querySelector('.pc-flip-hint span');
  const originalHint = hint.textContent;
  const body = image.parentElement;
  body.classList.add('pc-foil-body');
  let request, active, ready = false, away = false;
  let origin, grip, frame = 0, last = 0, demoStart = 0;
  // 横向倾角、纵向倾角和抬起高度。正面与反光共用同一组连续姿态。
  const pose = [0,0,0], velocity = [0,0,0], goal = [0,0,0];
  const front = () => node.dataset.side === 'front' && !node.inert &&
    !node.matches('.hold, .pc-next-print') && !node.closest('.advancing') && (preview || !dialog.open);

  function rest() {
    cancelAnimationFrame(frame);
    frame = 0;
    origin = grip = null;
    pose.fill(0);
    velocity.fill(0);
    goal.fill(0);
    body.style.removeProperty('transform');
    body.style.removeProperty('filter');
    canvas.hidden = true;
    if (active) node.dataset.foilMotion = 'idle';
  }
  function pause() {
    request?.abort();
    request = null;
    if (!active) return;
    active.abort();
    active = null;
    rest();
    delete node.dataset.foilMotion;
    hint.textContent = originalHint;
  }
  function destroy() {
    observer.disconnect();
    life.abort();
    pause();
    canvas.remove();
    body.classList.remove('pc-foil-body');
    detach = null;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(release, 5000);
  }
  detach = destroy;
  function sync() {
    if (life.signal.aborted) return;
    if (reduced.matches || !node.contains(image) || !node.isConnected ||
        (preview ? !dialog.open : result.hidden)) {
      destroy();
      if (reduced.matches) release();
      return;
    }
    const background = document.hidden || away;
    if (background || zoomed() || !front()) {
      pause();
      if (background) {
        ready = false;
        release();
      }
      return;
    }
    if (active || request || !image.complete || !image.naturalWidth) return;
    if (ready) {
      active = new AbortController();
      hint.textContent = '拖动晃卡 · 轻点翻面';
      node.dataset.foilMotion = 'idle';
      watchOrientation(orient, active.signal);
      if (!demonstrated) {
        demonstrated = true;
        demoStart = performance.now();
        aim('demo', 0, 0, 0);
      }
      return;
    }
    const job = request = new AbortController();
    const timeout = setTimeout(() => {
      if (request === job) destroy();
    }, 12000);
    // 开包已有一对解码后的图。全卡预览等同一张高清正面，不再下载第二份。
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
    }
    prepare().catch(() => {
      if (!job.signal.aborted) {
        destroy();
        release();
      }
    }).finally(() => clearTimeout(timeout));
  }

  function aim(mode, x, y, lift) {
    if (!active) return;
    if (mode !== node.dataset.foilMotion) node.dataset.foilMotion = mode;
    goal[0] = clamp(x);
    goal[1] = clamp(y);
    goal[2] = lift;
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(step);
    }
  }
  function step(now) {
    frame = 0;
    if (!active || !front() || zoomed() || document.hidden || reduced.matches) return sync();
    const mode = node.dataset.foilMotion;
    let moving = false;
    if (mode === 'demo') {
      const t = Math.min(1, Math.max(0, (now-demoStart)/780));
      if (t === 1) return rest();
      const lift = Math.sin(t*Math.PI);
      pose[0] = -.4*Math.sin(t*2*Math.PI)*lift;
      pose[1] = .18*lift;
      pose[2] = .65*lift;
      moving = true;
    } else {
      // 以秒为单位的阻尼弹簧。跟手时响应快，松手沿原速度略微回弹后停帧。
      const omega = mode === 'drag' ? 52 : mode === 'settle' ? 17 : 28;
      const damping = mode === 'settle' ? .69 : .94;
      const dt = Math.min(.05, Math.max(.001, (now-last)/1000));
      const steps = Math.ceil(dt*240), h = dt/steps;
      for (let i=0; i<pose.length; i++) {
        for (let n=0; n<steps; n++) {
          velocity[i] += (omega*omega*(goal[i]-pose[i]) - 2*damping*omega*velocity[i])*h;
          pose[i] += velocity[i]*h;
        }
        if (Math.abs(goal[i]-pose[i]) > .001 || Math.abs(velocity[i]) > .03) moving = true;
      }
      if (!moving && mode === 'settle') return rest();
    }
    last = now;
    const x = clamp(pose[0]), y = clamp(pose[1]), lift = Math.max(0, clamp(pose[2]));
    if (!renderer?.draw(.5+.48*x, .5+.48*y, lift)) return destroy();
    canvas.hidden = false;
    // 只动正面。外层 .pc-turner 的翻面、发牌动画和静止的手势命中区域保持独立。
    // WebKit 可能把父层透视压平，直接把透视投影写入正面矩阵。
    body.style.transform = 'perspective(clamp(670px, 275cqw, 1100px)) translateZ(' + (.1+8*lift) + 'px) rotateX(' + (-9*y) + 'deg) rotateY(' + (12*x) + 'deg)';
    body.style.filter = 'drop-shadow(' + (-7*x) + 'px ' + (8-5*y) + 'px 8px rgb(40 28 13 / ' + (.24*lift) + '))';
    if (moving) frame = requestAnimationFrame(step);
  }

  function point(mode, event, box) {
    if (!box.width || !box.height) return;
    aim(mode, (event.clientX-box.left)*2/box.width-1, (event.clientY-box.top)*2/box.height-1, 1);
  }
  function settle() {
    grip = origin = null;
    aim('settle', 0, 0, 0);
  }
  function orient({beta, gamma}) {
    if (!active || grip || node.dataset.foilMotion === 'hover' ||
        !Number.isFinite(beta) || !Number.isFinite(gamma)) return;
    if (!origin || origin.angle !== angle()) {
      if (node.dataset.foilMotion === 'tilt') settle();
      origin = {beta, gamma, angle:angle()};
      return;
    }
    const a = origin.angle * Math.PI/180;
    const dx = gamma-origin.gamma, dy = (beta-origin.beta+540)%360-180;
    const x = clamp((dx*Math.cos(a) + dy*Math.sin(a))/23);
    const y = clamp((dy*Math.cos(a) - dx*Math.sin(a))/23);
    const radius = Math.hypot(x,y);
    if (radius < .045) {
      if (node.dataset.foilMotion === 'tilt') aim('settle', 0, 0, 0);
      return;
    }
    if (node.dataset.foilMotion === 'tilt' && Math.hypot(x-goal[0], y-goal[1]) < .014) return;
    aim('tilt', x, y, Math.min(1, radius*2));
  }

  listen(node, 'pointermove', event => {
    if (!active || grip || event.pointerType !== 'mouse' || event.buttons) return;
    point('hover', event, node.getBoundingClientRect());
  });
  listen(node, 'pointerleave', () => { if (node.dataset.foilMotion === 'hover') settle(); });
  listen(image, 'load', sync);
  listen(reduced, 'change', sync);
  listen(viewport, 'resize', sync);
  listen(document, 'acgn:cancel-gesture', rest);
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
  sync();

  // 与翻面共用唯一一次指针捕获。双指、弹窗等取消事件不会触发授权。
  return {
    signal:life.signal,
    press(event) {
      if (!active) return;
      grip = node.getBoundingClientRect();
      point('drag', event, grip);
    },
    move(event) {
      if (grip) point('drag', event, grip);
    },
    release(moved) {
      if (!grip || !active) return;
      settle();
      if (moved) requestCardMotion();
    },
    cancel() { if (grip) rest(); }
  };
}
