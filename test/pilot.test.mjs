import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pilotCards, pilotWorks } from '../src/data/pilot.js';
import { pilotPrint, pilotThumbnailPath } from '../src/data/pilot-art.js';
import { pilotScores } from '../src/data/pilot-scores.js';
import { installPilotScores } from '../src/data/pilot-score-store.js';
import { cardFaces, composeCard } from '../src/game/card-faces.js';
installPilotScores(pilotScores);
import { giftCodeFor, createGiftCatalog, giftBits, giftFromBits, giftRefusal } from '../src/game/card-gifts.js';
import { flipPilotCard, pilotSources } from '../src/game/pilot-ui.js';
import { currentPackKey, currentTheme, debutVolumes, issuedDebutVolumes, packWeek, pilotScopes, pilotPackKinds } from '../src/game/pilot-packs.js';
import { waveTwoCards } from '../src/data/pilot-wave2.js';
import { waveThreeCards } from '../src/data/pilot-wave3.js';
import { waveFourCards } from '../src/data/pilot-wave4.js';
import { createPackRules } from '../src/game/pack-rules.js';
import { createCatalog } from '../src/game/neptunia-catalog.js';
import { PILOT_ARCHIVE_FORMAT, encodeArchive, decodeArchive } from '../src/game/archive-code.js';
import { createSaveStorage, retireNeptuniaStorage } from '../src/game/save-storage.js';

const rarities = ['N','R','SR','SSR','UR'];
const rules = createPackRules(rarities.map(key=>({key})), undefined, {cards:pilotCards,works:pilotWorks});
// 只对前四批锁定历史分布。实时池每档的权重随人数增加，单卡权重不变。
const firstFour = pilotCards.slice(0,4077);
const countsByTier = cards => rarities.map(tier=>cards.filter(c=>c.rarity===tier).length);
const randomWeights = cards => countsByTier(cards).map((count,i)=>count*[10,7,4,2,1][i]);
const fetchLocal = path => readFileSync(new URL('../'+path, import.meta.url));
// 稀疏检出时成卡 PNG 不在工作区。能读到的对象必须对上清单里的哈希。
// 局部克隆里旧卡的大文件不在本机，禁止按需下载（会写满磁盘）；这些卡只核对工作区与 HEAD 的清单，不能当作字节已验。
const gitEnv = { ...process.env, GIT_NO_LAZY_FETCH: '1' };
function readPrint(rel) {
  const file = new URL('../'+rel, import.meta.url);
  if (existsSync(file)) return readFileSync(file);
  return execFileSync('git', ['cat-file', 'blob', ':'+rel], { maxBuffer: 12 * 1024 * 1024, env: gitEnv });
}
function printsOnHand(rels) {
  const out = execFileSync('git', ['cat-file', '--batch-check=%(objectname)'], {
    input: rels.map(rel => ':'+rel).join('\n')+'\n',
    env: gitEnv, maxBuffer: 4 * 1024 * 1024, encoding: 'utf8'
  });
  const lines = out.split('\n');
  const present = new Set();
  rels.forEach((rel, index) => {
    const line = lines[index] ?? '';
    if (line && !line.includes(' missing')) present.add(rel);
  });
  return present;
}
function publishedPrintSha() {
  const text = execFileSync('git', ['show', 'HEAD:docs/project/design/角色卡资产/资产清单.json'], {
    env: gitEnv, maxBuffer: 80 * 1024 * 1024, encoding: 'utf8'
  });
  const head = JSON.parse(text);
  const sha = new Map();
  for (const row of head.跨作品成卡) {
    sha.set(row.front.文件, row.front.sha256);
    sha.set(row.back.文件, row.back.sha256);
  }
  return sha;
}
const assets = JSON.parse(fetchLocal('docs/project/design/角色卡资产/资产清单.json'));

test('both print faces stay mounted on the same turning surface', () => {
  for(const entry of pilotCards){
    const faces=cardFaces(entry);
    assert.match(faces,/class="pc-turner"/);
    assert.match(faces,/pc-front" aria-hidden="false"/);
    assert.match(faces,/pc-back" aria-hidden="true"/);
    assert.doesNotMatch(faces,/\shidden(?:[\s=>])/);
  }
});

test('a second tap supersedes a flip waiting for a cold image', async () => {
  let decoded;
  const ready=new Promise(resolve=>{decoded=resolve;});
  const face=()=>({attributes:{},setAttribute(name,value){this.attributes[name]=value;}});
  const front=face(), back=face();
  const children={'.pc-front':front,'.pc-back':back,
    '.pc-front img':{complete:true,naturalWidth:1000,naturalHeight:1400},
    '.pc-back img':{complete:false,decode:()=>ready}};
  const turner={dataset:{},querySelector:s=>children[s],getAnimations:()=>[],style:{setProperty(){}}};
  const node={...face(),dataset:{side:'front',name:'样卡'},classList:{contains:()=>false},
    querySelector:()=>turner,contains:t=>t===turner};
  const first=flipPilotCard(node);
  await flipPilotCard(node);
  Object.assign(children['.pc-back img'],{complete:true,naturalWidth:1000,naturalHeight:1400});
  decoded();await first;
  assert.equal(node.dataset.side,'front');
  assert.equal(front.attributes['aria-hidden'],'false');
  assert.equal(back.attributes['aria-hidden'],'true');
  await flipPilotCard(node);
  assert.equal(node.dataset.side,'back');
  assert.equal(node.attributes['aria-pressed'],'true');
});

test('前四批发行快照固定，后续卡号、人物形态和成卡清单随全池核对', () => {
  const byId = new Map(assets.跨作品成卡.map(row => [row.卡号,row]));
  const firstWave = pilotCards.slice(0,500).map(card => {
    const row = byId.get(card.id);
    return [card.id, card.characterId, card.formId, card.works, row.front.sha256, row.back.sha256];
  });
  // 五维复评覆盖全部 4,077 张发行卡（含天赋行，作品片段移到资料页），卡号和正面不变。
  assert.equal(createHash('sha256').update(JSON.stringify(firstWave)).digest('hex'),
    'fd71ca0b2c5af712899537a38d2017a589fe86600ba2bd8bca6b0b73e2d9eaca');
  assert.equal(firstFour.length,4077);
  assert.equal(new Set(pilotCards.map(c=>c.id)).size,pilotCards.length);
  assert.equal(new Set(pilotCards.map(c=>c.characterId+'/'+c.formId)).size,pilotCards.length);
  assert.equal(byId.size,pilotCards.length);
  assert.equal(assets.跨作品成卡.length,pilotCards.length);
  assert.deepEqual(countsByTier(firstFour),[688,1057,1311,776,245]);
  assert.deepEqual(randomWeights(firstFour),[6880,7399,5244,1552,245]);
  for(const [medium,count] of Object.entries({动画:1391,漫画:933,游戏:1393,轻小说:360})){
    assert.equal(firstFour.filter(c=>pilotWorks.find(w=>w.id===c.works[0]).medium===medium).length,count);
  }
  assert.equal(assets.原有工艺样张.length,20);
  assert.equal(assets.海王星发行卡.length,24);
});

test('PNG 成卡尺寸、哈希和原稿与登记一致', async t => {
  const prints=[];
  for (const row of assets.跨作品成卡) {
    const card=pilotCards.find(c=>c.id===row.卡号);
    assert.equal(card.bgmId,row.人物主编号);
    assert.equal(row.稀有度,card.rarity);
    assert.ok(card.art.kind);
    assert.equal(row.素材类型,card.art.kind);
    assert.equal(row.成卡版本 ?? 1,card.printRevision ?? 1);
    assert.equal(row.未裁原图SHA256,card.art.sha256);
    for (const side of ['front','back']) {
      assert.equal(row[side].文件,'assets/card-prints/'+card.id+'/'+side+'.png');
      prints.push(row[side]);
    }
  }
  const onHand = printsOnHand(prints.map(print => print.文件));
  const published = publishedPrintSha();
  const readable = prints.filter(print => existsSync(new URL('../'+print.文件, import.meta.url)) || onHand.has(print.文件));
  const readablePaths = new Set(readable.map(print => print.文件));
  for (const print of prints) {
    if (readablePaths.has(print.文件)) continue;
    assert.equal(published.get(print.文件), print.sha256, print.文件);
  }
  for (let i=0;i<readable.length;i+=16) {
    await Promise.all(readable.slice(i,i+16).map(async print=>{
      const bytes=await readPrint(print.文件);
      assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[1000,1400],print.文件);
      assert.equal(createHash('sha256').update(bytes).digest('hex'),print.sha256,print.文件);
    }));
  }
  t.diagnostic('PNG 尺寸与哈希核验 ' + readable.length + ' 个，稀疏检出仅核对 HEAD 清单 ' + (prints.length-readable.length) + ' 个');
  const old = assets.跨作品成卡.filter(r=>r.制作来源==='双面成卡');
  assert.deepEqual(old.map(r=>r.front.sha256),[
    'abb8265728f37b6765207bc36044492f1a22a27efd407fc96a0a38349a7c00dd',
    '2e989da5048c2efe12f83893ffa96ec2d6ae11f56ef0e397cb9687f3997f347a',
  ]);
  const original = fetchLocal('docs/project/design/角色卡资产/千寻与镜音铃双面原稿.png');
  assert.equal(createHash('sha256').update(original).digest('hex'),'4f05e32b5f442a71b4ed8259f36c306c86b5ac23583835c0089dd0a8357a8b02');
});

test('each scored dossier plots six axes in print order and exposes the same numbers to the player', () => {
  const axes = ['战力','智略','共情','人气','幸运','魅力'];
  assert.deepEqual(Object.keys(pilotScores).sort(),pilotCards.map(card => card.id).sort());
  assert.equal(pilotScores['bgm-8258'].智略,66); // 2026-12-17 五维复评原分
  assert.equal(pilotScores['bgm-23425'].智略,91); // 第八批复评后白的智略原分
  for (const card of pilotCards) {
    const scores = pilotScores[card.id];
    const work = pilotWorks.find(entry => entry.id === card.works[0]);
    const proof = composeCard(card,work,'');
    if (card.printWorkLabel) {
      assert.ok(proof.includes('<span class="work-label">'+card.printWorkLabel+'</span>'));
      assert.ok(proof.includes('<span class="observation">'+card.printWorkLabel+' · '));
    }
    const points = proof.match(/class="score-shape" points="([^"]+)"/)[1].split(' ');
    const names = [...proof.matchAll(/class="axis-name">([^<]+)/g)].map(match => match[1]);
    const labels = [...proof.matchAll(/class="axis-value">([^<]+)/g)].map(match => match[1]);
    assert.deepEqual(names,axes);
    assert.equal(scores.人气.toFixed(2),card.popularity.toFixed(2));
    assert.deepEqual(labels,axes.map(axis => axis === '人气' ? scores[axis].toFixed(2) : String(scores[axis])));
    const spokes = [...proof.matchAll(/<line x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)"/g)];
    assert.equal(spokes.length,6);
    assert.equal(points.length,6);
    axes.forEach((axis,i) => {
      const [x,y] = points[i].split(',').map(Number);
      const [cx,cy,vx,vy] = spokes[i].slice(1).map(Number);
      assert.ok(Math.abs(x - cx - (vx - cx) * scores[axis] / 100) < 1e-8);
      assert.ok(Math.abs(y - cy - (vy - cy) * scores[axis] / 100) < 1e-8);
    });
    const description = axes.map((axis,i) => axis + ' ' + labels[i]).join('，');
    assert.ok(cardFaces(card).includes(description));
    assert.ok(pilotSources(card).includes(description));
  }
});

test('第四批 246 张高档卡更新工艺后，卡号、人物形态、评分作品、档位和卡背保持原样', () => {
  const byId = new Map(assets.跨作品成卡.map(row => [row.卡号, row]));
  const high = waveFourCards.filter(c => c.rarity === 'SSR' || c.rarity === 'UR');
  assert.deepEqual(countsByTier(high), [0,0,0,187,59]);
  // 64a81483 的发行快照，正面和成卡版本随工艺调整；复评卡背更新到评分第八批。
  const snapshot = high.map(c => [c.id, c.characterId, c.formId, c.works, c.rarity, byId.get(c.id).back.sha256]);
  assert.equal(createHash('sha256').update(JSON.stringify(snapshot)).digest('hex'),
    '8b28ade3be08f287f3f16a9fb1d47f92d7f6bf51a5936025ecd7b90ca7323f0f');
  for (const card of high) {
    const {id, printRevision} = card;
    assert.ok(printRevision >= 2, id);
    assert.equal(byId.get(id).成卡版本, printRevision, id);
    const url = './assets/card-prints/' + id + '/front.png?v=' + printRevision;
    assert.equal(pilotPrint(id, 'front', printRevision), url);
    assert.equal(pilotThumbnailPath(id, printRevision), url);
  }
});

test('both Symphonia reprints keep their card paths and load the new illustrated edition', () => {
  for (const [id,rarity] of [['bgm-17581','SSR'],['bgm-11337','UR']]) {
    const card=pilotCards.find(c=>c.id===id);
    assert.equal(card.formId,'base');
    assert.equal(card.rarity,rarity);
    assert.equal(card.art.kind,'官方角色立绘');
    assert.ok(card.printRevision>=2);
    for(const side of ['front','back']) {
      const path=pilotPrint(card.id,side,card.printRevision);
      assert.equal(path,'./assets/card-prints/'+id+'/'+side+'.png?v='+card.printRevision);
    }
  }
  assert.equal(pilotPrint('bgm-13299'),'./assets/card-prints/bgm-13299/front.png');
});

test('three entrances offer seventeen packs and all choices draw eligible prints', () => {
  const recipes=pilotPackKinds();
  assert.deepEqual(pilotScopes.map(s=>s.name),['常驻','本期','收藏']);
  assert.deepEqual(pilotScopes.map(s=>s.variants.length),[11,2,4]);
  assert.equal(Object.keys(recipes).length,17);
  assert.deepEqual(pilotScopes.flatMap(s=>s.variants).sort(),Object.keys(recipes).sort());
  assert.deepEqual(rules.eligibleWeights('acgn:1'),randomWeights(pilotCards));
  assert.deepEqual(rules.packTiers('acgnSSR:1'),['SSR']);
  assert.deepEqual(rules.packTiers('acgnPremium:1'),['SSR','UR']);
  assert.deepEqual(rules.packTiers('acgnNovelRare:3'),['R','SR','SSR','UR']);
  assert.equal(recipes.acgnTen.size,10);
  for (const [id,recipe] of Object.entries(recipes)) {
    const key=currentPackKey(recipe),weights=rules.eligibleWeights(key);
    assert(rules.validPack(key));
    for(let i=0;i<100;i++) {
      const c=rules.drawCharacter(key,weights,()=>(i+.5)/100);
      assert(weights[rarities.indexOf(c.rarity)]>0);
      if(recipe.medium)assert(c.works.some(w=>pilotWorks.find(s=>s.id===w).medium===recipe.medium));
    }
  }
});

test('new and archived debut packs retain their own edition and full issuing roster',()=>{
  const covered={w2:[],w3:[]};
  assert.equal(debutVolumes.length,3);
  assert.equal(issuedDebutVolumes.length,13);
  for(const group of issuedDebutVolumes){
    const key=currentPackKey(rules.packKind('acgnDebut'),group.edition);
    assert(rules.validPack(key));
    assert.equal(rules.packKind(key).name,'新卡实装');
    const members=rules.eligibleCards(key);
    assert.equal(members.length,200);
    assert.deepEqual(rarities.map(r=>members.filter(c=>c.rarity===r).length),[34,52,64,38,12]);
    const season=group.edition.slice(0,2);
    covered[season].push(...members.map(c=>c.id));
    const issuingRoster=pilotCards.slice(0,season==='w2'?2500:3100).map(c=>c.id).sort();
    for (const slot of [1,2]) {
      assert.deepEqual(rules.eligibleCards(key,slot).map(c=>c.id).sort(),issuingRoster);
    }
  }
  assert.deepEqual(covered.w2.sort(),waveTwoCards.map(c=>c.id).sort());
  assert.deepEqual(covered.w3.sort(),waveThreeCards.map(c=>c.id).sort());
  for(const bad of ['acgnDebut:3','acgnDebut:3:w2K','acgnDebut:5:w2A','acgnTheme:3:missing','acgnComplete:5','acgn:1:extra'])
    assert.equal(rules.validPack(bad),false,bad);
});

test('Beijing Monday rotates the shop while an issued theme retains its actual card list',()=>{
  const start=Date.UTC(2026,11,6,16),week=7*86400000;
  assert.equal(packWeek(start+week-1),0);
  assert.equal(packWeek(start+week),1);
  const old=currentPackKey(rules.packKind('acgnTheme'),undefined,start);
  for(const [n,count] of [[0,555],[1,573],[2,172]]){
    const now=start+n*week, theme=currentTheme(now);
    const key=currentPackKey(rules.packKind('acgnTheme'),undefined,now);
    const expected=pilotCards.slice(0,2500).filter(c=>pilotScores[c.id][theme.axis]>=theme.minimum).map(c=>c.id).sort();
    for(const slot of [0,1,2])assert.deepEqual(rules.eligibleCards(key,slot).map(c=>c.id).sort(),expected);
    assert.equal(expected.length,count);
    assert(rules.validPack(old));
    assert.equal(rules.packKind(old).name,'头脑派集合！');
  }
});

test('completion first rolls a normal tier then prefers a missing card in that tier only',()=>{
  const key='acgnComplete:3',weights=[0,0,1,0,0],sr=rules.eligibleCards(key).filter(c=>c.rarity==='SR');
  const owned=new Set(sr.slice(0,-1).map(c=>c.id));
  assert.deepEqual(rules.eligibleWeights(key),rules.eligibleWeights('acgn:1'));
  assert.equal(rules.drawCharacter(key,weights,()=>0,0,owned),sr.at(-1));
  assert.equal(rules.drawCharacter(key,weights,()=>0,1,owned),sr[0]);
  owned.add(sr.at(-1).id);
  assert.equal(rules.drawCharacter(key,weights,()=>0,0,owned),sr[0]);
});

test('previously issued work packs still use their own pool without being offered again', () => {
  for(const [id,work] of [['acgnTales','1557'],['acgnClass','48620']]) {
    const cards = pilotCards.filter(c=>c.works.includes(work));
    assert.equal(rules.hasPackKind(id),true);
    assert.equal(Object.hasOwn(rules.PACK_KINDS,id),false);
    for(const size of [3,5]) {
      const key=id+':'+size;
      assert.equal(rules.packKind(key).work,work);
      assert.equal(rules.packCards(key),size);
      const weights=rules.eligibleWeights(key);
      assert.deepEqual(weights,randomWeights(cards));
      assert.deepEqual(rules.packTiers(key),rarities.filter(tier=>cards.some(c=>c.rarity===tier)));
      for(const random of [0,.25,.5,.9,.9999]) {
        assert.ok(rules.drawCharacter(key,weights,()=>random).works.includes(work));
      }
    }
  }
  const historical=createPackRules(rarities.map(key=>({key})), undefined, {cards:firstFour,works:pilotWorks});
  assert.deepEqual(historical.eligibleWeights('acgnTales:3'),[10,7,4,2,1]);
  assert.deepEqual(historical.packTiers('acgnClass:5'),['N','R','SR','SSR']);
  assert.equal(rules.hasPackKind('unknown'),false);
});

test('same-name cards stay distinct, one card lights up each associated work once', () => {
  const catalog=createCatalog(pilotCards,pilotWorks,{});
  const ids=pilotCards.map(c=>c.id);
  const match=catalog.searchCards(ids,new Set(),{query:'白',tier:null,sort:'name'});
  const namesakes = cards => cards.filter(c=>c.name==='白').map(c=>c.bgmId).sort();
  assert.deepEqual(namesakes(firstFour),['23425','26567','8258']);
  assert.deepEqual(namesakes(match),namesakes(pilotCards));
  const byWork=catalog.searchCards(ids,new Set(),{query:'309303',tier:null});
  const workIds = cards => cards.filter(c=>c.works.includes('309303')).map(c=>c.id).sort();
  assert.equal(workIds(firstFour).length,10);
  assert.deepEqual(byWork.map(c=>c.id).sort(),workIds(pilotCards));
  assert.ok(byWork.some(card=>card.id==='bgm-10452'));
  assert.ok(byWork.every(card=>card.works.includes('309303')));
  for(const work of ['1667','309303']) assert.equal(catalog.cardsByWork.get(work).filter(c=>c.id==='bgm-10452').length,1);
});

test('binder sorts on printed values in either direction before pagination and puts unscored cards last', () => {
  const missing = {...pilotCards[0], id:'without-scores'};
  const catalog = createCatalog([...pilotCards,missing],pilotWorks,{},pilotScores);
  const keys = [...pilotCards.map(c=>c.id),missing.id];
  const filter = {query:'',tier:null};
  for(const axis of ['战力','智略','共情','魅力','幸运','人气']){
    for(const direction of ['asc','desc']){
      const rows = catalog.searchCards(keys,new Set(),{...filter,sort:axis,direction});
      assert.equal(rows.at(-1).id,missing.id);
      const values = rows.slice(0,-1).map(c=>pilotScores[c.id][axis]);
      assert.deepEqual(values,values.slice().sort((a,b)=>direction==='asc'?a-b:b-a));
    }
  }
  const options={query:'白',tier:null,sort:'智略',favoritesOnly:true};
  const fav=new Set(['bgm-8258','bgm-23425']);
  assert.deepEqual(catalog.searchCards(keys,fav,options).map(c=>c.id),['bgm-23425','bgm-8258']);
  assert.deepEqual(catalog.searchCards(keys,fav,{...options,direction:'asc'}).map(c=>c.id),[...fav]);
  assert.deepEqual(catalog.searchCards(keys,fav,{...filter,sort:'recent',direction:'asc'}).map(c=>c.id),keys);
});

test('gift codes and image marks identify the same permanent print across reorders, reprints and forms', () => {
  const card=pilotCards.find(c=>c.id==='bgm-13299');
  const form={...card,id:card.id+'-other',formId:'other'};
  const read=createGiftCatalog([form,...pilotCards].reverse());
  const code=giftCodeFor(card);
  assert.equal(code,'ACG1-JHS9W-UJQK7-GNX4G-FQHV4-WLMM8');
  assert.equal(giftCodeFor({...card,name:'千',printRevision:99}),code);
  for(const c of [form,...pilotCards]){
    const given=giftCodeFor(c);
    assert.equal(read(giftFromBits(giftBits(given))),c);
    assert.equal(read(given.toLowerCase().replaceAll('-',' ')),c);
  }
  assert.equal(read('NEP1.'+code),undefined);
  assert.equal(read(code.slice(0,-1)+'9'),undefined);
  const day='2026-12-06',next='2026-12-07';
  const save={keys:[],level:{lv:3},giftDay:{day,count:3}};
  assert.equal(giftRefusal(save,card,day),'今日礼物已领完');
  assert.equal(giftRefusal(save,card,next),'');
  assert.equal(giftRefusal({...save,keys:[card.id]},card,next),'已拥有这张卡');
  assert.match(giftRefusal({...save,level:{lv:2}},card,next),/3 级/);
});

test('a second tab cannot overwrite a received card or its daily allowance with an older save', t => {
  const entries=new Map();
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>entries.get(key)??null,setItem:(key,value)=>entries.set(key,value)
  }});
  t.after(()=>{if(original)Object.defineProperty(globalThis,'localStorage',original);else delete globalThis.localStorage;});
  const tab=()=>createSaveStorage('pilot',raw=>raw,()=>({keys:[]}),true);
  const a=tab(),b=tab();
  const before=a.load();b.load();
  const claimed={keys:['bgm-8258'],giftDay:{day:'2026-12-06',count:1}};
  a.write(claimed);
  assert.throws(()=>b.write(before),{name:'InvalidStateError'});
  assert.deepEqual(b.load(),claimed);
  b.write({...claimed,favorites:claimed.keys});
  assert.deepEqual(a.load().favorites,claimed.keys);
});

test('pilot saves preserve a pending sequence, legacy IDs and favorites', async () => {
  const save={keys:['purple-sister','bgm-13299'],favorites:['bgm-13299'],shards:50,pending:{pack:'acgnTales:3',cards:['bgm-11337'],rest:[{key:'bgm-72574'},{key:'bgm-11337'}]}};
  const code=await encodeArchive(save,PILOT_ARCHIVE_FORMAT);
  assert.match(code,/^ACGN1\./);
  const restored=await decodeArchive(code);
  assert.equal(restored.format,PILOT_ARCHIVE_FORMAT);
  assert.deepEqual(restored.save,save);
  await assert.rejects(decodeArchive(code.slice(0,-1)+(code.endsWith('f')?'0':'f')),/Damaged/);
});

test('standalone pilot contains only pilot packs and cards', () => {
  const only=createPackRules(rarities.map(key=>({key})),undefined,{cards:pilotCards,works:pilotWorks,only:true});
  assert.deepEqual(Object.keys(only.PACK_KINDS).sort(),Object.keys(pilotPackKinds()).sort());
  assert.deepEqual(only.eligibleWeights('acgn:1'),randomWeights(pilotCards));
  assert.equal(only.packKind('base:1'),only.PACK_KINDS.acgn);
  assert.equal(only.packKind('base:1').id,'acgn');
  for (const id of Object.keys(only.PACK_KINDS)) {
    assert.equal(only.packKind(id+':'+only.PACK_KINDS[id].size).id,id);
    const weights=only.eligibleWeights(id);
    if (weights.some(Boolean)) assert.ok(pilotCards.includes(only.drawCharacter(id,weights)));
  }
});

test('retiring the old site clears its primary, backup and damaged saves while retaining pilot progress', () => {
  const old=['neptunia-community-v1','neptunia-community-v1-backup','neptunia-community-v1-damaged','neptunia-community-lang'];
  const entries=new Map([...old,'acgn-first-test-v1','acgn-first-test-v1-backup','other-app'].map(key=>[key,'saved']));
  const events={};
  retireNeptuniaStorage({
    localStorage:{removeItem:key=>entries.delete(key)},
    addEventListener:(name,fn)=>{events[name]=fn;},
  });
  assert.deepEqual([...entries.keys()],['acgn-first-test-v1','acgn-first-test-v1-backup','other-app']);
  entries.set(old[0],'older tab');
  events.storage({key:old[0],newValue:'older tab'});
  assert.equal(entries.has(old[0]),false);
  assert.equal(entries.get('acgn-first-test-v1'),'saved');
});
