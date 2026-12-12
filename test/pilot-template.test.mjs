import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { CHIANG_ID } from '../src/game/constants.js';
import { drawPerson, historicalById, isPersonName, translatedName, lifespanPlacement } from '../src/game/legacy-population.js';
import { validWish, WISH_BY_ID, WISH_CALLS } from '../src/game/wish-catalog.js';
import { toHant } from '../src/i18n/traditional.js';

// 只跟随静态依赖。后台与语言包的动态加载另由浏览器验收。
function staticModules(entry) {
  const modules = new Set([new URL('../src/' + entry, import.meta.url).href]);
  for (const url of modules) {
    const code = readFileSync(new URL(url), 'utf8');
    for (const [, spec] of code.matchAll(/\b(?:from|import)\s*['"](\.{1,2}\/[^'"\n]+\.js)['"]/g)) {
      modules.add(new URL(spec, url).href);
    }
  }
  return modules;
}

test('游戏与繁转模块不静态依赖人口模拟，原型仍引用完整数据', () => {
  const game = staticModules('game.js');
  const language = staticModules('i18n/traditional.js');
  const legacy = staticModules('game/legacy-population.js');
  for (const file of ['game/legacy-population.js', 'data/history.js', 'data/names.js', 'data/generation.js']) {
    const url = new URL('../src/' + file, import.meta.url).href;
    assert.ok(!game.has(url) && !language.has(url), file);
    assert.ok(legacy.has(url), file);
  }
});

test('旧档愿望编号与内容保留原顺序，允许追加，拒绝越界和隐式类型转换', () => {
  // 拆分前的登记表包含 0 号占位和 6532 条愿望。
  const original = JSON.stringify(WISH_BY_ID.slice(0, 6533));
  assert.equal(createHash('sha256').update(original).digest('hex'),
    'dd6abd261d584a3337ba2acfe45826c72dffb50d83954654c41b951b81870eaa');
  assert.equal(createHash('sha256').update(JSON.stringify(WISH_CALLS.slice(0, 234))).digest('hex'),
    '43f67ecd4d11a27b027c07c3548515c9d08d236e6ef2408125a550fc6d042616');
  for (const id of [0, 1, 6532, WISH_BY_ID.length - 1]) assert.ok(validWish(id));
  for (const id of [-1, 0.5, '1', null, WISH_BY_ID.length]) assert.ok(!validWish(id));
});

test('繁体词组和姓名分开缓存，旧原型可生成普通人物、读取历史人物与寿命分布', () => {
  assert.equal(toHant('出生于这里'), '出生於這裡');
  assert.equal(toHant('后'), '後');
  assert.equal(toHant('后', true), '后');
  assert.equal(toHant('后'), '後');
  const person = drawPerson(1);
  assert.equal(translatedName(person.name, 'en'), 'Deeprain Yani');
  const historical = drawPerson(CHIANG_ID);
  assert.equal(historical.name, historicalById.get(CHIANG_ID)[1]);
  assert.ok(isPersonName(historical.name));
  const { above, below, tied, total } = lifespanPlacement(historical.life);
  assert.ok(above > 0 && below > 0 && tied > 0);
  assert.ok(Math.abs(above + below + tied - total) < 0.001);
});
