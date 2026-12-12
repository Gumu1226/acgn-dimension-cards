// 看板娘动态立绘：每段 MP4 上半是彩色画面、下半是透明度，用 WebGL 合成到透明画布上。
// 这样一段只有一两百 KB，各浏览器都能播；不支持 WebGL 时返回 null，由调用方退回静态图。
const VERTEX = `attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}`;
const FRAGMENT = `precision mediump float;uniform sampler2D t;varying vec2 uv;
void main(){vec3 c=texture2D(t,vec2(uv.x,uv.y*.5)).rgb;float a=texture2D(t,vec2(uv.x,.5+uv.y*.5)).r;
a=clamp((a-.04)/.92,0.,1.);gl_FragColor=vec4(c*a,a);}`;

export function createClipPlayer(canvas, clips, onFrame = () => {}) {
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

  // iPhone 上需挂入页面才能可靠解码。素材清单只描述可用动作，第一次播放时才设置 src。
  const videos = new Map();
  const shelf = document.createElement('div');
  shelf.setAttribute('aria-hidden', 'true');
  shelf.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
  document.body.append(shelf);
  const has = name => Object.prototype.hasOwnProperty.call(clips, name) && Boolean(clips[name]);
  function acquire(name) {
    if (videos.has(name)) return videos.get(name);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.width = video.height = 1;
    shelf.append(video);
    video.src = clips[name];
    videos.set(name, video);
    return video;
  }

  // 切动作时保留画布上最后一帧。旧播放的异步结果、手势重试不能重新唤醒已停止的视频。
  let current = null, raf = 0, retry = null;
  function stop() {
    cancelAnimationFrame(raf);
    if (retry) window.removeEventListener('pointerdown', retry, true);
    retry = null;
    if (!current) return;
    const {video, name} = current;
    current = null;
    video.onended = video.onerror = null;
    video.pause();
    if (video.error || video.readyState < 2) {
      videos.delete(name);
      video.removeAttribute('src');
      video.load();
      video.remove();
    }
  }

  function play(name, options = {}) {
    if (!has(name)) return false;
    stop();
    const video = acquire(name);
    const turn = {video, name};
    current = turn;
    video.loop = Boolean(options.loop);
    if (options.from != null) { try { video.currentTime = options.from; } catch {} }
    let lastTime = 0, first = true;
    function fail() {
      if (current !== turn) return;
      stop();
      onFrame(false);
      options.onEnd?.();
    }
    video.onerror = fail;
    video.onended = () => { if (current === turn) options.onEnd?.(); };
    function draw() {
      if (current !== turn) return;
      const t = video.currentTime;
      // 等待可用画面后再取代原静帧，低电量模式下只收到 loadeddata 不算成功。
      if (video.readyState >= 2 && video.videoWidth && video.videoHeight && !video.paused) {
        const w = video.videoWidth, h = video.videoHeight >> 1;
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (first) { first = false; onFrame(true); }
        if (options.holdAt != null && t >= options.holdAt) {
          video.pause();
          options.onHold?.();
          return;
        }
        if (options.onLoop && video.loop && t + 1 < lastTime) {
          setTimeout(() => { if (current === turn) options.onLoop(); });
        }
        lastTime = t;
      }
      raf = requestAnimationFrame(draw);
    }
    async function start() {
      if (current !== turn) return;
      try {
        await video.play();
        if (current === turn) raf = requestAnimationFrame(draw);
      } catch (error) {
        if (current !== turn) return;
        if (error.name !== 'NotAllowedError') { fail(); return; }
        onFrame(false);
        retry = start;
        window.addEventListener('pointerdown', retry, {once:true, capture:true});
      }
    }
    void start();
    return true;
  }

  return {
    play, has,
    get name() { return current?.name ?? null; },
    get time() { return current?.video.currentTime ?? 0; },
    // 重用同一个 video，从打瞌睡的暂停位置继续。
    resume(onEnd) { if (current) play(current.name, { onEnd }); },
    stop,
  };
}
