import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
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
  for (const { id } of pilotCards) {
    for (const side of ['front','back']) include('assets/card-prints/' + id + '/' + side + '.png');
  }

  const page = readFileSync(join(projectRoot, 'index.html'), 'utf8')
    .replace('<html lang="zh-CN" class="tab-layout">','<html lang="zh-CN" class="tab-layout pilot-edition" data-pilot-edition>')
    .replace('<title>海王星 · 次元图鉴</title>','<title>跨作品 · 角色收藏卡首测</title>')
    .replace('拆开卡包，按游戏作品收集海王星角色与女神形态。','收集动画、漫画、游戏和轻小说中的角色，查看双面卡与作品图鉴。')
    .replace('<span class="number">海王星</span> · 次元图鉴','<span class="number">跨作品</span> · 角色收藏卡')
    .replace('拆开卡包，收集游戏业界的角色与女神形态。','首批十二张 · 动画、漫画、游戏与轻小说')
    .replace(/<a class="pc-(?:launch|legacy)"[^>]*>[^<]*<\/a>/g,'');
  if (page.includes('海王星') || !page.includes('data-pilot-edition')) throw Error('独立版首页模板不匹配');
  const hash = createHash('sha256').update(page);
  for (const [name, bytes] of files) hash.update(name).update('\0').update(bytes).update('\0');
  const version = hash.digest('hex').slice(0, 12);
  const assetRoot = 'release-' + version;
  for (const [file, bytes] of files) {
    const target = join(staging, assetRoot, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes);
  }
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
