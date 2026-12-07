import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { createStaticServer } from './serve.mjs';
import { decodeArchive, encodeArchive, PILOT_ARCHIVE_FORMAT } from '../src/game/archive-code.js';
import { pilotCards, pilotWorks } from '../src/data/pilot.js';
import { createPackRules } from '../src/game/pack-rules.js';
import { currentPackKey, pilotScopes } from '../src/game/pilot-packs.js';

const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const remote=process.argv.find(value=>/^https?:/.test(value));
const quick=process.argv.includes('--smoke');
const server=remote?null:createStaticServer();
if(server)await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url=remote||'http://127.0.0.1:'+server.address().port+'/?pool=pilot';
const weekOne=Date.UTC(2026,11,7,12),weekMs=7*86400000;
const rules=createPackRules(['N','R','SR','SSR','UR'].map(key=>({key})),undefined,{only:true,cards:pilotCards,works:pilotWorks});
const ids=Object.keys(rules.PACK_KINDS).filter(id=>!['acgnDebut','acgnTheme','acgnComplete'].includes(id));
const originalKeys=ids.map(id=>id+':'+rules.packKind(id).size);
const archive=process.env.ACGN_TEST_ARCHIVE?readFileSync(process.env.ACGN_TEST_ARCHIVE,'utf8').trim():await encodeArchive({
  keys:['bgm-13299'],favorites:['bgm-13299'],draws:79,shards:741,level:{lv:23,charge:3},chests:2,
  baseLimited:true,guideSeen:true,sound:false,packs:Object.fromEntries([...originalKeys,'acgnTales:3','acgnClass:5'].map(key=>[key,2])),
  currentPack:'acgnTales:3',pending:{pack:'acgnTales:3',cards:['bgm-72574'],rest:[{key:'bgm-72575'},{key:'bgm-72576'}]},
  parked:{'acgn:1':{pack:'acgn:1',cards:['bgm-13299'],rest:[]}},
},PILOT_ARCHIVE_FORMAT);
const browser=process.env.PLAYWRIGHT_BROWSER==='webkit'?await webkit.launch():await chromium.launch({channel:'chrome'});
try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  page.setDefaultTimeout(url.startsWith('https://')?150000:20000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addLocatorHandler(page.locator('#levelDialog:not([hidden]) #levelDialogOk'),button=>button.click());
  await page.clock.setFixedTime(new Date(weekOne));
  await page.addInitScript(()=>{
    if(!localStorage.getItem('acgn-first-test-v1'))localStorage.setItem('acgn-first-test-v1',JSON.stringify({
      keys:[],draws:1,guideSeen:true,baseLimited:true,level:{lv:1,charge:0},packs:{'acgn:1':1},sound:false}));
  });
  await page.goto(url,{waitUntil:'commit'});
  const ready=()=>page.waitForFunction(()=>Boolean(document.querySelector('#levelNum')?.textContent));
  const save=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('acgn-first-test-v1')));
  await ready();
  await page.locator('#archiveButton').click();
  await page.locator('[data-archive-action="paste"]').click();
  await page.locator('#archiveText').fill(archive);await page.locator('#archiveRead').click();
  await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#archiveConfirm').click()]);
  await ready();
  const before=await save(), archived=(await decodeArchive(archive)).save;
  for(const field of ['packs','keys','favorites','currentPack','shards','draws','chests'])
    assert.deepEqual(before[field],archived[field],field);
  assert.equal(before.draws,79);assert.equal(before.shards,741);assert.equal(Object.keys(before.packs).length,16);
  assert.deepEqual([...before.pending.cards,...before.pending.rest.map(c=>c.key)],['bgm-72574','bgm-72575','bgm-72576']);
  assert.equal(before.parked['acgn:1'].cards[0],'bgm-13299');
  const openMenu=async scope=>{
    if(!await page.locator('#dialog').isVisible())await page.locator('#pilotPacks').click();
    await page.locator('[data-pilot-scope="'+scope+'"]').click();
  };
  const offer=key=>page.locator('[data-pilot-pack="'+key+'"]');
  async function choose(key){
    await offer(key).click();
    await page.locator('#dialog').waitFor({state:'hidden'});
  }
  const covers=new Set();
  for(const scope of pilotScopes){
    await openMenu(scope.id);
    const shown=await page.locator('.pc-pack-offer').evaluateAll(nodes=>nodes.map(n=>({
      name:n.querySelector('strong').textContent,key:n.querySelector('[data-pilot-pack]').dataset.pilotPack,
      print:n.querySelector('canvas').toDataURL(),spec:n.querySelector('.pc-offer-copy span').textContent
    })));
    assert.equal(shown.length,scope.variants.length);
    for(const item of shown){
      const kind=rules.packKind(item.key);assert.equal(item.name,kind.name);
      assert(item.spec.includes(kind.size+' 张'));assert(item.print.length>1000);covers.add(item.print);
    }
  }
  assert.equal(covers.size,17);
  assert(await offer('acgnComplete:3').isDisabled());
  await page.locator('#dialogClose').click();

  async function tear(key){
    console.log('开包检查',key);
    const pre=await save();
    const pending=await page.locator('#pouch').evaluate(button=>{
      button.click();return JSON.parse(localStorage.getItem('acgn-first-test-v1')).pending;
    });
    assert.equal(pending.pack,key);
    const cards=[...pending.cards,...pending.rest.map(c=>c.key)];assert.equal(cards.length,rules.packCards(key));
    for(const [slot,id] of cards.entries())assert.ok(rules.eligibleCards(key,slot).some(c=>c.id===id),key+' slot '+slot);
    if(rules.packKind(key).id==='acgnComplete'){
      const got=pilotCards.find(c=>c.id===cards[0]);
      const missing=pilotCards.some(c=>c.rarity===got.rarity&&!pre.keys.includes(c.id));
      if(missing)assert.ok(!pre.keys.includes(got.id));
    }
    await page.waitForFunction(n=>JSON.parse(localStorage.getItem('acgn-first-test-v1')).draws===n,pre.draws+1);
    const after=await save();assert.equal(after.packs[key]||0,pre.packs[key]-1);
    for(const id of cards)assert(after.keys.includes(id));
    for(let i=0;i<cards.length;i++){
      const name=pilotCards.find(c=>c.id===cards[i]).name;
      await page.waitForFunction(name=>{
        const front=document.querySelector('#personCard');
        return front?.dataset.name===name&&!front.classList.contains('hold')&&!document.querySelector('#resultView')?.hasAttribute('data-awaiting-card')&&!document.querySelector('#cardStage')?.classList.contains('advancing');
      },name);
      await page.locator('#againButton').click();
    }
    await page.waitForFunction(()=>document.querySelector('#resultView')?.hidden);
  }
  await tear('acgnTales:3');
  await openMenu('current');await page.locator('#pcVolume').selectOption('w2J');
  const debut='acgnDebut:3:w2J';
  await page.locator('[data-pack-info="'+debut+'"]').last().click();
  assert.match(await page.locator('[data-pool-count]').innerText(),/200 张/);
  await page.locator('[data-pool-slot="1"]').click();
  assert.match(await page.locator('[data-pool-count]').innerText(),/2500 张/);
  await page.locator('[data-pack-menu]').click();
  await choose(debut);assert.equal((await save()).currentPack,debut);
  await tear(debut);
  const theme='acgnTheme:3:mind1';
  await openMenu('current');await choose(theme);
  await page.clock.setFixedTime(new Date(weekOne+weekMs));
  await openMenu('current');assert.equal(await offer('acgnTheme:3:empathy1').count(),1);
  await page.locator('#dialogClose').click();await tear(theme); // Last week's sealed pack still opens.
  await openMenu('collection');const completion=offer('acgnComplete:3');
  assert.equal(await completion.getAttribute('data-action'),'weekly');
  await choose('acgnComplete:3');await openMenu('collection');
  assert.equal(await completion.getAttribute('data-action'),'owned');await choose('acgnComplete:3');await tear('acgnComplete:3');
  await openMenu('collection');assert(await completion.isDisabled());await page.locator('#dialogClose').click();
  if(!quick){
    for(const scope of [pilotScopes[0],pilotScopes[2]]){
      for(const id of scope.variants.filter(id=>id!=='acgnComplete')){
        const key=currentPackKey(rules.packKind(id));await openMenu(scope.id);await choose(key);await tear(key);
      }
    }
  }
  const s=await save();assert.deepEqual(s.favorites,before.favorites);assert(s.keys.includes('bgm-13299'));assert.equal(s.packs['acgnClass:5'],before.packs['acgnClass:5']);
  await page.locator('#archiveButton').click();await page.locator('[data-archive-action="export"]').click();
  await page.waitForFunction(()=>document.querySelector('#archiveText')?.value.startsWith('ACGN1.'));
  if(!quick){
    await page.locator('#dialogClose').click();
    const now=weekOne+weekMs;
    const market={slot:'15m#'+Math.floor(now/900000),offers:['acgnGame:3','acgnManga:5','acgnStar:1','acgnAnime:3','acgnNovelRare:3','acgnTen:10'],claimed:[],goldClaimLevel:0,baseAt:0,
      exchange:{day:Math.floor((now+8*3600000)/86400000),offers:['acgnPremium:1','acgnMangaRare:3','acgnTen:10','acgnGameRare:3']}};
    const shopping=await encodeArchive({...archived,packs:{'acgn:1':2},currentPack:'acgn:1',pending:null,parked:{},market},PILOT_ARCHIVE_FORMAT);
    await page.locator('#archiveButton').click();await page.locator('[data-archive-action="paste"]').click();
    await page.locator('#archiveText').fill(shopping);await page.locator('#archiveRead').click();
    await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#archiveConfirm').click()]);await ready();
    for(const [key,action] of [['acgnPremium:1','exchange'],['acgnSSR:1','milestone'],['acgnStar:1','shelf']]){
      await openMenu('collection');assert.equal(await offer(key).getAttribute('data-action'),action);
      await choose(key);
      assert.equal((await save()).packs[key],1);
      await openMenu('collection');assert.equal(await offer(key).getAttribute('data-action'),'owned');
      await choose(key);
      assert.equal((await save()).packs[key],1);
    }
    const checked=await save();assert.equal(checked.shards,621);assert.equal(checked.market.goldClaimLevel,10);assert.deepEqual(checked.market.claimed,[2]);
    await page.locator('#marketButton').click();
    assert.equal(await page.locator('#marketGrid .offer').count(),6);
    assert.equal(await page.locator('[data-exchange]').count(),4);assert(await page.locator('[data-claim="2"]').isDisabled());
  }
  assert.deepEqual(errors,[]);console.log('通过旧档导入导出、17 张唯一封面、三入口、分组、跨周主题、同档补缺与实开卡包。');
}finally{await browser.close();if(server)await new Promise(resolve=>server.close(resolve));}
