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
      const face=card.querySelector('.pc-front img');
      if (document.body.dataset.screen==='result' && face && face!==previous && !card.classList.contains('hold')) {
        visits.push({src:face.dataset.packedPrint || face.getAttribute('src'),tier:card.dataset.tier});
        previous=face;
      }
    }).observe(card,{childList:true,attributes:true});
  });
  return page;
}

try {
  const first='bgm-72574';
  const page=await start('acgn:1',[first],'no-preference');
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  const [firstPrint]=await frontPaths(page,[first]);
  const firstPath=await page.evaluate(src=>new URL(src,document.baseURI).pathname,firstPrint);
  await page.route(url=>url.pathname===firstPath,async route=>{await gate;await route.continue();});
  await page.locator('#baseBatchButton').click();
  await page.locator('#personCard.hold .pc-front img').waitFor({state:'attached',timeout:10000});
  // Hold the image longer than the automatic advance delay.
  await page.waitForTimeout(850);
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
      if (!image.dataset.packedPrint && !/\.webp(?:\?|$)/.test(image.src)) return null;
      await image.decode();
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
  console.log('普通包十连、慢加载、三张动画包、经验结算、停止连抽和存档均已通过。');
} finally {
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
