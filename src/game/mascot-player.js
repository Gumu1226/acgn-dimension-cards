// 看板娘动态立绘：每段 MP4 上半是彩色画面、下半是透明度，用 WebGL 合成到透明画布上。
// 这样一段只有一两百 KB，各浏览器都能播；不支持 WebGL 时返回 null，由调用方退回静态图。
const VERTEX = `attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}`;
const FRAGMENT = `precision mediump float;uniform sampler2D t;varying vec2 uv;
void main(){vec3 c=texture2D(t,vec2(uv.x,uv.y*.5)).rgb;float a=texture2D(t,vec2(uv.x,.5+uv.y*.5)).r;
a=clamp((a-.04)/.92,0.,1.);gl_FragColor=vec4(c*a,a);}`;

export function createClipPlayer(canvas, clips) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const shader = (type, source) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); return s; };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);

  const videos = {};
  // iPhone 上有时只有挂在页面里的视频才会解码出画面，所以放进一个看不见的容器
  const shelf = document.createElement('div');
  shelf.setAttribute('aria-hidden', 'true');
  shelf.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
  document.body.append(shelf);
  for (const [name, src] of Object.entries(clips)) {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.preload = name === 'idle' ? 'auto' : 'metadata';
    video.src = src;
    video.width = video.height = 1;
    shelf.append(video);
    videos[name] = video;
  }
  let current = null, opts = {}, raf = 0, running = false, lastTime = 0;

  function draw() {
    raf = 0;
    if (!running || !current) return;
    if (opts.holdAt != null && current.currentTime >= opts.holdAt && !current.paused) {
      current.pause();
      const hold = opts.onHold; opts.onHold = null; hold?.();
    }
    // 循环播到头又从 0 开始时通知一下：待机穿插小动作要在这个点切，才接得上首帧
    const t = current.currentTime;
    if (opts.onLoop && current.loop && t + 1 < lastTime) { const loop = opts.onLoop; setTimeout(loop); }
    lastTime = t;
    if (current.readyState >= 2) {
      const w = current.videoWidth, h = current.videoHeight >> 1;
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, current);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    raf = requestAnimationFrame(draw);
  }
  // 低电量模式等情况下浏览器会拒绝自动播放：记下来，等玩家第一次触碰屏幕再补播
  let blocked = false;
  function start(video) {
    video.play().catch(() => {
      if (blocked) return;
      blocked = true;
      const retry = () => { blocked = false; video.play().catch(() => {}); };
      addEventListener('pointerdown', retry, { once: true, capture: true });
    });
  }
  function play(name, options = {}) {
    const video = videos[name];
    if (!video) return false;
    if (current && current !== video) current.pause();
    current = video;
    opts = options;
    lastTime = 0;
    video.loop = !!options.loop;
    video.onended = options.loop ? null : () => options.onEnd?.();
    if (options.from != null) { try { video.currentTime = options.from; } catch {} }
    start(video);
    running = true;
    if (!raf) raf = requestAnimationFrame(draw);
    return true;
  }

  const ready = new Promise(resolve => {
    const idle = videos.idle;
    if (!idle) { resolve(false); return; }
    // iPhone Safari 在视频开始播放前不会加载画面数据（loadeddata 不触发），所以先静音试播一下，
    // 并且把“开始播放”也当作可用的信号；被拒绝时在玩家第一次触碰屏幕后补播
    idle.addEventListener('loadeddata', () => resolve(true), { once: true });
    idle.addEventListener('playing', () => resolve(true), { once: true });
    idle.addEventListener('error', () => resolve(false), { once: true });
    idle.loop = true;
    start(idle);
  });
  return {
    ready,
    play,
    has: name => !!videos[name],
    get name() { return Object.keys(videos).find(key => videos[key] === current) ?? null; },
    get time() { return current?.currentTime ?? 0; },
    // 从暂停的位置继续往下播（打瞌睡醒来）
    resume(onEnd) {
      if (!current) return;
      opts = { onEnd };
      current.onended = () => onEnd?.();
      start(current);
      running = true;
      if (!raf) raf = requestAnimationFrame(draw);
    },
    stop() {
      running = false;
      current?.pause();
      cancelAnimationFrame(raf); raf = 0;
    },
  };
}
