import test from 'node:test';
import assert from 'node:assert/strict';
import { createRosterLoader, installRoster } from '../src/game/pilot-roster-load.js';
import { pilotCards, pilotWorks } from '../src/data/pilot-draw.js';
import { pilotScores } from '../src/data/pilot-score-store.js';
import * as roster from '../src/data/pilot.js';
import * as scores from '../src/data/pilot-scores.js';

test('挂起的下载超时后可重试，迟到的结果不会覆盖资料', async () => {
  let finish, signal;
  const load = createRosterLoader((retry, abort) => {
    signal = abort;
    return retry ? Promise.reject(Error('second attempt')) : new Promise(resolve=>{ finish=resolve; });
  }, 20);
  await assert.rejects(Promise.race([load(),new Promise((_,reject)=>setTimeout(()=>reject(Error('still pending')),120))]), /超时/);
  assert.equal(signal.aborted,true);
  await assert.rejects(load(),/second attempt/);
  finish([roster,scores]);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(pilotCards[0].art,undefined);
});

test('下载失败后重新请求，并发只加载一次，整表核对完才填入原卡对象', async () => {
  const first = pilotCards[0], work = pilotWorks[0];
  const invalid = roster.pilotCards.slice();
  invalid[invalid.length-1] = {...invalid.at(-1), id:'bad-id'};
  assert.throws(()=>installRoster([{...roster,pilotCards:invalid},scores]), /对不上/);
  assert.throws(()=>installRoster([roster,{pilotScores:{}}]), /评分/);
  assert.equal(first.art, undefined);
  assert.equal(Object.keys(pilotScores).length, 0);

  const calls = [];
  const load = createRosterLoader(async retry => {
    calls.push(retry);
    if (!retry) throw Error('offline');
    return [roster, scores];
  });
  const blocked = load();
  assert.equal(load(), blocked);
  await assert.rejects(blocked, /offline/);
  const retried = load();
  assert.equal(load(), retried);
  assert.equal(await retried, roster.pilotCards.length);
  assert.equal(await load(), roster.pilotCards.length);
  assert.deepEqual(calls, [false, true]);
  assert.equal(pilotCards[0], first);
  assert.equal(pilotWorks[0], work);
  assert.deepEqual(first.art, roster.pilotCards[0].art);
  assert.deepEqual(pilotScores[first.id], scores.pilotScores[first.id]);
});
