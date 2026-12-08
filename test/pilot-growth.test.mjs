import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pilotCards, pilotWorks } from '../src/data/pilot.js';
import { pilotScores } from '../src/data/pilot-scores.js';
import { pilotSeries } from '../src/data/pilot-series.js';
import { firstWaveIds, debutGroups } from '../src/data/pilot-pack-editions.js';
import { waveThreeDebutGroups } from '../src/data/pilot-wave3-editions.js';
import { pilotPackKinds } from '../src/game/pilot-packs.js';
import { createPilotMarket } from '../src/game/pilot-market.js';
import { creditExperience, levelCost, readLevel, urPityUnlocked } from '../src/game/level-rules.js';
import { createPilotTrophies, newPilotTrophies, pilotTrophyTracks, recordPilotExchange, recordPilotPack, trophyExperience } from '../src/game/pilot-trophies.js';
import { encodeArchive, decodeArchive, PILOT_ARCHIVE_FORMAT } from '../src/game/archive-code.js';

const kinds = Object.values(pilotPackKinds());
const market = createPilotMarket(pilotPackKinds(), () => true);
const options = {
  cards:pilotCards, works:pilotWorks, scores:pilotScores, seriesByWork:pilotSeries,
  batches:[firstWaveIds, debutGroups.flat(), waveThreeDebutGroups.flat()],
  packKinds:kinds.map(kind => kind.id),
  paidKinds:kinds.filter(kind => market.price(kind.id+':'+kind.size)!==undefined).map(kind => kind.id),
};
const model = createPilotTrophies(options);
const save = ({keys=[], draws=0, favorites=[]}={}) => ({keys, draws, favorites,
  trophy:{pilot:newPilotTrophies(), n:{}, kinds:[]}});
const row = (result, id) => result.rows.find(entry => entry.track.id === id);

test('every documented award has the configured steps and the combined budget is 108 XP', () => {
  const doc = readFileSync(new URL('../docs/project/design/奖杯与等级成长方案.md', import.meta.url), 'utf8');
  const rows = [...doc.matchAll(/^\| ([^|]+) \| ([^|]+) \| (\d+) \| ([^|]+) \|$/gm)];
  assert.equal(rows.length,28);
  assert.equal(pilotTrophyTracks.reduce((n,entry)=>n+entry.steps.length,0),162);
  assert.equal(pilotTrophyTracks.reduce((n,entry)=>n+entry.steps.reduce((xp,_,i)=>xp+trophyExperience(entry,i),0),0),108);
  for (const [_,category,name,count,goal] of rows) {
    const entry = pilotTrophyTracks.find(row => row.name === name);
    assert.equal(entry.steps.length,Number(count),name);
    const numbers = goal.match(/\d[\d,]*(?:、\d[\d,]*)+/)[0].split('、').map(n=>Number(n.replaceAll(',','')));
    assert.deepEqual(numbers,entry.steps,name);
  }
});

test('integer migration preserves level and lifetime experience across reloads and awards cross the new level boundaries', () => {
  assert.deepEqual([1,4,5,19,20,49,50,99,100].map(lv=>levelCost(lv,true)),[12,12,20,20,30,30,40,40,50]);
  const old={lv:99,charge:9,tints:[1,1,1,1,1,1,1,1,4]};
  const level=readLevel(old,true);
  assert.equal(level.lv,99);
  assert.equal(level.charge,36);
  assert.equal(level.lifetimeExp,989);
  assert.deepEqual(readLevel(level,true),level);
  assert.equal(urPityUnlocked(level,true),false);
  assert.equal(creditExperience(level,2,1,true),0);
  assert.equal(urPityUnlocked(level,true),true);
  assert.equal(creditExperience(level,16,4,true),1);
  assert.deepEqual([level.lv,level.charge,level.lifetimeExp],[100,14,1007]);
  const original=readLevel(old,false);
  assert.equal(creditExperience(original,16,4,false),2);
  assert.deepEqual([original.lv,original.charge],[101,5]);
});

test('legacy progress is adopted quietly and ordinary trophy stages award once across archive round trips', async () => {
  const state=save({draws:3,keys:pilotCards.slice(0,10).map(card=>card.id)});
  state.trophy.pilot=newPilotTrophies({twin:5});
  const old=model.states(state,true);
  assert.ok(old.changed);
  assert.deepEqual(old.unlocked,[]);
  assert.equal(row(old,'doubleHigh').reached,2);
  state.draws=25;
  const fresh=model.states(state,false);
  assert.equal(fresh.unlocked.filter(award=>award.track.id==='open').reduce((n,a)=>n+a.xp,0),1);
  const copy=(await decodeArchive(await encodeArchive(state,PILOT_ARCHIVE_FORMAT))).save;
  assert.deepEqual(model.states(copy,false).unlocked,[]);
});

test('unfinished collection stages use shipped supply and completed works survive catalogue expansion', () => {
  assert.equal(row(model.states(save({keys:pilotCards.map(card=>card.id)}),true),'axis-幸运').target,20);
  const cards=[0,1,2,3].map(i=>({id:'bgm-test-'+i, works:['123'],rarity:'N'}));
  const old=createPilotTrophies({...options,cards:cards.slice(0,3),works:[{id:'123',medium:'动画'}]});
  const state=save({keys:cards.slice(0,3).map(card=>card.id)});
  assert.equal(row(old.states(state,false),'works').value,1);
  const next=createPilotTrophies({...options,cards,works:[{id:'123',medium:'动画'}]});
  assert.equal(row(next.states(state,false),'works').value,1);
});

test('pack and exchange counters record the right events, and 双虹 is excluded from the hall', () => {
  const state=save();
  const p=state.trophy.pilot;
  recordPilotPack(p,{kind:'acgnComplete',grades:[4,4,2],newCards:3});
  state.trophy=recordPilotExchange(recordPilotExchange(state.trophy,'acgnSSR'),'acgnSSR');
  assert.deepEqual(p.counts,{threeNew:1,doubleHigh:1,doubleUr:1,exchange:0,complete:1});
  assert.equal(state.trophy.pilot.counts.exchange,2);
  assert.deepEqual(state.trophy.pilot.paidKinds,['acgnSSR']);
  const result=model.states(state,false);
  assert.equal(row(result,'doubleUr').reached,1);
  assert.equal(result.unlocked.find(a=>a.track.id==='doubleUr').xp,0);
  assert.equal(row(result,'total').value,result.unlocked.length-1);
});
