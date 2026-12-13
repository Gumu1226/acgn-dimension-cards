// 首测站发布检查。无参数核对 Git 名册；上传前核对实际产物；--url 仅读取公网资源。
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { projectRoot } from './project.mjs';
import { bundleSizes, printModule } from './bind-print-release.mjs';
import { bindFonts, fontFolder, fontFolderIn, fontPaths } from './pilot-fonts.mjs';
import { pilotCards } from '../src/data/pilot.js';
import { KOMA_ASSETS } from '../src/game/koma-art.js';
import { trophyWaves } from '../src/data/trophy-index.js';
import { MASCOT_CLIPS } from '../src/game/mascot.js';

const ids = pilotCards.map(card => card.id);
const sides = ['front','back','thumb'];
const videos = MASCOT_CLIPS.map(name => 'assets/mascot/tiaoge-lean-' + name + '.mp4');
const source = path => readFileSync(join(projectRoot, path));
const releasePattern = /^release-[0-9a-f]{12}$/;
function requireValid(ok, message) {
  if (!ok) throw Error(message);
}

export const foilPaths = ['SSR','UR'].flatMap(tier =>
  ['foil','nL','nR','nU','nD','tile',...(tier === 'SSR' ? ['etch'] : [])].map(name => 'src/foil/' + tier + '/' + name + '.png'));

export function checkFoil(path, bytes) {
  const tile = path.endsWith('/tile.png');
  requireValid(bytes.length > 45 && bytes.toString('hex',0,8) === '89504e470d0a1a0a' &&
    bytes.toString('ascii',12,16) === 'IHDR' && bytes.readUInt32BE(16) === (tile ? 512 : 1000) &&
    bytes.readUInt32BE(20) === (tile ? 512 : 1400) && bytes[24] === 8 && bytes[25] === 6 &&
    bytes.subarray(-8).toString('hex') === '49454e44ae426082', '工艺遮罩 PNG 格式或尺寸错误 ' + path);
}

// Git 索引包含稀疏检出未落盘的成卡。test/pilot.test.mjs 另查尺寸和登记哈希。
export function checkPrintPaths(paths, cards = ids) {
  const tracked = new Set(paths);
  for (const id of cards) for (const side of ['front','back']) {
    const path = 'assets/card-prints/' + id + '/' + side + '.png';
    requireValid(tracked.has(path), 'Git 缺少成卡 ' + path);
  }
}

export function checkPilotSource() {
  const git = execFileSync('git', ['ls-files','-z','--','assets/card-prints','assets/mascot','assets/fonts'], {
    cwd: projectRoot, encoding:'utf8', maxBuffer:8*1024*1024,
  });
  const paths = new Set(git.split('\0'));
  checkPrintPaths(paths);
  for (const path of foilPaths) checkFoil(path,source(path));
  for (const path of requiredAssets()) {
    requireValid(paths.has(path) && source(path).length > 0, '未入库或空资源 ' + path);
  }
  console.log('发布源文件通过 · ' + ids.length + ' 张卡 · ' + ids.length*2 + ' 个正反面路径 · ' + videos.length + ' 段动作');
}

function requiredAssets() {
  const faces = ['lean','face-happy','face-surprised','face-wink','face-sleepy','face-point'];
  return [...videos, ...faces.map(name => 'assets/mascot/tiaoge-' + name + '.webp'),
    ...fontPaths];
}

export function checkPilotIndex(html, expected) {
  const release = html.match(/<base href="\.\/(release-[0-9a-f]{12})\/">/)?.[1];
  requireValid(release && (!expected || release === expected), '页面目录不符，实际 ' + release + '，预期 ' + (expected || 'release-…'));
  const inline = html.includes('<script type="module" data-acgn-entry="'+release+'">') &&
    html.includes('<title>ACGN官网</title>') && html.includes('property="og:title" content="ACGN官网"');
  requireValid(html.includes('data-pilot-edition') && (inline || html.includes('src="./src/main.js"')) &&
    html.includes('共 ' + ids.length + ' 张 ·'), '首页版本或卡数不符');
  const description = ids.length.toLocaleString('en-US') + ' 张双面角色收藏卡，涵盖动画、漫画、游戏与轻小说。';
  for (const key of ['og:description','twitter:description']) {
    requireValid(html.includes('"' + key + '" content="' + description + '"'), '分享文案不符 ' + key);
  }
  return release;
}

// 只解析生成器写出的 JSON，不执行从网络读取的脚本。
export function readPrintModule(art, cards = ids) {
  const slotText = art.match(/const slots = new Map\((\[.*?\])\.map\(/)?.[1];
  const slots = slotText && JSON.parse(slotText);
  requireValid(Array.isArray(slots) && slots.length && slots.every(id => typeof id === 'string' && id.length) &&
    new Set(slots).size === slots.length && (!cards || slots.length === cards.length), '成卡卡号总数不符或重复');
  if (cards) for (const [i,id] of cards.entries()) requireValid(slots[i] === id, '成卡顺序不符 ' + id + '，位置 ' + i);
  const root = art.match(/return '((?:\.\.\/release-[0-9a-f]{12}\/|\.\/)assets\/print-bundles\/)'/)?.[1];
  // 只接受完整的已知模板，整除与余数必须同时匹配同一容量。
  const bundleSize = root && bundleSizes.find(size => art.trim() === printModule(slots,root,size).trim());
  requireValid(bundleSize, '成卡包寻址格式不符');
  return {root,bundleSize,slots};
}

export function checkPrintIndex(art, index, cards = ids) {
  const {root,bundleSize,slots} = readPrintModule(art,cards);
  const offsets = JSON.parse(index.replace(/^export default /,'').replace(/;\s*$/,''));
  requireValid(offsets && index.trim() === 'export default ' + JSON.stringify(offsets) + ';', '成卡包索引格式不符');
  const groups = Math.ceil(slots.length / bundleSize);
  for (let group=0;group<groups;group++) for (const side of sides) {
    const path = root + group + '-' + side + '.bin';
    const ends = offsets[path];
    const n = Math.min(bundleSize,slots.length - group*bundleSize);
    requireValid(Array.isArray(ends) && ends.length === n, '成卡包缺失或卡数不符 ' + path);
    let start = 4*(n+1);
    for (const end of ends) {
      requireValid(Number.isSafeInteger(end) && end > start && end <= 0xffffffff, '成卡包偏移无效 ' + path);
      start = end;
    }
  }
  requireValid(Object.keys(offsets).length === groups*sides.length, '成卡包索引存在多余路径');
  return {root,offsets,bundleSize,slots};
}

function checkImage(bytes, label) {
  requireValid(bytes.length >= 20 && bytes.toString('ascii',0,4) === 'RIFF' &&
    bytes.toString('ascii',8,12) === 'WEBP' && bytes.readUInt32LE(4)+8 === bytes.length, '成卡 WebP 无效 ' + label);
}

export function checkBundle(path, ends, file) {
  requireValid(file?.size === ends.at(-1), '发布清单缺包或长度不符 ' + path);
  if (file.carried) {
    requireValid(typeof file.hash === 'string' && /^[0-9a-f]{64}$/i.test(file.hash), '沿用包缺少有效 SHA-256 ' + path);
    return;
  }
  const bytes = readFileSync(file.local);
  requireValid(bytes.readUInt32LE(0) === ends.length, '成卡包头不符 ' + path);
  let start = 4*(ends.length+1);
  for (const [i,end] of ends.entries()) {
    requireValid(bytes.readUInt32LE(4*(i+1)) === end, '包头与索引不符 ' + path + '#' + i);
    checkImage(bytes.subarray(start,end), path + '#' + i);
    start = end;
  }
}

// 仅保留实际线上页面及其依赖。成卡包可能与页面同目录，也可能指向前几次发布的另一个目录。
export function retainPreviousFiles({files,live,html,art,index,next,fresh}) {
  const page = html.match(/<base href="\.\/(release-[0-9a-f]{12})\/">/)?.[1];
  requireValid(page, '无法定位上一版页面，不能安全保留其依赖');
  // 扩池时旧卡号不等于本版，以旧页面的总数和旧寻址模块为准。
  const old = checkPrintIndex(art,index,null);
  requireValid(html.includes('共 ' + old.slots.length + ' 张 ·'), '上一版首页与成卡总数不符');
  const printRelease = posix.join(page,old.root).split('/')[0];
  if (fresh) {
    requireValid(next.root === './assets/print-bundles/', 'fresh 必须包含本版成卡包');
  } else {
    requireValid(next.root === '../' + printRelease + '/assets/print-bundles/' &&
      next.bundleSize === old.bundleSize && JSON.stringify(next.slots) === JSON.stringify(old.slots),
      '增量发布未沿用线上成卡索引或目录');
  }
  const before = files.size;
  function retain(path, text) {
    const file = live.get(path);
    requireValid(file && Number.isSafeInteger(file.size) && file.size > 0 && /^[a-f0-9]{64}$/i.test(file.hash),
      '上一版清单缺文件或无效 ' + path);
    if (text !== undefined) {
      requireValid(createHash('sha256').update(text).digest('hex') === file.hash && Buffer.byteLength(text) === file.size,
        '上一版文件与线上清单不符 ' + path);
    }
    const local = files.get(path);
    requireValid(!local || (local.size === file.size && local.hash === file.hash), '新旧版同路径文件内容冲突 ' + path);
    if (!local) files.set(path,{...file,carried:true});
    return file;
  }
  retain(page + '/src/data/pilot-art.js',art);
  retain(page + '/src/data/print-offsets.js',index);
  for (const path of ['src/main.js','src/game.js','src/styles/game.css','src/data/pilot.js','src/data/pilot-scores.js']) {
    retain(page + '/' + path);
  }
  for (const path of live.keys()) if (path.startsWith(page + '/')) retain(path);
  const fonts = fontFolderIn(html);
  for (const path of fontPaths) retain(fonts ? fonts + '/' + posix.basename(path) : page + '/' + path);
  for (const [ref,ends] of Object.entries(old.offsets)) {
    const path = posix.join(page,ref);
    checkBundle(path,ends,{...retain(path),carried:true});
    if (!fresh) {
      const nextRef = next.root + ref.slice(old.root.length);
      requireValid(JSON.stringify(next.offsets[nextRef]) === JSON.stringify(ends), '沿用包偏移与上一版不符 ' + path);
    }
  }
  requireValid(files.size <= 2500, '完整保留上一版后文件数 ' + files.size + ' 超过 here.now 单站上限 2500，已中止发布');
  return {keptPrevious:files.size-before,printRelease};
}

export function checkPilotBuild({siteDir,files}) {
  const html = readFileSync(join(siteDir,'index.html'),'utf8');
  const release = checkPilotIndex(html);
  const fonts = fontFolder(source);
  requireValid(fontFolderIn(html) === fonts, '字体版本目录与仓库不符');
  const read = path => {
    const file = files.get(fontPaths.includes(path) ? fonts + '/' + posix.basename(path) : release + '/' + path);
    requireValid(file?.local && file.size > 0, '发布清单缺少 ' + path);
    return readFileSync(file.local);
  };
  const generated = new Set(['data/edition.js','data/neptunia.js','data/neptunia-art.js','data/pilot-art.js','data/print-offsets.js']);
  const modules = readdirSync(join(projectRoot,'src'), {recursive:true}).map(name => name.replaceAll('\\','/'))
    .filter(name => /\.(js|css)$/.test(name) && !generated.has(name)).map(name => 'src/' + name);
  for (const path of [...modules,...requiredAssets(),...foilPaths,...KOMA_ASSETS]) {
    const expected = path === 'src/styles/game.css' ? bindFonts(source(path), fonts) : source(path);
    if (foilPaths.includes(path)) checkFoil(path,expected);
    requireValid(read(path).equals(expected), '构建文件与仓库不符 ' + path);
  }
  requireValid(read('src/data/edition.js').toString().includes('export const pilotOnly = true;'), '缺少独立首测版本标志');
  const {offsets} = checkPrintIndex(read('src/data/pilot-art.js').toString(),read('src/data/print-offsets.js').toString());
  for (const [ref,ends] of Object.entries(offsets)) {
    const path = posix.join(release,ref);
    if (ref.startsWith('./')) requireValid(files.get(path)?.local, '本版清单缺本地成卡包 ' + path);
    checkBundle(path,ends,files.get(path));
  }
  console.log('发布清单通过 · ' + release + ' · ' + modules.length + ' 个脚本与样式 · ' + Object.keys(offsets).length + ' 个成卡包');
  return release;
}

// 公网核验与真实浏览器分开执行，避免两者同时抢占带宽。
export function checkRange(response, bytes, start, end, total, path) {
  const range = 'bytes ' + start + '-' + end + '/' + total;
  requireValid(response.status === 206 && response.headers.get('content-range') === range &&
    bytes.length === end-start+1, 'HTTP 分段不符 ' + path + '，预期 ' + range);
}

async function request(url, verify, range) {
  let failure;
  for (let attempt=0;attempt<3;attempt++) {
    try {
      const response = await fetch(url, {signal:AbortSignal.timeout(range ? 35000 : 75000),redirect:'error',
        headers:{'Cache-Control':'no-cache',...range && {'Accept-Encoding':'identity',Range:'bytes=' + range[0] + '-' + range[1]}}});
      if (response.status !== (range ? 206 : 200)) {
        await response.body?.cancel();
        throw Error('HTTP ' + response.status);
      }
      const bytes = Buffer.from(await response.arrayBuffer());
      if (range) checkRange(response,bytes,...range,url.pathname);
      return verify(bytes,response);
    } catch (err) {
      failure = err;
      console.warn('公网资源第 ' + (attempt+1) + ' 次检查失败 ' + url.pathname + ' · ' + (err.cause?.code ?? err.message));
      if (attempt < 2) await delay(2000*(attempt+1));
    }
  }
  throw Error(url.pathname + ' · ' + failure.message, {cause:failure});
}

export async function checkPilotLive({url,expectRelease}) {
  const base = new URL(url);
  if (expectRelease && !releasePattern.test(expectRelease)) throw Error('无效版本目录 ' + expectRelease);
  const {release,fonts} = await request(base, bytes => ({
    release:checkPilotIndex(bytes.toString(),expectRelease), fonts:fontFolderIn(bytes.toString()),
  }));
  const root = new URL('./' + release + '/',base);
  const text = path => request(new URL(path,root),bytes=>bytes.toString());
  const {root:prefix,offsets,bundleSize} = checkPrintIndex(await text('src/data/pilot-art.js'),await text('src/data/print-offsets.js'));
  const tasks = ['src/main.js','src/game.js','src/data/pilot-draw.js','src/data/trophy-index.js','src/game/pilot-roster-worker.js',...foilPaths]
    .map(path => () => request(new URL(path,root), bytes => requireValid(bytes.equals(source(path)), '线上内容与提交不符')));
  if (fonts) {
    requireValid(fonts === fontFolder(source), '线上字体目录与提交不符');
    tasks.push(() => request(new URL('src/styles/game.css',root), bytes =>
      requireValid(bytes.equals(bindFonts(source('src/styles/game.css'),fonts)), '线上字体引用或样式不符')));
    for (const path of fontPaths) tasks.push(() => request(new URL(fonts + '/' + posix.basename(path),base),
      bytes => requireValid(bytes.equals(source(path)), '线上字体或许可不符 ' + path)));
  }
  for (const path of videos) {
    const file = source(path);
    tasks.push(() => request(new URL(path,root), (bytes,res) => {
      requireValid(res.headers.get('content-type')?.startsWith('video/mp4') &&
        bytes.toString('ascii',4,8) === 'ftyp' && file.subarray(0,32).equals(bytes), '视频响应内容错误');
    }, [0,31,file.length]));
  }
  // 每批首尾各一张，覆盖批次交界与不足整组的末包。
  let cursor=0;
  const samples = new Set();
  for (const wave of trophyWaves) {
    samples.add(cursor);
    cursor+=wave.length;
    samples.add(cursor-1);
  }
  requireValid(cursor === ids.length,'抽样批次与卡池数量不符');
  for (const i of samples) for (const side of ['front','back']) {
    const path = prefix + Math.floor(i/bundleSize) + '-' + side + '.bin';
    const ends = offsets[path];
    const slot = i%bundleSize;
    const start = slot ? ends[slot-1] : 4*(ends.length+1);
    tasks.push(() => request(new URL(path,root), bytes => checkImage(bytes,ids[i] + '/' + side),
      [start, ends[slot]-1, ends.at(-1)]));
  }
  console.log('已核对首页、卡号和成卡索引 · ' + release + ' · 待查 ' + tasks.length + ' 个网络请求');
  const errors=[];
  await Promise.all(Array.from({length:3},async()=>{
    while (tasks.length) {
      try { await tasks.shift()(); } catch (error) { errors.push(error.message); }
    }
  }));
  requireValid(!errors.length, '公网资源检查失败\n' + errors.join('\n'));
  console.log('公网资源通过 · ' + release + ' · ' + ids.length + ' 张索引 · ' + videos.length +
    ' 段动作 · ' + samples.size + ' 张卡正反面抽检');
  return release;
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  const {values} = parseArgs({options:{url:{type:'string'},'expect-release':{type:'string'}}});
  if (values.url) await checkPilotLive({url:values.url,expectRelease:values['expect-release']});
  else {
    if (values['expect-release']) throw Error('--expect-release 需与 --url 配合');
    checkPilotSource();
  }
}
