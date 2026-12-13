// 第五阶段手机回归。默认只在回环地址读取源码和三对真实成卡，不下载稀疏检出缺失的对象。
// PLAYWRIGHT_BROWSER=webkit WEBKIT_PATH=... node scripts/check-foil-browser.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { chromium, webkit, devices } from 'playwright';
import { browserOptions, checkRelease } from './check-pilot-browser.mjs';
import { createStaticServer } from './serve.mjs';
import { projectRoot } from './project.mjs';
import { pilotCards } from '../src/data/pilot-draw.js';
import { duplicateShards } from '../src/game/neptunia-catalog.js';

const {engine,url,expected} = browserOptions(process.argv.slice(2));
const store='acgn-first-test-v1', pack='acgn:1', next='acgnAnime:1';
const ids=['bgm-7254','bgm-14557','bgm-2353'];
const [ordinary,ssr,ur] = ids.map(id => pilotCards.find(c => c.id === id));
assert.deepEqual([ordinary.rarity, ssr.rarity, ur.rarity], ['R','SSR','UR']);
const pending=(pack,id)=>({pack,cards:[id],rest:[]});
const binder=id=>'.binder-open[data-person="'+id+'"]';
const light='#personCard .pc-front canvas.pc-foil', controls='.pc-foil-controls';
const extra=/\/(?:src\/foil\/|src\/game\/[^/]*foil[^/]*\.js)/;
const save=page=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),store);
const result=page=>page.locator('#personCard');
const quiet=async page=>{
  await page.locator(light).waitFor({state:'hidden'});
  await page.locator(controls).waitFor({state:'hidden'});
};

function localSite() {
  const source=createStaticServer(), files=new Map();
  for(const id of ids) for(const side of ['front','back']){
    const name='assets/card-prints/'+id+'/'+side+'.png', path=join(projectRoot,name);
    files.set('/'+name, existsSync(path) ? readFileSync(path) :
      execFileSync('git',['--no-lazy-fetch','cat-file','blob',':'+name],{
        cwd:projectRoot,maxBuffer:12*1024*1024,env:{...process.env,GIT_NO_LAZY_FETCH:'1',GIT_OPTIONAL_LOCKS:'0'},
      }));
  }
  return createServer((req,res)=>{
    const data=files.get(new URL(req.url,'http://localhost').pathname);
    if(!data) return source.emit('request',req,res);
    res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'no-store'});
    res.end(data);
  });
}

async function zoom(page) {
  if(engine==='chromium'){
    const session=await page.context().newCDPSession(page);
    const send=(type,touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
    const box=await result(page).boundingBox();
    const x=box.x+box.width/2,y=box.y+box.height/2;
    const fingers=d=>[{x:x-d,y,id:1},{x:x+d,y,id:2}];
    await send('touchStart',fingers(24));
    for(let d=32;d<=96;d+=8)await send('touchMove',fingers(d));
    await send('touchEnd',[]);
    await page.waitForFunction(()=>visualViewport.scale>1.2);
    await page.locator(light).waitFor({state:'hidden'});
    await session.send('Emulation.setPageScaleFactor',{pageScaleFactor:1});
    await session.detach();
  } else {
    // WebKit 自动化不提供双指手势，用视口事件验证暂停和恢复逻辑。
    await page.evaluate(()=>{
      Object.defineProperty(visualViewport,'scale',{configurable:true,value:2});
      visualViewport.dispatchEvent(new Event('resize'));
    });
    await page.locator(light).waitFor({state:'hidden'});
    await page.evaluate(()=>{
      delete visualViewport.scale;
      visualViewport.dispatchEvent(new Event('resize'));
    });
  }
  await page.waitForFunction(()=>visualViewport.scale<=1.01);
  assert.equal(await result(page).getAttribute('data-side'),'front');
}

async function check(browser,root,card,scenario) {
  const seed={keys:ids,favorites:[ssr.id],level:{lv:23,charge:3},draws:17,dupes:16,shards:741,
    sound:false,guideSeen:true,baseLimited:true,currentPack:pack,packs:{[pack]:1,[next]:4},
    pending:pending(pack,card.id),parked:{[next]:pending(next,ordinary.id)}};
  const page=await browser.newPage({...devices['iPhone 13'],locale:'zh-CN',
    reducedMotion:scenario==='reduce'?'reduce':'no-preference',
    storageState:{cookies:[],origins:[{origin:new URL(root).origin,localStorage:[{name:store,value:JSON.stringify(seed)}]}]}});
  page.setDefaultTimeout(url?30000:12000);
  const errors=[],resources=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{const p=new URL(r.url()).pathname;if(extra.test(p))resources.push(p);});
  try {
    console.log(engine,card.rarity,scenario);

    // 只观察真实的 WebGL 绘制结果。读两个不同的中心色块，排除空画布、无变化的贴图。
    await page.addInitScript(noGL=>{
      window.foilPixels=[];
      window.permissionCalls=0;
      // 模拟 iOS 权限先拒绝再同意，不调用本机的传感器。
      Object.defineProperty(window,'DeviceOrientationEvent',{configurable:true,value:{
        requestPermission:async()=>++window.permissionCalls===1?'denied':'granted',
      }});
      if(noGL){
        const context=HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(type,...args){
          return type.includes('webgl') ? null : context.call(this,type,...args);
        };
      }else if(window.WebGLRenderingContext){
        const gl=WebGLRenderingContext.prototype,draw=gl.drawArrays;
        gl.drawArrays=function(...args){
          draw.apply(this,args);
          if(!this.canvas.matches?.('.pc-foil') || window.foilPixels.length>=2)return;
          const block=new Uint8Array(16*16*4);
          this.readPixels(492,692,16,16,this.RGBA,this.UNSIGNED_BYTE,block);
          if(block[3]===255 && !window.foilPixels.includes(String(block)))window.foilPixels.push(String(block));
        };
      }
    },scenario==='noGL');
    let broken;
    if(scenario==='broken'){
      await page.route(/\/src\/foil\/.*\.png$/,route=>route.fulfill({status:503}));
      broken=page.waitForResponse(r=>r.url().includes('/src/foil/')&&r.status()===503).catch(()=>null);
    }

    await page.goto(root,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.querySelector('#homeCount strong')?.textContent==='17');
    if(url){
      const [base,entry]=await page.evaluate(()=>[document.baseURI,document.querySelector('script[type=module]').src]);
      checkRelease(url,base,entry,expected);
    }
    const before=await save(page);
    assert.deepEqual(before.pending.cards,[card.id]);
    assert.deepEqual(before.favorites,seed.favorites);
    assert.deepEqual([before.level.lv,before.level.charge,before.level.lifetimeExp],[23,9,223]);
    assert.deepEqual(resources,[],'首页不应下载反光资源');
    const pouch=await page.locator('#pouch').boundingBox();
    await page.touchscreen.tap(pouch.x+pouch.width/2,pouch.y+pouch.height/2);
    await page.waitForFunction(name=>document.body.dataset.screen==='result'&&
      document.querySelector('#personCard[data-side="front"]:not(.hold)')?.dataset.name===name,card.name);
    const hd=await result(page).evaluate(el=>{
      const faces=[...el.querySelectorAll('.original-face')];
      return faces.length===2 && faces[0].currentSrc!==faces[1].currentSrc &&
        faces.every(i=>i.complete&&i.naturalWidth===1000&&i.naturalHeight===1400);
    });
    assert(hd,'正反面必须是两张不同的高清成卡');
    const after=await save(page);
    assert.equal(after.draws,18);
    assert.equal(after.dupes,17);
    assert.equal(after.shards,741+duplicateShards[['N','R','SR','SSR','UR'].indexOf(card.rarity)]);
    assert.deepEqual(after.packs,{[next]:4});
    assert.deepEqual(after.keys,ids);
    const still=async()=>page.waitForFunction(()=>{
      const img=document.querySelector('#personCard .pc-front .original-face');
      return img?.complete&&img.naturalWidth===1000&&getComputedStyle(img).opacity==='1';
    });
    const flip=async side=>{
      await result(page).tap();
      await page.locator('#personCard[data-side="'+side+'"]').waitFor();
    };

    const active=scenario==='normal'&&card!==ordinary;
    const pad=page.locator('[data-foil-pad]'), replay=page.locator('[data-foil-replay]');
    if(active){
      await page.locator(light+':visible').waitFor();
      await page.waitForFunction(()=>window.foilPixels.length===2);
      await page.locator(light).waitFor({state:'hidden'});
      const masks=new Set(resources.filter(r=>r.includes('/src/foil/')));
      assert.equal(masks.size,card===ssr?7:6);
      assert([...masks].every(p=>p.includes('/'+card.rarity+'/')));
      assert.equal(await page.locator(controls).count(),1);
      assert.equal(await page.evaluate(()=>window.permissionCalls),0);
      if(card===ssr){
        const tilt=page.locator('[data-foil-tilt]');
        await tilt.tap();
        await page.locator(controls+' [role=status]').filter({hasText:'倾斜不可用'}).waitFor();
        // 权限提示消失时控光键不能移到手指外。触点贴近上沿，复现小屏首击失效。
        const denied=await pad.boundingBox();
        await page.touchscreen.tap(denied.x+denied.width/2,denied.y+4);
        await page.locator(controls+'[data-mode="pad"]').waitFor();
        const activePad=await pad.boundingBox();
        assert(Math.abs(activePad.y-denied.y)<1,'倾斜提示撤除后控光键移位');
        await tilt.tap();
        assert.equal(await page.evaluate(()=>window.permissionCalls),2);
        await page.evaluate(()=>window.dispatchEvent(Object.assign(new Event('deviceorientation'),{beta:1,gamma:2})));
        await page.locator(light+':visible').waitFor();
        await tilt.tap();
      }
      await replay.tap();
      await page.locator(light+':visible').waitFor();
      if(engine==='chromium'){
        const session=await page.context().newCDPSession(page);
        const box=await pad.boundingBox();
        const touch=(type,x)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{x,y:box.y+box.height/2,id:1}]});
        await touch('touchStart',box.x+10);
        await touch('touchMove',box.x+box.width-10);
        await touch('touchEnd');
        await session.detach();
      }else await pad.tap();
      await page.locator(controls+'[data-mode="pad"]').waitFor();
      await zoom(page);
      await pad.tap();
      await page.locator(light+':visible').waitFor();
    }else{
      if(broken)assert(await broken,'未触发遮罩异常测试');
      await quiet(page);
      await still();
      if(scenario==='reduce')assert.deepEqual(resources,[],'减少动态时不应请求反光资源');
    }

    await flip('back');
    await quiet(page);
    await flip('front');
    await page.locator('#againButton').tap();
    await page.locator('#binderButton').tap();
    await page.locator(binder(card.id)+' img').waitFor();
    await quiet(page);
    assert.equal(await page.locator('.binder-open canvas').count(),0);
    if(card===ordinary)assert.deepEqual(resources,[],'普通卡和图鉴列表不应下载反光资源');
    if(scenario==='reduce')assert.deepEqual(resources,[]);
    await page.locator(binder(card.id)).tap();
    await page.locator('#personCard[data-side="front"]').waitFor();
    assert.equal(await result(page).getAttribute('data-name'),card.name);

    if(active){
      await pad.tap();
      await page.locator(light+':visible').waitFor();
      await page.locator('#resultBack').tap();
      await page.locator(binder(ordinary.id)).tap();
      await page.locator('#personCard[data-side="front"]').waitFor();
      assert.equal(await result(page).getAttribute('data-name'),ordinary.name);
      await quiet(page);
      await page.locator('#resultBack').tap();
      await page.locator(binder(card.id)).tap();
      await pad.tap();
      await page.locator(light+':visible').waitFor();
      if(card===ssr){
        await page.emulateMedia({reducedMotion:'reduce'});
        await quiet(page);
        await still();
        await page.emulateMedia({reducedMotion:'no-preference'});
      }else{
        const lost=await page.locator(light).evaluate(canvas=>{
          const ext=canvas.getContext('webgl').getExtension('WEBGL_lose_context');
          ext?.loseContext();
          return Boolean(ext);
        });
        if(lost){await quiet(page);await still();}
        else console.log('环境未提供 WEBGL_lose_context，跳过运行中丢失检查');
      }
    }
    await flip('back');
    await quiet(page);
    await page.locator('#resultBack').tap();
    await page.locator(binder(card.id)).waitFor();
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.querySelector('#homeCount strong')?.textContent==='18');
    const reloaded=await save(page);
    for(const key of ['keys','favorites','packs','dupes','draws','shards'])assert.deepEqual(reloaded[key],after[key],key);
    assert.deepEqual(errors,[]);
  } finally { await page.close(); }
}

const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser=engine==='webkit' ? await webkit.launch({executablePath:process.env.WEBKIT_PATH}) :
  await chromium.launch({executablePath:process.env.CHROME_PATH||(existsSync(chrome)?chrome:undefined),args:['--enable-unsafe-swiftshader']});
let site;
try {
  if(!url){
    site=localSite();
    site.listen(0,'127.0.0.1');
    await once(site,'listening');
  }
  const root=url||'http://127.0.0.1:'+site.address().port+'/?pool=pilot';
  for(const card of [ordinary,ssr,ur]) await check(browser,root,card,'normal');
  for(const scenario of ['reduce','noGL','broken'])await check(browser,root,ssr,scenario);
  console.log(engine,browser.version(),'反光与静态回退验收通过');
} finally {
  await browser.close();
  site?.close();
  site?.closeAllConnections();
}
