import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createStaticServer } from './serve.mjs';

const { chromium, webkit } = createRequire(import.meta.url)('playwright');
const server = createStaticServer();
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = process.argv[2] || `http://127.0.0.1:${server.address().port}/?pool=pilot`;
const browser = process.env.PLAYWRIGHT_BROWSER === 'webkit'
  ? await webkit.launch()
  : await chromium.launch({executablePath:process.env.CHROME_PATH});
const save = page => page.evaluate(() => JSON.parse(localStorage.getItem('acgn-first-test-v1')));
const frontPaths = (page, ids) => page.evaluate(async ids => {
  const { pilotPrint } = await import(new URL('src/data/pilot-art.js', document.baseURI));
  const { pilotCards } = await import(new URL('src/data/pilot.js', document.baseURI));
  return ids.map(id => pilotPrint(id, 'front', pilotCards.find(card => card.id === id).printRevision));
}, ids);
const displayPaths = (page, id) => page.evaluate(async id => {
  const {pilotPrint,pilotThumbnailPath}=await import(new URL('src/data/pilot-art.js',document.baseURI));
  const {pilotCards}=await import(new URL('src/data/pilot.js',document.baseURI));
  const rev=pilotCards.find(c=>c.id===id).printRevision;
  return [pilotPrint(id,'front',rev),pilotThumbnailPath(id,rev),pilotPrint(id,'back',rev)]
    .map(src=>new URL(src,document.baseURI).pathname);
},id);

async function start(key, cards, reducedMotion, sound=false) {
  const page = await browser.newPage({viewport:{width:440,height:956},isMobile:true,hasTouch:true,reducedMotion});
  await page.addInitScript(({key,cards,sound}) => {
    if (localStorage.getItem('acgn-first-test-v1')) return;
    localStorage.setItem('acgn-first-test-v1', JSON.stringify({
      level:{lv:48,charge:3}, packs:{'acgnGame:3':2,[key]:10}, currentPack:key,
      keys:['bgm-13299'], draws:43, shards:689, baseLimited:true, guideSeen:true, sound,
      trophy:{seen:{cards:19,forms:19,works:19,open:19,dupes:19,fav:19,total:19},n:{},kinds:[]},
      pending:{pack:key,cards:cards.slice(0,1),wishId:0,queue:[],
        rest:cards.slice(1).map(key=>({key,wishId:0,queue:[]}))}
    }));
  }, {key,cards,sound});
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:90000});
  await page.locator('#baseBatchButton').waitFor({state:'visible'});
  await page.evaluate(() => {
    const card=document.getElementById('personCard');
    const visits=window.batchReveals=[];
    let previous;
    new MutationObserver(() => {
      const front=card.querySelector('.pc-front'), face=front?.querySelector('.original-face');
      if (document.body.dataset.screen==='result' && face && face!==previous && !card.classList.contains('hold') &&
          ['preview','full'].includes(front.dataset.printState)) {
        visits.push({src:face.dataset.packedPrint || face.dataset.deferredPrint || face.getAttribute('src'),tier:card.dataset.tier,at:performance.now()});
        previous=face;
      }
    }).observe(card,{subtree:true,childList:true,attributes:true});
  });
  return page;
}

try {
  const first='bgm-72574';
  const page=await start('acgn:1',[first],'no-preference');
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  const [firstPath,firstThumb]=await displayPaths(page,first);
  await page.route(url=>[firstPath,firstThumb].includes(url.pathname),async route=>{await gate;await route.continue();});
  await page.locator('#baseBatchButton').click();
  await page.locator('#resultView:not([data-awaiting-card]) .pc-loading-paper').waitFor({timeout:10000});
  // Even if neither version arrives, the player sees the card's identity and no pack is skipped.
  await page.waitForTimeout(1350);
  assert.equal((await save(page)).draws,44);
  assert.equal((await save(page)).packs['acgn:1'],9);
  assert.equal(await page.evaluate(()=>window.batchReveals.length),0);
  release();
  await page.waitForFunction(()=>window.batchReveals.length===1);
  assert.equal(await page.locator('#personCard .pc-turner').evaluate(n=>getComputedStyle(n).animationName),'batch-flip');
  await page.locator('#batchStopButton').click();
  await page.waitForFunction(()=>document.body.dataset.screen==='home',null,{timeout:25000});
  assert.equal(await page.evaluate(()=>window.batchReveals.length),2);
  const result=await save(page);
  assert.equal(result.draws,45);
  assert.equal(result.packs['acgn:1'],8);
  assert.equal(result.packs['acgnGame:3'],2);
  await page.context().close();

  const three=['bgm-30540','bgm-26567','bgm-3498'];
  const theme=await start('acgnAnime:3',three,'reduce');
  await theme.locator('#baseBatchButton').click();
  await theme.waitForFunction(()=>window.batchReveals.length===2);
  await theme.locator('#batchStopButton').click();
  await theme.waitForFunction(()=>document.body.dataset.screen==='home');
  const draws=await theme.evaluate(()=>window.batchReveals);
  assert.deepEqual(draws.map(row=>row.src),await frontPaths(theme,three));
  const collected=await save(theme);
  assert.equal(collected.draws,44);
  assert.equal(collected.packs['acgnAnime:3'],9);
  assert.ok(three.every(id=>collected.keys.includes(id)));
  assert.deepEqual([collected.level.lv,collected.level.charge],[49,4]);
  for (const face of await theme.locator('#personCard .original-face').all()) {
    const corners=await face.evaluate(async image=>{
      const path=image.dataset.packedPrint || image.dataset.deferredPrint || image.src;
      if (!/\.bin#|\.webp(?:\?|$)/.test(path)) return null;
      const {decodePrint}=await import(new URL('src/game/print-media.js',document.baseURI));
      await decodePrint(image);
      const canvas=document.createElement('canvas');
      const w=canvas.width=image.naturalWidth, h=canvas.height=image.naturalHeight;
      const ctx=canvas.getContext('2d');
      ctx.drawImage(image,0,0);
      return [[0,0],[w-1,0],[0,h-1],[w-1,h-1],[w/2,1]].map(([x,y])=>ctx.getImageData(x,y,1,1).data[3]);
    });
    if (corners) assert.deepEqual(corners,[0,0,0,0,255]);
  }
  await theme.reload();
  assert.deepEqual((await save(theme)).packs,collected.packs);
  await theme.context().close();

  const captain='bgm-24360', single=await start('acgn:1',[captain],'no-preference');
  const [hd,thumb,back]=await displayPaths(single,captain);
  let unblock;
  const slow=new Promise(resolve=>{unblock=resolve;});
  await single.route(url=>url.pathname===hd,async route=>{await slow;await route.continue();});
  let backs=0;single.on('request',req=>{if(new URL(req.url()).pathname===back)backs++;});
  const tapPack=page=>page.locator('#pouch').evaluate(button=>button.click());
  await tapPack(single);
  const front=single.locator('#personCard .pc-front');
  await single.locator('#resultView:not([hidden]):not([data-awaiting-card]) #againButton').waitFor({timeout:6000});
  if(thumb!==hd)await single.locator('.pc-front[data-print-state="preview"] .pc-preview-image').waitFor({timeout:6000});
  else assert.match(await front.innerText(),/小林艦長/);
  assert.equal(backs,0,'开包不能用卡背争抢正面的下载');
  await front.evaluate(el=>{window.initialFront=el;});
  unblock();
  await single.waitForFunction(()=>document.querySelector('#personCard .pc-front')?.dataset.printState==='full');
  assert(await front.evaluate(el=>el===window.initialFront),'高清到达时使用原翻面层');
  await single.locator('#personCard').click();
  await single.waitForFunction(()=>document.querySelector('#personCard')?.dataset.side==='back');
  assert.equal((await save(single)).draws,44);
  await single.context().close();

  const retry=await start('acgn:1',[captain],'reduce');
  const [badHd,badThumb]=await displayPaths(retry,captain);
  const denied=url=>[badHd,badThumb].includes(url.pathname);
  await retry.route(denied,route=>route.abort('failed'));
  await tapPack(retry);
  await retry.locator('#printRetry').waitFor({timeout:6000});
  assert.match(await retry.locator('#personCard .pc-front').innerText(),/小林艦長/);
  const beforeRetry=await save(retry);
  await retry.unroute(denied);
  await retry.locator('#printRetry').click();
  await retry.waitForFunction(()=>document.querySelector('#personCard .pc-front')?.dataset.printState==='full');
  const afterRetry=await save(retry);
  assert.equal(afterRetry.draws,beforeRetry.draws);
  assert.deepEqual(afterRetry.packs,beforeRetry.packs);
  assert.deepEqual(afterRetry.keys,beforeRetry.keys);
  await retry.context().close();

  const interrupted=await start('acgn:1',[captain],'reduce');
  await interrupted.route(denied,route=>route.abort('failed'));
  await interrupted.locator('#baseBatchButton').click();
  await interrupted.locator('#printRetry').waitFor();
  assert(await interrupted.locator('#batchStopButton').isHidden(),'两种图都失败时应在本张结束自动连抽');
  await interrupted.waitForTimeout(1300);
  assert.equal((await save(interrupted)).draws,44);
  assert.equal((await save(interrupted)).packs['acgn:1'],9);
  await interrupted.context().close();

  for(const id of ['bgm-17581','bgm-11337']){
    const rare=await start('acgn:1',[id],'no-preference');
    await tapPack(rare);
    await rare.waitForFunction(()=>document.body.dataset.screen==='result'&&document.querySelector('#personCard')?.classList.contains('hold'));
    const before=await rare.evaluate(()=>{
      const card=document.getElementById('personCard');
      return [card.querySelector('.original-face'),card.querySelector('.pc-preview-image'),document.querySelector('.result-card-actions')]
        .map(el=>getComputedStyle(el).visibility);
    });
    assert.deepEqual(before,['hidden','hidden','hidden'],'稀有卡的图片和操作须同时等到揭晓时点');
    await rare.waitForFunction(()=>{
      const card=document.getElementById('personCard');
      return !card.classList.contains('hold')&&['full','preview'].includes(card.querySelector('.pc-front')?.dataset.printState);
    },null,{timeout:18000});
    assert.equal((await save(rare)).draws,44);
    await rare.context().close();
  }

  const fastCards=['bgm-18365','bgm-175980','bgm-36491'];
  const paced=await start('acgnGame:3',fastCards,'no-preference',true);
  const [pacedHd,pacedThumb]=await displayPaths(paced,fastCards[0]);
  if(pacedHd!==pacedThumb){
    const blocked=new Set((await Promise.all(fastCards.map(id=>displayPaths(paced,id)))).map(paths=>paths[0]));
    let resume;const freeze=new Promise(r=>{resume=r;});
    await paced.route(url=>blocked.has(url.pathname),async route=>{await freeze;await route.continue();});
    try{
      await paced.locator('#baseBatchButton').click();
      await paced.waitForFunction(()=>window.batchReveals.length>=3,null,{timeout:12000});
      const visits=await paced.evaluate(()=>window.batchReveals.slice(0,3));
      assert.deepEqual(visits.map(v=>v.src),await frontPaths(paced,fastCards));
      for(let i=1;i<visits.length;i++)assert(visits[i].at-visits[i-1].at>=1000&&visits[i].at-visits[i-1].at<2200,'普通连抽节奏跳变');
      assert.equal((await save(paced)).draws,44);
    }finally{resume();}
  }
  await paced.context().close();

  const ten=await start('acgn:1',[first],'reduce',true);
  await ten.locator('#baseBatchButton').click();
  await ten.waitForFunction(()=>window.batchReveals.length===10 && !document.querySelector('.cta-row').hidden,
    null,{timeout:45000});
  const finished=await save(ten);
  assert.equal(finished.draws,53);
  assert.equal(finished.packs['acgn:1']??0,0);
  assert.equal(finished.packs['acgnGame:3'],2);
  await ten.locator('#personCard').click();
  await ten.waitForFunction(()=>document.getElementById('personCard').dataset.side==='back');
  console.log('普通包十连、慢加载、失败重试、多卡节奏、翻面、经验结算、中途停止和存档均已通过。');
} finally {
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
