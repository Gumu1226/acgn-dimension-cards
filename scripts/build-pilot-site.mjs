import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pilotCards } from '../src/data/pilot.js';
import { projectRoot } from './project.mjs';

// Ship just the playable pilot. Keep the combined edition and private working art out of this origin.
const output = join(projectRoot, 'outputs/站点发布');
mkdirSync(output, { recursive: true });
const staging = mkdtempSync(join(output, '.pilot-'));
try {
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
  for (const name of ['archive-bold.woff', 'archive-regular.woff', 'LICENSE.txt']) include('assets/fonts/' + name);
  const webp = process.argv.includes('--webp');
  if (webp) {
    execFileSync(process.env.PILOT_IMAGE_PYTHON || 'python3',
      [join(projectRoot, 'scripts/prepare-pilot-display.py'), join(staging, 'assets/card-prints')],
      {input:pilotCards.map(card=>[card.id,card.rarity].join('\t')).join('\n'),stdio:['pipe','inherit','inherit']});
    const art='src/data/pilot-art.js';
    files.set(art,Buffer.from(files.get(art).toString().replace('const hostedPrints = false;', 'const hostedPrints = true;')));
  }

  const page = readFileSync(join(projectRoot, 'index.html'), 'utf8')
    .replace('content="#f4f1f8"', 'content="#f4efe4"')
    .replace('<html lang="zh-CN" class="tab-layout">','<html lang="zh-CN" class="tab-layout pilot-edition" data-pilot-edition>')
    .replace('<title>海王星 · 次元图鉴</title>','<title>跨作品 · 角色收藏卡首测</title>')
    .replace('拆开卡包，按游戏作品收集海王星角色与女神形态。','收集动画、漫画、游戏和轻小说中的角色，查看双面卡与作品图鉴。')
    .replace('<span class="number">海王星</span> · 次元图鉴','<span class="number">跨作品</span> · 角色收藏卡')
    .replace('拆开卡包，收集游戏业界的角色与女神形态。',`首批 ${pilotCards.length} 张 · 动画、漫画、游戏与轻小说`)
    .replace(/<a class="pc-(?:launch|legacy)"[^>]*>[^<]*<\/a>/g,'');
  if (page.includes('海王星') || !page.includes('data-pilot-edition')) throw Error('独立版首页模板不匹配');
  const hash = createHash('sha256').update(page);
  for (const [name, bytes] of files) hash.update(name).update('\0').update(bytes).update('\0');
  const printPaths=[];
  for (const {id} of pilotCards) {
    for (const name of webp?['front.webp','back.webp','thumb.webp']:['front.png','back.png']) {
      const path=join('assets/card-prints',id,name);
      const from=join(webp?staging:projectRoot,path);
      hash.update(path).update('\0').update(readFileSync(from)).update('\0');
      printPaths.push([path,from]);
    }
  }
  const version = hash.digest('hex').slice(0, 12);
  const assetRoot = 'release-' + version;
  for (const [file, bytes] of files) {
    const target = join(staging, assetRoot, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes);
  }
  for (const [file,from] of printPaths) {
    const target=join(staging,assetRoot,file);
    mkdirSync(dirname(target),{recursive:true});
    if (webp) renameSync(from,target);
    else writeFileSync(target,readFileSync(from));
  }
  if (webp) rmSync(join(staging,'assets'),{recursive:true});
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
