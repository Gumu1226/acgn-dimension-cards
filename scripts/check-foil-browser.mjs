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
const light='#personCard .pc-front canvas.pc-foil', removed='.pc-foil-controls,[data-foil-pad],[data-foil-replay],[data-foil-tilt]';
const extra=/\/(?:src\/foil\/|src\/game\/[^/]*foil[^/]*\.js)/;
const save=page=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),store);
const result=page=>page.locator('#personCard');
const quiet=async page=>{
  await page.locator(light).waitFor({state:'hidden'});
  await page.locator('#personCard[data-foil-motion]').waitFor({state:'detached'});
  assert.equal(await page.locator(removed).count(),0);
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

async function pose(page, mode, opposite) {
  const found=await page.waitForFunction(({mode,opposite})=>{
    const card=document.querySelector('#personCard'), body=card.querySelector('.pc-foil-body');
    if(!body || card.dataset.foilMotion!==mode || card.dataset.side!=='front')return;
    const transform=getComputedStyle(body).transform;
    const m=transform==='none'?new DOMMatrixReadOnly():new DOMMatrixReadOnly(transform);
    const flat=Math.hypot(m.m13,m.m23)<.001;
    if(mode==='idle')return flat && card.querySelector('.pc-foil')?.hidden;
    if(!flat && !card.querySelector('.pc-foil')?.hidden && (!opposite || m.m13*opposite<0))return m.m13;
  },{mode,opposite});
  return found.jsonValue();
}

const calls=page=>page.evaluate(()=>window.permissionCalls);
async function swipe(page,dynamic,beforeRelease) {
  const box=await result(page).boundingBox();
  const x=Math.round(box.x+box.width/2), y=Math.round(box.y+box.height/2);
  const dx=Math.round(box.width*.3), dy=Math.round(box.height*.07);
  const session=engine==='chromium'?await page.context().newCDPSession(page):null;
  const touch=(type,x,y)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{id:1,x,y}]});
  const move=(x,y)=>session ? touch('touchMove',x,y) : page.mouse.move(x,y,{steps:3});
  const before=await calls(page);
  try {
    if(session)await touch('touchStart',x,y);
    else{await page.mouse.move(x,y);await page.mouse.down();}
    if(dynamic){
      await page.evaluate(()=>{window.dragPixels=[];});
      await move(x-dx,y-dy);
      const left=await pose(page,'drag');
      await move(x+dx,y+dy);
      await pose(page,'drag',left);
      await page.waitForFunction(()=>window.dragPixels.length===2);
      assert.deepEqual(await calls(page),before,'拖动抬手前不应请求权限');
    }else await move(x+dx,y);
    if(beforeRelease)await beforeRelease();
    if(session)await touch('touchEnd');
    else await page.mouse.up();
  }finally{await session?.detach();}
  if(dynamic){
    await pose(page,'idle');
    assert.equal(await page.locator('body').getAttribute('data-screen'),'result','拖动不应跳卡');
  }else if(beforeRelease){
    assert.equal(await result(page).getAttribute('data-side'),'front','加载中开始的拖动不应在抬手时变成翻面');
    assert.equal(await page.locator('body').getAttribute('data-screen'),'result','加载中拖动不应跳卡');
  }else await page.locator('#personCard[data-side="back"]').waitFor();
}

async function sensor(page, allowed) {
  // 首组读数用于校准，接着模拟手机偏转。拒绝授权后即使收到事件也不能动卡。
  await page.evaluate(async()=>{
    for(const [beta,gamma] of [[5,0],[24,19],[25,22]]){
      window.dispatchEvent(Object.assign(new Event('deviceorientation'),{beta,gamma}));
      await new Promise(requestAnimationFrame);
    }
  });
  if(allowed)await pose(page,'tilt');
  else assert.equal(await result(page).getAttribute('data-foil-motion'),'idle');
}

async function zoom(page) {
  const box=await result(page).boundingBox();
  const x=Math.round(box.x+box.width/2),y=Math.round(box.y+box.height/2);
  if(engine==='chromium'){
    const session=await page.context().newCDPSession(page);
    const send=(type,touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
    const fingers=d=>[{x:x+d,y,id:1},{x:x-d,y,id:2}];
    // 第一指已开始控光时，第二指依然能放大，不请求权限或误翻面。
    await send('touchStart',[{x,y,id:1}]);
    await send('touchMove',[fingers(36)[0]]);
    await pose(page,'drag');
    await send('touchStart',fingers(36));
    for(let d=44;d<=112;d+=8)await send('touchMove',fingers(d));
    await send('touchEnd',[]);
    await page.waitForFunction(()=>visualViewport.scale>1.2);
    await page.locator(light).waitFor({state:'hidden'});
    await session.send('Emulation.setPageScaleFactor',{pageScaleFactor:1});
    await session.detach();
  } else {
    // WebKit 自动化不提供双指手势，用视口事件验证暂停和恢复逻辑。
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+64,y,{steps:3});
    await pose(page,'drag');
    await page.evaluate(()=>{
      Object.defineProperty(visualViewport,'scale',{configurable:true,value:2});
      visualViewport.dispatchEvent(new Event('resize'));
    });
    await page.mouse.up();
    await page.locator(light).waitFor({state:'hidden'});
    await page.evaluate(()=>{
      delete visualViewport.scale;
      visualViewport.dispatchEvent(new Event('resize'));
    });
  }
  await page.waitForFunction(()=>visualViewport.scale<=1.01);
  await pose(page,'idle');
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
  const gate=scenario==='noGL'?Promise.withResolvers():null;
  const modulePath=/\/src\/game\/pilot-foil\.js$/;
  // 加载前与回退后都没有动画标记。确认当前正面确实尝试过图层，且已卸载。
  const fallback=()=>page.waitForFunction(()=>{
    const front=document.querySelector('#personCard .pc-front');
    return front && front===window.foilAttempt && !front.classList.contains('pc-foil-body');
  });
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{const p=new URL(r.url()).pathname;if(extra.test(p))resources.push(p);});
  try {
    const permission=scenario==='auto'?'auto':card===ur?'granted':'denied';
    console.log(engine,card.rarity,scenario,permission);

    await page.addInitScript(({scenario,permission})=>{
      window.foilPixels=[];
      window.dragPixels=[];
      window.permissionCalls=[];
      let trustedUp=false;
      window.addEventListener('pointerup',event=>{
        trustedUp=event.isTrusted;
        setTimeout(()=>{trustedUp=false;},0);
      },true);
      // 授权和传感器为模拟，触发拖动使用 Chromium 真实触点或 WebKit 真实鼠标事件。
      class Orientation extends Event {}
      if(permission!=='auto')Orientation.requestPermission=async()=>{
        window.permissionCalls.push(trustedUp && navigator.userActivation?.isActive!==false);
        return permission;
      };
      Object.defineProperty(window,'DeviceOrientationEvent',{configurable:true,value:Orientation});
      if(scenario==='noGL'||scenario==='broken'){
        const context=HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(type,...args){
          if(type.includes('webgl')){
            if(this.matches('.pc-foil'))window.foilAttempt=document.querySelector('#personCard .pc-front.pc-foil-body');
            if(scenario==='noGL')return null;
          }
          return context.call(this,type,...args);
        };
      }
      if(scenario!=='noGL'&&window.WebGLRenderingContext){
        // 比较实际画布中心色块，排除空画布、静态贴图和只有 CSS 变换的情况。
        const gl=WebGLRenderingContext.prototype,draw=gl.drawArrays;
        gl.drawArrays=function(...args){
          draw.apply(this,args);
          if(!this.canvas.matches?.('.pc-foil'))return;
          const samples=this.canvas.closest('[data-foil-motion="drag"]')?window.dragPixels:window.foilPixels;
          if(samples.length>=2)return;
          const block=new Uint8Array(16*16*4);
          this.readPixels(492,692,16,16,this.RGBA,this.UNSIGNED_BYTE,block);
          if(block[3]===255 && !samples.includes(String(block)))samples.push(String(block));
        };
      }
    },{scenario,permission});
    if(gate)await page.route(modulePath,async route=>{
      await gate.promise;
      await route.continue();
    },{times:1});
    if(scenario==='broken'){
      await page.route(/\/src\/foil\/.*\.png$/,route=>route.fulfill({status:503}));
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
    const [fault]=await Promise.all([
      gate?page.waitForRequest(modulePath):scenario==='broken'?
        page.waitForResponse(r=>r.url().includes('/src/foil/')&&r.status()===503):null,
      page.touchscreen.tap(pouch.x+pouch.width/2,pouch.y+pouch.height/2),
    ]);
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

    const active=(scenario==='normal'||scenario==='auto')&&card!==ordinary;
    const requested=active&&permission!=='auto'?[true]:[];
    assert.equal(await page.locator(removed).count(),0,'旧光效按钮应已移除');
    if(active){
      await page.locator(light+':visible').waitFor();
      await page.waitForFunction(()=>window.foilPixels.length===2);
      await pose(page,'idle');
      const masks=new Set(resources.filter(r=>r.includes('/src/foil/')));
      assert.equal(masks.size,card===ssr?7:6);
      assert([...masks].every(p=>p.includes('/'+card.rarity+'/')));
      assert.deepEqual(await calls(page),[],'不能提前请求传感器权限');
      if(permission==='auto')await sensor(page,true);
      await zoom(page);
      assert.deepEqual(await calls(page),[],'被缩放中断的拖动不应请求权限');
      await swipe(page,true);
      assert.deepEqual(await calls(page),requested,'首次完成拖动时才可请求权限');
      await sensor(page,permission!=='denied');
      if(permission==='denied')await swipe(page,true);
      await flip('back');
    }else{
      if(gate){
        // 在模块仍被阻塞时按下并横拖，等模拟的 WebGL 失败完成后再松手。
        await swipe(page,false,async()=>{
          assert.equal(await page.evaluate(()=>window.foilAttempt),undefined);
          gate.resolve();
          await fallback();
        });
      }else if(scenario==='broken'){
        assert(fault,'未触发遮罩异常测试');
        await fallback();
      }
      await quiet(page);
      await still();
      if(scenario==='reduce')assert.deepEqual(resources,[],'减少动态时不应请求反光资源');
      await swipe(page,false);
    }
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
    if(gate||scenario==='broken')await fallback();

    if(active){
      await pose(page,'idle');
      await swipe(page,true);
      await sensor(page,permission!=='denied');
      assert.deepEqual(await calls(page),requested,'进入图鉴不应重复提示权限');
      await page.locator('#resultBack').tap();
      await page.locator(binder(ordinary.id)).tap();
      await page.locator('#personCard[data-side="front"]').waitFor();
      assert.equal(await result(page).getAttribute('data-name'),ordinary.name);
      await quiet(page);
      await page.locator('#resultBack').tap();
      await page.locator(binder(card.id)).tap();
      await pose(page,'idle');
      const rect=await result(page).boundingBox();
      await page.mouse.move(rect.x+.72*rect.width,rect.y+.3*rect.height);
      await pose(page,'hover');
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
    assert.deepEqual(await calls(page),requested,'本页只应授权一次');
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.querySelector('#homeCount strong')?.textContent==='18');
    const reloaded=await save(page);
    for(const key of ['keys','favorites','packs','dupes','draws','shards'])assert.deepEqual(reloaded[key],after[key],key);
    assert.deepEqual(errors,[]);
  } finally {
    gate?.resolve();
    await page.close();
  }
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
  for(const scenario of ['auto','reduce','noGL','broken'])await check(browser,root,ssr,scenario);
  console.log(engine,browser.version(),'拖动、倾斜反光与静态回退验收通过');
} finally {
  await browser.close();
  site?.close();
  site?.closeAllConnections();
}
