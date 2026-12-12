import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createRosterLoader, installWorkIndex, installScores, installDetails, loadPilotDetails, detailGroups,
} from '../src/game/pilot-roster-load.js';
import { pilotCards, pilotWorks } from '../src/data/pilot-draw.js';
import { pilotScores } from '../src/data/pilot-score-store.js';
import { createCatalog } from '../src/game/neptunia-catalog.js';
import * as roster from '../src/data/pilot.js';
import { pilotScores as scores } from '../src/data/pilot-scores.js';

test('挂起的下载超时后可重试，迟到的结果不会覆盖资料', async () => {
  let finish, signal, installed;
  const load = createRosterLoader((retry, abort) => {
    signal = abort;
    return retry ? Promise.resolve('new') : new Promise(resolve=>{ finish=resolve; });
  }, value => { installed = value; }, 20);
  await assert.rejects(Promise.race([load(),new Promise((_,reject)=>setTimeout(()=>reject(Error('still pending')),250))]), /超时/);
  assert.equal(signal.aborted,true);
  await load();
  finish('outdated');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(installed,'new');
});

test('作品外语名和出处不依赖图源或评分，作品筛选沿用卡对象', () => {
  const card = pilotCards[0], work = pilotWorks[0];
  installWorkIndex();
  assert.equal(pilotWorks[0], work);
  assert.deepEqual(pilotWorks, roster.pilotWorks);
  const { searchCards } = createCatalog(pilotCards, pilotWorks, {}, pilotScores);
  assert.equal(searchCards([card.id], new Set(), { tier:null, query:work.english })[0], card);
  assert.equal(card.art, undefined);
  assert.equal(Object.keys(pilotScores).length, 0);
});

test('六维独立校验后才安装，失败可重试，并发只加载一次', async () => {
  const id = pilotCards.at(-1).id;
  const broken = { ...scores, [id]:{ ...scores[id], 战力:NaN } };
  assert.throws(()=>installScores(broken), /评分/);
  assert.equal(Object.keys(pilotScores).length, 0);
  const calls = [];
  const load = createRosterLoader(async retry => {
    calls.push(retry);
    if (!retry) throw Error('offline');
    return scores;
  }, installScores);
  const blocked = load();
  assert.equal(load(), blocked);
  await assert.rejects(blocked, /offline/);
  const retried = load();
  assert.equal(load(), retried);
  assert.equal(await retried, roster.pilotCards.length);
  assert.equal(await load(), roster.pilotCards.length);
  assert.deepEqual(calls, [false, true]);
  assert.deepEqual({ ...pilotScores }, scores);
  assert.ok(pilotCards.every(card=>!card.art));
});

test('资料分表只更新对应的原卡，错卡整批拒绝，同批共用请求，最终与全表一致', async () => {
  const first = pilotCards[0];
  const bad = roster.pilotCards.slice(0, detailGroups[0].size);
  bad[bad.length-1] = {...bad.at(-1), id:'bad-id'};
  assert.throws(()=>installDetails(0,bad), /对不上/);
  assert.equal(first.art, undefined);
  await assert.rejects(loadPilotDetails({...first}), /未登记/);
  let count = 0;
  for (const {start,size} of detailGroups.toReversed()) {
    const pending = loadPilotDetails(pilotCards[start]);
    assert.equal(loadPilotDetails(pilotCards[start + size - 1]), pending);
    assert.equal(await pending, size);
    count += size;
    assert.equal(pilotCards.filter(card=>card.art).length, count);
    assert.deepEqual(pilotCards[start], roster.pilotCards[start]);
  }
  assert.equal(pilotCards[0], first);
  assert.deepEqual(pilotCards, roster.pilotCards);
});
