import { createHash } from 'node:crypto';
import { closeSync, constants, copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, openSync, readFileSync, readSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pilotCards } from '../src/data/pilot.js';
import { KOMA_ASSETS } from '../src/game/koma-art.js';
import { MASCOT_CLIPS } from '../src/game/mascot.js';
import { bindPrintReleasePaths, FRESH_BUNDLE_SIZE, printModule } from './bind-print-release.mjs';
import { checkFoil, checkPrintIndex, foilPaths, readPrintModule } from './check-pilot-release.mjs';
import { projectRoot } from './project.mjs';
import { bindFonts, fontFolder, fontPaths } from './pilot-fonts.mjs';

// Ship just the playable pilot. Keep the combined edition and private working art out of this origin.
const output = process.env.PILOT_BUILD_OUTPUT || join(projectRoot, 'outputs/站点发布');
mkdirSync(output, { recursive: true });
const staging = mkdtempSync(join(output, '.pilot-'));
try {
  const reuseOption = process.argv.indexOf('--reuse-prints');
  const reuseFrom = reuseOption < 0 ? null : resolve(process.argv[reuseOption + 1] || '.');
  if (reuseFrom && !/^release-[0-9a-f]{12}$/.test(basename(reuseFrom))) {
    throw Error('--reuse-prints 需要已有成卡包的 release-目录');
  }
  const files = new Map();
  const include = relative => files.set(relative, readFileSync(join(projectRoot, relative)));
  const omitted = new Set(['data/neptunia.js', 'data/neptunia-art.js', 'data/edition.js']);
  for (const name of readdirSync(join(projectRoot, 'src'), { recursive: true }).sort()) {
    const relative = name.replaceAll('\\', '/');
    if (/\.(js|css)$/.test(relative) && !omitted.has(relative)) include('src/' + relative);
  }
  files.set('src/data/edition.js', Buffer.from(
    'export const pilotOnly = true;\nexport const cards = [], works = [], groupNames = {};\nexport const portraitUrl = () => "";\n'
  ));
  for (const path of fontPaths) include(path);
  const fonts = fontFolder(path => files.get(path));
  files.set('src/styles/game.css', bindFonts(files.get('src/styles/game.css'), fonts));
  for (const name of ['lean', ...['happy', 'surprised', 'wink', 'sleepy', 'point'].map(face => 'face-' + face)]) include(`assets/mascot/tiaoge-${name}.webp`);
  for (const clip of MASCOT_CLIPS) include(`assets/mascot/tiaoge-lean-${clip}.mp4`);
  for (const path of KOMA_ASSETS) include(path);
  for (const path of foilPaths) {
    include(path);
    checkFoil(path,files.get(path));
  }
  // --live-prints <目录>：线上页面目录的卡表、评分、pilot-art.js 和 print-offsets.js。
  // --print-release release-xxx：成卡包实际所在的线上目录。增量发页必须带上，
  // 把 ./assets/print-bundles/ 改写成 ../release-xxx/assets/print-bundles/，否则新页面会 404。
  const liveOption = process.argv.indexOf('--live-prints');
  const liveFrom = liveOption < 0 ? null : resolve(process.argv[liveOption + 1] || '.');
  const printReleaseOption = process.argv.indexOf('--print-release');
  const bindRelease = printReleaseOption < 0 ? null : process.argv[printReleaseOption + 1];
  if (liveFrom && reuseFrom) throw Error('--live-prints 与 --reuse-prints 不可混用');
  const previous = liveFrom || reuseFrom;
  const readData = name => readFileSync(join(previous,'src/data',name),'utf8');
  if (previous) {
    // 对两种沿用方式都按本地依赖逐字核对，不执行旧站脚本。
    const inputs = new Set(['src/data/pilot.js', 'src/data/pilot-scores.js']);
    for (const name of inputs) {
      const bytes = files.get(name);
      if (!bytes || !readFileSync(join(previous,name)).equals(bytes)) throw Error('卡池或评分有变，请用 --webp 重新构建成卡包');
      for (const [, spec] of bytes.toString('utf8').matchAll(/(?:from|import)\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
        inputs.add(join(dirname(name),spec).replaceAll('\\','/'));
      }
    }
  }
  if (liveFrom) {
    if (!bindRelease) throw Error('沿用线上成卡包时必须提供 --print-release release-xxx');
    const art = readData('pilot-art.js'), index = readData('print-offsets.js');
    const {root} = checkPrintIndex(art,index);
    if (root.startsWith('../') && root.split('/')[1] !== bindRelease) throw Error('指定成卡包目录与原索引不符');
    for (const [name,source] of [['pilot-art.js',art],['print-offsets.js',index]]) {
      const text = bindPrintReleasePaths(source,bindRelease);
      if (!text.includes('../' + bindRelease + '/assets/print-bundles/')) {
        throw Error(name + ' 未绑定到成卡包目录 ' + bindRelease);
      }
      files.set('src/data/'+name, Buffer.from(text));
    }
  }
  const packPrints = !liveFrom && (Boolean(reuseFrom) || process.argv.includes('--pack-prints') || pilotCards.length * 3 + files.size > 2400);
  const webp = packPrints || (!liveFrom && process.argv.includes('--webp'));
  if (webp && !reuseFrom) {
    execFileSync(process.env.PILOT_IMAGE_PYTHON || 'python3',
      [join(projectRoot, 'scripts/prepare-pilot-display.py'), join(staging, 'assets/card-prints')],
      {input:pilotCards.map(card=>[card.id,card.rarity].join('\t')).join('\n'),stdio:['pipe','inherit','inherit']});
  }
  const ids = pilotCards.map(card => card.id);
  if (packPrints && !reuseFrom) {
    files.set('src/data/pilot-art.js',Buffer.from(printModule(ids,'./assets/print-bundles/',FRESH_BUNDLE_SIZE)));
  } else if (webp && !packPrints) {
    const art = 'src/data/pilot-art.js';
    files.set(art,Buffer.from(files.get(art).toString().replace('const hostedPrints = false;', 'const hostedPrints = true;')));
  }

  const cardCountLabel = pilotCards.length.toLocaleString('en-US');
  const shareDescription = `${cardCountLabel} 张双面角色收藏卡，涵盖动画、漫画、游戏与轻小说。`;
  const shareMeta = [
    '<meta property="og:title" content="跨作品 角色收藏卡首测">',
    `<meta property="og:description" content="${shareDescription}">`,
    '<meta property="og:type" content="website">',
    `<meta name="twitter:description" content="${shareDescription}">`,
  ].join('\n');
  const page = readFileSync(join(projectRoot, 'index.html'), 'utf8')
    .replace('content="#f4f1f8"', 'content="#f4efe4"')
    .replace('<html lang="zh-CN" class="tab-layout">','<html lang="zh-CN" class="tab-layout pilot-edition" data-pilot-edition>')
    .replace('<html ', '<html data-fonts="' + fonts + '" ')
    .replace('<title>海王星 · 次元图鉴</title>',`<title>跨作品 · 角色收藏卡首测</title>\n${shareMeta}`)
    .replace('拆开卡包，按游戏作品收集海王星角色与女神形态。','收集动画、漫画、游戏和轻小说中的角色，查看双面卡与作品图鉴。')
    .replace('<span class="number">海王星</span> · 次元图鉴','<span class="number">跨作品</span> · 角色收藏卡')
    .replace('拆开卡包，收集游戏业界的角色与女神形态。',`共 ${pilotCards.length} 张 · 动画、漫画、游戏与轻小说`)
    // 独立试玩站不提供全卡预览，保留共用模板供本机和旧版使用。
    .replace(/<button\b[^>]*\bid="pilotGallery"[^>]*>[^<]*<\/button>/,'')
    .replace(/<a class="pc-(?:launch|legacy)"[^>]*>[^<]*<\/a>/g,'');
  if (page.includes('海王星') || !page.includes('data-pilot-edition') || !page.includes(shareDescription)) throw Error('独立版首页模板不匹配');
  const hash = createHash('sha256').update(page);
  const offsets = {};
  const printPaths=[];
  if (reuseFrom) {
    // 上一版可能已经沿用了更早的包。沿用其实际目录、容量与索引，不能把包重新绑定到空的页面目录。
    const art = readData('pilot-art.js');
    const {root,bundleSize,offsets:knownOffsets} = existsSync(join(reuseFrom,'src/data/print-offsets.js'))
      ? checkPrintIndex(art,readData('print-offsets.js')) : readPrintModule(art);
    const printRelease = root.startsWith('../') ? root.split('/')[1] : basename(reuseFrom);
    files.set('src/data/pilot-art.js',Buffer.from(bindPrintReleasePaths(art,printRelease)));
    const target = join(staging,printRelease,'assets/print-bundles');
    mkdirSync(target,{recursive:true});
    for (let slot = 0; slot < ids.length; slot += bundleSize) {
      for (const side of ['front','back','thumb']) {
        const name = (slot/bundleSize)+'-'+side+'.bin';
        const from = join(reuseFrom,root,name);
        const count = Math.min(bundleSize,ids.length-slot);
        const expected = knownOffsets?.[root+name];
        if (!existsSync(from)) {
          const ends = expected;
          if (!Array.isArray(ends) || ends.length !== count) throw Error('缺少成卡包且无可用索引 '+name);
          offsets['../'+printRelease+'/assets/print-bundles/'+name]=ends;
          continue;
        }
        const header = Buffer.alloc(4*(count+1));
        const fd = openSync(from,'r');
        try {
          if (readSync(fd,header,0,header.length,0)!==header.length || header.readUInt32LE(0)!==count) throw Error('成卡包头不符 '+name);
        } finally { closeSync(fd); }
        const ends = Array.from({length:count}, (_,i)=>header.readUInt32LE(4*(i+1)));
        if (ends.some((n,i)=>n<=(i?ends[i-1]:header.length)) || ends.at(-1)!==statSync(from).size) throw Error('成卡包长度不符 '+name);
        if (expected && ends.some((n,i)=>n!==expected[i])) throw Error('包头与原索引不符 '+name);
        offsets['../'+printRelease+'/assets/print-bundles/'+name]=ends;
        try { linkSync(from, join(target,name)); }
        catch { copyFileSync(from, join(target,name), constants.COPYFILE_FICLONE); }
      }
    }
  } else if (packPrints) {
    const directory = join(staging, 'assets/print-bundles');
    mkdirSync(directory, { recursive: true });
    for (let i = 0; i < pilotCards.length; i += FRESH_BUNDLE_SIZE) {
      const group = pilotCards.slice(i, i + FRESH_BUNDLE_SIZE);
      for (const side of ['front','back','thumb']) {
        const images = group.map(card => readFileSync(join(staging, 'assets/card-prints', card.id, side + '.webp')));
        const header = Buffer.alloc(4 + 4 * images.length);
        header.writeUInt32LE(images.length);
        let end = header.length;
        images.forEach((bytes, slot) => {
          end += bytes.length;
          header.writeUInt32LE(end, 4 + 4 * slot);
        });
        const path = 'assets/print-bundles/' + (i / FRESH_BUNDLE_SIZE) + '-' + side + '.bin';
        offsets['./'+path]=images.map((_,slot)=>header.readUInt32LE(4*(slot+1)));
        const bytes = Buffer.concat([header, ...images]);
        const from = join(staging, path);
        writeFileSync(from, bytes);
        hash.update(path).update('\0').update(bytes).update('\0');
        printPaths.push([path,from]);
      }
    }
  } else if (!liveFrom) for (const {id} of pilotCards) {
    for (const name of webp?['front.webp','back.webp','thumb.webp']:['front.png','back.png']) {
      const path=join('assets/card-prints',id,name);
      const from=join(webp?staging:projectRoot,path);
      hash.update(path).update('\0').update(readFileSync(from)).update('\0');
      printPaths.push([path,from]);
    }
  }
  if (packPrints) files.set('src/data/print-offsets.js',Buffer.from('export default '+JSON.stringify(offsets)+';\n'));
  for (const [name, bytes] of files) hash.update(name).update('\0').update(bytes).update('\0');
  const version = hash.digest('hex').slice(0, 12);
  const assetRoot = 'release-' + version;
  for (const [file, bytes] of files) {
    const target = fontPaths.includes(file) ? join(staging, fonts, basename(file)) : join(staging, assetRoot, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes);
  }
  for (const [file,from] of printPaths) {
    const target=join(staging,assetRoot,file);
    mkdirSync(dirname(target),{recursive:true});
    if (webp) renameSync(from,target);
    else writeFileSync(target,readFileSync(from));
  }
  if (webp && !reuseFrom) rmSync(join(staging,'assets'),{recursive:true});
  // Cache a new set of modules and card images even when visitors bookmarked the old root URL.
  writeFileSync(join(staging, 'index.html'), page.replace('<head>', '<head>\n<base href="./' + assetRoot + '/">'));
  const destination = join(output, '跨作品首测-' + version);
  if (existsSync(destination)) rmSync(staging, { recursive: true });
  else renameSync(staging, destination);
  console.log(destination);
} catch (error) {
  rmSync(staging, { recursive: true, force: true });
  throw error;
}
