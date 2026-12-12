import { cards, works, groupNames } from '../data/edition.js';

const tiers = ['N', 'R', 'SR', 'SSR', 'UR'];
export const duplicateShards = [1, 3, 8, 20, 50];
export const defaultSortDirection = sort => sort === 'name' ? 'asc' : 'desc';

export function cardPerson(card) {
  return { id: card.id, name: card.name, tier: tiers.indexOf(card.rarity), card, wishId: 0 };
}

export function createCatalog(cards, works, groupNames, scores = {}) {
  const cardsById = new Map(cards.map(card => [card.id, card]));
  const worksById = new Map(works.map(work => [work.id, work]));
  // 只遍历一次卡表。跨作卡按原顺序进入各组，同一作品在一张卡上最多记一次。
  const cardsByWork = new Map(works.map(work => [work.id, []]));
  for (const card of cards) {
    const ids = card.works;
    for (const id of ids.length > 1 ? new Set(ids) : ids) cardsByWork.get(id)?.push(card);
  }
  const relatedWorks = card => card.works.map(id => worksById.get(id));

  function searchCards(keys, favorites, { query, work, group, tier, sort, direction = defaultSortDirection(sort), favoritesOnly }) {
    const terms = query.normalize('NFKC').trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matching = keys.slice().reverse().map(id => cardsById.get(id)).filter(card => {
      if (favoritesOnly && !favorites.has(card.id)) return false;
      if (tier !== null && tiers.indexOf(card.rarity) !== tier) return false;
      if (work && !card.works.includes(work)) return false;
      if (group && group !== card.group && !relatedWorks(card).some(entry => entry.medium === group)) return false;
      const character = cardsById.get(card.characterId);
      const names = [card.name, card.english, card.bgmId, character.name, character.english, groupNames[card.group],
        ...relatedWorks(card).flatMap(entry => [entry.name, entry.english, entry.id])].join(' ').normalize('NFKC').toLowerCase();
      return terms.every(term => names.includes(term));
    });
    const sign = direction === 'asc' ? 1 : -1;
    if (!sort || sort === 'recent') return sign === 1 ? matching.reverse() : matching;
    if (sort === 'tier') return matching.sort((a, b) => sign * (tiers.indexOf(a.rarity) - tiers.indexOf(b.rarity)));
    if (sort === 'name') return matching.sort((a, b) => sign * a.name.localeCompare(b.name, 'zh-CN'));
    matching.sort((a, b) => {
      const left = scores[a.id]?.[sort], right = scores[b.id]?.[sort];
      if (!Number.isFinite(left)) return Number.isFinite(right) ? 1 : 0;
      if (!Number.isFinite(right)) return -1;
      return sign * (left - right);
    });
    return matching;
  }
  return { cardsById, worksById, cardsByWork, relatedWorks, searchCards };
}

export const { cardsById, worksById, cardsByWork, relatedWorks, searchCards } = createCatalog(cards, works, groupNames);
