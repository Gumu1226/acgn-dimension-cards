import { foilMask } from './foil-mask.js';

// 只处理已完成静态工艺的正面。逆向扣回固定光，再按 5A 的方向光模型重绘。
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
    vec4 inkMap = texture2D(detail, uv);
    float line = inkMap.a;
    if (ur) {
      float level = dot(inkMap.rg, vec2(1., 1. / 255.));
      float contour = level * 14. + dot(px, vec2(.6, .8)) / 18.;
      float width = max(.001, inkMap.b * .9);
      float stripe = max(0., 1. - abs(fract(contour + .5) - .5) / width);
      line = min(1., stripe * .85 + inkMap.a * .5) * photo.a;
    }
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

// UR 逐卡生成明暗细纹。1/4 边长的亮度图做三次方框模糊，σ≈10 个原图像素。
// RG 合存高精度亮度，B 为等高线相位梯度，A 为局部边缘。细纹在原分辨率落笔。
function relief(still) {
  const canvas = document.createElement('canvas');
  const w = canvas.width = 250, h = canvas.height = 350;
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  ctx.drawImage(still, 0, 0, w, h);
  const bytes = ctx.getImageData(0, 0, w, h).data;
  canvas.width = canvas.height = 1;
  const light = new Float32Array(w*h), temp = new Float32Array(w*h);
  for (let i=0; i<light.length; i++) {
    light[i] = (.30*bytes[4*i] + .59*bytes[4*i+1] + .11*bytes[4*i+2])/255;
  }
  const edge = new Uint8Array(w*h), bins = new Uint32Array(256);
  for (let i=w+1; i<light.length-w-1; i++) {
    const dx = light[i+1]-light[i-1], dy = light[i+w]-light[i-w];
    edge[i] = Math.min(255, 255*Math.sqrt(dx*dx+dy*dy));
    bins[edge[i]]++;
  }
  let p98 = 1, tail = 0;
  for (let k=255; k>0; k--) {
    tail += bins[k];
    if (tail >= edge.length*.02) { p98=k; break; }
  }
  for (let pass=0; pass<3; pass++) {
    for (let i=0; i<light.length; i++) {
      const x = i%w;
      temp[i] = x<2 || x>=w-2 ? light[i] :
        (light[i-2]+light[i-1]+light[i]+light[i+1]+light[i+2])*.2;
    }
    for (let i=0; i<temp.length; i++) {
      light[i] = i<2*w || i>=temp.length-2*w ? temp[i] :
        (temp[i-2*w]+temp[i-w]+temp[i]+temp[i+w]+temp[i+2*w])*.2;
    }
  }
  for (let i=0; i<light.length; i++) {
    const level = Math.round(light[i]*255*255);
    const dx = (light[i+1]-light[i-1] || 0)*14/8 + .6/18;
    const dy = (light[i+w]-light[i-w] || 0)*14/8 + .8/18;
    bytes[i*4] = Math.floor(level/255);
    bytes[i*4+1] = level%255;
    bytes[i*4+2] = 255*Math.sqrt(dx*dx+dy*dy);
    bytes[i*4+3] = 255*(edge[i]/p98-.3);
  }
  return new Uint8Array(bytes.buffer);
}

async function mask(tier, name, signal) {
  const image = new Image();
  const cancel = () => image.removeAttribute('src');
  signal.addEventListener('abort', cancel, {once:true});
  try {
    image.fetchPriority = 'low';
    image.src = foilMask(tier, name);
    await image.decode();
    const tile = name === 'tile';
    if (image.naturalWidth !== (tile ? 512 : 1000) || image.naturalHeight !== (tile ? 512 : 1400)) {
      throw Error('工艺层尺寸不符 ' + name);
    }
    return image;
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}

export function createFoil(canvas) {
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
  let tier = null;
  let destroyed = false;

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    textures.forEach(t => gl.deleteTexture(t));
    gl.deleteBuffer(buffer);
    gl.useProgram(null);
    gl.deleteProgram(program);
    canvas.width = canvas.height = 1;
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

  async function load(rarity, still, signal) {
    const ur = rarity === 'UR';
    const start = ur ? 2 : 1;
    const needed = tier === rarity ? [] : names.slice(start);
    const images = await Promise.all(needed.map(name => mask(rarity, name === 'detail' ? 'etch' : name, signal)));
    if (signal.aborted || destroyed) return;
    if (gl.isContextLost()) throw Error('工艺层不可用');
    tier = null;
    gl.activeTexture(gl.TEXTURE0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, still);
    if (ur) {
      gl.activeTexture(gl.TEXTURE1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 250, 350, 0, gl.RGBA, gl.UNSIGNED_BYTE, relief(still));
    }
    for (const [i, image] of images.entries()) {
      gl.activeTexture(gl.TEXTURE0 + start + i);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.ALPHA, gl.ALPHA, gl.UNSIGNED_BYTE, image);
    }
    gl.uniform1i(isUR, ur ? 1 : 0);
    if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw Error('工艺层上传失败');
    tier = rarity;
  }

  function draw(x, y, strength) {
    if (!tier || gl.isContextLost()) return false;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(point, x, y);
    gl.uniform1f(opacity, strength);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }

  return { load, draw, destroy };
}
