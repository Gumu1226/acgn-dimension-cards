import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pilotCards, pilotWorks } from '../src/data/pilot.js';
import { pilotCards as drawCards, pilotWorks as drawWorks } from '../src/data/pilot-draw.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = path => readFileSync(join(root, path), 'utf8');

test('抽卡小表与全量名单同一顺序、同一卡号和稀有度', () => {
  assert.equal(drawCards.length, pilotCards.length);
  assert.ok(drawCards.length > 0);
  assert.equal(drawWorks.length, pilotWorks.length);
  for (let i = 0; i < pilotWorks.length; i++) assert.equal(drawWorks[i].id, pilotWorks[i].id);
  for (let i = 0; i < pilotCards.length; i++) {
    const full = pilotCards[i], draw = drawCards[i];
    assert.equal(draw.id, full.id);
    assert.equal(draw.characterId, full.characterId);
    assert.equal(draw.formId, full.formId);
    assert.equal(draw.bgmId, full.bgmId);
    assert.equal(draw.slot, full.slot);
    assert.equal(draw.name, full.name);
    assert.equal(draw.english, full.english);
    assert.equal(draw.group, full.group);
    assert.equal(draw.rarity, full.rarity);
    assert.deepEqual(draw.works, full.works);
    assert.equal(draw.printRevision, full.printRevision);
    assert.equal(draw.description, undefined);
    assert.equal(draw.art, undefined);
    assert.equal(draw.score, undefined);
  }
  assert.equal(new Set(drawCards.map(card => card.id)).size, drawCards.length);
});

test('首页不静态引入全量名单，开包仍等这一张的图', () => {
  const entryFiles = ['src/main.js', 'src/game.js', 'src/game/pilot-ui.js', 'src/game/card-faces.js', 'src/data/pilot-draw.js'];
  const banned = /from\s+['"][^'"]*pilot(?:-roster|-wave\d|-scores)?\.js['"]/;
  for (const file of entryFiles) assert.doesNotMatch(source(file), banned, file);
  const game = source('src/game.js');
  const parts = source('src/game/pilot-roster-parts.js');
  assert.doesNotMatch(parts, banned);
  assert.match(parts, /import\('\.\.\/data\/pilot-wave4\.js'\)/);
  assert.match(game, /loadPilotDetails/);
  assert.match(game, /loadPilotRoster/);
  assert.match(game, /await readyPrintPair/);
  assert.doesNotMatch(game, /hideNameplate|print-nameplate|peekPrintPair/);
  assert.doesNotMatch(source('src/game/card-faces.js'), /print-nameplate/);
});
