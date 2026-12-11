// 按 prepare.py 生成的 cards.json 和卡图批量出正反面 PNG（1000×1400，透明圆角外）。
// 用法：node scripts/wave4/render.mjs <输出目录>   （读 <输出目录>/cards.json 与 <输出目录>/卡图，写 <输出目录>/成卡/<卡号>/）
// 不改游戏卡池：六维只在渲染页内注入，不写 pilot-scores.js。
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { projectRoot } from '../project.mjs';
import { createStaticServer } from '../serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = resolve(process.argv[2] || '');
if (!process.argv[2]) throw Error('用法：node scripts/wave4/render.mjs <输出目录>');
const entries = JSON.parse(await readFile(join(out, 'cards.json'), 'utf8'));
const server = createStaticServer();
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const page = await browser.newPage({ viewport: { width: 440, height: 600 }, deviceScaleFactor: 2.5, reducedMotion: 'reduce' });
  await page.route(origin + '/print-proof', route => route.fulfill({ contentType: 'text/html', body:
    '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><link rel="stylesheet" href="/src/styles/card-faces.css"><style>body{margin:0;background:transparent}#print{width:400px;margin:12px}#print .face{box-shadow:none}</style><div id="print" class="pilot-card"></div></html>' }));
  await page.goto(origin + '/print-proof');
  let made = 0;
  for (const { card, work, scores } of entries) {
    const folder = join(out, '成卡', card.id);
    if (existsSync(join(folder, 'front.png')) && existsSync(join(folder, 'back.png'))) continue;
    await mkdir(folder, { recursive: true });
    const bytes = await readFile(join(out, '卡图', card.id + '.webp'));
    const url = 'data:image/webp;base64,' + bytes.toString('base64');
    await page.evaluate(async ({ card, work, url, scores }) => {
      const { installPilotScores } = await import('/src/data/pilot-score-store.js');
      installPilotScores({ [card.id]: scores });
      const { composeCard } = await import('/src/game/card-faces.js');
      const node = document.querySelector('#print');
      node.dataset.tier = card.rarity;
      node.innerHTML = composeCard(card, work, url);
      await Promise.all(Array.from(node.querySelectorAll('img'), img => img.decode()));
      await document.fonts.ready;
    }, { card, work, url, scores });
    for (const side of ['front', 'back']) {
      await page.evaluate(side => {
        for (const face of document.querySelectorAll('#print .face')) face.hidden = !face.classList.contains('pc-' + side);
      }, side);
      const png = await page.locator('#print').screenshot({ omitBackground: true, animations: 'disabled' });
      if (png.readUInt32BE(16) !== 1000 || png.readUInt32BE(20) !== 1400) throw Error('成卡尺寸不符：' + card.id);
      await writeFile(join(folder, side + '.png'), png);
    }
    made++;
  }
  console.log(`出卡 ${made} 张，共 ${entries.length} 张`);
} finally {
  await browser?.close();
  await new Promise(r => server.close(r));
}
