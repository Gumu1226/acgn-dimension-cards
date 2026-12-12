import { createHash } from 'node:crypto';
import { closeSync, constants, copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, openSync, readFileSync, readSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { pilotCards, pilotWorks } from '../src/data/pilot.js';
import { pilotScores } from '../src/data/pilot-scores.js';
import { MASCOT_CLIPS } from '../src/game/mascot.js';
import { bindPrintReleasePaths, printModule } from './bind-print-release.mjs';
import { projectRoot } from './project.mjs';
import { bindFonts, fontFolder, fontPaths } from './pilot-fonts.mjs';

// Ship just the playable pilot. Keep the combined edition and private working art out of this origin.
const output = process.env.PILOT_BUILD_OUTPUT || join(projectRoot, 'outputs/站点发布');
mkdirSync(output, { recursive: true });
const staging = mkdtempSync(join(output, '.pilot-'));
try {
  const reuseOption = process.argv.indexOf('--reuse-prints');
  const reuseFrom = reuseOption < 0 ? null : resolve(process.argv[reuseOption + 1] || '.');
  const printRelease = reuseFrom && basename(reuseFrom);
  if (reuseFrom && !/^release-[0-9a-f]{12}$/.test(printRelease)) {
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
  // --live-prints <目录>：线上页面目录的卡表、评分、pilot-art.js 和 print-offsets.js。
  // --print-release release-xxx：成卡包实际所在的线上目录。增量发页必须带上，
  // 把 ./assets/print-bundles/ 改写成 ../release-xxx/assets/print-bundles/，否则新页面会 404。
  const liveOption = process.argv.indexOf('--live-prints');
  const liveFrom = liveOption < 0 ? null : resolve(process.argv[liveOption + 1] || '.');
  const printReleaseOption = process.argv.indexOf('--print-release');
  const bindRelease = printReleaseOption < 0 ? null : process.argv[printReleaseOption + 1];
  if (liveFrom) {
    // 只读线上卡表，按本地源码追踪依赖。不要在发布进程执行从网站下载的 JS。
    const inputs = new Set(['src/data/pilot.js', 'src/data/pilot-scores.js']);
    for (const name of inputs) {
      const bytes = files.get(name);
      if (!bytes || !readFileSync(join(liveFrom,name)).equals(bytes)) throw Error('卡池或评分有变，请用 --webp 重新构建成卡包');
      for (const [, spec] of bytes.toString('utf8').matchAll(/(?:from|import)\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
        inputs.add(join(dirname(name),spec).replaceAll('\\','/'));
      }
    }
    if (!bindRelease) throw Error('沿用线上成卡包时必须提供 --print-release release-xxx');
    for (const name of ['pilot-art.js','print-offsets.js']) {
      const text = bindPrintReleasePaths(readFileSync(join(liveFrom,'src/data',name), 'utf8'), bindRelease);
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
  if (webp) {
    const art='src/data/pilot-art.js';
    if (packPrints) {
      const ids = pilotCards.map(card => card.id);
      const bundleRoot = reuseFrom ? '../'+printRelease+'/assets/print-bundles/' : './assets/print-bundles/';
      files.set(art,Buffer.from(printModule(ids, bundleRoot)));
    } else {
      files.set(art,Buffer.from(files.get(art).toString().replace('const hostedPrints = false;', 'const hostedPrints = true;')));
    }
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
    .replace(/<a class="pc-(?:launch|legacy)"[^>]*>[^<]*<\/a>/g,'');
  if (page.includes('海王星') || !page.includes('data-pilot-edition') || !page.includes(shareDescription)) throw Error('独立版首页模板不匹配');
  const hash = createHash('sha256').update(page);
  const offsets = {};
  const printPaths=[];
  if (reuseFrom) {
    // Keep open tabs and cached card images on their original immutable URLs during a UI release.
    const previous = await import(pathToFileURL(join(reuseFrom,'src/data/pilot.js')));
    const scores = await import(pathToFileURL(join(reuseFrom,'src/data/pilot-scores.js')));
    const artwork = await import(pathToFileURL(join(reuseFrom,'src/data/pilot-art.js')));
    if (JSON.stringify([previous.pilotCards,previous.pilotWorks,scores.pilotScores]) !==
        JSON.stringify([pilotCards,pilotWorks,pilotScores])) throw Error('卡池或评分有变，请重新构建成卡包');
    const target = join(staging,printRelease,'assets/print-bundles');
    mkdirSync(target,{recursive:true});
    // A reuse directory fetched from the live site carries only the data modules and print-offsets.js.
    // Bundles it lacks stay on the host and the publish script carries them over by hash.
    const offsetsFile = join(reuseFrom,'src/data/print-offsets.js');
    const knownOffsets = existsSync(offsetsFile) ? (await import(pathToFileURL(offsetsFile))).default : {};
    for (const [slot,card] of pilotCards.entries()) {
      for (const side of ['front','back','thumb']) {
        const name = Math.floor(slot/10)+'-'+side+'.bin';
        if (artwork.pilotPrint(card.id,side) !== './assets/print-bundles/'+name+'#'+slot%10) throw Error('原成卡包索引不符：'+card.id);
        if (slot%10 !== 0) continue;
        const from = join(reuseFrom,'assets/print-bundles',name);
        const count = Math.min(10, pilotCards.length-slot);
        if (!existsSync(from)) {
          const ends = knownOffsets['./assets/print-bundles/'+name];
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
        offsets['../'+printRelease+'/assets/print-bundles/'+name]=ends;
        try { linkSync(from, join(target,name)); }
        catch { copyFileSync(from, join(target,name), constants.COPYFILE_FICLONE); }
      }
    }
  } else if (packPrints) {
    const directory = join(staging, 'assets/print-bundles');
    mkdirSync(directory, { recursive: true });
    for (let i = 0; i < pilotCards.length; i += 10) {
      const group = pilotCards.slice(i, i + 10);
      for (const side of ['front','back','thumb']) {
        const images = group.map(card => readFileSync(join(staging, 'assets/card-prints', card.id, side + '.webp')));
        const header = Buffer.alloc(4 + 4 * images.length);
        header.writeUInt32LE(images.length);
        let end = header.length;
        images.forEach((bytes, slot) => {
          end += bytes.length;
          header.writeUInt32LE(end, 4 + 4 * slot);
        });
        const path = 'assets/print-bundles/' + (i / 10) + '-' + side + '.bin';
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
