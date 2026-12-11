// 全量名单在首页可点之后再下载。抽卡始终用已经到齐的小表，不会用半份名单。
import { pilotCards, pilotWorks } from '../data/pilot-draw.js';
import { installPilotScores } from '../data/pilot-score-store.js';

let promise;

export function loadPilotRoster() {
  promise ??= Promise.all([
    import('../data/pilot.js'),
    import('../data/pilot-scores.js'),
  ]).then(([roster, scores]) => {
    if (roster.pilotCards.length !== pilotCards.length) throw Error('大名单张数和抽卡表不一致');
    const byId = new Map(roster.pilotCards.map(card => [card.id, card]));
    for (const card of pilotCards) {
      const full = byId.get(card.id);
      if (!full || full.rarity !== card.rarity || full.id !== card.id || full.works.join('\0') !== card.works.join('\0')) {
        throw Error('抽卡表和名单对不上：' + (card.id || full?.id));
      }
      Object.assign(card, full);
    }
    const worksById = new Map(roster.pilotWorks.map(work => [work.id, work]));
    for (const work of pilotWorks) {
      const full = worksById.get(work.id);
      if (full) Object.assign(work, full);
    }
    installPilotScores(scores.pilotScores);
    return pilotCards.length;
  });
  return promise;
}
