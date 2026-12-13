import { closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, posix } from 'node:path';
import { execFileSync } from 'node:child_process';
import { projectRoot } from './project.mjs';
import { cards } from '../src/data/neptunia.js';
import { pilotCards } from '../src/data/pilot.js';
import { KOMA_ART, KOMA_PROFILE, artUrl } from '../src/game/koma-art.js';

const pilot = process.argv.includes('--pilot');
const webp = pilot && process.argv.includes('--webp');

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
  } else if (path === 'src/game/koma-art.js' && pilot) {
    const art = Object.fromEntries(KOMA_ART.map(id => [id, asset(artUrl(id), 'image/webp')]));
    code = 'export const KOMA_PROFILE = ' + JSON.stringify(asset(KOMA_PROFILE, 'image/png')) +
      '; export const KOMA_PROFILE_WEBP = KOMA_PROFILE; const art = ' + JSON.stringify(art) + '; export const artUrl = id => art[id];';
  } else if (path === 'src/game/foil-mask.js' && pilot) {
    // import.meta.url 指向 data:，单文件版同时嵌入两档共用的工艺遮罩。
    const masks = {};
    for (const tier of ['SSR','UR']) {
      for (const name of ['foil','nL','nR','nU','nD','tile',...(tier==='SSR'?['etch']:[])]) {
        masks[tier+'/'+name] = asset('src/foil/'+tier+'/'+name+'.png', 'image/png');
      }
    }
    code = 'const masks = '+JSON.stringify(masks)+'; export function foilMask(tier,name){return masks[tier+"/"+name];}';
  } else if (path === 'src/data/pilot-art.js' && pilot) {
    code = "export function pilotPrint(id,side='front'){return document.getElementById('print-'+id+'-'+side).textContent;}\n" +
      (webp ? "export function pilotThumbnailPath(id){return pilotPrint(id,'thumb');}" :
        "export function pilotThumbnailPath(id){return pilotPrint(id);}");
  } else {
    // Both static and lazy imports in this project use relative .js specifiers.
    code = code.replace(/(\bfrom\s*|\bimport\s*(?:\(\s*)?)(['"])(\.{1,2}\/[^'"\n]+?\.js)\2/g,
      (_, head, quote, relative) => head + quote + moduleName(posix.join(posix.dirname(path), relative)) + quote);
  }
  imports[moduleName(path)] = dataUrl(code, 'text/javascript;charset=utf-8');
}
// 单文件版用 import map 内嵌脚本，不能发出相对网络请求。
let page = read('index.html').replace(/<link rel="modulepreload"[^>]*>\s*/g, '')
  .replace(/<link rel="stylesheet" href="\.\/([^"]+)">/g, (_, path) => {
  const css = read(path).replace(/url\('([^']+\.woff)'\)/g, (_, relative) =>
    'url(' + asset(join(dirname(path), relative), 'font/woff') + ')');
  return '<style>\n' + css + '\n</style>';
});
const entry = '<script type="module" src="./src/main.js"></script>';
if (!page.includes(entry)) throw Error('找不到游戏模块入口');
page = page.replace(entry, () => '<script type="importmap">' + JSON.stringify({ imports }) +
  '</script>\n<script type="module">import "neptunia/src/main.js";</script>');
const credits = read('assets/fonts/LICENSE.txt');
if (pilot) {
  const journalCSS = ['koma-journal', 'koma-cards'].map(name => read('src/styles/' + name + '.css')).join('\n');
  page = page.replace('<html ', '<html data-pilot-edition ').replace('</head>', () => '<style data-koma>' + journalCSS + '</style></head>');
}
else page = page.replace('class="pc-launch" href="?pool=pilot"', 'class="pc-launch" href="https://gumu1226.github.io/acgn-dimension-cards/?pool=pilot"');
const attribution = pilot ? '跨作品成卡版。各卡的图源、署名、版本及裁切记录可从资料与出处查阅。' : '角色图由《海王星》系列官方角色页提供。各卡图来源见同版素材表。';
page = page.replace('</body>', () => '<!-- ' + attribution + '\n' + credits.replace(/-->/g,'') + ' -->\n</body>');
const output = pilot ? join(projectRoot, '私人样卡', '首批500人', '跨作品首测.html') : join(projectRoot, 'dist', 'neptunia-offline.html');
mkdirSync(dirname(output), { recursive: true });
if (pilot) {
  const scratch=mkdtempSync(join(dirname(output),'.offline-'));
  try {
    const printDir=webp?join(scratch,'prints'):join(projectRoot,'assets/card-prints');
    if(webp) {
      execFileSync(process.env.PILOT_IMAGE_PYTHON || 'python3',
        [join(projectRoot,'scripts/prepare-pilot-display.py'),printDir],
        {input:pilotCards.map(card=>[card.id,card.rarity].join('\t')).join('\n'),stdio:['pipe','inherit','inherit']});
    }
    const temp=join(scratch,basename(output));
    const file=openSync(temp,'w');
    try {
      const split=page.indexOf('<script type="importmap">');
      if(split<0)throw Error('离线版缺少模块入口');
      writeFileSync(file,page.slice(0,split));
      for(const {id} of pilotCards) {
        for(const side of webp?['front','back','thumb']:['front','back']) {
          const ext=webp?'webp':'png';
          const uri=dataUrl(readFileSync(join(printDir,id,side+'.'+ext)),'image/'+ext);
          writeFileSync(file,'<script type="application/octet-stream" id="print-'+id+'-'+side+'">'+uri+'</script>\n');
        }
      }
      writeFileSync(file,page.slice(split));
    } finally { closeSync(file); }
    renameSync(temp,output);
  } finally { rmSync(scratch,{recursive:true,force:true}); }
} else writeFileSync(output,page);
console.log('Built ' + basename(output));
