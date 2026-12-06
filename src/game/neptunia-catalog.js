import { cards, works, groupNames } from '../data/neptunia.js';

const tiers = ['N', 'R', 'SR', 'SSR', 'UR'];
export const duplicateShards = [1, 3, 8, 20, 50];

export function cardPerson(card) {
  return { id: card.id, name: card.name, tier: tiers.indexOf(card.rarity), card, wishId: 0 };
}

export function createCatalog(cards, works, groupNames) {
  const cardsById = new Map(cards.map(card => [card.id, card]));
  const worksById = new Map(works.map(work => [work.id, work]));
  const cardsByWork = new Map(works.map(work => [work.id, cards.filter(card => card.works.includes(work.id))]));
  const relatedWorks = card => card.works.map(id => worksById.get(id));

  function searchCards(keys, favorites, { query, work, group, tier, sort, favoritesOnly }) {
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
    if (sort === 'tier') matching.sort((a, b) => tiers.indexOf(b.rarity) - tiers.indexOf(a.rarity));
    if (sort === 'name') matching.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
    return matching;
  }
  return { cardsById, worksById, cardsByWork, relatedWorks, searchCards };
}

export const { cardsById, worksById, cardsByWork, relatedWorks, searchCards } = createCatalog(cards, works, groupNames);
