// Each sample is an already finished 1000 × 1400 front. Keep the still visible
// until load() and draw() succeed. The page owns motion and the static fallback.
(() => {
  'use strict';

  const vertex = `
    attribute vec2 position;
    varying vec2 uv;
    void main() {
      uv = vec2(position.x, -position.y) * .5 + .5;
      gl_Position = vec4(position, 0., 1.);
    }
  `;
  const fragment = `
    precision highp float;
    varying vec2 uv;
    uniform sampler2D still, foil, nL, nR, nU, nD, tile, detail;
    uniform vec2 light;
    uniform bool ur;
    uniform float strength;
    const vec3 gold = vec3(.95, .78, .45);

    vec3 rainbow(float t) {
      return .7 + .3 * cos(t - vec3(0., 2.1, 4.2));
    }
    vec3 dodge(vec3 rgb, vec3 color, float amount) {
      return mix(rgb, min(rgb / (1. - .85 * color), 1.), amount);
    }
    // Below clipping, color dodge is linear. Above it, only the source
    // contribution keeps increasing. Invert both segments of finish.py.
    vec3 undoDodge(vec3 rgb, vec3 color, float amount) {
      vec3 d = 1. - .85 * color;
      return max(rgb * d / mix(d, vec3(1.), amount), (rgb - amount) / (1. - amount));
    }
    vec3 highlight(vec3 rgb, float amount) {
      return rgb + min(rgb, 1. - rgb) * amount;
    }
    vec3 undoHighlight(vec3 rgb, float amount) {
      return max(rgb / (1. + amount), (rgb - amount) / (1. - amount));
    }
    float grain(vec2 pixel) {
      vec3 p = fract(vec3(pixel.xyx) * vec3(.1031, .1030, .0973));
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z);
    }

    void main() {
      vec4 photo = texture2D(still, uv);
      if (photo.a <= 0. || strength <= 0.) {
        gl_FragColor = vec4(photo.rgb * photo.a, photo.a);
        return;
      }
      vec2 px = floor(uv * vec2(1000., 1400.));
      vec2 pos = px / vec2(1000., 1400.);
      float metal = texture2D(foil, uv).a;
      vec4 bevel = vec4(texture2D(nL, uv).a, texture2D(nR, uv).a,
                        texture2D(nU, uv).a, texture2D(nD, uv).a);
      float line = texture2D(detail, uv).a;
      float print = texture2D(tile, (px + .5) / (ur ? 550. : 425.)).a * photo.a;

      // Remove the fixed upper-left light in reverse layer order.
      float old = max(0., 1. - distance(pos, vec2(.18, .12)) / .75);
      old *= old;
      vec3 rgb = undoHighlight(photo.rgb, .18 * old * photo.a);
      rgb /= 1. - .175 * (bevel.y + bevel.w);
      rgb = undoHighlight(rgb, .3 * (bevel.x + bevel.z));
      float phase = 6.2831853 * dot(pos, vec2(.7, .5));
      if (ur) {
        // UR relief was measured on the finished front. Its lines differ
        // slightly from the baked mask, so retain them and light only the sweep.
        rgb = undoDodge(rgb, vec3(1.), .22 * print);
        rgb = undoDodge(rgb, rainbow(phase), .4 * metal);
      } else {
        rgb = undoHighlight(rgb, .25 * line * step(.5, line));
        rgb = (rgb - .16 * print * gold) / (1. - .16 * print);
        rgb = undoDodge(rgb, gold * (.6 + .4 * old), .35 * metal);
      }
      rgb = clamp(rgb, 0., 1.);

      // The directional band and the broader spot move together. The metal
      // reacts across the entire frame, the artwork only within its fine masks.
      vec2 delta = (uv - light) * vec2(1., 1.4);
      float beam = 1. - smoothstep(.015, .34, abs(dot(delta, vec2(.81, .48))));
      float spot = 1. - smoothstep(0., .86, length(delta));
      float sweep = beam * (.22 + .36 * spot) + .42 * spot;
      vec2 tilt = light * 2. - 1.;
      float travel = dot(tilt, vec2(.38, .27));
      float spark = grain(px);
      if (ur) {
        vec3 film = rainbow(phase * 1.75 - 5.8 * travel + 1.4 * uv.x);
        rgb = dodge(rgb, film, metal * (.46 + .34 * sweep));
        rgb = mix(rgb, film, metal * (.10 + .22 * sweep));
        vec3 ink = rainbow(phase - 3. * travel);
        float relief = .75 * line * sweep;
        rgb = dodge(rgb, ink, .55 * relief);
        rgb = mix(rgb, ink, .14 * relief);
        rgb = dodge(rgb, vec3(1.), print * (.075 + .73 * sweep));
      } else {
        float brush = grain(vec2(floor(px.x / 32.), px.y));
        vec3 brass = mix(gold, vec3(1., .94, .75), sweep);
        rgb = dodge(rgb, brass * (.72 + .28 * brush), metal * (.23 + .54 * sweep));
        rgb = mix(rgb, gold, print * (.12 + .30 * sweep));
      }
      rgb = mix(rgb, vec3(1.), metal * smoothstep(.95, 1., spark) * sweep * .85);
      vec4 dir = vec4(-tilt.x, tilt.x, -tilt.y, tilt.y);
      dir /= max(.75, abs(tilt.x) + abs(tilt.y));
      rgb = highlight(rgb, .79 * dot(bevel, max(dir, 0.)));
      rgb *= 1. - .41 * dot(bevel, max(-dir, 0.));
      if (!ur) rgb = highlight(rgb, line * (.14 + .43 * sweep));
      rgb = highlight(rgb, (.17 * spot * spot + .07 * beam * spot) * photo.a);
      gl_FragColor = vec4(mix(photo.rgb, rgb, strength) * photo.a, photo.a);
    }
  `;

  const unit = value => Math.max(0, Math.min(1, value));

  async function mask(src) {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
  }

  window.createFoil = function createFoil(canvas) {
    const gl = canvas.getContext('webgl', {
      alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false
    });
    if (!gl || gl.isContextLost()) throw new Error('当前环境不支持 WebGL');
    canvas.width = 1000;
    canvas.height = 1400;
    const program = gl.createProgram();
    const buffer = gl.createBuffer();
    const textures = [];
    const common = ['foil', 'nL', 'nR', 'nU', 'nD', 'tile'];
    const names = ['still', 'detail', ...common];
    const uniform = key => gl.getUniformLocation(program, key);
    let revision = 0;
    let tier = null;
    let ready = false;
    let destroyed = false;

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      ready = false;
      revision++;
      textures.forEach(t => gl.deleteTexture(t));
      gl.deleteBuffer(buffer);
      gl.useProgram(null);
      gl.deleteProgram(program);
    }

    function compile(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }

    try {
      compile(gl.VERTEX_SHADER, vertex);
      compile(gl.FRAGMENT_SHADER, fragment);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const log = gl.getAttachedShaders(program).map(s => gl.getShaderInfoLog(s)).join(' ');
        throw new Error(log || gl.getProgramInfoLog(program) || '无法建立光效程序');
      }
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const position = gl.getAttribLocation(program, 'position');
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
      for (const [i, name] of names.entries()) {
        const texture = gl.createTexture();
        textures.push(texture);
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        const wrap = name === 'tile' ? gl.REPEAT : gl.CLAMP_TO_EDGE;
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.uniform1i(uniform(name), i);
      }
    } catch (error) {
      destroy();
      throw error;
    }
    const point = uniform('light');
    const opacity = uniform('strength');
    const isUR = uniform('ur');

    async function load(card, stillImage) {
      if (destroyed) return false;
      const ticket = ++revision;
      ready = false;
      const ur = card.rarity === 'UR';
      const path = name => 'masks/' + card.rarity + '/' + name + '.png';
      // Only the active tier lives on the GPU. Slots 2–7 are shared until
      // the tier changes. The still's alpha is the exact silhouette.
      const requests = [stillImage.decode().then(() => stillImage)];
      if (ur || tier !== card.rarity) requests.push(mask(ur ? card.tex : path('etch')));
      if (tier !== card.rarity) requests.push(...common.map(name => mask(path(name))));
      try {
        const images = await Promise.all(requests);
        if (ticket !== revision || gl.isContextLost()) return false;
        tier = null;
        for (const [i, image] of images.entries()) {
          const tile = names[i] === 'tile';
          if (image.naturalWidth !== (tile ? 512 : 1000) || image.naturalHeight !== (tile ? 512 : 1400)) {
            throw new Error('工艺层尺寸不符：' + names[i]);
          }
          gl.activeTexture(gl.TEXTURE0 + i);
          const format = i === 0 ? gl.RGBA : gl.ALPHA;
          gl.texImage2D(gl.TEXTURE_2D, 0, format, format, gl.UNSIGNED_BYTE, image);
        }
        gl.uniform1i(isUR, ur ? 1 : 0);
        if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw new Error('工艺层上传失败');
        tier = card.rarity;
        ready = true;
        return true;
      } catch (error) {
        if (ticket !== revision) return false;
        throw error;
      }
    }

    function draw(x, y, strength = 1) {
      if (!ready || gl.isContextLost()) return false;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(point, unit(x), unit(y));
      gl.uniform1f(opacity, unit(strength));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    }

    return { load, draw, destroy };
  };
})();
