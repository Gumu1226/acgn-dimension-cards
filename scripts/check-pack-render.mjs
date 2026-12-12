// 源码回环测试。仅检查真实画布、WebGL 恢复和全屏特效预算，帧间隔仍在 iPhone 上验收。
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium, devices, webkit } from 'playwright';
import { createStaticServer } from './serve.mjs';

const server = createStaticServer();
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const errors = [];
let browser;

// 在系统尺寸变化和恢复时等待 WebGL 实际提交视口，不能只看 CSS 宽度。
async function checkSize(page) {
  await page.waitForFunction(() => {
    const c = document.getElementById('pack3d');
    if (!c?.clientWidth || !c.clientHeight || !c.hasAttribute('width')) return false;
    const gl = c.getContext('webgl');
    return gl && !gl.isContextLost() && !document.querySelector('.pack-fallback') &&
      gl.getParameter(gl.VIEWPORT)[2] === c.width &&
      Math.abs(c.width / c.clientWidth - Math.min(devicePixelRatio, 2)) < 0.01;
  }, null, {timeout: 5000});
  const view = await page.evaluate(() => {
    const c = document.getElementById('pack3d'), fx = document.getElementById('fx');
    const gl = c.getContext('webgl');
    return {
      css: [c.clientWidth, c.clientHeight],
      pixels: [gl.drawingBufferWidth, gl.drawingBufferHeight],
      viewport: [innerWidth, innerHeight], effects: [fx.width, fx.height], dpr: devicePixelRatio,
    };
  });
  const {css, pixels, viewport, effects, dpr} = view;
  assert.deepEqual(pixels, css.map(v => Math.round(v * Math.min(dpr, 2))), '主卡包倍率');
  assert.deepEqual(effects, viewport.map(v => Math.round(v * Math.min(dpr, 1.25))), '全屏特效倍率');
  console.log(viewport.join('×'), 'DPR', dpr, '主卡包', pixels.join('×'), '特效', effects.join('×'));
}

try {
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  browser = process.env.PLAYWRIGHT_BROWSER === 'webkit'
    ? await webkit.launch({executablePath: process.env.WEBKIT_PATH})
    : await chromium.launch({executablePath: process.env.CHROME_PATH || (existsSync(chrome) ? chrome : undefined),
        args: ['--enable-unsafe-swiftshader']});
  console.log(browser.browserType().name(), browser.version());
  for (const deviceScaleFactor of [1, 2, 3]) {
    const page = await browser.newPage({...devices['iPhone 13'], deviceScaleFactor, locale: 'zh-CN'});
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://127.0.0.1:' + server.address().port + '/?pool=pilot');
    await page.locator('#pouch').waitFor();
    await checkSize(page);
    if (deviceScaleFactor === 3) {
      const ext = await page.evaluateHandle(() =>
        document.getElementById('pack3d').getContext('webgl').getExtension('WEBGL_lose_context'));
      await ext.evaluate(api => api.loseContext());
      await page.locator('.pack-fallback').waitFor();
      await page.setViewportSize({width: 844, height: 390});
      await ext.evaluate(api => api.restoreContext());
      await ext.dispose();
      await page.locator('.pack-fallback').waitFor({state: 'detached'});
      await checkSize(page);
      await page.setViewportSize({width: 430, height: 932});
      await checkSize(page);
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.close();
  server.closeAllConnections();
}
