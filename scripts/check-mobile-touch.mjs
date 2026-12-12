// Local-only regression using the same published sample and isolated save as the weak-network check.
// Chromium supplies real multi-touch via CDP. WebKit tests taps and second-pointer interruption.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { chromium, webkit, devices } from 'playwright';
import { browserOptions, localServer } from './check-pilot-browser.mjs';

const {engine}=browserOptions([]);
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser=engine==='webkit'?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
  await chromium.launch({executablePath:process.env.CHROME_PATH || (existsSync(chrome)?chrome:undefined),
    args:['--enable-unsafe-swiftshader']});
const site=localServer();
try {
  site.listen(0,'127.0.0.1');
  await once(site,'listening');
  const origin='http://127.0.0.1:'+site.address().port;
  const store='acgn-first-test-v1', card='bgm-7254', pack='acgn:1';
  const seed={keys:[card],favorites:[card],draws:17,dupes:16,shards:741,level:{lv:23,charge:3},
    pending:{pack,cards:[card],rest:[]},currentPack:pack,baseLimited:true,guideSeen:true,sound:false};
  const errors=[];
  const start=async(mobile=true,packs=1)=>{
    const page=await browser.newPage({...(mobile?devices['iPhone 13']:devices['Desktop Chrome']),locale:'zh-CN',reducedMotion:'reduce',
      storageState:{cookies:[],origins:[{origin,localStorage:[{name:store,value:JSON.stringify({...seed,packs:{[pack]:packs}})}]}]}});
    page.setDefaultTimeout(12000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(origin+'/?pool=pilot&perf=1',{waitUntil:'domcontentloaded'});
    await page.locator('#pilotPerf[data-ready-ms]').waitFor();
    return page;
  };
  const page=await start();
  const save=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),store);
  const cdp=engine==='chromium'?await page.context().newCDPSession(page):null;
  const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  async function center(selector){
    const r=await page.locator(selector).boundingBox();
    assert(r,selector);
    return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)};
  }
  async function pinch(selector){
    const {x,y}=await center(selector);
    const pair=d=>[{x:x-d,y,id:1},{x:x+d,y,id:2}];
    await touch('touchStart',...pair(24));
    for(let d=32;d<=104;d+=8)await touch('touchMove',...pair(d));
    await touch('touchEnd');
    await page.waitForFunction(()=>visualViewport.scale>1.2);
  }
  async function reset(){
    await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:1});
    await page.waitForFunction(()=>visualViewport.scale<=1.01&&!document.documentElement.classList.contains('page-zoomed'));
  }
  async function drag(x,y,dx,dy=0,end='touchEnd'){
    await touch('touchStart',{x,y,id:1});
    for(let i=1;i<=8;i++)await touch('touchMove',{x:x+dx*i/8,y:y+dy*i/8,id:1});
    await touch(end);
  }
  const before=await save(page);
  const pouch=page.locator('#pouch');
  if(cdp){
    const {x,y}=await center('#pouch');
    await touch('touchStart',{x,y,id:1},{x:x+24,y,id:2});
    await touch('touchEnd');
    await drag(x,y,55,0,'touchCancel');
    // The second finger may land outside the pouch after a tear has started.
    const first={x,y,id:1},second={x:340,y:y+20,id:2};
    await touch('touchStart',first);
    first.x+=30;
    await touch('touchMove',first);
    await touch('touchStart',first,second);
    await touch('touchEnd');
    if(await page.evaluate(()=>visualViewport.scale>1.01))await reset();
    await pinch('#pouch');
    await reset();
  }else{
    // Second finger arrives outside the control before the real tap ends.
    await page.evaluate(()=>window.addEventListener('pointerdown',()=>{
      document.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',isPrimary:false}));
    },{once:true}));
    await pouch.tap();
  }
  assert.equal(await pouch.getAttribute('aria-busy'),null);
  assert(!await pouch.evaluate(el=>el.classList.contains('dragging')));
  assert.deepEqual(await save(page),before,'双指或中断不应误开包');

  if(cdp){
    const {x,y}=await center('#pouch');
    await drag(x-40,y,180);
  }else await pouch.tap();
  const side=value=>page.locator('#personCard[data-side="'+value+'"]').waitFor();
  await side('front');
  const result=page.locator('#personCard');
  if(cdp){
    await pinch('#personCard');
    const left=await page.evaluate(()=>visualViewport.offsetLeft);
    await drag(190,320,left>100?125:-125);
    await page.waitForFunction(x=>Math.abs(visualViewport.offsetLeft-x)>10,left);
    assert.equal(await result.getAttribute('data-side'),'front','双指缩放及放大后横拖不应翻卡');
    await reset();
    const {x,y}=await center('#personCard');
    await drag(x,y,80);
  }else await result.tap();
  await side('back');
  if(cdp){
    await pinch('#personCard');
    const top=await page.evaluate(()=>visualViewport.offsetTop);
    await drag(100,190,0,top>150?110:-110);
    await page.waitForFunction(y=>Math.abs(visualViewport.offsetTop-y)>10,top);
    assert.equal(await result.getAttribute('data-side'),'back','卡背放大后应保留在背面');
    await reset();
  }
  await result.tap();
  await side('front');
  assert.equal((await save(page)).draws,18);
  await page.locator('#againButton').tap();
  await page.locator('#archiveButton').tap();
  await page.locator('[data-archive-action="paste"]').tap();
  await page.locator('#dialog textarea').focus();
  // Emulate the smaller visible viewport while the layout viewport stays put.
  const dialog=await page.evaluate(()=>{
    Object.defineProperty(visualViewport,'height',{configurable:true,value:360});
    visualViewport.dispatchEvent(new Event('resize'));
    const {top,bottom}=document.querySelector('#dialog').getBoundingClientRect();
    delete visualViewport.height;
    visualViewport.dispatchEvent(new Event('resize'));
    return {top,bottom};
  });
  assert(dialog.top>=0&&dialog.bottom<=361,'输入时弹窗应留在可视区域 '+JSON.stringify(dialog));
  await page.context().close();

  const desktop=await start(false);
  await desktop.locator('#pouch').click();
  await desktop.locator('#personCard[data-side="front"]').waitFor();
  await desktop.locator('#personCard').click();
  await desktop.locator('#personCard[data-side="back"]').waitFor();
  assert.equal((await save(desktop)).draws,18);
  await desktop.context().close();

  const rapid=await start(true,3);
  const r=await rapid.locator('#pouch').boundingBox();
  for(let i=0;i<3;i++)await rapid.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);
  await rapid.locator('#personCard[data-side="front"]').waitFor();
  const opened=await save(rapid);
  assert.equal(opened.draws,18);
  assert.equal(opened.packs[pack],2);
  assert.equal(opened.dupes,17);
  assert.deepEqual(errors,[]);
  console.log(engine,cdp?'双指缩放、放大后平移、中断、撕包、横滑与点击翻面通过':'第二指中断、轻点开包与翻面通过','桌面点击通过，连续点按单次结算');
} finally {
  await browser.close();
  site.close();
  site.closeAllConnections();
}
