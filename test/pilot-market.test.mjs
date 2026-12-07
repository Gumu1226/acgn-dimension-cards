import test from 'node:test';
import assert from 'node:assert/strict';
import { pilotPackKinds } from '../src/game/pilot-packs.js';
import { createPilotMarket, completionReady, debutSupply, exchangeDay, exchangeResetsAt, hourResetsAt, marketReceipt, readSupplyReceipts, recentOwned, themeSupply } from '../src/game/pilot-market.js';

const kinds=pilotPackKinds();
const market=createPilotMarket(kinds,()=>true);
const kindOf=key=>kinds[key.split(':')[0]];
const tierOf=key=>kindOf(key).shelf;

test('shelf and exchange draw the tier first and renormalize the available weights',()=>{
  for(const [value,tier] of [[0,'normal'],[.599,'normal'],[.6,'blue'],[.839,'blue'],[.84,'purple'],[.959,'purple'],[.96,'gold']]){
    assert.equal(tierOf(market.rollShelf([],()=>value)[0]),tier);
  }
  for(const [value,tier] of [[0,'blue'],[.599,'blue'],[.6,'purple'],[.899,'purple'],[.9,'gold']]){
    assert.equal(tierOf(market.rollExchange([],()=>value)[0]),tier);
  }
  assert.deepEqual(market.rollExchange([],()=>.999).map(tierOf),['gold','gold','purple','purple']);
});

test('six shelf and four paid offers use distinct kinds, preferring other kinds in the same tier next time',()=>{
  const old=['acgnAnime:5','acgnGame:3'];
  const free=market.rollShelf(old,()=>0);
  assert.equal(free.length,6);
  assert.equal(new Set(free.map(key=>kindOf(key).id)).size,6);
  assert.deepEqual(free.slice(0,4).map(key=>kindOf(key).id),['acgnManga','acgnNovel','acgnAnime','acgnGame']);
  const first=market.rollExchange([],()=>0), next=market.rollExchange(first,()=>0);
  assert.equal(new Set(first).size,4);
  assert.ok(!first.includes(next[0]));
  assert.ok(first.every(key=>market.price(key)===30));
});

test('restoring an old shelf replaces only the two retired offers in their original slots',()=>{
  const old=['acgnTales:5','acgnGame:3','acgnClass:3','acgnAnime:3','acgnStar:1','acgnSSR:1'];
  const restored=market.restoreShelf(old);
  assert.deepEqual(restored,['acgnManga:5','acgnGame:3','acgnNovel:3','acgnAnime:3','acgnStar:1','acgnSSR:1']);
  assert.deepEqual(market.restoreShelf(old),restored);
  assert.deepEqual(market.restoreShelf(restored),restored);
  const allNormal=['acgnTales:3','acgnManga:5','acgnAnime:3','acgnClass:5','acgnGame:3','acgnNovel:5'];
  const filled=market.restoreShelf(allNormal);
  assert.equal(new Set(filled.map(key=>kindOf(key).id)).size,6);
  assert.equal(tierOf(filled[0]),'blue');
  assert.equal(tierOf(filled[3]),'blue');
});

test('only available packs with the configured size and price can be redeemed or restored',()=>{
  assert.equal(market.price('acgnRare:3'),30);
  assert.equal(market.price('acgnGameRare:3'),30);
  assert.equal(market.price('acgnStar:1'),60);
  assert.equal(market.price('acgnTen:10'),90);
  assert.equal(market.price('acgnSSR:1'),120);
  assert.equal(market.price('acgnPremium:1'),120);
  assert.equal(market.price('acgn:1'),undefined);
  assert.equal(market.price('acgnTen:1'),undefined);
  const valid={day:17,offers:['acgnGameRare:3','acgnSSR:1','acgnTen:10','acgnStar:1']};
  assert.deepEqual(market.readExchange(valid),valid);
  for(const offers of [[],Array(4).fill(valid.offers[0]),['acgn:1',...valid.offers.slice(1)],['acgnTen:1',...valid.offers.slice(1)]]){
    assert.equal(market.readExchange({...valid,offers}),null);
  }
  const small=createPilotMarket(kinds,id=>['acgnAnime','acgnStar'].includes(id));
  assert.equal(small.shelfSize,2);
  assert.equal(small.rollShelf().length,2);
  assert.deepEqual(small.rollExchange(),['acgnStar:1']);
  assert.equal(small.readExchange(valid),null);
});

test('daily stock changes at Beijing midnight exactly 24 hours apart',()=>{
  const midnight=Date.UTC(2026,11,6,16);
  assert.equal(exchangeDay(midnight-1)+1,exchangeDay(midnight));
  assert.equal(exchangeResetsAt(midnight-1),midnight);
  assert.equal(exchangeResetsAt(midnight),midnight+86_400_000);
});

const monday=Date.UTC(2026,11,7,12);
function player(now=monday){
  return {packs:{'acgn:1':2},currentPack:'acgn:1',level:{lv:23},shards:150,completionReward:{played:exchangeDay(now),claimed:null},
    market:{slot:'15m#'+Math.floor(now/900000),offers:['acgnGame:5'],claimed:[],baseAt:0,goldClaimLevel:10,
      exchange:{day:exchangeDay(now),offers:['acgnPremium:1','acgnMangaRare:3','acgnTen:10','acgnStar:1']}}};
}

test('all debut groups share one claim per clock hour, including theme days',()=>{
  const save=player(),end=hourResetsAt(monday);
  const claim=(state,now,edition)=>marketReceipt(state,{source:'debut',...debutSupply(now,edition)},now,market);
  const first=claim(save,end-1,'w3C');
  assert.equal(first.save.packs['acgnDebut:3:w3C'],1);
  assert.deepEqual(save.packs,{'acgn:1':2});
  assert.equal(claim(first.save,end-1,'w3B'),null);
  assert.equal(marketReceipt(first.save,{source:'debut',...debutSupply(end-1,'w3B')},end,market),null);
  const next=claim(first.save,end,'w3B');
  assert.equal(next.save.packs['acgnDebut:3:w3B'],1);
  assert.equal(claim(next.save,end-1,'w3A'),null);
  assert.equal(marketReceipt(save,{source:'debut',hour:debutSupply(monday).hour,key:'acgnDebut:3:w2Z'},monday,market),null);
  const midnight=exchangeResetsAt(monday);
  assert.equal(themeSupply(midnight-1),null);
  const theme=themeSupply(midnight);
  const groups=claim(next.save,midnight,'w3C');
  const bonus=marketReceipt(groups.save,{source:'theme',...theme},midnight,market);
  assert.equal(bonus.key,'acgnTheme:3:mind1');
  assert.equal(marketReceipt(bonus.save,{source:'theme',...theme},midnight+3_600_000,market),null);
  assert.equal(marketReceipt(save,{source:'theme',...theme},midnight-1,market),null);
  assert.equal(claim(bonus.save,midnight,'w3A'),null);
});
test('stored receipts round trip and daily-only saves migrate without inventing a future hour',()=>{
  const debut={...debutSupply(monday,'w3C'),key:'acgnDebut:3:w2J'},day=exchangeDay(monday),theme=themeSupply(exchangeResetsAt(monday));
  assert.deepEqual(readSupplyReceipts({debutReceipt:debut,themeReceipt:theme}),{debutReceipt:debut,themeReceipt:theme});
  assert.deepEqual(readSupplyReceipts({slot:'15m#'+Math.floor(monday/900000),supplyReceipt:{day,key:debut.key}}).debutReceipt,debut);
  assert.equal(readSupplyReceipts({slot:'15m#0',supplyReceipt:{day,key:debut.key}}).debutReceipt.hour,day*24-8);
  assert.deepEqual(readSupplyReceipts({supplyReceipt:theme}),{debutReceipt:null,themeReceipt:theme});
  assert.equal(readSupplyReceipts({debutReceipt:{hour:debut.hour,key:'acgnSSR:1'}}).debutReceipt,null);
  assert.equal(readSupplyReceipts({supplyReceipt:{day,key:'acgnPremium:1'}}).themeReceipt,null);
});
test('completion requires an opening on each Beijing day and cannot be claimed twice',()=>{
  const save=player(),end=exchangeResetsAt(monday);
  const claim=(state,now)=>marketReceipt(state,{source:'completion',day:exchangeDay(now)},now,market);
  assert(completionReady(save.completionReward,end-1));
  const first=claim(save,end-1);
  assert.equal(first.key,'acgnComplete:3');assert.equal(claim(first.save,end-1),null);
  assert.equal(claim(first.save,end),null);
  const reopened={...first.save,completionReward:{...first.save.completionReward,played:exchangeDay(end)}};
  assert.equal(marketReceipt(reopened,{source:'completion',day:exchangeDay(end-1)},end,market),null);
  const second=claim(reopened,end);assert.equal(second.save.packs['acgnComplete:3'],2);
  assert.equal(claim(second.save,end),null);
});
test('only listed stock or an earned reward can add inventory, with the receipt saved alongside it',()=>{
  const save=player(),order={source:'shelf',slot:save.market.slot,index:0,key:'acgnGame:5'};
  const claimed=marketReceipt(save,order,monday,market);assert.equal(claimed.save.packs[order.key],1);
  assert.deepEqual(claimed.save.market.claimed,[0]);assert.equal(marketReceipt(claimed.save,order,monday,market),null);
  assert.equal(marketReceipt(save,{...order,key:'acgnGame:3'},monday,market),null);
  assert.equal(marketReceipt(save,order,monday+900000,market),null);
  assert.equal(marketReceipt(save,{source:'catalogue',key:'acgnTen:10'},monday,market),null);
  const buy={source:'exchange',day:exchangeDay(monday),key:'acgnPremium:1'};
  const paid=marketReceipt(save,buy,monday,market);assert.equal(paid.save.shards,30);
  assert.equal(marketReceipt(paid.save,buy,monday,market),null);
  assert.equal(marketReceipt(save,{...buy,key:'acgnSSR:1'},monday,market),null);
  assert.equal(marketReceipt(save,{source:'level',level:20},monday,market),null);
  assert.equal(marketReceipt(save,{source:'base'},monday,market),null);
});
test('backpack order includes only owned exact editions and sizes, with most recently used first',()=>{
  const packs={'acgnDebut:3:w2B':2,'acgnDebut:3:w2J':1,'acgnGame:5':3,'acgnGame:3':0,'acgnTales:3':1};
  assert.deepEqual(recentOwned(packs,['acgnGame:5','acgnGame:3','acgnGame:5'],'acgnDebut:3:w2J'),
    ['acgnDebut:3:w2J','acgnGame:5','acgnDebut:3:w2B','acgnTales:3']);
});
