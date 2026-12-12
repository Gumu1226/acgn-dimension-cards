// Read-only preflight for the standalone pilot. No PNGs, Git objects, builds or network calls.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { pathToFileURL } from 'node:url';
import { projectRoot } from './project.mjs';
import { pilotCards as cards, pilotWorks as works } from '../src/data/pilot.js';
import { pilotCards as drawCards, pilotWorks as drawWorks } from '../src/data/pilot-draw.js';
import { pilotSeries as series } from '../src/data/pilot-series.js';
import { pilotScores as scores } from '../src/data/pilot-scores.js';
import { workIndex } from '../src/data/work-index.js';
import { detailReaders } from '../src/game/pilot-roster-parts.js';
import { detailGroups } from '../src/game/pilot-roster-load.js';
import { trophyWaves } from '../src/data/trophy-index.js';
import { firstWaveIds, debutGroups, themeEditions } from '../src/data/pilot-pack-editions.js';
import { waveThreeDebutGroups } from '../src/data/pilot-wave3-editions.js';
import { scoreAxes } from '../src/game/card-faces.js';
import { trophyScoreMask } from '../src/game/pilot-trophies.js';
import { createPackRules } from '../src/game/pack-rules.js';
import { pilotScopes, debutVolumes, issuedDebutVolumes, currentPackKey } from '../src/game/pilot-packs.js';
import { createPilotMarket, debutSupply, themeSupply } from '../src/game/pilot-market.js';
import { createGiftCatalog, giftCodeFor, giftBits, giftFromBits } from '../src/game/card-gifts.js';

const tiers = ['N', 'R', 'SR', 'SSR', 'UR'];
const media = ['动画', '漫画', '游戏', '轻小说'];
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const ids = list => list.map(card => card.id);

function check(condition, message) {
  if (!condition) throw Error(message);
}

function same(label, actual, expected) {
  if (!isDeepStrictEqual(actual, expected)) {
    throw Error(`${label} 应为 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`);
  }
}

function unique(label, values) {
  const set = new Set();
  for (const value of values) {
    check(!set.has(value), `${label} 重复 ${value}`);
    set.add(value);
  }
  return set;
}

function members(label, actual, expected) {
  const found = unique(label, actual), wanted = new Set(expected);
  for (const id of wanted) check(found.has(id), `${label} 缺少 ${id}`);
  for (const id of found) check(wanted.has(id), `${label} 多出 ${id}`);
}

// Reuse the CSV joins and accepted series paths in the two existing generators.
// Their only export is a JSON object with a trailing comma. Never run their write entry points.
function reference(name, generator) {
  const source = execFileSync('python3', ['-B', '-c',
    'import runpy, sys; print(runpy.run_path(sys.argv[1])[sys.argv[2]]())',
    'scripts/sync-pilot-' + name + '.py', generator],
  { cwd: projectRoot, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  return JSON.parse(source.slice(source.indexOf('{'), source.lastIndexOf('}') + 1).replace(/,\s*}$/, '}'));
}

export async function loadPilotPool() {
  // 检查浏览器实际按需加载的分表及检索字段，避免生成物落后于全量名单。
  same('作品检索表数量', workIndex.length, works.length);
  for (const [i, work] of works.entries()) {
    same('作品检索表 ' + work.id, { ...drawWorks[i], ...workIndex[i] }, work);
  }
  let total = 0;
  for (const [part, readPart] of detailReaders.entries()) {
    const rows = await readPart();
    same('资料分表 ' + part + ' 数量', rows.length, detailGroups[part].size);
    for (const row of rows) same('资料分表 ' + part + ' ' + row.id, row, cards[total++]);
  }
  same('资料分表总数', total, cards.length);
  // A new wave can be present on disk but missing from pilot.js or the trophy generator.
  const directory = new URL('../src/data/', import.meta.url);
  const numbers = readdirSync(directory).flatMap(file => {
    const match = /^pilot-wave(\d+)\.js$/.exec(file);
    return match ? [Number(match[1])] : [];
  }).sort((a,b) => a-b);
  const waves = [firstWaveIds];
  for (const n of numbers) {
    same('发行批次编号', n, waves.length + 1);
    const file = 'pilot-wave' + n + '.js';
    const exports = Object.entries(await import(new URL(file, directory))).filter(([key]) => key.endsWith('Cards'));
    same(file + ' 卡表数量', exports.length, 1);
    waves.push(ids(exports[0][1]));
  }
  return {
    cards, works, drawCards, drawWorks, scores, series, trophyWaves, waves,
    manifest: JSON.parse(read('docs/project/design/角色卡资产/资产清单.json')).跨作品成卡,
    expectedScores: reference('scores', 'score_module'), expectedSeries: reference('series', 'series_module'),
    groups: [debutGroups, waveThreeDebutGroups], themes: themeEditions,
    build: read('scripts/build-pilot-site.mjs'), publish: read('scripts/publish-pilot-site.mjs'),
  };
}

function checkDraw(label, full, draw, fields) {
  same('pilot-draw.js ' + label + '数量', draw.length, full.length);
  for (const [i, row] of full.entries()) {
    const where = `pilot-draw.js ${label}[${i}] ${row.id}`;
    const expected = fields.filter(key => Object.hasOwn(row, key));
    check(draw[i], where + ' 缺失');
    members(where + ' 字段', Object.keys(draw[i]), expected);
    for (const key of expected) same(where + '.' + key, draw[i][key], row[key]);
  }
}

export function checkCatalog({ cards, works, drawCards, drawWorks, manifest, series, expectedSeries }) {
  check(cards.length > 0, 'pilot.js 卡池为空');
  unique('永久卡号', ids(cards));
  unique('人物＋形态', cards.map(c => c.characterId + '/' + c.formId));
  unique('名册编号', cards.map(c => c.slot));
  unique('作品编号', ids(works));
  const byWork = new Map(works.map(w => [w.id, w]));
  const assets = new Map(manifest.map(row => [row.卡号, row]));
  members('资产清单.跨作品成卡', manifest.map(row => row.卡号), ids(cards));
  for (const work of works) {
    check(/^\d+$/.test(work.id) && work.name?.trim() && work.short?.trim() && media.includes(work.medium),
      `pilot.js 作品 ${work.id} 的编号、名称、简称或媒介无效`);
  }
  const used = new Set();
  for (const card of cards) {
    const { id, characterId, formId, bgmId } = card;
    check(/^\d+$/.test(bgmId) && id && card.slot && formId && card.name?.trim() && card.english?.trim(), id + ' 身份或名称缺失');
    check(Number.isInteger(card.printRevision ?? 1) && (card.printRevision ?? 1) > 0, id + ' 成卡版本无效');
    same(id + '.characterId', characterId, 'bgm-' + bgmId);
    if (formId === 'base') same(id + ' 通常形象永久卡号', id, characterId);
    check(tiers.includes(card.rarity), id + ' 稀有度无效 ' + card.rarity);
    check(Array.isArray(card.works) && card.works.length, id + ' 缺少评分作品');
    for (const work of unique(id + '.works', card.works)) {
      check(byWork.has(work), `${id} 引用未知作品 ${work}`);
      used.add(work);
    }
    same(id + '.group', card.group, byWork.get(card.works[0]).medium);
    const asset = assets.get(id);
    for (const [field,key] of Object.entries({ bgmId:'人物主编号', formId:'形态', name:'姓名', rarity:'稀有度', works:'作品' })) {
      same(`资产清单 ${id}.${key}`, asset[key], card[field]);
    }
    same(`资产清单 ${id}.成卡版本`, asset.成卡版本 ?? 1, card.printRevision ?? 1);
  }
  members('作品表', byWork.keys(), used);
  members('pilot-series.js 作品', Object.keys(series), Object.keys(expectedSeries));
  for (const [work, parent] of Object.entries(expectedSeries)) {
    same('pilot-series.js 作品 ' + work, series[work], parent);
  }
  checkDraw('作品', works, drawWorks, ['id','name','short','medium']);
  checkDraw('角色', cards, drawCards, ['id','characterId','formId','bgmId','slot','name','english','group','rarity','works','printRevision']);
}

export function checkScoresAndWaves({ cards, waves, scores, expectedScores, trophyWaves }) {
  members('pilot-scores.js', Object.keys(scores), ids(cards));
  members('发行批次', waves.flat(), ids(cards));
  same('trophy-index.js 批次数', trophyWaves.length, waves.length);
  let offset = 0;
  for (const [batch, wave] of waves.entries()) {
    const label = '第 ' + (batch + 1) + ' 批';
    check(wave.length, label + ' 发行名单为空');
    members(label + ' 抽卡表', ids(cards.slice(offset, offset + wave.length)), wave);
    const masks = trophyWaves[batch];
    same('trophy-index.js ' + label + ' 张数', masks?.length, wave.length);
    for (let i = 0; i < wave.length; i++) {
      const card = cards[offset++], id = card.id, row = scores[id];
      check(row && expectedScores[id], `${id} 缺少六维或评分底稿`);
      members('pilot-scores.js ' + id, Object.keys(row), scoreAxes);
      let mask = 0;
      for (const [bit, axis] of scoreAxes.entries()) {
        same(`pilot-scores.js ${id}.${axis}`, row[axis], expectedScores[id][axis]);
        check(Number.isFinite(row[axis]) && row[axis] >= 0 && row[axis] <= 100, `${id}.${axis} 超出 0–100`);
        if (row[axis] >= 70) mask |= 1 << bit;
      }
      same(id + ' 人气', row.人气, Number(card.popularity.toFixed(2)));
      same(`奖杯六维门槛 ${id}`, trophyScoreMask(row), mask);
      same(`trophy-index.js ${label}[${i}] ${id}`, masks[i], mask);
    }
  }
}

export function checkMarket({ drawCards, drawWorks, waves, groups, themes, scores }) {
  const rules = createPackRules(tiers.map(key => ({ key })), undefined, { only:true, cards:drawCards, works:drawWorks });
  const kinds = rules.PACK_KINDS;
  const market = createPilotMarket(kinds, id => rules.eligibleWeights(id).some(Boolean));
  const medium = new Map(drawWorks.map(w => [w.id, w.medium]));
  const all = ids(drawCards);
  const rarity = new Map(drawCards.map(c => [c.id, c.rarity]));
  function checkSlot(key, expected, slot = 0) {
    const where = `${key} 第 ${slot + 1} 位`;
    check(rules.validPack(key), key + ' 无法识别');
    check(expected.length, where + ' 无卡可抽');
    members(where, ids(rules.eligibleCards(key, slot)), expected);
    const weights = rules.packKind(key).weights;
    const counts = [0,0,0,0,0];
    for (const id of expected) counts[tiers.indexOf(rarity.get(id))]++;
    same(where + ' 档位权重', rules.eligibleWeights(key, undefined, slot), counts.map((n,i) => n * weights[i]));
  }

  members('市场入口', pilotScopes.flatMap(scope => scope.variants), Object.keys(kinds));
  for (const kind of Object.values(kinds)) {
    if (kind.shelf === 'event') continue;
    const expected = drawCards.filter(c => kind.weights[tiers.indexOf(c.rarity)] > 0 &&
      (!kind.medium || c.works.some(id => medium.get(id) === kind.medium)));
    const key = currentPackKey(kind);
    checkSlot(key, ids(expected));
    if (kind.shelf === 'normal') {
      const large = kind.id + ':5';
      checkSlot(large, ids(expected));
      check(market.hasShelfKey(large), large + ' 未接入货架');
    }
    if (['blue','purple','gold'].includes(kind.shelf)) {
      check(market.price(key) > 0, key + ' 无法星屑兑换');
    }
    if (!['base','daily'].includes(kind.shelf)) check(market.hasShelfKey(key), key + ' 未接入货架');
  }
  for (const key of ['acgn:1','acgnComplete:3']) checkSlot(key, all);

  // 已退市的作品包仍可从旧库存开出。按当期发行名单验证新卡包，绝不从最新池反推余位。
  for (const [id, work] of [['acgnTales','1557'], ['acgnClass','48620']]) {
    for (const size of [3,5]) {
      const key = id + ':' + size;
      check(!market.hasShelfKey(key) && !kinds[id], key + ' 旧包不应重新上架');
      checkSlot(key, ids(drawCards.filter(c => c.works.includes(work))));
    }
  }
  const editions = [];
  for (const [i, batches] of groups.entries()) {
    const prefix = 'w' + (i + 2);
    members(prefix + ' 新卡包分组', batches.flat(), waves[i + 1]);
    const rest = waves.slice(0, i + 2).flat();
    for (const [index, batch] of batches.entries()) {
      const edition = prefix + String.fromCharCode(65 + index);
      editions.push(edition);
      const key = 'acgnDebut:3:' + edition;
      checkSlot(key, batch);
      for (const slot of [1,2]) checkSlot(key, rest, slot);
    }
  }
  members('历期新卡包', issuedDebutVolumes.map(v => v.edition), editions);
  const monday = Date.UTC(2026,11,7);
  const current = debutVolumes[0]?.wave;
  check(current, '新卡实装未指定供货批次');
  members('新卡实装供货', debutVolumes.map(v => v.edition), editions.filter(id => id.startsWith(current)));
  for (const {edition} of debutVolumes) {
    const key = currentPackKey(kinds.acgnDebut, edition);
    check(rules.validPack(key), key + ' 供货批次无效');
    same(key + ' 供货', debutSupply(monday, edition).key, key);
  }

  // 首轮三款专题包签发于第二批，第三、四批达到同一分数也不属于这些旧包。
  const issued = { mind1:'智略', empathy1:'共情', power1:'战力' };
  members('专题包版本', themes.map(t => t.edition), Object.keys(issued));
  for (const [week, theme] of themes.entries()) {
    const { edition, axis, minimum } = theme;
    const key = 'acgnTheme:3:' + edition;
    same(key + ' 维度', axis, issued[edition]);
    same(key + ' 门槛', minimum, 70);
    const expected = waves.slice(0,2).flat().filter(id => scores[id][axis] >= minimum);
    members(key + ' 发行名单', theme.ids, expected);
    for (const slot of [0,1,2]) checkSlot(key, expected, slot);
    const now = monday + week * 7 * 86400000;
    const supply = themeSupply(now) ?? themeSupply(now + 86400000);
    same(key + ' 轮换', supply?.key, key);
  }
  return `${Object.keys(kinds).length} 种卡包，${editions.length} 组新卡包，${themes.length} 个专题包，2 种退市包`;
}

export function checkGifts({ cards, drawCards }) {
  const find = createGiftCatalog(drawCards);
  for (const card of cards) {
    const code = giftCodeFor(card);
    same(card.id + ' 分享图礼物码', giftFromBits(giftBits(code)), code);
    same(card.id + ' 赠卡目录', find(code)?.id, card.id);
  }
}

// Both entry scripts have side effects. Inspect the count and copy without importing either.
export function checkShare({ cards, build, publish }) {
  // A literal matching today's count must also fail, before the next expansion.
  const count = '<pilotCards.length>';
  const expected = count + ' 张双面角色收藏卡，涵盖动画、漫画、游戏与轻小说。';
  const countExpression = /pilotCards\.length\.toLocaleString\(\s*['"]en-US['"]\s*\)/g;
  for (const [name, source] of [['build-pilot-site.mjs', build], ['publish-pilot-site.mjs', publish]]) {
    const text = source.replace(countExpression, count);
    const template = /\bshareDescription\s*=[^\n`]*`([^`]+)`/.exec(text)?.[1];
    check(template, name + ' 未找到分享文案');
    const label = /\bcardCountLabel\s*=\s*(<pilotCards\.length>)/.exec(text)?.[1];
    const actual = template.replace('${cardCountLabel}', label).replace('${' + count + '}', count);
    same(name + ' 分享文案', actual, expected);
  }
  check(/\bdescription\s*=\s*shareDescription\(\)/.test(publish) &&
    /displayDescription\s*:\s*description\s*[,}]/.test(publish) &&
    /viewer\s*:\s*\{[^}]*\bdescription\s*(?::\s*description\s*)?[,}]/.test(publish),
    'publish-pilot-site.mjs 未同步 here.now 分享文案');
  return expected.replace(count, cards.length.toLocaleString('en-US'));
}

export function checkPilotPool(pool) {
  checkCatalog(pool);
  checkScoresAndWaves(pool);
  const packs = checkMarket(pool);
  checkGifts(pool);
  const description = checkShare(pool);
  const { cards, works, series, waves } = pool;
  return [
    `跨作品卡池通过。共 ${cards.length} 张（${waves.map(w => w.length).join(' + ')}），${works.length} 部作品，${new Set(Object.values(series)).size} 个关联系列。`,
    `永久身份、抽卡小表、六维与奖杯索引一致。${packs}，${cards.length} 个礼物码通过。`,
    '分享文案　' + description,
  ].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(checkPilotPool(await loadPilotPool()));
  } catch (error) {
    console.error('跨作品卡池检查失败：' + error.message);
    process.exitCode = 1;
  }
}
