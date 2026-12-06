import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, posix } from 'node:path';
import { projectRoot } from './project.mjs';
import { cards } from '../src/data/neptunia.js';
import { pilotCards } from '../src/data/pilot.js';

const pilot = process.argv.includes('--pilot');

// A local import map preserves the upstream ES modules when the page is opened as a file.
const imports = {};
const read = path => readFileSync(join(projectRoot, path), 'utf8');
const dataUrl = (bytes, type) => 'data:' + type + ';base64,' + Buffer.from(bytes).toString('base64');
const asset = (path, type) => dataUrl(readFileSync(join(projectRoot, path)), type);
const moduleName = path => 'neptunia/' + path;

for (const file of readdirSync(join(projectRoot, 'src'), { recursive: true }).filter(name => name.endsWith('.js'))) {
  const path = 'src/' + file.split('\\').join('/');
  let code = read(path);
  if (path === 'src/data/neptunia-art.js') {
    const images = Object.fromEntries(cards.map(card => [card.id, asset('assets/neptunia/' + card.id + '.webp', 'image/webp')]));
    code = 'const images = ' + JSON.stringify(images) + '; export function portraitUrl(id) { return images[id]; }';
  } else if (path === 'src/data/pilot-art.js' && pilot) {
    const images = {};
    for (const { id } of pilotCards) {
      for (const side of ['front', 'back']) {
        images[id + '/' + side] = asset('assets/card-prints/' + id + '/' + side + '.png', 'image/png');
      }
    }
    code = 'const images = ' + JSON.stringify(images) +
      "; export function pilotPrint(id, side = 'front') { return images[id + '/' + side]; }";
  } else {
    // Both static and lazy imports in this project use relative .js specifiers.
    code = code.replace(/(\bfrom\s*|\bimport\s*(?:\(\s*)?)(['"])(\.{1,2}\/[^'"\n]+?\.js)\2/g,
      (_, head, quote, relative) => head + quote + moduleName(posix.join(posix.dirname(path), relative)) + quote);
  }
  imports[moduleName(path)] = dataUrl(code, 'text/javascript;charset=utf-8');
}
let page = read('index.html').replace(/<link rel="stylesheet" href="\.\/([^"]+)">/g, (_, path) => {
  const css = read(path).replace(/url\('([^']+\.woff)'\)/g, (_, relative) =>
    'url(' + asset(join(dirname(path), relative), 'font/woff') + ')');
  return '<style>\n' + css + '\n</style>';
});
const entry = '<script type="module" src="./src/main.js"></script>';
if (!page.includes(entry)) throw Error('找不到游戏模块入口');
page = page.replace(entry, () => '<script type="importmap">' + JSON.stringify({ imports }) +
  '</script>\n<script type="module">import "neptunia/src/main.js";</script>');
const credits = read('assets/fonts/LICENSE.txt');
if (pilot) page = page.replace('<html ', '<html data-pilot-edition ');
else page = page.replace('class="pc-launch" href="?pool=pilot"', 'class="pc-launch" href="https://gumu1226.github.io/acgn-dimension-cards/?pool=pilot"');
const attribution = pilot ? '跨作品成卡版。各卡的图源、署名、版本及裁切记录可从资料与出处查阅。' : '角色图由《海王星》系列官方角色页提供。各卡图来源见同版素材表。';
page = page.replace('</body>', () => '<!-- ' + attribution + '\n' + credits.replace(/-->/g,'') + ' -->\n</body>');
const output = pilot ? join(projectRoot, '私人样卡', '首测12张', '跨作品首测.html') : join(projectRoot, 'dist', 'neptunia-offline.html');
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, page);
console.log('Built ' + basename(output));
