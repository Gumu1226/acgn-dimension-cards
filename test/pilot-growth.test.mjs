import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPilotPool } from '../scripts/check-pilot-pool.mjs';
import { pilotCards, pilotWorks } from '../src/data/pilot.js';
import { pilotScores } from '../src/data/pilot-scores.js';
import { pilotSeries } from '../src/data/pilot-series.js';
import { firstWaveIds, debutGroups } from '../src/data/pilot-pack-editions.js';
import { waveThreeDebutGroups } from '../src/data/pilot-wave3-editions.js';
import { waveFourCards } from '../src/data/pilot-wave4.js';
import { trophyWaves } from '../src/data/trophy-index.js';
import { pilotCards as drawCards, pilotWorks as drawWorks } from '../src/data/pilot-draw.js';
import { pilotPackKinds } from '../src/game/pilot-packs.js';
import { createPilotMarket } from '../src/game/pilot-market.js';
import { creditExperience, levelCost, readLevel, urPityUnlocked } from '../src/game/level-rules.js';
import { claimTrophyPacks, createPilotTrophies, migrateTrophyPacks, newPilotTrophies, pilotTrophyTracks, readPilotTrophies, recordPilotExchange, recordPilotPack, trophyExperience, trophyPackRewards } from '../src/game/pilot-trophies.js';
import { addPilotChestRewards, readPilotChestRewards, rollChestPack, takePilotChestRewards } from '../src/game/chest-rewards.js';
import { encodeArchive, decodeArchive, PILOT_ARCHIVE_FORMAT } from '../src/game/archive-code.js';

const kinds = Object.values(pilotPackKinds());
const market = createPilotMarket(pilotPackKinds(), () => true);
const options = {
  cards:pilotCards, works:pilotWorks, scores:pilotScores, seriesByWork:pilotSeries,
  batches:[firstWaveIds, debutGroups.flat(), waveThreeDebutGroups.flat()],
  packKinds:kinds.map(kind => kind.id),
  paidKinds:kinds.filter(kind => market.price(kind.id+':'+kind.size)!==undefined).map(kind => kind.id),
};
// 保留旧版只认前三批的模型来重现迁移。现行对照按发行名单发现各批，不从奖杯索引反推。
const model = createPilotTrophies(options);
const { waves: batches } = await loadPilotPool();
const save = ({keys=[], draws=0, favorites=[]}={}) => ({keys, draws, favorites,
  trophy:{pilot:newPilotTrophies(), n:{}, kinds:[]}});
const row = (result, id) => result.rows.find(entry => entry.track.id === id);

// 与首次进站相同，先只有抽卡表，后台的评分尚未到达。
const startup = createPilotTrophies({...options, cards:drawCards, works:drawWorks, scores:{}, trophyWaves});

test('奖杯索引按发行批次逐卡匹配全量名单和六项 70 分门槛', () => {
  const historical = [...options.batches, waveFourCards.map(c=>c.id)];
  assert.deepEqual(historical.map(wave=>wave.length), [500,2000,600,977]);
  for (const [i,wave] of historical.entries()) assert.deepEqual(new Set(batches[i]),new Set(wave));
  assert.equal(trophyWaves.length,batches.length);
  let start = 0;
  for (const [i,masks] of trophyWaves.entries()) {
    const cards=drawCards.slice(start,start+masks.length);
    assert.deepEqual(new Set(cards.map(card=>card.id)),new Set(batches[i]));
    for (const [slot,card] of cards.entries()) {
      for (const [axisIndex,axis] of ['战力','智略','共情','人气','幸运','魅力'].entries()) {
        assert.equal(Boolean(masks[slot] & (1<<axisIndex)),pilotScores[card.id][axis]>=70,card.id+axis);
        assert.equal(startup.matchesAxis(card.id,axis),pilotScores[card.id][axis]>=70,card.id+axis);
      }
    }
    start+=masks.length;
  }
  assert.equal(start,drawCards.length);
});

test('第四批按永久卡号独立计算，旧进度补齐后重载不重复奖励', async () => {
  const fourth = waveFourCards.map(c => c.id);
  const state = save({keys:fourth.slice(0,10)});
  model.states(state,true); // 老版已记入其他奖杯，漏了第四批。
  const result = startup.states(state,false);
  assert.equal(row(result,'edition').value,10);
  const awards = result.unlocked.filter(a=>a.track.id==='edition');
  assert.deepEqual(awards.map(a=>a.goal),[10]);
  assert.deepEqual(claimTrophyPacks(state.trophy.pilot,awards[0].track,0),['acgn:1']);
  const copy=(await decodeArchive(await encodeArchive(state,PILOT_ARCHIVE_FORMAT))).save;
  assert.deepEqual(startup.states(copy,false).unlocked,[]);
  assert.deepEqual(claimTrophyPacks(copy.trophy.pilot,awards[0].track,0),[]);
  assert.equal(row(startup.states(save({keys:fourth})),'edition').value,fourth.length);
  const mixed=save({keys:[...fourth.slice(0,6),...firstWaveIds.slice(0,7)]});
  assert.equal(row(startup.states(mixed),'edition').value,7);
});

test('未下载评分时，六维上限、奖励和总进度与全量一致，历史迁移只结算一次', () => {
  const reference=createPilotTrophies({...options,batches});
  for (const keys of [[], ...batches, drawCards.map(c=>c.id)]) {
    const current=save({keys}), expected=save({keys});
    current.trophy.pilot=newPilotTrophies({},false);
    expected.trophy.pilot=newPilotTrophies({},false);
    const summary=r=>r.rows.map(s=>[s.track.id,s.value,s.blocked,s.stages]);
    assert.deepEqual(summary(startup.states(current,true)),summary(reference.states(expected,true)));
    assert.deepEqual(migrateTrophyPacks(current.trophy.pilot),migrateTrophyPacks(expected.trophy.pilot));
    assert.deepEqual(current.trophy.pilot,expected.trophy.pilot);
    assert.deepEqual(migrateTrophyPacks(current.trophy.pilot),[]);
    assert.deepEqual(reference.states(current,false).unlocked,[]);
  }
});

test('the documented stages, high-level XP budget and direct packs match the design', () => {
  const doc = readFileSync(new URL('../docs/project/design/奖杯与等级成长方案.md', import.meta.url), 'utf8');
  const rows = [...doc.matchAll(/^\| ([^|]+) \| ([^|]+) \| (\d+) \| ([^|]+) \|$/gm)];
  assert.equal(rows.length,28);
  assert.equal(pilotTrophyTracks.reduce((n,entry)=>n+entry.steps.length,0),162);
  assert.equal(pilotTrophyTracks.reduce((n,entry)=>n+entry.steps.reduce((xp,_,i)=>xp+trophyExperience(entry,i,100),0),0),5508);
  const rewards=pilotTrophyTracks.flatMap(track=>track.steps.flatMap((_,i)=>trophyPackRewards(track,i)));
  assert.equal(rewards.length,276);
  assert.equal(rewards.reduce((n,key)=>n+Number(key.split(':')[1]),0),895);
  const open=pilotTrophyTracks.find(track=>track.id==='open');
  assert.equal(trophyExperience(open,0,337),1);
  assert.equal(trophyExperience(open,1,337),3);
  assert.equal(trophyExperience(open,3,337),50);
  assert.equal(trophyExperience(open,6,98),130);
  assert.equal(trophyExperience(open,6,337),150);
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
  const award=fresh.unlocked.find(x=>x.track.id==='open');
  assert.equal(trophyExperience(award.track,award.index,12),3);
  assert.deepEqual(claimTrophyPacks(state.trophy.pilot,award.track,award.index),['acgn:1']);
  assert.deepEqual(claimTrophyPacks(state.trophy.pilot,award.track,award.index),[]);
  const copy=(await decodeArchive(await encodeArchive(state,PILOT_ARCHIVE_FORMAT))).save;
  assert.deepEqual(model.states(copy,false).unlocked,[]);
});

test('unfinished collection stages use shipped supply and completed works survive catalogue expansion', () => {
  assert.equal(row(model.states(save({keys:pilotCards.map(card=>card.id)}),true),'axis-幸运').target,40);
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
  const award=result.unlocked.find(a=>a.track.id==='doubleUr');
  assert.equal(trophyExperience(award.track,award.index,100),0);
  assert.deepEqual(claimTrophyPacks(state.trophy.pilot,award.track,award.index),[]);
  assert.equal(row(result,'total').value,result.unlocked.length-1);
});


test('historical migration awards only the highest orange or rainbow stage once per track', async () => {
  const earned=['open:3000','open:2000','ten:30','ten:15','fav:12','doubleUr:3'];
  const historical=readPilotTrophies({version:1,earned});
  assert.deepEqual(migrateTrophyPacks(historical),
    ['acgnTen:10','acgnSSR:1','acgnPremium:1','acgnTen:10','acgnSSR:1']);
  assert.deepEqual(historical.historical,earned);
  assert.deepEqual(historical.rewarded,['open:3000','ten:30']);
  const code=await encodeArchive({trophy:{pilot:historical}},PILOT_ARCHIVE_FORMAT);
  const restored=readPilotTrophies((await decodeArchive(code)).save.trophy.pilot);
  assert.deepEqual(migrateTrophyPacks(restored),[]);
  assert.deepEqual(restored.historical,earned);
  const ten=pilotTrophyTracks.find(track=>track.id==='ten');
  assert.deepEqual(claimTrophyPacks(restored,ten,4),['acgnTen:10','acgnSSR:1','acgnPremium:1']);
});

test('a multi-level award records the size when earned and spends old chests first', () => {
  const state={chestRewards:readPilotChestRewards(2,undefined)};
  addPilotChestRewards(state,19,2);
  addPilotChestRewards(state,99,2);
  assert.deepEqual(state.chestRewards,[1,2,1]);
  assert.deepEqual(takePilotChestRewards(6,state.chestRewards,4),{
    groups:[{count:2,packs:1,oldOdds:true},{count:1,packs:1,oldOdds:false},{count:1,packs:2,oldOdds:false}],
    remaining:[0,1,1],
  });
});

test('legacy purple odds are even and new purple odds are 4% and 1%', () => {
  const packKinds=pilotPackKinds();
  const shelf=tier=>Object.keys(packKinds).filter(id=>packKinds[id].shelf===tier);
  function at(a,b,legacy){
    const values=[a,b];
    return rollChestPack('acgn:1',shelf,packKinds,legacy,()=>values.shift());
  }
  assert.equal(at(.935,.6,true),'acgnStar:1');
  assert.equal(at(.935,.3,true),'acgnTen:10');
  assert.equal(at(.935,.79,false),'acgnStar:1');
  assert.equal(at(.935,.8,false),'acgnTen:10');
  const observed={};
  for(let first=0;first<100;first++)for(let second=0;second<100;second++){
    const values=[(first+.5)/100,(second+.5)/100,.5];
    const key=rollChestPack('acgn:1',shelf,packKinds,false,()=>values.shift());
    observed[key]=(observed[key]??0)+1;
  }
  assert.equal(observed['acgnStar:1'],400);
  assert.equal(observed['acgnTen:10'],100);
});
