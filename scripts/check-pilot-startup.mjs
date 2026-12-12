// 仅监听回环地址。隔离的模拟旧档只用一对已发行 PNG，不连接试玩站。
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { chromium, webkit, devices } from 'playwright';
import { browserOptions, localServer } from './check-pilot-browser.mjs';

const { engine } = browserOptions([]);
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = engine === 'webkit' ? await webkit.launch({executablePath:process.env.WEBKIT_PATH}) :
  await chromium.launch({executablePath:process.env.CHROME_PATH || (existsSync(chrome)?chrome:undefined),
    args:['--enable-unsafe-swiftshader']});
const key = 'acgn-first-test-v1', card = 'bgm-7254', pack = 'acgn:1';
const save = {
  keys:[card], favorites:[card], draws:17, dupes:16, shards:741, level:{lv:23,charge:3},
  pending:{pack,cards:[card],rest:[]}, packs:{[pack]:2}, currentPack:pack,
  baseLimited:true, guideSeen:true, sound:false,
};
const site = localServer();
async function scenario(origin, file, failure, perf=false) {
  const page = await browser.newPage({...devices['iPhone 13'],locale:'zh-CN',reducedMotion:'reduce',
    storageState:{cookies:[],origins:[{origin,localStorage:[{name:key,value:JSON.stringify(save)}]}]}});
  page.setDefaultTimeout(10000);
  const url = origin + '/?pool=pilot' + (perf?'&perf=1':'') + '#bookmark';
  const requests = [], errors = [], attempts = new Set();
  let broken = true, ready = 0, visits = 0;
  const gate = Promise.withResolvers();
  const delayed = failure === 'slow' || failure === 'stalled';
  try {
    if (delayed) await page.clock.install();
    page.on('pageerror',e => errors.push(e.message));
    page.on('console',entry => { if (entry.text() === 'acgn:ready') ready++; });
    await page.addInitScript(() => window.addEventListener('acgn:ready',() => console.debug('acgn:ready')));
    await page.route('**/*',async route => {
      const {origin:host,pathname} = new URL(route.request().url());
      if (host !== origin) return route.abort();
      requests.push(pathname);
      if (pathname === '/') visits++;
      if (/^\/src\/data\/(history|names|generation)\.js$/.test(pathname)) return route.abort();
      if (pathname === '/src/' + file) attempts.add(visits);
      if (broken && pathname === '/src/' + file) {
        if (failure === 'abort') return route.abort('failed');
        if (failure === '503') return route.fulfill({status:503});
        if (failure === 'reject') return route.fulfill({contentType:'text/javascript',
          body:'export const gameReady = Promise.reject(Error("模拟初始化失败"));'});
        await gate.promise;
        if (failure === 'stalled') return route.abort('aborted');
      }
      return route.continue();
    });
    const current = () => page.evaluate(k => localStorage.getItem(k),key);
    const prompt = page.locator('#startupRecovery[open]');
    const retry = page.locator('#startupRetry');
    const checkStopped = async count => {
      await prompt.waitFor();
      assert.equal(visits,count,'启动失败不得自动刷新');
      assert.equal(ready,0);
      assert.equal(await current(),JSON.stringify(save),'启动未完成，不得改写存档');
      assert(await retry.isEnabled());
    };
    await page.goto(url,{waitUntil:'commit'});
    if (delayed) {
      await page.waitForFunction(() => document.readyState !== 'loading');
      await page.clock.fastForward(16000);
    }
    await checkStopped(1);
    if (perf) {
      await page.waitForFunction(() => Number(document.getElementById('pilotPerf')?.dataset.errors) > 0);
      await page.context().setOffline(true);
      await page.locator('#startupRetry:disabled').waitFor();
      await page.context().setOffline(false);
      await page.locator('#startupRetry:enabled').waitFor();
      assert.equal(visits,1,'重连不应自动刷新');
    }
    if (failure === '503') {
      // 失败时连续点击也只允许一次导航，第二次失败后仍有明确入口。
      await Promise.all([
        page.waitForEvent('domcontentloaded'),
        retry.evaluate(button => {button.click(); button.click();}),
      ]);
      await checkStopped(2);
    }
    broken = false;
    if (failure === 'slow') gate.resolve();
    else await retry.click();
    await page.waitForFunction(() => document.body?.dataset.screen === 'home' &&
      document.getElementById('homeCount')?.textContent && !document.getElementById('startupRecovery').open);
    if (perf) await page.locator('#pilotPerf[data-ready-ms]').waitFor();
    else assert(!requests.includes('/src/game/pilot-perf.js'),'普通页面不得加载诊断脚本');
    assert.equal(page.url(),url);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    assert.equal(await prompt.count(),0,'就绪后不能再弹出启动提示');
    const before = JSON.parse(await current());
    for (const field of ['keys','favorites','draws','dupes','shards','packs']) assert.deepEqual(before[field],save[field],field);
    assert.deepEqual(before.pending.cards,[card]);
    const box = await page.locator('#pouch').boundingBox();
    await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
    await page.waitForFunction(() => document.body.dataset.screen === 'result');
    if (perf) await page.locator('#pilotPerf[data-first-ms]').waitFor();
    const after = JSON.parse(await current());
    assert.equal(after.draws,save.draws+1);
    assert.equal(after.packs[pack],save.packs[pack]-1);
    assert.equal(after.dupes,save.dupes+1);
    assert.equal(ready,1,'只允许一次成功初始化');
    assert.equal(visits,failure==='slow'?1:failure==='503'?3:2);
    // WebKit 在 503 后可能再次请求同一脚本，按文档统计，不把预加载当作多次初始化。
    assert.equal(attempts.size,visits);
    assert.deepEqual(requests.filter(path => /^\/src\/data\/(history|names|generation)\.js$/.test(path)),[]);
    assert.deepEqual(errors,[]);
    console.log(engine,file,failure,'恢复成功，旧模板请求 0，初始化 1 次，消耗 1 包');
  } finally {
    gate.resolve();
    await page.context().close();
  }
}

// 独立站在根页上使用 <base>。WebKit 内联 import 曾漏掉这个目录，导致手机上没有角标。
async function versioned() {
  const release='release-123456789abc';
  const wrong=[];
  // 在服务端映射静态路径。浏览器拦截并改写 URL 会改变 WebKit 解析相对依赖时的基址。
  const mounted=createServer((req,res)=>{
    const {pathname}=new URL(req.url,'http://localhost');
    if(pathname==='/'){
      const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
      return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'})
        .end(html.replace('<head>','<head><base href="./'+release+'/">'));
    }
    if(!pathname.startsWith('/'+release+'/')){wrong.push(pathname);return res.writeHead(404).end();}
    req.url=req.url.slice(release.length+1);
    site.emit('request',req,res);
  });
  mounted.listen(0,'127.0.0.1');
  await once(mounted,'listening');
  const origin='http://127.0.0.1:'+mounted.address().port;
  const page=await browser.newPage({...devices['iPhone 13'],locale:'zh-CN',reducedMotion:'reduce',
    storageState:{cookies:[],origins:[{origin,localStorage:[{name:key,value:JSON.stringify(save)}]}]}});
  try {
    await page.goto(origin+'/?pool=pilot&perf=1',{waitUntil:'domcontentloaded'});
    await page.locator('#pilotPerf[data-ready-ms][data-roster-ms]').waitFor({timeout:10000});
    assert.equal(await page.locator('#pilotPerf').getAttribute('data-release'),release);
    assert.deepEqual(wrong,[]);
    console.log(engine,'独立版测量脚本使用页面版本目录');
  } finally {
    mounted.close();mounted.closeAllConnections();
    await page.context().close();
  }
}

async function fonts(origin, broken) {
  const page = await browser.newPage({...devices['iPhone 13'],locale:'zh-CN',reducedMotion:'reduce',
    storageState:{cookies:[],origins:[{origin,localStorage:[{name:key,value:JSON.stringify(save)}]}]}});
  const retryFailed = Promise.withResolvers(), gate = Promise.withResolvers(), errors = [], requests = [];
  let restored = false;
  try {
    page.setDefaultTimeout(12000);
    page.on('pageerror',e => errors.push(e.message));
    page.on('requestfailed',req => { if(req.url().includes('.woff?retry=')) retryFailed.resolve(); });
    await page.route('**/*.woff*',async route => {
      const {pathname} = new URL(route.request().url());
      requests.push(pathname.split('/').pop());
      if (!restored && broken && pathname.endsWith('bold.woff')) return route.abort('failed');
      if (!restored && !broken) await gate.promise;
      return route.continue();
    });
    await page.goto(origin+'/?pool=pilot&perf=1',{waitUntil:'domcontentloaded'});
    await page.locator('#pilotPerf[data-ready-ms]').waitFor();
    if (broken) {
      // 初始下载与首次补取都失败，常规字重仍然可用。
      await page.waitForFunction(() => Array.from(document.fonts).some(f => f.weight==='400' && f.status==='loaded'));
      await Promise.race([retryFailed.promise,page.waitForTimeout(5000)]);
      assert.ok(requests.filter(f=>f==='archive-bold.woff').length===2);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    }
    assert.equal(await page.locator('#startupRecovery[open]').count(),0);
    restored = true;
    gate.resolve();
    if (broken) await page.evaluate(() => dispatchEvent(new Event('online')));
    await page.waitForFunction(() => ['400','750'].every(w => Array.from(document.fonts)
      .some(f => f.family==='Archive' && f.weight===w && f.status==='loaded')));
    assert.equal(requests.filter(f=>f==='archive-regular.woff').length,1);
    assert.equal(requests.filter(f=>f==='archive-bold.woff').length,broken?3:1);
    assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).draws,key),save.draws);
    assert.deepEqual(errors,[]);
    console.log(engine,broken?'仅重试失败粗体，联网恢复':'双字重延迟不阻塞开包');
  } finally {
    gate.resolve();
    await page.context().close();
  }
}

try {
  site.listen(0,'127.0.0.1');
  await once(site,'listening');
  const origin = 'http://127.0.0.1:' + site.address().port;
  await versioned();
  await fonts(origin,false);
  await fonts(origin,true);
  await scenario(origin,'main.js','503');
  await scenario(origin,'data/pilot-draw.js','abort',true);
  await scenario(origin,'game/pack-rules.js','slow');
  await scenario(origin,'game/pack-rules.js','stalled');
  await scenario(origin,'game.js','reject');
} finally {
  await browser.close();
  site.close();
  site.closeAllConnections();
}
