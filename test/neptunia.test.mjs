import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { cards, works } from '../src/data/neptunia.js';
import { cardsById, cardsByWork, searchCards } from '../src/game/neptunia-catalog.js';
import { createPackRules } from '../src/game/pack-rules.js';
import { ARCHIVE_FORMAT, encodeArchive, decodeArchive } from '../src/game/archive-code.js';

const rarities = ['N','R','SR','SSR','UR'].map(key => ({key}));
const rules = createPackRules(rarities);

test('every form and work resolves to an existing card, work and local WebP', async () => {
  assert.equal(cardsById.size, cards.length);
  const workIds = new Set(works.map(work => work.id));
  for (const card of cards) {
    assert.equal(cardsById.get(card.characterId).formId, 'base');
    assert.ok(card.works.length > 0);
    assert.equal(new Set(card.works).size, card.works.length);
    assert.ok(card.works.every(id => workIds.has(id)));
    const file = await readFile(new URL('../assets/neptunia/' + card.id + '.webp', import.meta.url));
    assert.equal(file.toString('ascii', 8, 12), 'WEBP');
  }
  assert.equal(cardsById.get('older-neptune').characterId, 'older-neptune');
  assert.equal(cardsById.get('purple-sister').characterId, 'nepgear');
});

test('each draw respects the advertised rarity, work and form restrictions', () => {
  for (const [id, kind] of Object.entries(rules.PACK_KINDS)) {
    const weights = rules.eligibleWeights(id), total = weights.reduce((a,b) => a+b);
    let below = 0;
    for (const [tier, weight] of weights.entries()) {
      if (!weight) continue;
      const members = cards.filter(card => card.rarity === rarities[tier].key &&
        (!kind.work || card.works.includes(kind.work)) && (!kind.formsOnly || card.formId !== 'base'));
      for (const [index, expected] of members.entries()) {
        const samples = [(below + weight / 2) / total, (index + .5) / members.length];
        assert.equal(rules.drawCharacter(id, weights, () => samples.shift()).id, expected.id);
      }
      below += weight;
    }
  }
  assert.deepEqual(rules.packTiers('gold:1'), ['SSR']);
  assert.deepEqual(rules.packTiers('ascension:1'), ['SSR','UR']);
});

test('one form is discoverable by character name and belongs to each credited work', () => {
  const card=cardsById.get('purple-sister');
  const result=searchCards([card.id], new Set(), {query:'Nepgear',sort:'recent',tier:null});
  assert.deepEqual(result,[card]);
  for (const work of card.works) assert.equal(cardsByWork.get(work).filter(row=>row.id===card.id).length,1);
});

test('a theme archive round-trips pending slots, currency and favorites', async () => {
  const saved = {keys:['purple-heart'], favorites:['purple-heart'], shards:100, dupes:2,
    pending:{pack:'base:3', cards:['neptune'], rest:[{key:'neptune'},{key:'purple-heart'}]}};
  const code=await encodeArchive(saved);
  assert.match(code,/^NEP1\./);
  const restored=await decodeArchive(code);
  assert.equal(restored.format,ARCHIVE_FORMAT);
  assert.deepEqual(restored.save,saved);
  await assert.rejects(decodeArchive(code.replace(/^NEP1/,'100B1')));
});
