import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createStaticServer } from './serve.mjs';
import { pilotTrophyTracks, trophyPackRewards } from '../src/game/pilot-trophies.js';

const { chromium, webkit }=createRequire(import.meta.url)('playwright');
const server=createStaticServer();
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url=process.argv[2]||'http://127.0.0.1:'+server.address().port+'/?pool=pilot';
const browser=process.env.PLAYWRIGHT_BROWSER==='webkit' ? await webkit.launch() :
  await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
const trio=['bgm-7254','bgm-27483','bgm-36769'];
const rareCards=[
  {id:trio[1],grade:'SR',intro:700},
  {id:'bgm-17581',grade:'SSR',intro:2600,duration:8400},
  {id:'bgm-11337',grade:'UR',intro:4000,duration:10200}
];
const save=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('acgn-first-test-v1')));
const gate=()=>{let open;return {wait:new Promise(resolve=>{open=resolve;}),open};};
const artwork=url=>url.pathname.includes('/print-bundles/')||url.pathname.includes('/card-prints/');
const isSide=(url,side)=>url.pathname.endsWith('-'+side+'.bin')||url.pathname.endsWith('/'+side+'.png')||url.pathname.endsWith('/'+side+'.webp');
const errors=[];
async function start({key='acgn:1',ids=[trio[0]],keys=[],motion='reduce',route,sound=false}={}){
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:3,
    isMobile:true,hasTouch:true,locale:'zh-CN',reducedMotion:motion});
  page.on('pageerror',error=>errors.push(error.message));
  if(route)await page.route(artwork,route);
  await page.addInitScript(({key,ids,keys,sound})=>{
    if(!localStorage.getItem('acgn-first-test-v1')){
      localStorage.setItem('acgn-first-test-v1',JSON.stringify({
        keys,level:{lv:48,charge:3},packs:{'acgnGame:3':2,[key]:10},currentPack:key,
        guideSeen:true,baseLimited:true,draws:43,shards:689,sound,
        trophy:{seen:{cards:19,forms:19,works:19,open:19,dupes:19,fav:19,total:19},n:{},kinds:[]},
        pending:{pack:key,cards:ids.slice(0,1),queue:[],wishId:0,rest:ids.slice(1).map(key=>({key,queue:[],wishId:0}))}
      }));
    }
    const a=window.openAudit={tap:0,cards:[]};let current;
    addEventListener('pointerup',e=>{
      if(e.target.closest?.('#pouch,#baseBatchButton'))a.tap=performance.now();
    },true);
    function frame(){
      const node=document.querySelector('#personCard'),turn=node?.querySelector('.pc-turner');
      if(document.body?.dataset.screen==='result'&&turn){
        const now=performance.now(),held=node.classList.contains('hold');
        if(turn!==current?.turn){
          current={turn,start:now,held,shown:false};
        }
        if(!current.shown&&!held){
          current.shown=true;
          const sizes=Array.from(turn.querySelectorAll('.original-face'),i=>[i.naturalWidth,i.naturalHeight]);
          a.cards.push({name:node.dataset.name,grade:node.dataset.tier,sizes,t:now,start:current.start,
            held:current.held,dimmed:document.body.hasAttribute('data-dimmed'),
            mark:document.querySelector('#urSplash').classList.contains('go')});
        }
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  },{key,ids,keys,sound});
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:90000});
  await page.locator('#baseBatchButton').waitFor();
  return page;
}
async function tap(p,selector){
  const r=await p.locator(selector).boundingBox();assert(r,selector);
  await p.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);
}
const pathFor=(page,id,side)=>page.evaluate(async ([id,side])=>{
  const art=await import(new URL('src/data/pilot-art.js',document.baseURI));
  const {pilotCards}=await import(new URL('src/data/pilot.js',document.baseURI));
  return new URL(art.pilotPrint(id,side,pilotCards.find(c=>c.id===id)?.printRevision),document.baseURI).pathname;
},[id,side]);
async function waitWarm(p,id){
  await p.evaluate(async()=>{window.testPrints=await import(new URL('src/game/opening-prints.js',document.baseURI));});
  await p.waitForFunction(id=>window.testPrints.hasPrintPair({id})&&JSON.parse(localStorage.getItem('acgn-first-test-v1')).pending?.cards[0]===id,id,{timeout:25000});
}
const visits=(p,count)=>p.waitForFunction(n=>window.openAudit.cards.length>=n,count,{timeout:55000});
const sharp=async p=>{
  const a=await p.evaluate(()=>window.openAudit.cards);
  for(const c of a)assert.deepEqual(c.sizes,[[1000,1400],[1000,1400]],'首帧双面 '+c.name);
  return a;
};
async function flip(p){
  await tap(p,'#personCard');
  await p.waitForFunction(()=>document.querySelector('#personCard').dataset.side==='back');
}
function checkIntro(card,{grade,intro}){
  const ms=card.t-card.start;
  assert.equal(card.grade,grade);
  assert(card.held&&card.dimmed,grade+' 必须先进入暗幕并隐藏卡面');
  if(grade!=='SR')assert(card.mark,grade+' 亮相前应已显示稀有度标识');
  assert(ms>=intro-100&&ms<intro+550,grade+' 前奏时间异常：'+Math.round(ms)+'ms');
  return Math.round(ms);
}
try{
  const front=gate(),back=gate(),requests=[];
  const p=await start({route:async r=>{
    const u=new URL(r.request().url());requests.push([u.pathname,r.request().headers().range]);
    if(isSide(u,'front'))await front.wait;
    if(isSide(u,'back'))await back.wait;
    await r.continue();
  }});
  await tap(p,'#pouch');await p.waitForTimeout(1500);
  assert.equal(await p.locator('body').getAttribute('data-screen'),'home');
  assert.equal((await save(p)).draws,43);assert.equal((await save(p)).packs['acgn:1'],10);
  front.open();await p.waitForTimeout(250);
  assert.equal(await p.locator('body').getAttribute('data-screen'),'home');
  back.open();await visits(p,1);await sharp(p);
  assert(await p.locator('#skipPackButton').isHidden(),'单张包没有跳过按钮');
  const beforeFlip=requests.length;await flip(p);
  assert.equal(requests.length,beforeFlip,'翻面不应再发卡图请求');
  assert.equal((await save(p)).draws,44);assert.equal((await save(p)).packs['acgn:1'],9);
  assert(!requests.some(([path,r])=>path.endsWith('-thumb.bin')||r==='bytes=0-259'));
  await p.context().close();

  let broken=true;
  const retry=await start({route:r=>broken?r.abort('failed'):r.continue()});
  await tap(retry,'#pouch');await retry.waitForFunction(()=>document.querySelector('#homePrintNote').textContent.includes('重试'));
  assert.equal((await save(retry)).draws,43);assert.equal((await save(retry)).pending.cards[0],trio[0]);
  broken=false;await tap(retry,'#pouch');await visits(retry,1);await sharp(retry);
  assert.equal((await save(retry)).draws,44);assert.equal((await save(retry)).packs['acgn:1'],9);
  await retry.context().close();

  const timings=[];
  const tenCards=[...trio,'bgm-251','bgm-670','bgm-24360','bgm-11847','bgm-73304','bgm-17581','bgm-11337'];
  for(const [key,ids] of [['acgn:1',[trio[0]]],['acgnRare:3',trio],['acgnTen:10',tenCards]]){
    const single=await start({key,ids,motion:'no-preference'});await waitWarm(single,ids[0]);
    await tap(single,'#pouch');await visits(single,1);await sharp(single);
    const ms=await single.evaluate(()=>Math.round(openAudit.cards[0].t-openAudit.tap));
    timings.push(ms);await flip(single);assert.equal((await save(single)).draws,44);
    await single.context().close();
  }
  console.log('单张、三张、十张包的普通首张预热亮相时间（毫秒）',timings);
  assert(timings.every(t=>t>0&&t<=1230),'预热首张超出 1.23 秒');

  const manualIntros=[];
  for(const rare of rareCards){
    const single=await start({ids:[rare.id],motion:'no-preference'});await waitWarm(single,rare.id);
    await tap(single,'#pouch');await visits(single,1);
    manualIntros.push(checkIntro((await sharp(single))[0],rare));
    await flip(single);
    await single.context().close();
  }
  const sequence=[...trio.slice(0,2),...rareCards.slice(1).map(r=>r.id),...tenCards.slice(2,8)];
  const dramatic=await start({key:'acgnTen:10',ids:sequence,motion:'no-preference'});
  await waitWarm(dramatic,sequence[0]);await tap(dramatic,'#baseBatchButton');
  await visits(dramatic,5);
  const dramaticCards=await sharp(dramatic);
  assert.equal(dramaticCards[1].grade,'SR');
  assert.equal(dramaticCards[1].held,false,'连抽 SR 应直接亮相');
  for(const [i,rare] of rareCards.slice(1).entries()){
    const card=dramaticCards[i+2],next=dramaticCards[i+3];
    checkIntro(card,rare);
    const duration=next.start-card.start;
    assert(duration>=rare.duration-100&&duration<rare.duration+1250,rare.grade+' 演出到下一张的间隔异常');
  }
  for(const i of [1,2]){
    const ms=dramaticCards[i].start-dramaticCards[i-1].t;
    assert(ms>=1050&&ms<1450,'普通卡的连抽间隔应维持在约 1.1 秒');
  }
  console.log('手动 SR、SSR、UR 的前奏时间（毫秒）',manualIntros,'连抽 SSR、UR 已核对');
  await dramatic.context().close();

  const switching=await start();await waitWarm(switching,trio[0]);
  await switching.locator('#tray [data-pack="acgnGame:3"]').click();
  await switching.waitForFunction(()=>JSON.parse(localStorage.getItem('acgn-first-test-v1')).pending?.pack==='acgnGame:3');
  const parked=await save(switching);assert.equal(parked.parked['acgn:1'].cards[0],trio[0]);
  assert.equal(parked.draws,43);assert.equal(parked.packs['acgn:1'],10);
  await switching.locator('#tray [data-pack="acgn:1"]').click();await waitWarm(switching,trio[0]);
  assert.equal((await save(switching)).pending.cards[0],trio[0]);
  await switching.context().close();

  for(const action of ['advance','stop','skip']){
    const three=await start({key:'acgnRare:3',ids:trio});
    await waitWarm(three,trio[0]);
    const block=gate(),backPath=await pathFor(three,trio[1],'back');
    await three.route(u=>u.pathname===backPath,async r=>{await block.wait;await r.continue().catch(()=>{});});
    await tap(three,action==='stop'?'#baseBatchButton':'#pouch');
    await visits(three,1);
    if(action!=='stop')await three.locator('#againButton').click();
    await three.waitForFunction(()=>!document.querySelector('#resultPrintNote').hidden);
    assert.equal((await sharp(three)).length,1,'慢下一张应保留上一张高清卡');
    if(action==='stop')await three.locator('#batchStopButton').click();
    if(action==='skip'){
      await tap(three,'#skipPackButton');
      await three.locator('#packSummaryTitle').waitFor();
      assert.deepEqual(await three.locator('#packSummaryCards strong').allTextContents(),['钱形幸一','三好夏凛','早乙女礼']);
    }
    block.open();
    if(action==='stop'){
      await three.waitForTimeout(1400);assert.equal((await sharp(three)).length,1);
      assert.equal((await save(three)).draws,44);
    }else if(action==='skip'){
      await three.waitForFunction(()=>[...document.querySelectorAll('#packSummaryCards img')].every(img=>img.classList.contains('loaded')));
      await three.locator('#packSummaryDone').click();
      assert.equal((await save(three)).draws,44,'跳过不可再次结算');
      assert.equal((await save(three)).packs['acgnRare:3'],9);
    }else{
      await visits(three,2);await flip(three);await three.locator('#againButton').click();await visits(three,3);
      assert.deepEqual((await sharp(three)).map(x=>x.name),['钱形幸一','三好夏凛','早乙女礼']);
    }
    await three.context().close();
  }

  const ten=await start({sound:true});await waitWarm(ten,trio[0]);
  const before=await save(ten);
  assert.equal(before.packs['acgn:1'],10);
  await tap(ten,'#baseBatchButton');
  await visits(ten,10);const a=await sharp(ten);
  assert.equal(a.length,10);
  for(let i=1;i<a.length;i++)if(['N','R','SR'].includes(a[i-1].grade))assert(a[i].t-a[i-1].t>=1050);
  // 十连只消耗起始的十包。期间解锁的奖杯会发包，按新达成的阶段独立复算每种库存。
  const after=await save(ten);
  assert.equal(after.draws,53);
  assert.equal(after.draws-before.draws,10);
  const expected={...before.packs}, progress=after.trophy.pilot, prior=before.trophy.pilot;
  delete expected['acgn:1'];
  const rewarded=[...prior.rewarded];
  for(const id of progress.earned.filter(id=>!prior.earned.includes(id))){
    const track=pilotTrophyTracks.find(row=>id.startsWith(row.id+':'));
    assert.ok(track,'未知奖杯 '+id);
    const index=track.steps.findIndex(goal=>id===track.id+':'+goal);
    assert.ok(index>=0,'未知奖杯阶段 '+id);
    const prizes=trophyPackRewards(track,index);
    if(prizes.length)rewarded.push(id);
    for(const key of prizes)expected[key]=(expected[key]??0)+1;
  }
  assert.deepEqual([...progress.rewarded].sort(),rewarded.sort(),'奖杯发包记录应与本次达成的阶段一致');
  assert.deepEqual(after.packs,expected,'十连净消耗与奖杯发包应逐项相抵');
  assert.equal(after.packs['acgnGame:3'],2);
  assert.ok(await ten.locator('#batchStopButton').isHidden(),'不可自动拆掉新获赠的卡包');
  await flip(ten);
  const flipped=await save(ten);
  assert.equal(flipped.draws,after.draws);
  assert.deepEqual(flipped.packs,expected);
  await ten.context().close();

  const album=await start({keys:[...trio,'bgm-251']});
  const missing=gate(),locked=await pathFor(album,trio[1],'front');
  await album.route(u=>u.pathname===locked,async r=>{await missing.wait;await r.continue().catch(()=>{});});
  await album.locator('#binderButton').click();await album.waitForTimeout(600);
  assert.equal(await album.locator('#binderList .binder-card').count(),0);
  missing.open();await album.waitForFunction(()=>document.querySelectorAll('#binderList .pc-print-thumb').length===4);
  assert(await album.locator('#binderList .pc-print-thumb').evaluateAll(imgs=>imgs.every(i=>i.naturalWidth===1000)));
  await album.locator('#binderList .binder-open').first().click();await visits(album,1);await sharp(album);await flip(album);
  await album.context().close();
  assert.deepEqual(errors,[]);
  console.log('首帧高清双面、失败重试、换包、手动翻牌、连抽与停止、图鉴整屏均通过。');
} finally {
  await browser.close();await new Promise(resolve=>server.close(resolve));
}
