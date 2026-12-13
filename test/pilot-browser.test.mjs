import assert from 'node:assert/strict';
import test from 'node:test';
import { browserOptions, checkRelease, checkCharge } from '../scripts/check-pilot-browser.mjs';

const root = 'https://pilot.example/', version = 'release-0123456789ab';
const base = root + version + '/', main = base + 'src/main.js';

test('浏览器预检默认留在本机，线上版本参数不得单独或错误使用', () => {
  assert.deepEqual(browserOptions([], 'chromium'),{engine:'chromium'});
  assert.deepEqual(browserOptions(['--url',root,'--expect-release',version], 'webkit'),
    {engine:'webkit',url:root,expected:version});
  for (const args of [
    ['--expect-release',version], ['--url',root,'--expect-release','main'],
    ['--url',root+'?pool=pilot'], ['--url','https://user:secret@pilot.example/'],
    ['--url','file:///tmp/site/'], ['--url',root,'--unknown'],
  ]) assert.throws(() => browserOptions(args,'chromium'));
  assert.throws(() => browserOptions([], 'unexpected'));
});

test('发布目录校验拒绝旧版、跨域资源和脚本串版', () => {
  assert.equal(checkRelease(root,base,main),version);
  assert.equal(checkRelease(root,base,'',version,version),version);
  assert.throws(() => checkRelease(root,base,'',version,'release-ffffffffffff'),/内嵌主脚本/);
  assert.equal(checkRelease(root,base,main,version),version);
  assert.throws(() => checkRelease(root,base,main,'release-ffffffffffff'),/预期发布/);
  assert.throws(() => checkRelease(root,base,root+'src/main.js',version),/主脚本/);
  assert.throws(() => checkRelease(root,base.replace('pilot','other'),main),/本站/);
  assert.throws(() => checkRelease(root,root,main),/本站/);
});

test('重复卡预抽只允许一次结算，其他库存、收藏和暂存包不得变动', () => {
  const card = 'bgm-7254';
  const before = {draws:17,dupes:16,shards:741,keys:[card],favorites:[card],
    packs:{'acgn:1':2,'acgnAnime:1':4},pending:{cards:[card]},parked:{'acgnAnime:1':{cards:[card]}}};
  const after = {...before,draws:18,dupes:17,shards:744,packs:{'acgn:1':1,'acgnAnime:1':4},pending:null};
  checkCharge(before,after);
  for (const change of [
    {draws:17}, {draws:19}, {dupes:18}, {shards:747}, {keys:[]}, {favorites:[]}, {parked:{}},
    {pending:before.pending}, {packs:before.packs}, {packs:{'acgnAnime:1':4}}, {packs:{'acgn:1':1}},
  ]) assert.throws(() => checkCharge(before,{...after,...change}));
});
