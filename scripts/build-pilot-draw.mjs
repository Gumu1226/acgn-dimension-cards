// 从全量名单抄一份抽卡用的小表。不改稀有度、卡号、作品或名字。
import { writeFileSync } from 'node:fs';
import { pilotCards, pilotWorks } from '../src/data/pilot.js';
import { pilotScores } from '../src/data/pilot-scores.js';
import { firstWaveIds } from '../src/data/pilot-pack-editions.js';
import { rosterCards } from '../src/data/pilot-roster.js';
import { waveTwoCards } from '../src/data/pilot-wave2.js';
import { waveThreeCards } from '../src/data/pilot-wave3.js';
import { waveFourCards } from '../src/data/pilot-wave4.js';
import { trophyScoreMask } from '../src/game/pilot-trophies.js';

const cardFields = ['id', 'characterId', 'formId', 'bgmId', 'slot', 'name', 'english', 'group', 'rarity', 'works', 'printRevision'];
const workFields = ['id', 'name', 'short', 'medium'];
const pick = (row, fields) => Object.fromEntries(fields.filter(key => row[key] !== undefined).map(key => [key, row[key]]));
const file = new URL('../src/data/pilot-draw.js', import.meta.url);
const body = `// 抽卡用的完整小表。由 scripts/build-pilot-draw.mjs 从全量名单抄出。
// 只留抽卡和进站要的字段。稀有度、卡号、作品、名字与全量名单一致。
// 简介、评分原文和图稿信息在后台的全量名单里，不放进这张表。
export const pilotWorks = ${JSON.stringify(pilotWorks.map(work => pick(work, workFields)))};
export const pilotCards = ${JSON.stringify(pilotCards.map(card => pick(card, cardFields)))};
`;
// 按发行名单分组，不从市场的「新卡实装」专题包反推发行批次。
const waves = [firstWaveIds, ...[waveTwoCards, waveThreeCards, waveFourCards].map(cards => cards.map(c => c.id))];
let offset = 0;
const masks = waves.map(ids => {
  const remaining = new Set(ids);
  return ids.map(() => {
    const card = pilotCards[offset++];
    if (!remaining.delete(card?.id)) throw Error('抽卡表与发行批次不一致：' + card?.id);
    return trophyScoreMask(pilotScores[card.id]);
  });
});
if (offset !== pilotCards.length) throw Error('有未登记发行批次的卡');
// pilot.js 的开头几张样卡没有独立分表。单独摘出，避免打开任一张就连带加载所有批次。
const initialCount = pilotCards.indexOf(rosterCards[0]);
if (initialCount <= 0 || initialCount + rosterCards.length !== firstWaveIds.length) throw Error('首批资料分表不一致');
const generated = '// 由 scripts/build-pilot-draw.mjs 从完整名单生成。\n';
writeFileSync(new URL('initial-cards.js', file),
  generated + 'export const initialCards = ' + JSON.stringify(pilotCards.slice(0, initialCount)) + ';\n');
const works = pilotWorks.map(work => pick(work, ['id', 'english', 'year', 'source']));
writeFileSync(new URL('work-index.js', file), generated +
  'export const initialCount = ' + initialCount + ';\n' +
  'export const workIndex = ' + JSON.stringify(works) + ';\n');
writeFileSync(file, body);
writeFileSync(new URL('trophy-index.js', file),
  '// 由 scripts/build-pilot-draw.mjs 生成。每批一行，顺序同抽卡表，每张卡仅保留六项达标标志。\n' +
  'export const trophyWaves = [\n' + masks.map(wave => '  ' + JSON.stringify(wave)).join(',\n') + '\n];\n');
console.log(`pilot-draw.js ${pilotCards.length} 张，${pilotWorks.length} 部`);
