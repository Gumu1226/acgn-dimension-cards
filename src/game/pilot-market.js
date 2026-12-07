import { weighted } from './pack-rules.js';

export const marketTierWeights = [[60,'normal'],[24,'blue'],[12,'purple'],[4,'gold']];
const dayMs = 24 * 60 * 60 * 1000;
const beijingOffset = 8 * 60 * 60 * 1000;
export const exchangeDay = now => Math.floor((now + beijingOffset) / dayMs);
export const exchangeResetsAt = now => (exchangeDay(now) + 1) * dayMs - beijingOffset;

function drawStock(candidates, count, previous, random) {
  const remaining = candidates.slice();
  const previousKinds = new Set(previous.map(key => key.split(':')[0]));
  const offers = [];
  while (offers.length < count && remaining.length) {
    const tiers = marketTierWeights.filter(([,tier]) => remaining.some(kind => kind.shelf === tier));
    const tier = weighted(tiers, random);
    const pool = remaining.filter(kind => kind.shelf === tier);
    const fresh = pool.filter(kind => !previousKinds.has(kind.id));
    const choices = fresh.length ? fresh : pool;
    const kind = choices[Math.floor(random() * choices.length)];
    remaining.splice(remaining.indexOf(kind), 1);
    const size = tier === 'normal' ? (random() < .5 ? 3 : 5) : kind.size;
    offers.push(kind.id + ':' + size);
  }
  return offers;
}

export function createPilotMarket(kinds, hasCards) {
  const free = Object.values(kinds).filter(kind => kind.pilot &&
    marketTierWeights.some(([,tier]) => tier === kind.shelf) && hasCards(kind.id));
  const paid = free.filter(kind => kind.shelf !== 'normal');
  const costs = {blue:30, purple:60, gold:120};
  const prices = new Map(paid.map(kind => [kind.id + ':' + kind.size, kind.id === 'acgnTen' ? 90 : costs[kind.shelf]]));
  const shelfSize = Math.min(6,free.length), exchangeSize = Math.min(4,paid.length);
  return {
    shelfSize,
    price: key => prices.get(key),
    restoreShelf(offers) {
      const ids = offers.map(key => key.split(':')[0]);
      // Fill retired slots in place so a restored shelf keeps its claims and never rerolls.
      const replacements = marketTierWeights.flatMap(([,tier]) =>
        free.filter(kind => kind.shelf === tier && !ids.includes(kind.id)));
      return offers.map((key, index) => {
        if (Object.hasOwn(kinds, ids[index])) return key;
        const kind = replacements.shift();
        const size = kind.shelf === 'normal' ? key.split(':')[1] : kind.size;
        return kind.id + ':' + size;
      });
    },
    rollShelf: (previous = [], random = Math.random) => drawStock(free,shelfSize,previous,random),
    rollExchange: (previous = [], random = Math.random) => drawStock(paid,exchangeSize,previous,random),
    readExchange(value) {
      if (!Number.isSafeInteger(value?.day) || !Array.isArray(value.offers) ||
          value.offers.length !== exchangeSize || new Set(value.offers).size !== exchangeSize ||
          !value.offers.every(key => prices.has(key))) return null;
      return {day:value.day, offers:value.offers.slice()};
    },
  };
}
