import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { site, start, syncSite } from './serve.mjs';

// Export each direction immediately after drawing, before WebGL clears its buffer.
await syncSite(['light.js']);
const dir = join(site, 'proofs');
await mkdir(dir, {recursive:true});
const local = await start();
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let browser;
try {
  browser = await chromium.launch({executablePath: existsSync(chrome) ? chrome : undefined, args:['--enable-unsafe-swiftshader']});
  const page = await browser.newPage();
  await page.route(local.url, route => route.fulfill({contentType:'text/html',
    body:'<!doctype html><script src="/cards.js"></script><script src="/light.js"></script>'}));
  await page.goto(local.url);
  const ids = await page.evaluate(() => {
    window.sheet = document.createElement('canvas');
    window.fx = createFoil(sheet);
    return SAMPLES.map(card => card.id);
  });
  if (new Set(ids).size !== 12 || ids.length !== 12) throw Error('样卡数量有误');
  for (const id of ids) {
    const frames = await page.evaluate(async id => {
      const card = SAMPLES.find(c => c.id === id);
      const image = new Image();
      image.src = card.still;
      await image.decode();
      if (!await fx.load(card, image)) throw Error('纹理加载失败');
      const thumb = document.createElement('canvas');
      thumb.width = 180;
      thumb.height = 252;
      const ctx = thumb.getContext('2d');
      ctx.fillStyle = '#15201f';
      ctx.fillRect(0, 0, 180, 252);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, 180, 252);
      function capture(x, y) {
        if (!fx.draw(x, y, 1)) throw Error('打光失败');
        return sheet.toDataURL();
      }
      return {'thumb.jpg':thumb.toDataURL('image/jpeg', .91),
              'left.png':capture(.18, .12), 'right.png':capture(.82, .88)};
    }, id);
    if (frames['left.png'] === frames['right.png']) throw Error('光向无变化 ' + id);
    for (const [file, url] of Object.entries(frames)) {
      await writeFile(join(dir, id + '-' + file), Buffer.from(url.split(',')[1], 'base64'));
    }
    console.log(id);
  }
} finally {
  await browser?.close();
  local.close();
}
