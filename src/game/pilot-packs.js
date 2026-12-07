// The scope identifies a player's entry. A recipe sets the eligible tiers and pack size.
export const pilotScopes = [
  { id: 'acgn', name: '综合', variants: ['acgn','acgnRare','acgnTen','acgnStar','acgnSSR','acgnPremium'] },
  ...[['Anime','动画'], ['Game','游戏'], ['Manga','漫画'], ['Novel','轻小说']].map(([key, name]) => ({
    id: 'acgn' + key, name, medium: name, variants: ['acgn' + key, 'acgn' + key + 'Rare'],
  })),
];

const perCard = [10, 7, 4, 2, 1];
// Issued packs keep their original pools when opened from a player's save.
export const retiredPilotPacks = [
  ['acgnTales', '仙乐传说包', '1557'],
  ['acgnClass', '暗杀教室包', '48620'],
].map(([id, name, work]) => ({ id, name, work, weights: perCard, size: 3, shelf: 'normal', pilot: true }));

const full = [
  ['acgn','综合普通包',0,1,'base'],
  ['acgnRare','综合稀有包',1,3,'blue'],
  ['acgnTen','群星十张包',1,10,'purple'],
  ['acgnStar','星辉包',2,1,'purple'],
  ['acgnSSR','至臻 SSR 包',3,1,'gold'],
  ['acgnPremium','典藏包',3,1,'gold'],
];

export function pilotPackKinds() {
  const kinds = {};
  function add(id, name, firstTier, size, shelf, scope) {
    const weights = perCard.map((value, tier) =>
      tier >= firstTier && (id !== 'acgnSSR' || tier === 3) ? value : 0);
    kinds[id] = { id, name, weights, size, shelf, pilot: true, medium: scope.medium };
  }
  for (const [id, name, first, size, shelf] of full) add(id, name, first, size, shelf, pilotScopes[0]);
  for (const scope of pilotScopes.slice(1)) {
    add(scope.id, scope.name + '包', 0, 3, 'normal', scope);
    add(scope.variants[1], '稀有' + scope.name + '包', 1, 3, 'blue', scope);
  }
  return kinds;
}
