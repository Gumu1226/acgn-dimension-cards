import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { createStaticServer } from './serve.mjs';
import { decodeArchive, encodeArchive, PILOT_ARCHIVE_FORMAT } from '../src/game/archive-code.js';
import { exchangeDay, exchangeResetsAt, supplyHour, hourResetsAt } from '../src/game/pilot-market.js';
import { pilotScopes } from '../src/game/pilot-packs.js';

const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const target=process.argv.find(arg=>/^https?:/.test(arg));
const server=target?null:createStaticServer();
if(server)await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url=target||'http://127.0.0.1:'+server.address().port+'/?pool=pilot';
const monday=Date.UTC(2026,11,7,12,2),msDay=86400000;
const packed=['acgn:1','acgnRare:3','acgnTen:10','acgnStar:1','acgnSSR:1','acgnPremium:1','acgnAnime:5','acgnAnimeRare:3',
  'acgnManga:3','acgnMangaRare:3','acgnGame:5','acgnGameRare:3','acgnNovel:3','acgnNovelRare:3','acgnTales:3','acgnClass:5'];
const legacy=process.env.ACGN_TEST_ARCHIVE?readFileSync(process.env.ACGN_TEST_ARCHIVE,'utf8').trim():await encodeArchive({
  keys:['bgm-13299'],favorites:['bgm-13299'],shards:741,draws:79,level:{lv:23,charge:3},chests:2,packs:Object.fromEntries(packed.map(k=>[k,2])),
  currentPack:'acgnTales:3',pending:{pack:'acgnTales:3',cards:['bgm-72574'],rest:[{key:'bgm-72575'},{key:'bgm-72576'}]},
  parked:{'acgn:1':{pack:'acgn:1',cards:['bgm-13299'],rest:[]}},baseLimited:true,guideSeen:true,sound:false
},PILOT_ARCHIVE_FORMAT);
const expected=(await decodeArchive(legacy)).save;
const browser=process.env.PLAYWRIGHT_BROWSER==='webkit'?await webkit.launch():await chromium.launch({channel:'chrome'});
try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(url.startsWith('https://')?160000:18000);
  await p.addLocatorHandler(p.locator('#levelDialog:not([hidden]) #levelDialogOk'),btn=>btn.click());
  await p.clock.setFixedTime(new Date(monday));
  await p.goto(url,{waitUntil:'commit'});await p.locator('#homePackName').waitFor();
  const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('acgn-first-test-v1')));
  const waitSave=(predicate,arg)=>p.waitForFunction(predicate,arg);
  const modalClosed=()=>p.locator('#dialog').waitFor({state:'hidden'});
  async function importSave(text){
    const entry=p.locator('#archiveButton:visible, #pilotArchive:visible').first();await entry.click();
    await p.locator('[data-archive-action="paste"]').click();
    await p.locator('#archiveText').fill(text);await p.locator('#archiveRead').click();
    await Promise.all([p.waitForEvent('domcontentloaded'),p.locator('#archiveConfirm').click()]);
    await p.waitForFunction(()=>!!document.querySelector('#levelNum')?.textContent);
  }
  async function openGuide(id){await p.locator('[data-guide-entry="'+id+'"]').click();}
  async function close(){await p.locator('#dialogClose').click();await modalClosed();}
  assert.equal(await p.locator('#pilotPacks').count(),0);
  await importSave(legacy);
  let s=await save();for(const k of ['packs','keys','favorites','shards','draws','currentPack','chests'])assert.deepEqual(s[k],expected[k],k);
  assert.equal(s.pending.cards[0],expected.pending.cards[0]);
  await p.locator('#homePackInfo').click();assert.match(await p.locator('#dialogTitle').innerText(),/仙乐传说/);await close();
  const rail=p.locator('#tray');
  assert.equal(await p.locator('#openBag,#bagHead').count(),0);
  assert.equal(await rail.locator('[data-pack]').count(),Object.keys(expected.packs).length);
  assert.equal(await rail.locator('[aria-pressed="true"]').getAttribute('data-pack'),expected.currentPack);
  assert(await rail.evaluate(el=>el.scrollWidth>el.clientWidth));
  const lastSlot=rail.locator('[data-pack]').last();await lastSlot.scrollIntoViewIfNeeded();await lastSlot.click();
  assert.equal(await lastSlot.getAttribute('aria-pressed'),'true');assert(await rail.evaluate(el=>el.scrollLeft>0));
  await rail.locator('[data-pack="acgnGame:5"]').click();
  s=await save();assert.deepEqual(s.packs,expected.packs);assert.equal(s.parked['acgnTales:3'].cards[0],expected.pending.cards[0]);
  await rail.locator('[data-pack="acgnTales:3"]').click();
  const reveal=await p.locator('#pouch').evaluate(b=>{b.click();return JSON.parse(localStorage.getItem('acgn-first-test-v1')).pending;});
  assert.deepEqual([...reveal.cards,...reveal.rest.map(x=>x.key)],['bgm-72574','bgm-72575','bgm-72576']);
  await waitSave(n=>JSON.parse(localStorage.getItem('acgn-first-test-v1')).draws===n,expected.draws+1);
  assert.equal((await save()).completionReward.played,exchangeDay(monday));
  console.log('全部旧库存、滑到末端选包、暂存卡序与真实拆包通过');

  const seed={...expected,packs:{},currentPack:'acgn:1',pending:null,parked:{},shards:180,weeklyPacks:{played:0,claimed:0},completionReward:{played:exchangeDay(monday),claimed:null},
    market:{slot:'15m#'+Math.floor(monday/900000),offers:['acgnGame:5','acgnManga:5','acgnAnime:3','acgnStar:1','acgnNovelRare:3','acgnSSR:1'],
      claimed:[1],goldClaimLevel:10,baseAt:0,exchange:{day:exchangeDay(monday),offers:['acgnPremium:1','acgnMangaRare:3','acgnTen:10','acgnStar:1']}}};
  await p.reload({waitUntil:'domcontentloaded'});await importSave(await encodeArchive(seed,PILOT_ARCHIVE_FORMAT));
  await p.locator('#emptyToMarket').click();
  const rewardPanels=p.locator('#marketSupply .pc-supply-list > .pc-reward');
  await rewardPanels.first().waitFor();
  assert.deepEqual(await rewardPanels.locator('.offer-name').allTextContents(),['新卡实装','头脑派集合！','图鉴补完计划']);
  for(const panel of await rewardPanels.all()){
    assert(await panel.isVisible());assert.equal(await panel.evaluate(el=>getComputedStyle(el).borderWidth),'1px');
  }
  assert.equal(await p.locator('#supplyTabs,[data-supply-view],[data-free],[data-base]').count(),0);
  assert.equal(await p.locator('#marketButton .entry-badge').innerText(),'7');
  const bundle=p.locator('#supplyOffer [data-supply]'),theme=p.locator('#themeOffer [data-supply]');
  assert(await theme.isDisabled());assert.equal(await theme.innerText(),'今日未供货');
  assert(await p.locator('#marketGrid [data-stock-key="acgnSSR:1"]').isEnabled());
  assert.equal(await p.locator('#marketGrid [data-claim]').count(),6);assert.equal(await p.locator('[data-exchange]').count(),4);
  assert(await p.locator('[data-claim="1"]').isDisabled());
  const covers=new Set();
  for(const scope of pilotScopes){
    await openGuide(scope.id);const tiles=p.locator('[data-guide-kind]');assert.equal(await tiles.count(),scope.variants.length);
    for(const art of await tiles.locator('canvas').evaluateAll(nodes=>nodes.map(n=>n.toDataURL())))covers.add(art);
    assert.equal(await p.locator('#dialog [data-claim],#dialog [data-supply],#dialog [data-pilot-pack]').count(),0);
    await close();
  }
  assert.equal(covers.size,17);assert.deepEqual((await save()).packs,{});
  await openGuide('standard');
  const game=p.locator('[data-guide-kind="acgnGame"]');await game.locator('[data-market-jump="shelf"]').click();
  await modalClosed();assert.deepEqual((await save()).packs,{});assert(await p.locator('#marketGrid .pc-stock-focus [data-stock-key="acgnGame:5"]').count());
  await p.locator('[data-stock-key="acgnGame:5"]').click();await waitSave(()=>JSON.parse(localStorage.getItem('acgn-first-test-v1')).packs['acgnGame:5']===1);
  assert(await p.locator('[data-stock-key="acgnGame:5"]').isDisabled());

  await openGuide('collection');await p.locator('[data-guide-kind="acgnPremium"] [data-market-jump="exchange"]').click();
  await modalClosed();assert.equal((await save()).shards,180);await p.locator('[data-exchange="acgnPremium:1"]').click();
  await close();assert.equal((await save()).shards,180);
  await p.locator('[data-exchange="acgnPremium:1"]').click();await p.locator('#marketConfirmBuy').click();
  await modalClosed();s=await save();assert.equal(s.shards,60);assert.equal(s.packs['acgnPremium:1'],1);
  await openGuide('collection');await p.locator('[data-guide-kind="acgnPremium"] [data-owned-use]').click();await modalClosed();
  assert.equal((await save()).currentPack,'acgnPremium:1');assert.equal((await save()).packs['acgnPremium:1'],1);

  await p.locator('#marketButton').click();await openGuide('current');await p.locator('#pcVolume').selectOption('w2J');
  await p.locator('[data-guide-kind="acgnDebut"] [data-pack-info]').last().click();
  assert.match(await p.locator('[data-pool-count]').innerText(),/200 张/);
  await p.locator('[data-pool-slot="1"]').click();assert.match(await p.locator('[data-pool-count]').innerText(),/2500 张/);
  await p.locator('[data-pool-search]').fill('千寻');assert.match(await p.locator('.pc-pool-list').innerText(),/千寻/);
  await p.locator('#dialog [data-market-jump="debut"]').click();await modalClosed();
  assert.equal(await p.locator('#supplyVolume').inputValue(),'w2J');assert(!(await save()).packs['acgnDebut:3:w2J']);
  const hasLocks=await p.evaluate(()=>!!navigator.locks);
  if(hasLocks){
    await p.evaluate(()=>{navigator.locks.request('acgn-first-test-v1-exchange',()=>new Promise(resolve=>{window.releaseTestClaim=resolve;}));});
    await p.waitForFunction(()=>!!window.releaseTestClaim);
  }
  await bundle.click();
  if(hasLocks){
    await p.locator('#supplyVolume').selectOption('w2B');
    await p.evaluate(()=>window.releaseTestClaim());
  }
  await waitSave(()=>!!JSON.parse(localStorage.getItem('acgn-first-test-v1')).packs['acgnDebut:3:w2J']);
  assert(await bundle.isDisabled());assert(await p.locator('#supplyVolume').isEnabled());
  await p.locator('#supplyVolume').selectOption('w2B');
  assert.equal(await bundle.getAttribute('data-supply'),'acgnDebut:3:w2B');
  assert.match(await bundle.innerText(),/J 组/);
  await p.locator('[data-supply-pool]').click();assert.match(await p.locator('[data-pool-count]').innerText(),/200 张/);
  assert.match(await p.locator('.pc-pack-preview').innerText(),/B 组/);await close();
  await p.locator('[data-completion]').click();await waitSave(()=>JSON.parse(localStorage.getItem('acgn-first-test-v1')).packs['acgnComplete:3']===1);
  assert(await p.locator('[data-completion]').isDisabled());
  await p.locator('#archiveButton').click();await p.locator('[data-archive-action="export"]').click();
  await p.waitForFunction(()=>document.querySelector('#archiveText')?.value.startsWith('ACGN1.'));
  const roundtrip=await p.locator('#archiveText').inputValue();await close();await importSave(roundtrip);
  await p.locator('#marketButton').click();assert(await bundle.isDisabled());
  assert.equal(await p.locator('#supplyVolume').inputValue(),'w2J');assert(await p.locator('[data-completion]').isDisabled());
  const nextHour=hourResetsAt(monday);
  await p.clock.setFixedTime(new Date(nextHour-1));assert(await bundle.isDisabled());
  await p.clock.setFixedTime(new Date(nextHour));
  await p.locator('#supplyOffer [data-supply]:enabled').waitFor();await p.locator('#supplyVolume').selectOption('w2B');
  await bundle.click();await waitSave(()=>JSON.parse(localStorage.getItem('acgn-first-test-v1')).packs['acgnDebut:3:w2B']===1);
  assert(await p.locator('[data-completion]').isDisabled());
  const midnight=exchangeResetsAt(monday);
  await p.clock.setFixedTime(new Date(midnight));await p.locator('#themeOffer [data-supply]:enabled').waitFor();
  assert(await p.locator('[data-completion]').isDisabled());assert.match(await p.locator('[data-completion]').innerText(),/待开包/);
  await openGuide('current');await p.locator('[data-guide-kind="acgnTheme"] [data-market-jump="theme"]').click();
  await modalClosed();assert(await p.locator('#themeOffer').evaluate(el=>el.classList.contains('pc-stock-focus')));
  await theme.click();
  await waitSave(()=>JSON.parse(localStorage.getItem('acgn-first-test-v1')).packs['acgnTheme:3:mind1']===1);
  assert(await theme.isDisabled());assert(await bundle.isEnabled());
  s=await save();assert.equal(s.packs['acgnDebut:3:w2J'],1);
  assert.deepEqual(s.favorites,expected.favorites);assert.equal(s.shards,60);
  if(!process.argv.includes('--smoke')){
    const last=monday+2*msDay;await p.clock.setFixedTime(new Date(last));
    await p.locator('#supplyVolume').waitFor();await p.locator('#supplyVolume').selectOption('w2A');
    const beforeRace=await save(),other=await ctx.newPage();
    await other.clock.setFixedTime(new Date(last));await other.goto(url,{waitUntil:'domcontentloaded'});await other.locator('#marketButton').click();
    await other.locator('#supplyVolume').selectOption('w2E');
    await Promise.all([bundle.click(),other.locator('#supplyOffer [data-supply]').click()]);
    await waitSave(hour=>JSON.parse(localStorage.getItem('acgn-first-test-v1')).market.debutReceipt?.hour===hour,supplyHour(last));
    const final=await save(),sum=x=>Object.values(x.packs).reduce((a,b)=>a+b,0);
    assert.equal(sum(final),sum(beforeRace)+1);
    assert(['acgnDebut:3:w2A','acgnDebut:3:w2E'].includes(final.market.debutReceipt.key));
    await other.close();
  }
  assert.deepEqual(errors,[]);
  console.log('通过三块直排、主题货架定位、星屑兑换、分组名单、整点供货、每日补完及 ACGN1 往返。');
}finally{await browser.close();if(server)await new Promise(resolve=>server.close(resolve));}
