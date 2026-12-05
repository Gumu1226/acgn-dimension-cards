import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, posix } from 'node:path';
import { projectRoot } from './project.mjs';
import { cards } from '../src/data/neptunia.js';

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
const attribution = '角色图由《海王星》系列官方角色页提供。各卡图来源见同版素材表。';
page = page.replace('</body>', () => '<!-- ' + attribution + '\n' + credits.replace(/-->/g,'') + ' -->\n</body>');
const output = join(projectRoot, 'dist', 'neptunia-offline.html');
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, page);
console.log('Built ' + basename(output));
