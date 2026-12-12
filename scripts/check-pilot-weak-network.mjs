// 本机故障预演。仅使用已发行的双面样卡和隔离存档，不访问正式站。
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { chromium, webkit, devices } from 'playwright';
import { browserOptions, localServer } from './check-pilot-browser.mjs';

const { engine } = browserOptions([]);
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = engine === 'webkit' ? await webkit.launch({executablePath:process.env.WEBKIT_PATH}) :
  await chromium.launch({executablePath:process.env.CHROME_PATH || (existsSync(chrome)?chrome:undefined),
    args:['--enable-unsafe-swiftshader']});
const store='acgn-first-test-v1', card='bgm-7254', pack='acgn:1';
const site=localServer();
try {
  site.listen(0,'127.0.0.1');
  await once(site,'listening');
  const origin='http://127.0.0.1:'+site.address().port;
  const seed={keys:[card], favorites:[card], draws:17, dupes:16, shards:741, level:{lv:23,charge:3},
    pending:{pack,cards:[card],rest:[]}, packs:{[pack]:1}, currentPack:pack, baseLimited:true, guideSeen:true, sound:false};
  const page=await browser.newPage({...devices['iPhone 13'],locale:'zh-CN',reducedMotion:'reduce',
    storageState:{cookies:[],origins:[{origin,localStorage:[{name:store,value:JSON.stringify(seed)}]}]}});
  page.setDefaultTimeout(18000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(() => {
    const decode=HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode=async function(){
      await decode.call(this);
      if(this.src.includes('/bgm-7254/back.png') && !window.releaseBack){
        // 此刻已经取得真实尺寸，但应用尚未收到解码完成信号。
        await new Promise(resolve=>{window.releaseBack=resolve;});
      }
    };
  });
  let block=false, failures=0;
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    assert.equal(url.origin,origin);
    if(block && url.pathname.endsWith('/bgm-7254/front.png')){
      failures++;
      return route.fulfill({status:503});
    }
    return route.continue();
  });
  const save=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),store);
  const tap=async()=>{
    const box=await page.locator('#pouch').boundingBox();
    await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
  };
  await page.goto(origin+'/?pool=pilot&perf=1',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.releaseBack && document.querySelector('#pilotPerf[data-ready-ms]'));
  const before=await save();
  await tap();
  await page.locator('#homePrintNote').filter({hasText:'重试'}).waitFor();
  const afterFailure=await save();
  for (const field of ['draws','keys','shards','packs','pending','level','trophy']) {
    assert.deepEqual(afterFailure[field],before[field],field);
  }
  assert(await page.evaluate(()=>window.__acgnPrintTrace.some(r=>r.stage==='decode' && r.result==='TimeoutError')));
  await page.evaluate(()=>window.releaseBack());
  await tap();
  await page.locator('#pilotPerf[data-first-ms][data-roster-ms]').waitFor();
  const opened=await save();
  assert.equal(opened.draws,18);
  assert.equal(opened.packs[pack]??0,0);
  assert.equal(opened.dupes,17);
  await page.locator('#againButton').click();
  await page.waitForFunction(()=>document.body.dataset.screen==='home');
  // 新文档避免浏览器直接复用开包时驻留的图片。
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#pilotPerf[data-roster-ms]').waitFor();
  block=true;
  await page.locator('#binderButton').click();
  await page.locator('#binderPrintNote button').waitFor();
  assert.equal(await page.locator('.binder-card').count(),0);
  assert(failures>0);
  await page.context().setOffline(true);
  block=false;
  await page.context().setOffline(false);
  const album=page.locator('.binder-open[data-person="'+card+'"] img');
  await album.waitFor();
  assert(await album.evaluate(i=>i.complete&&i.naturalWidth===1000&&i.naturalHeight===1400));
  assert.equal((await save()).draws,18);
  assert.deepEqual(errors,[]);
  console.log(engine,'卡背解码超时保留原包，手动重试只结算一次，图鉴中断后重连恢复高清图');
} finally {
  await browser.close();
  site.close();
  site.closeAllConnections();
}
