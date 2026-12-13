import assert from 'node:assert/strict';
import test from 'node:test';
import { createKomaMemory, komaEcho } from '../src/game/koma-memory.js';
import { MASCOT_LINES } from '../src/game/mascot.js';

const KEY = 'acgn-first-test-v1-koma-v1';
function local() {
  const data = new Map([['acgn-first-test-v1', '旧存档'], ['acgn-first-test-v1-mascot', '旧偏好']]);
  return {
    data,
    getItem(key) { assert.equal(key, KEY); return data.get(key) ?? null; },
    setItem(key, value) { assert.equal(key, KEY); data.set(key, value); },
  };
}

test('可玛档案独立保存，重看不改最初选择，多页先接续已读记录', () => {
  const storage = local();
  const one = createKomaMemory({ storage }), two = createKomaMemory({ storage });
  assert.deepEqual(one.read(), { visited: false, choices: {}, opened: false, persistent: true });
  assert.equal(storage.data.has(KEY), false);
  assert.equal(one.visit().visited, true);
  assert.deepEqual(two.read().choices, {});
  const first = one.finish(1, 0);
  assert.deepEqual(first.choices, { 1: 0 });
  first.choices[1] = 1;
  assert.deepEqual(two.finish(1, 1).choices, { 1: 0 });
  assert.deepEqual(two.finish(2, 1).choices, { 1: 0, 2: 1 });
  assert.equal(one.openPack().opened, false);
  for (let id = 3; id <= 19; id++) one.finish(id, id % 2);
  assert.equal(two.read().opened, false);
  assert.equal(two.openPack().opened, true);
  assert.equal(one.openPack().opened, true);
  const restored = createKomaMemory({ storage }).read();
  assert.deepEqual(restored, one.read());
  assert.equal(Object.keys(restored.choices).length, 19);
  assert.deepEqual(JSON.parse(storage.data.get(KEY)), { story: 2, visited: true, choices: restored.choices, opened: true });
  assert.equal(storage.data.get('acgn-first-test-v1'), '旧存档');
  assert.equal(storage.data.get('acgn-first-test-v1-mascot'), '旧偏好');
});

test('旧稿保留读过的幕和已拆纸包，首次新选择才触发新版回响', () => {
  const storage = local();
  const old = JSON.stringify({ visited: true, choices: { 1: 1, 2: 0, 19: 1 }, opened: true });
  storage.data.set(KEY, old);
  const memory = createKomaMemory({ storage });
  const before = memory.visit();
  assert.deepEqual(before.choices, { 1: null, 2: null, 19: null });
  assert.equal(before.opened, true);
  assert.equal(komaEcho(before), '');
  assert.equal(storage.data.get(KEY), old);
  const selected = memory.finish(2, 1);
  assert.deepEqual(selected.choices, { 1: null, 2: 1, 19: null });
  assert.equal(komaEcho(selected), komaEcho({ choices: { 2: 1 } }));
  const next = createKomaMemory({ storage });
  assert.deepEqual(next.finish(2, 0), selected);
  assert.equal(komaEcho(next.finish(19, 0)), komaEcho({ choices: { 19: 0 }, opened: true }));
});

test('试读不碰正式进度，错误的幕号和选项不能写入或开纸包', () => {
  const storage = local();
  createKomaMemory({ storage }).finish(1, 0);
  const saved = storage.data.get(KEY);
  const preview = createKomaMemory({ preview: true, storage });
  for (const [id, choice] of [[0, 0], [20, 1], [1.5, 0], ['19', 1], [19, -1], [19, 2], [19, false]]) {
    assert.deepEqual(preview.finish(id, choice).choices, {});
  }
  assert.equal(preview.openPack().opened, false);
  preview.finish(19, 1);
  assert.equal(preview.openPack().opened, true);
  assert.equal(preview.read().persistent, false);
  assert.equal(storage.data.get(KEY), saved);
  assert.deepEqual(createKomaMemory({ preview: true, storage }).read().choices, {});
});

test('损坏或禁用的存储保留原样，写满后本页继续，快照不泄露可变引用', () => {
  for (const bad of ['{', 'null', '[]', '{"visited":true,"choices":{"19":2},"opened":true}',
    '{"visited":true,"choices":{},"opened":true}', '{"visited":false,"choices":{"8":0},"opened":false}']) {
    const storage = local();
    storage.data.set(KEY, bad);
    const memory = createKomaMemory({ storage });
    assert.equal(memory.read().persistent, false);
    assert.equal(memory.openPack().opened, false);
    memory.finish(1, 1).choices[1] = 0;
    assert.deepEqual(memory.read().choices, { 1: 1 });
    assert.equal(storage.data.get(KEY), bad);
  }
  const blocked = createKomaMemory({ storage: { getItem() { throw Error('拒绝读取'); } } });
  assert.equal(blocked.visit().persistent, false);
  assert.equal(blocked.read().visited, true);
  const storage = local(), memory = createKomaMemory({ storage });
  memory.finish(1, 0);
  storage.setItem = () => { throw Error('空间不足'); };
  assert.equal(memory.finish(2, 1).persistent, false);
  assert.deepEqual(memory.read().choices, { 1: 0, 2: 1 });
  assert.deepEqual(createKomaMemory({ storage }).read().choices, { 1: 0 });
});

test('主页回响只取已读幕首次选项，开包前不提前庆祝', () => {
  const memory = createKomaMemory({ preview: true });
  assert.equal(komaEcho(memory.visit()), '');
  for (let id = 1; id <= 19; id++) {
    const left = komaEcho(memory.finish(id, 0));
    const right = komaEcho(createKomaMemory({ preview: true }).finish(id, 1));
    assert.ok(left && right && left !== right, '第 ' + id + ' 幕');
    assert.equal(komaEcho(memory.finish(id, 1)), left);
    assert.ok(Math.max(left.length, right.length) <= 22);
  }
  const first = [0, 1].map(index => {
    const m = createKomaMemory({ preview: true });
    const before = komaEcho(m.finish(19, index));
    const opened = komaEcho(m.openPack());
    assert.ok(opened && opened !== before && opened.length <= 22);
    return opened;
  });
  assert.notEqual(first[0], first[1]);
});

test('简中日常场合各有至少三句，重复卡不承诺固定星屑，媒介名映射保留', () => {
  for (const [key, lines] of Object.entries(MASCOT_LINES.zh)) {
    if (/^(sfx|name$|hide$|show$|groups$)/.test(key)) continue;
    assert.ok(Array.isArray(lines) && new Set(lines).size >= 3, key);
    for (const line of lines) {
      const compact = line.replace(/\{(?:name|work|group|left|n)\}/g, '字');
      assert.ok(line.trim() && compact.length <= 20 && !/[{}]/.test(compact), key + ' ' + line);
    }
  }
  assert.equal(MASCOT_LINES.zh.groups.漫画, '漫画');
  assert.doesNotMatch(MASCOT_LINES.zh.dupe.join(''), /[+]\s*\d/);
});
