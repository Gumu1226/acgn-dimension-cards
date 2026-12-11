// 从全量名单抄一份抽卡用的小表。不改稀有度、卡号、作品或名字。
import { writeFileSync } from 'node:fs';
import { pilotCards, pilotWorks } from '../src/data/pilot.js';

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
writeFileSync(file, body);
console.log(`pilot-draw.js ${pilotCards.length} 张，${pilotWorks.length} 部`);
