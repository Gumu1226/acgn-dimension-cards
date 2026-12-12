// 使用独立浏览器上下文和仅监听本机的服务器，不接触玩家存档或线上服务。
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { chromium, webkit, devices } from 'playwright';
import { createStaticServer } from './serve.mjs';
import { waveFourCards } from '../src/data/pilot-wave4.js';
import { firstWaveIds } from '../src/data/pilot-pack-editions.js';
import { pilotScores } from '../src/data/pilot-scores.js';
import { newPilotTrophies } from '../src/game/pilot-trophies.js';

const engine = process.env.PLAYWRIGHT_BROWSER || 'chromium';
const browser = engine === 'webkit'
  ? await webkit.launch({executablePath:process.env.WEBKIT_PATH})
  : await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
const staticSite = createStaticServer();
const key = 'acgn-first-test-v1';
const errors = [];
let failing, requests, blocked, detailRequests;
const server = createServer((request, response) => {
  const path = new URL(request.url,'http://localhost').pathname;
  if (/^\/src\/data\/(initial-cards|pilot(?:-roster|-wave\d+)?)\.js$/.test(path)) detailRequests.push(path);
  if (path === failing) {
    requests++;
    if (blocked) { response.writeHead(503,{'Cache-Control':'no-store'}); response.end(); return; }
  }
  if (/^\/assets\/card-prints\/bgm-\d+\/(front|back)\.png$/.test(path)) {
    // 稀疏检出时直接读 Git 中已有的成卡，不取回大文件。
    const bytes = execFileSync('git',['cat-file','blob',':'+path.slice(1)], {
      env:{...process.env,GIT_NO_LAZY_FETCH:'1'}, maxBuffer:12*1024*1024,
    });
    response.writeHead(200,{'Content-Type':'image/png'});
    response.end(bytes);
    return;
  }
  staticSite.emit('request',request,response);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url='http://127.0.0.1:'+server.address().port+'/?pool=pilot';

async function scenario(file, legacy) {
  failing='/src/data/'+file;
  blocked=true;
  requests=0;
  detailRequests=[];
  const page=await browser.newPage({...devices['iPhone 13'],locale:'zh-CN',reducedMotion:'reduce'});
  const keys=legacy ? firstWaveIds : waveFourCards.slice(0,10).map(c=>c.id);
  const seed={keys,draws:52,guideSeen:true,sound:false,baseLimited:true,level:{lv:48,charge:3},
    currentPack:'acgn:1',packs:{'acgn:1':10},shards:689,
    pending:{pack:'acgn:1',cards:['bgm-7254'],queue:[],wishId:0,rest:[]},
    trophy:{n:{},kinds:[],pilot:newPilotTrophies({},!legacy)}};
  const save=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)), key);
  const messages=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',event=>{if(event.text().includes('后台名单已到'))messages.push(event.text());});
  await page.addInitScript(({key,seed})=>{
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(seed));
  },{key,seed});
  await page.goto(url);
  await page.waitForFunction(failure=>document.body.dataset.screen==='home'&&
    (failure?!document.querySelector('#rosterRetry').hidden:!!document.querySelector('#homeCount')?.textContent),legacy);
  if (!legacy) await page.waitForFunction(async()=>!!(await import('./src/data/pilot-score-store.js')).pilotScores['bgm-7254']);
  assert.deepEqual(detailRequests,[],'首页不请求图源或完整名单');
  const before=await save();
  if (legacy) {
    // 首批 500 张共 55 阶，另有 52 次开包带来的两阶。
    assert.equal(before.trophy.pilot.historical.length,57);
    assert.deepEqual(before.trophy.pilot.historical.filter(id=>id.startsWith('open:')),['open:3','open:25']);
    assert.equal(Object.values(before.packs).reduce((a,b)=>a+b,0),13);
  } else {
    assert(before.trophy.pilot.rewarded.includes('edition:10'));
    await page.locator('#trophyButton').click();
    const axis=page.locator('[data-trophy-axis="战力"]');
    assert(!(await axis.locator('xpath=ancestor::article').innerText()).includes('随扩池开放'));
    await axis.click();
    const expected=keys.filter(id=>pilotScores[id].战力>=70).length;
    assert(expected>0);
    await page.waitForFunction(n=>document.querySelectorAll('.binder-open').length===n,expected);
    await page.locator('.binder-open').first().click();
    assert.deepEqual(detailRequests,[],'奖杯、图鉴和看卡均不应加载资料表');
    await page.locator('#pilotSource').click();
    await page.locator('[data-retry-roster]').waitFor();
  }
  const attempts=requests;
  const loaded=legacy ? page.waitForEvent('console',entry=>entry.text().includes('后台名单已到'))
    : page.locator('#dialogBody .pc-sources a').first().waitFor();
  blocked=false;
  if (legacy) {
    await page.context().setOffline(true);
    await page.context().setOffline(false);
  } else {
    await page.locator('[data-retry-roster]').click();
  }
  await loaded;
  assert(await page.evaluate(()=>document.querySelector('#rosterRetry').hidden && !document.querySelector('[data-waiting-source]')));
  if (legacy) assert.deepEqual(detailRequests,[]);
  else {
    assert.deepEqual([...new Set(detailRequests)],[failing],'只加载对应卡的图源分表');
    const id=keys.find(id=>pilotScores[id].战力>=70);
    const links=await page.locator('#dialogBody .pc-sources a').evaluateAll(links=>links.map(a=>a.href));
    assert(links.includes('https://bgm.tv/character/'+id.slice(4)),'资料与所选角色不对应');
  }
  assert(await page.evaluate(async()=>!!(await import('./src/data/pilot-score-store.js')).pilotScores['bgm-7254']));
  assert.equal(requests,attempts+1);
  assert.equal(messages.length,1);
  const persisted=s=>[s.packs,s.level,s.shards,s.keys,s.draws,s.pending,s.trophy.pilot];
  assert.deepEqual(persisted(await save()),persisted(before));
  await page.reload();
  await page.waitForFunction(()=>document.body.dataset.screen==='home'&&document.querySelector('#homeCount')?.textContent);
  assert.deepEqual(persisted(await save()),persisted(before));
  console.log(engine,file,legacy?'旧档重连':'第四批手动重试','恢复完成，重载后奖励、进度和预抽一致');
  await page.context().close();
}
try {
  await scenario('pilot-wave4.js',false);
  await scenario('pilot-scores.js',true);
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
  server.close();
}
