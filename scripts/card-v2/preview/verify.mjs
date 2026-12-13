import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, webkit } from 'playwright';
import { site, start, syncSite } from './serve.mjs';

await syncSite();
const local = await start();
const choice = (page, view) => page.locator('[data-view=' + view + ']');
const lit = page => page.locator('#lighting:not([inert]):visible').waitFor();

async function exercise(browser) {
  const errors = [];
  const page = await browser.newPage({viewport:{width:390, height:700}, isMobile:true, hasTouch:true});
  page.setDefaultTimeout(6500);
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => {
    if (r.url().startsWith('http') && !r.url().startsWith(local.url)) errors.push(r.url());
  });
  await page.goto(local.url);
  await lit(page);
  const cards = await page.evaluate(() => SAMPLES);
  assert.equal(new Set(cards.map(c => c.id)).size, 12);
  for (const [i, card] of cards.entries()) {
    if (i) await page.locator('#next').tap();
    await lit(page);
    assert.equal(await page.locator('#name').textContent(), card.name);
    assert.equal(await page.evaluate(() => document.body.scrollWidth), 390);
    for (const view of ['original', 'still', 'left', 'right']) {
      await choice(page, view).tap();
      assert.equal(await page.locator('#light').isVisible(), ['left','right'].includes(view));
      assert.equal(await page.locator('#base').getAttribute('src'), view === 'original' ? card.original : card.still);
      await page.locator('#base').evaluate(img => img.decode());
    }
  }
  await page.locator('#choose').tap();
  await page.locator('#library button').first().tap();
  await lit(page);
  await page.locator('#pad').tap();
  assert(await page.locator('#light').isVisible());
  await page.locator('#sweep').tap();
  await page.locator('#light').waitFor({state:'hidden'});
  assert.equal(await choice(page, 'still').getAttribute('aria-pressed'), 'true');
  await page.evaluate(() => {
    for (let i = 0; i < 19; i++) document.querySelector('#next').click();
  });
  await lit(page);
  assert.equal(await page.locator('#base').getAttribute('src'), cards[7].still);
  await page.locator('#compare').tap();
  await page.locator('.row img').first().waitFor({state:'attached'});
  assert.equal(new URL(page.url()).hash, '#' + cards[7].id);
  await page.goto(pathToFileURL(resolve(site, 'compare.html')).href);
  assert.equal(await page.locator('.row img').count(), 48);
  await page.evaluate(async () => {
    for (const img of document.querySelectorAll('.row img')) {
      img.loading = 'eager';
      await img.decode();
      if (img.naturalWidth !== 1000 || img.naturalHeight !== 1400) throw Error(img.src);
    }
  });
  await page.close();

  const desk = await browser.newPage({viewport:{width:1366, height:850}});
  desk.on('pageerror', e => errors.push(e.message));
  await desk.goto(local.url);
  await lit(desk);
  await choice(desk, 'right').click();
  await desk.locator('#stage').hover();
  await desk.mouse.move(0, 0);
  assert(await desk.locator('#light').isVisible());
  assert.equal(await desk.locator('#pad').evaluate(e => e.style.getPropertyValue('--y')), '88%');
  await desk.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      return type === 'webgl' ? null : get.call(this, type, ...args);
    };
  });
  await desk.reload();
  await desk.waitForFunction(() => document.getElementById('lighting').hidden);
  await choice(desk, 'left').click();
  assert.equal(await desk.locator('#base').getAttribute('src'), 'proofs/' + cards[0].id + '-left.png');
  await desk.locator('#base').evaluate(e => e.decode());
  await desk.close();
  assert.deepEqual(errors, []);
}
try {
  const status = async (path, options) => {
    const res = await fetch(local.url + path, options);
    await res.body?.cancel();
    return res.status;
  };
  assert.equal(await status('cards.js', {method:'HEAD'}), 200);
  assert.equal(await status('', {method:'POST'}), 405);
  for (const name of ['.git/config','serve.mjs','cards/','venv/bin/python','%2e%2e%2fAGENTS.md']) {
    assert.equal(await status(name), 404);
  }
  for (const [engine, binary, args] of [
    [chromium, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--enable-unsafe-swiftshader']],
    [webkit, resolve(site, '../../WebKit2405/pw_run.sh'), []]
  ]) {
    const browser = await engine.launch({executablePath:existsSync(binary) ? binary : undefined, args});
    try {
      await exercise(browser);
      console.log(engine.name(), browser.version(), '12 张切换、灯光、离线 48 图和无 WebGL 回退通过');
    } finally {
      await browser.close();
    }
  }
} finally {
  local.close();
}
