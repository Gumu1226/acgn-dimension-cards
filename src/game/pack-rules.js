import { cards, works } from '../data/edition.js';
import { pilotPackKinds, retiredPilotPacks } from './pilot-packs.js';

export function weighted(items, rng){
  let value = rng() * items.reduce((sum, item) => sum + item[0], 0);
  for(const [weight, item] of items){
    if((value -= weight) < 0) return item;
  }
  return items[items.length - 1][1];
}

export function createPackRules(rarities, chooseWeighted = weighted, pilot = null) {
  const BASE_CARD_WEIGHTS = [10, 10, 5, 2, 1];
  const PACK_KINDS = pilot?.only ? {} : {
    base: { name: '游戏业界包', weights: BASE_CARD_WEIGHTS },
    rare: { name: '稀有角色包', shelf: 'blue', weights: [0, 50, 10, 5, 1] },
    superRare: { name: '女神变身包', shelf: 'purple', formsOnly: true, weights: [0, 0, 10, 5, 1] },
    mega: { name: '次元十连包', shelf: 'purple', weights: [0, 50, 10, 5, 1] },
    gold: { name: '至臻 SSR 包', shelf: 'gold', weights: [0, 0, 0, 1, 0] },
    ascension: { name: '女神之心包', shelf: 'gold', formsOnly: true, weights: [0, 0, 0, 5, 1] },
  };
  for (const work of pilot?.only ? [] : works) {
    PACK_KINDS[work.id] = { name: work.short + ' 包', shelf: 'normal', work: work.id, weights: BASE_CARD_WEIGHTS };
  }
  if (pilot) Object.assign(PACK_KINDS, pilotPackKinds());

  const knownKinds = new Map(Object.entries(PACK_KINDS));
  if (pilot) for (const kind of retiredPilotPacks) knownKinds.set(kind.id, kind);
  const defaultKind = pilot?.only ? PACK_KINDS.acgn : PACK_KINDS.base;
  const packKind = key => knownKinds.get(String(key).split(':')[0]) ?? defaultKind;
  const hasPackKind = id => knownKinds.has(id);
  const packCards = key => Number(String(key).split(':')[1]) || 1;
  const pools = new Map();
  for (const kind of knownKinds.values()) {
    const roster = kind.pilot ? pilot.cards : cards;
    const eligible = roster.filter(card => (!kind.work || card.works.includes(kind.work)) &&
      (!kind.formsOnly || card.formId !== 'base') &&
      (!kind.medium || card.works.some(id => pilot.works.some(w => w.id === id && w.medium === kind.medium))));
    const byTier = rarities.map(rarity => eligible.filter(card => card.rarity === rarity.key));
    if (!kind.pilot && !byTier.some((pool, i) => pool.length && kind.weights[i] > 0)) {
      throw Error('卡包缺少符合条件的角色：' + kind.name);
    }
    pools.set(kind, byTier);
  }

  function eligibleWeights(key, weights) {
    const kind = packKind(key);
    const tiers = pools.get(kind);
    weights ??= kind.weights.map((n, i) => kind.pilot ? n * tiers[i].length : n);
    return weights.map((weight, i) => kind.weights[i] && pools.get(kind)[i].length ? weight : 0);
  }
  function packTiers(key) {
    return eligibleWeights(key).flatMap((weight, i) => weight > 0 ? [rarities[i].key] : []);
  }
  function rollCardTier(weights = BASE_CARD_WEIGHTS, rng = Math.random) {
    return chooseWeighted(weights.map((weight, tier) => [weight, tier]).filter(([weight]) => weight > 0), rng);
  }
  function drawCharacter(key, weights, rng = Math.random) {
    if (!weights.some(weight => weight > 0)) throw Error('本包暂无符合条件的卡');
    const tier = rollCardTier(weights, rng);
    const pool = pools.get(packKind(key))[tier];
    return pool[Math.floor(rng() * pool.length)];
  }
  return { BASE_CARD_WEIGHTS, PACK_KINDS, hasPackKind, packKind, packCards, packTiers, rollCardTier, eligibleWeights, drawCharacter };
}
