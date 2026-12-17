import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pilotCards, pilotWorks } from '../src/data/pilot.js';
import { pilotTalents } from '../src/data/pilot-talents.js';
import { projectRoot } from './project.mjs';
import { createStaticServer } from './serve.mjs';

// Playwright is an authoring tool. Players use the exported PNGs.
const { chromium } = createRequire(import.meta.url)('playwright');
const published = join(projectRoot, 'assets/card-prints');
const [option, directory, ...ids] = process.argv.slice(2);
const backsOnly = option === '--back-proof-dir';
const sides = backsOnly ? ['back'] : ['front', 'back'];
let root = published;
let selection = pilotCards;
if (option) {
  if ((!backsOnly && option !== '--proof-dir') || !directory || (!backsOnly && !ids.length)) {
    throw Error('使用 --proof-dir <校样目录> <卡号...> 或 --back-proof-dir <校样目录> [卡号...]');
  }
  root = resolve(directory);
  if (root === published) throw Error('成卡校样需输出到单独目录。');
  if (ids.length) selection = ids.map(id => {
    const card = pilotCards.find(entry => entry.id === id);
    if (!card) throw Error('未知卡号：' + id);
    return card;
  });
}
await mkdir(root, { recursive: true });
const server = createStaticServer();
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const page = await browser.newPage({ viewport: { width: 440, height: 600 }, deviceScaleFactor: 2.5, reducedMotion: 'reduce' });
  const origin = 'http://127.0.0.1:' + server.address().port;
  await page.route(origin + '/print-proof', route => route.fulfill({ contentType: 'text/html', body:
    '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><link rel="stylesheet" href="/src/styles/card-faces.css"><style>body{margin:0;background:transparent}#print{width:400px;margin:12px}#print .face{box-shadow:none}</style><div id="print" class="pilot-card"></div></html>' }));
  await page.goto(origin + '/print-proof');
  for (const card of selection) {
    const folder = join(root,card.id);
    if (sides.every(side => existsSync(join(folder,side+'.png')))) continue;
    if (existsSync(folder) || (!backsOnly && card.printedSample)) throw Error('请从原版资产恢复已有成卡：' + card.id);
    let url = '';
    if (!backsOnly) {
      const batch = { '第二批2000人制卡': '第二批2000人', '首批500人制卡': '首批500人' }[card.printOrigin] || '首测12张';
      const folder = process.env.CARD_CROP_DIR || join(projectRoot,'私人样卡',batch,'卡图');
      const bytes = await readFile(join(folder,card.id+'.webp'));
      url = 'data:image/webp;base64,'+bytes.toString('base64');
    }
    const work = pilotWorks.find(w=>w.id === card.works[0]);
    const temp = await mkdtemp(join(root,'.print-'));
    try {
      // 天赋随卡背一起印，只有列在 pilot-talents.js 的卡才有天赋行。
      const talents = pilotTalents[card.id] ?? [];
      await page.evaluate(async ({card,work,url,talents}) => {
        const { installPilotScores } = await import('/src/data/pilot-score-store.js');
        const { pilotScores } = await import('/src/data/pilot-scores.js');
        installPilotScores(pilotScores);
        const { composeCard } = await import('/src/game/card-faces.js');
        const node = document.querySelector('#print');
        node.dataset.tier = card.rarity;
        node.innerHTML = composeCard({...card,talents},work,url);
        await Promise.all(Array.from(node.querySelectorAll('img'), img => img.decode()));
        await document.fonts.ready;
      }, { card, work, url, talents });
      for (const side of sides) {
        await page.evaluate(side => {
          for (const face of document.querySelectorAll('#print .face')) face.hidden = !face.classList.contains('pc-'+side);
          // 六维图固定大小；个别卡（长名、两条长天赋）放不下时才略缩六维图。
          if (side !== 'back') return;
          const dossier = document.querySelector('#print .pc-back .dossier'), chart = dossier?.querySelector('.chart');
          if (!chart) return;
          for (let height = 80; dossier.scrollHeight > dossier.clientHeight + 0.5 && height > 60; ) { height -= 1; chart.style.height = height + 'cqw'; }
        }, side);
        const png = await page.locator('#print').screenshot({ omitBackground: true, animations:'disabled' });
        if (png.readUInt32BE(16)!==1000 || png.readUInt32BE(20)!==1400) throw Error('成卡尺寸不符');
        await writeFile(join(temp,side+'.png'),png);
      }
      await rename(temp,folder);
      console.log(card.name+' · '+card.rarity);
    } finally {
      await rm(temp, {recursive:true,force:true});
    }
  }
} finally {
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
