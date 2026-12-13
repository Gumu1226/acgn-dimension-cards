import assert from 'node:assert/strict';
import test from 'node:test';
import { encodeArchive, decodeArchive, PILOT_ARCHIVE_FORMAT } from '../src/game/archive-code.js';
import { createKomaMemory, readKomaArchive, komaEcho } from '../src/game/koma-memory.js';
import { createSaveStorage } from '../src/game/save-storage.js';

const main = 'acgn-first-test-v1', key = main + '-koma-v1';
const blank = { story: 2, visited: false, choices: {}, opened: false };
const finished = { story: 2, visited: true, choices: { 1: 0, 2: 1, 19: 1 }, opened: true };
function local() {
  const data = new Map();
  return {
    data,
    getItem: k => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    removeItem: k => data.delete(k),
  };
}

test('ACGN1 只带已读、首次选择及拆封记录，导出不算访问，旧稿保留空选择', async () => {
  const storage = local();
  const source = createKomaMemory({ storage });
  assert.deepEqual(source.archive(), blank);
  assert.equal(storage.data.size, 0);
  storage.setItem(key, JSON.stringify({ visited: true, choices: { 1: 0, 19: 0 }, opened: true }));
  const original = storage.getItem(key);
  const game = { keys: ['bgm-7254'], draws: 3 };
  const code = await encodeArchive({ ...game, koma: source.archive() }, PILOT_ARCHIVE_FORMAT);
  const { save: { koma, ...rest } } = await decodeArchive(code);
  assert.deepEqual(koma, { ...finished, choices: { 1: null, 19: null } });
  assert.deepEqual(rest, game);
  assert.equal(storage.getItem(key), original);
  const dest = createKomaMemory({ storage: local() });
  dest.stageImport(readKomaArchive(koma));
  assert.deepEqual(dest.archive(), koma);
  assert.equal(komaEcho(dest.read()), '');
  assert.equal(dest.finish(19, 1).choices[19], 1);
  assert.equal(komaEcho(dest.read()), komaEcho(finished));
});

test('未知版本、越界幕号、假选项及没有末幕的拆封标记均拒绝', () => {
  for (const bad of [null, false, [], {}, { ...blank, story: undefined }, { ...blank, story: 1 },
    { ...blank, visited: 1 }, { ...blank, choices: { 1: 0 } }, { ...blank, opened: 1 },
    { ...blank, persistent: true }, { ...finished, choices: { 1: 0 } }]) {
    assert.throws(() => readKomaArchive(bad));
  }
  for (const choices of [null, [], { 0: 1 }, { 20: 0 }, { '01': 1 }, { '1.5': 0 },
    { 1: false }, { 1: 2 }, { 1: '0' }, { 1: -1 }, { 1: {} }, JSON.parse('{"__proto__":0}')]) {
    assert.throws(() => readKomaArchive({ ...blank, visited: true, choices }));
  }
});

test('确认时再读取其他页面的进度，合并保留本机首选、空位可补，重复导入不再写入', () => {
  const storage = local();
  const memory = createKomaMemory({ storage });
  assert.deepEqual(memory.archive(), blank);
  const record = readKomaArchive(finished);
  storage.setItem(key, JSON.stringify({ ...finished, choices: { 1: 1, 2: null, 3: 0 }, opened: false }));
  memory.stageImport(record);
  assert.deepEqual(memory.archive(), { ...finished, choices: { 1: 1, 2: 1, 3: 0, 19: 1 } });
  storage.setItem = () => assert.fail('不应重写');
  memory.stageImport(record);
  memory.stageImport(blank);
  memory.stageImport({ ...finished, opened: false, choices: { 1: null } });
  assert.equal(memory.archive().opened, true);
  assert.equal(memory.read().choices[1], 1);
  const preview = createKomaMemory({ storage, preview: true });
  preview.stageImport(record);
  assert.deepEqual(preview.read().choices, {});
  preview.finish(1, 0);
  assert.equal(preview.archive(), undefined);
});

test('损坏的本机记录不能被导入覆盖，存储不可用时可导出本页记录', () => {
  const storage = local();
  storage.setItem(key, '{');
  const memory = createKomaMemory({ storage });
  assert.throws(() => memory.stageImport(finished));
  memory.finish(1, 1);
  assert.equal(memory.persistent, false);
  assert.deepEqual(memory.archive(), { ...blank, visited: true, choices: { 1: 1 } });
  assert.equal(storage.getItem(key), '{');
});

test('备份、可玛或主档任一步写满，全部记录保持原样，解除限制后可重试', t => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'localStorage', old);
    else delete globalThis.localStorage;
  });
  const before = { keys: ['a'] }, after = { keys: ['b'] };
  for (const fail of [main + '-backup', key, main]) {
    for (const prev of [null, '{"visited":true,"choices":{"1":1},"opened":false}']) {
      const storage = local();
      Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
      storage.setItem(main, JSON.stringify(before));
      if (prev) storage.setItem(key, prev);
      if (prev) storage.setItem(main + '-backup', JSON.stringify({ keys: [] }));
      const original = new Map(storage.data);
      const game = createSaveStorage(main, x => x, () => ({}), true);
      const memory = createKomaMemory({ storage });
      game.load();
      const write = storage.setItem;
      storage.setItem = (k, v) => {
        if (k === fail) throw Error('空间不足');
        write(k, v);
      };
      const apply = () => game.write(after, true, () => memory.stageImport(finished));
      assert.throws(apply, /空间不足/);
      assert.deepEqual(storage.data, original);
      storage.setItem = write;
      apply();
      assert.deepEqual(memory.archive(), finished);
      assert.deepEqual(JSON.parse(storage.getItem(main)), after);
      assert.deepEqual(JSON.parse(storage.getItem(main + '-backup')), before);
    }
  }
});
