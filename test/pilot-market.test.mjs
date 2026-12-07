import test from 'node:test';
import assert from 'node:assert/strict';
import { pilotPackKinds } from '../src/game/pilot-packs.js';
import { createPilotMarket, exchangeDay, exchangeResetsAt } from '../src/game/pilot-market.js';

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
