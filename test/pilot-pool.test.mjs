import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  loadPilotPool, checkPilotPool, checkCatalog, checkScoresAndWaves, checkMarket, checkGifts, checkShare,
} from '../scripts/check-pilot-pool.mjs';

// Inject faults into copies in memory, never edit a generated file or the imported game modules.
const pool = await loadPilotPool();
const [first, second] = pool.cards;
const change = (rows, patch, i = 0) => rows.with(i, { ...rows.at(i), ...patch });

test('追加发行批次同步到全池、奖杯、礼物和分享，历史包仍按签发时的名单开包', () => {
  const bgmId = '999999999', id = 'bgm-' + bgmId;
  const fields = { id, characterId:id, bgmId, slot:bgmId };
  const card = { ...first, ...fields };
  const asset = pool.manifest.find(row => row.卡号 === first.id);
  const scores = pool.scores[first.id];
  const result = checkPilotPool({
    ...pool,
    cards: [...pool.cards, card],
    drawCards: [...pool.drawCards, { ...pool.drawCards[0], ...fields }],
    manifest: [...pool.manifest, { ...asset, 卡号:id, 人物主编号:bgmId }],
    scores: { ...pool.scores, [id]:scores },
    expectedScores: { ...pool.expectedScores, [id]:scores },
    waves: [...pool.waves, [id]],
    trophyWaves: [...pool.trophyWaves, [pool.trophyWaves[0][0]]],
  });
  assert.ok(result.includes((pool.cards.length + 1).toLocaleString('en-US') + ' 张双面角色收藏卡'));
});

test('重新占用永久卡号、人物或形态不允许，资产登记与卡位必须对应', () => {
  assert.throws(() => checkCatalog({ ...pool, cards:change(pool.cards, {id:second.id}) }), /永久卡号 重复/);
  assert.throws(() => checkCatalog({ ...pool, cards:change(pool.cards, {characterId:second.characterId}) }), /人物＋形态 重复/);
  assert.throws(() => checkCatalog({ ...pool, manifest:change(pool.manifest, {形态:'other'}) }), /资产清单 .*形态/);
});

test('抽卡表不能漏英文、版本、作品简称，也不能带入大表字段', () => {
  for (const field of ['english','printRevision','works']) {
    const drawCards = change(pool.drawCards, { [field]:null });
    assert.throws(() => checkCatalog({ ...pool, drawCards }), new RegExp(first.id + '.*' + field));
  }
  assert.throws(() => checkCatalog({ ...pool, drawWorks:change(pool.drawWorks, {short:'旧简称'}) }), /pilot-draw.*short/);
  assert.throws(() => checkCatalog({ ...pool, drawCards:change(pool.drawCards, {art:{}}) }), /多出 art/);
});

test('查出不存在的次要作品、漏登记及串错的系列', () => {
  const cards = change(pool.cards, {works:[...first.works,'unknown']});
  assert.throws(() => checkCatalog({ ...pool, cards }), /引用未知作品 unknown/);
  const series = { ...pool.series }, work = Object.keys(series)[0];
  delete series[work];
  assert.throws(() => checkCatalog({ ...pool, series }), new RegExp('缺少 ' + work));
  series[work] = 'wrong';
  assert.throws(() => checkCatalog({ ...pool, series }), new RegExp('作品 ' + work + '.*wrong'));
});

test('评分偏差即使没跨过奖杯门槛也要报出卡号和轴，缺卡和孤立六维同样拒绝', () => {
  const id = first.id, row = pool.scores[id];
  const scores = { ...pool.scores, [id]:{ ...row, 智略:row.智略 === 70 ? 90 : 70 } };
  assert.throws(() => checkScoresAndWaves({ ...pool, scores }), new RegExp(id + '.智略'));
  delete scores[id];
  assert.throws(() => checkScoresAndWaves({ ...pool, scores }), new RegExp('缺少 ' + id));
  assert.throws(() => checkScoresAndWaves({ ...pool, scores:{ ...pool.scores, ghost:row } }), /多出 ghost/);
});

test('发行批次漏接、同张数跨批串位及 70 分达标标记变动均可定位', () => {
  assert.throws(() => checkScoresAndWaves({ ...pool, trophyWaves:pool.trophyWaves.slice(0,-1) }), /批次数/);
  const waves = pool.waves.map(wave => wave.slice());
  [waves[0][0], waves[1][0]] = [waves[1][0], waves[0][0]];
  assert.throws(() => checkScoresAndWaves({ ...pool, waves }), /第 1 批 抽卡表 缺少/);
  const trophyWaves = pool.trophyWaves.map(wave => wave.slice());
  trophyWaves[0][0] ^= 2;
  assert.throws(() => checkScoresAndWaves({ ...pool, trophyWaves }), new RegExp('trophy-index.*' + first.id));
});

test('新卡包漏人、专题包误收后续批次及旧作品包失效都须拦截', () => {
  const groups = structuredClone(pool.groups);
  const removed = groups[0][0].pop();
  assert.throws(() => checkMarket({ ...pool, groups }), new RegExp('w2 .*缺少 ' + removed));
  const theme = pool.themes[0];
  const later = pool.waves.slice(2).flat().find(id => pool.scores[id][theme.axis] >= theme.minimum);
  assert.ok(later);
  const themes = change(pool.themes, {ids:[...theme.ids,later]});
  assert.throws(() => checkMarket({ ...pool, themes }), new RegExp(theme.edition + '.*多出 ' + later));
  const drawCards = pool.drawCards.filter(card => !card.works.includes('1557'));
  assert.throws(() => checkMarket({ ...pool, drawCards }), /acgnTales:3 .*无卡可抽/);
});

test('赠卡目录漏掉末张时报告对应永久卡号', () => {
  const card = pool.cards.at(-1);
  assert.throws(() => checkGifts({ cards:[card], drawCards:[] }), new RegExp(card.id + ' 赠卡目录'));
});

test('分享张数若写死即使碰巧等于今天也拦截，文案和发布元数据都要同步', () => {
  const literal = JSON.stringify(pool.cards.length.toLocaleString('en-US'));
  const build = pool.build.replace("pilotCards.length.toLocaleString('en-US')", literal);
  assert.throws(() => checkShare({ ...pool, build }), /build-pilot-site.*分享文案/);
  const publish = pool.publish.replace('游戏与轻小说', '游戏');
  assert.throws(() => checkShare({ ...pool, publish }), /publish-pilot-site.*分享文案/);
  assert.throws(() => checkShare({ ...pool, publish:pool.publish.replace('displayDescription','old') }), /未同步/);
});

test('命令在末张小表出错时返回 1 并输出确切字段，不写入文件', () => {
  const probe = `
    import { pilotCards } from './src/data/pilot-draw.js';
    pilotCards.at(-1).english = null;
    await import('./scripts/check-pilot-pool.mjs');`;
  const result = spawnSync(process.execPath, ['--input-type=module', '--eval', probe, 'scripts/check-pilot-pool.mjs'],
    { cwd:new URL('../', import.meta.url), encoding:'utf8' });
  assert.equal(result.status, 1, result.stderr);
  assert.ok(result.stderr.includes(pool.cards.at(-1).id + '.english'), result.stderr);
});
