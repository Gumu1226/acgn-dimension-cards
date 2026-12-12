import { levelCost } from './level-rules.js';

export const trophyCategories = ['卡片收藏', '作品收藏', '六维收藏', '开包', '市场', '互动', '总进度'];
const tiers = ['N', 'R', 'SR', 'SSR', 'UR'];
const media = ['动画', '漫画', '游戏', '轻小说'];
const axes = {
  战力: [5, 20, 50, 100, 150, 300],
  智略: [5, 20, 50, 100, 250, 500],
  共情: [5, 20, 50, 100, 250, 500],
  人气: [5, 20, 50, 150, 400, 1000],
  幸运: [1, 3, 5, 10, 20, 40],
  魅力: [5, 20, 50, 100, 250, 500],
};
const axisNames = Object.keys(axes);

export function trophyScoreMask(scores) {
  let mask = 0;
  for (const [i, axis] of axisNames.entries()) {
    if (!Number.isFinite(scores?.[axis])) throw Error('缺少奖杯评分：' + axis);
    if (scores[axis] >= 70) mask |= 1 << i;
  }
  return mask;
}
const track = (id, name, category, steps, goal, options = {}) => ({id, name, category, steps, goal, ...options});

export const pilotTrophyTracks = [
  track('cards', '角色图鉴', 0, [10,100,500,1000,2000,3000,5000,8000,10000,12000], n => `收录 ${n} 张不同的卡`),
  track('tiers', '五档收录', 0, [1,5,15,30,60,100,200], n => `每个稀有度各收录 ${n} 张`, {breakdown:'tiers'}),
  track('media', '四媒介收录', 0, [5,20,50,100,150,250], n => `每种媒介各收录 ${n} 张`, {breakdown:'media'}),
  track('nr', 'N／R 图鉴', 0, [30,100,300,600,1000,2000,4000], n => `收录 ${n} 张不同的 N 或 R`),
  track('ur', 'UR 图鉴', 0, [1,5,15,30,60,120,250], n => `收录 ${n} 张不同的 UR`),
  track('edition', '新卡收录', 0, [10,30,80,150,300,500], n => `同一发行批次收录 ${n} 张`),
  track('works', '同作集齐', 1, [1,5,20,50,100,200,400], n => `集齐 ${n} 部至少有三张已发行卡的作品`),
  track('visited', '作品巡礼', 1, [10,50,150,300,600,1000,2000], n => `从 ${n} 部不同作品中各收录至少一张`),
  track('series', '系列收录', 1, [1,3,10,20,40], n => `在 ${n} 个系列中各收录至少三部作品`),
  track('crossMedia', '跨媒介收藏', 1, [1,3,10,20,30], n => `在 ${n} 个系列中各收录至少两种媒介`),
  ...Object.entries(axes).map(([axis, steps]) => track('axis-'+axis, axis+'收藏', 2, steps, n => `收录 ${n} 张${axis} ≥ 70 的卡`, {axis})),
  track('open', '拆包日记', 3, [3,25,100,300,1000,2000,3000], n => `累计开启 ${n} 个卡包`),
  track('kinds', '卡包体验', 3, [3,7,12,15,17], n => `开过 ${n} 种卡包`),
  track('threeNew', '一包三新', 3, [1,3,5,15,30], n => `单包收录三张新卡，累计达成 ${n} 次`),
  track('doubleHigh', '双重高能', 3, [1,5,15,30,60], n => `单包开出两张 SR 或以上，累计达成 ${n} 次`),
  track('ten', '十张包收藏', 3, [1,5,15,30,60], n => `累计开启 ${n} 个十张包`),
  track('doubleUr', '双虹', 3, [1,3], n => `单包开出两张 UR，累计达成 ${n} 次`, {bonus:true}),
  track('exchange', '星屑兑换', 4, [1,5,20,50,100], n => `成功用星屑兑换 ${n} 次`),
  track('complete', '图鉴补完', 4, [1,5,15,30,60], n => `开启 ${n} 个图鉴补完计划卡包`),
  track('paidKinds', '星屑淘货', 4, [2,4,6,7,9], n => `成功兑换 ${n} 种不同的卡包`),
  track('fav', '心头好', 5, [1,6,12,30,60], n => `同时收藏 ${n} 张卡`),
  track('gifts', '好友赠卡', 5, [1,5,20,50,100], n => `成功领取 ${n} 张好友赠卡`),
  track('total', '奖杯陈列室', 6, [10,30,60,90,120], n => `解锁其他常规奖杯的 ${n} 个阶段`),
];
const stageId = (row, goal) => row.id+':'+goal;
const stageIds = new Set(pilotTrophyTracks.flatMap(row => row.steps.map(goal => stageId(row, goal))));
const counters = ['threeNew', 'doubleHigh', 'doubleUr', 'exchange', 'complete'];

const packRewards = [
  ['acgn:1'],
  ['acgnRare:3'],
  ['acgnRare:3', 'acgnStar:1'],
  ['acgnTen:10', 'acgnSSR:1'],
  ['acgnTen:10', 'acgnSSR:1', 'acgnPremium:1'],
];

export function pilotTrophyGrade(row, index) {
  return row.bonus ? 4 : Math.floor(Math.max(0, index) * 4 / (row.steps.length - 1));
}

export function trophyExperience(row, index, level) {
  if (row.bonus) return 0;
  if (index === 0) return 1;
  if (index === 1) return 3;
  if (index === Math.ceil(row.steps.length / 2) - 1) return levelCost(level, true);
  if (index === row.steps.length - 1) {
    return [level, level + 1, level + 2].reduce((sum, lv) => sum + levelCost(lv, true), 0);
  }
  return 0;
}

export const trophyPackRewards = (row, index) => row.bonus ? [] : packRewards[pilotTrophyGrade(row, index)];

export function claimTrophyPacks(progress, track, index) {
  const rewards = trophyPackRewards(track, index);
  const id = stageId(track, track.steps[index]);
  if (!rewards.length || progress.rewarded.includes(id)) return [];
  progress.rewarded = [...progress.rewarded, id];
  return rewards;
}

export function migrateTrophyPacks(progress) {
  if (progress.rewardRules) return [];
  progress.rewardRules = true;
  progress.historical = progress.earned.slice();
  const earned = new Set(progress.historical);
  return pilotTrophyTracks.flatMap(track => {
    if (track.bonus) return [];
    const index = track.steps.findLastIndex(goal => earned.has(stageId(track, goal)));
    return index >= 0 && pilotTrophyGrade(track, index) >= 3 ? claimTrophyPacks(progress, track, index) : [];
  });
}

export function readPilotTrophies(raw) {
  if (!raw || raw.version !== 1) return null;
  const strings = (rows, valid, max) => Array.isArray(rows) ?
    [...new Set(rows.filter(value => typeof value === 'string' && valid(value)))].slice(0, max) : [];
  return {
    version:1,
    rewardRules:raw.rewardRules === true,
    historical:strings(raw.historical, value => stageIds.has(value), stageIds.size),
    rewarded:strings(raw.rewarded, value => stageIds.has(value), stageIds.size),
    earned:strings(raw.earned, value => stageIds.has(value), stageIds.size),
    completedWorks:strings(raw.completedWorks, value => /^\d+$/.test(value), 20000),
    paidKinds:strings(raw.paidKinds, value => /^acgn[A-Za-z]+$/.test(value), 200),
    counts:Object.fromEntries(counters.map(key => [key,
      Number.isSafeInteger(raw.counts?.[key]) && raw.counts[key] >= 0 ? raw.counts[key] : 0])),
  };
}

export const newPilotTrophies = (legacyCounts, rewardRules = true) => readPilotTrophies({
  version:1, rewardRules, counts:{doubleHigh:legacyCounts?.twin},
});

export function recordPilotPack(progress,{kind, grades, newCards}) {
  if (newCards >= 3) progress.counts.threeNew++;
  if (grades.filter(grade => grade >= 2).length >= 2) progress.counts.doubleHigh++;
  if (grades.filter(grade => grade === 4).length >= 2) progress.counts.doubleUr++;
  if (kind === 'acgnComplete') progress.counts.complete++;
}

export function recordPilotExchange(trophy, kind) {
  const progress = trophy.pilot;
  return {...trophy, pilot:{...progress, counts:{...progress.counts, exchange:progress.counts.exchange+1},
    paidKinds:[...new Set([...progress.paidKinds, kind])]}};
}

export function createPilotTrophies({cards, works, scores, seriesByWork, batches, trophyWaves, packKinds, paidKinds}) {
  const cardIds = new Set(cards.map(card => card.id));
  const workMedia = new Map(works.map(work => [work.id, work.medium]));
  const worksToCards = new Map();
  for (const card of cards) for (const id of new Set(card.works)) {
    if (!worksToCards.has(id)) worksToCards.set(id, []);
    worksToCards.get(id).push(card.id);
  }
  const completable = [...worksToCards].filter(([, members]) => members.length >= 3);
  // 首次旧档迁移发生在后台下载之前。批次和奖杯门槛必须同时就绪。
  const batchId = new Map(), scoreMasks = new Map();
  if (trophyWaves) {
    let offset = 0;
    for (const [batch, masks] of trophyWaves.entries()) for (const mask of masks) {
      const {id} = cards[offset++];
      batchId.set(id, batch);
      scoreMasks.set(id, mask);
    }
    if (offset !== cards.length) throw Error('奖杯索引与抽卡表张数不一致');
  } else {
    for (const [batch, ids] of batches.entries()) for (const id of ids) batchId.set(id, batch);
    for (const card of cards) if (scores[card.id]) scoreMasks.set(card.id, trophyScoreMask(scores[card.id]));
  }
  const knownPacks = new Set(packKinds), availablePaid = new Set(paidKinds);
  function collection(owned) {
    const tierCount = new Map(tiers.map(key => [key, 0]));
    const mediaCount = new Map(media.map(key => [key, 0]));
    const batchCount = new Map();
    const axesCount = new Map(Object.keys(axes).map(axis => [axis, 0]));
    let count = 0;
    for (const card of cards) if (owned.has(card.id)) {
      count++;
      tierCount.set(card.rarity, (tierCount.get(card.rarity) ?? 0)+1);
      const medium = workMedia.get(card.works[0]);
      if (mediaCount.has(medium)) mediaCount.set(medium, mediaCount.get(medium)+1);
      const batch = batchId.get(card.id);
      if (batch !== undefined) batchCount.set(batch, (batchCount.get(batch) ?? 0)+1);
      const mask = scoreMasks.get(card.id);
      for (const [i, axis] of axisNames.entries()) {
        if (mask & (1 << i)) axesCount.set(axis, axesCount.get(axis)+1);
      }
    }
    const visited = [...worksToCards].filter(([, members]) => members.some(id => owned.has(id))).map(([id]) => id);
    const grouped = new Map();
    for (const id of visited) {
      const series = seriesByWork[id];
      if (series === undefined) continue;
      if (!grouped.has(series)) grouped.set(series, []);
      grouped.get(series).push(id);
    }
    const groups = [...grouped.values()];
    const completed = completable.filter(([, members]) => members.every(id => owned.has(id))).map(([id]) => id);
    return {
      totals:{cards:count, tiers:Math.min(...tierCount.values()), media:Math.min(...mediaCount.values()),
        nr:tierCount.get('N')+tierCount.get('R'), ur:tierCount.get('UR'), edition:Math.max(0,...batchCount.values()),
        works:completed.length, visited:visited.length, series:groups.filter(ids => ids.length >= 3).length,
        crossMedia:groups.filter(ids => new Set(ids.map(id => workMedia.get(id)).filter(Boolean)).size >= 2).length,
        ...Object.fromEntries([...axesCount].map(([axis, hits]) => ['axis-'+axis, hits]))},
      breakdown:{tiers:[...tierCount], media:[...mediaCount]}, completed,
    };
  }
  const limits = {...collection(cardIds).totals, kinds:knownPacks.size, paidKinds:availablePaid.size, fav:cardIds.size};
  limits.total = pilotTrophyTracks.filter(row => row.id !== 'total' && !row.bonus)
    .reduce((sum,row) => sum+row.steps.filter(goal => goal <= (limits[row.id] ?? Infinity)).length, 0);

  function states(save, quiet) {
    const p = save.trophy.pilot, earned = new Set(p.earned);
    const owned = new Set(save.keys), current = collection(owned);
    const completedWorks = new Set([...p.completedWorks, ...current.completed]);
    const values = {...current.totals, ...p.counts, works:completedWorks.size,
      open:save.draws, fav:save.favorites.filter(id => cardIds.has(id)).length, gifts:save.trophy.n?.gifts ?? 0,
      kinds:new Set(save.trophy.kinds.filter(kind => knownPacks.has(kind))).size,
      ten:save.trophy.n?.ten ?? 0, paidKinds:p.paidKinds.length, total:0};
    const unlocked = [];
    const update = quiet !== undefined;
    const rows = pilotTrophyTracks.map(row => {
      const value = values[row.id], limit = limits[row.id] ?? Infinity;
      const stages = row.steps.map((goal, index) => {
        const id = stageId(row, goal), available = goal <= Math.max(limit, value);
        if (available && value >= goal && !earned.has(id) && update) {
          earned.add(id);
          if (!quiet) unlocked.push({track:row, index, goal});
        }
        return {goal, available, earned:earned.has(id)};
      });
      const reached = stages.filter(stage => stage.earned).length;
      if (row.id !== 'total' && !row.bonus) values.total += reached;
      const level = stages.findIndex(stage => !stage.earned);
      const done = level === -1;
      const next = stages[done ? stages.length-1 : level];
      return {
        track:row, stages, reached, value, done, level:done ? stages.length-1 : level, target:next.goal,
        blocked:!done && !next.available, ratio:done ? 1 : Math.min(1, value/next.goal),
        breakdown:current.breakdown[row.breakdown],
      };
    });
    const changed = p.earned.length !== earned.size || p.completedWorks.length !== completedWorks.size;
    if (update && changed) {
      p.earned = [...earned];
      p.completedWorks = [...completedWorks];
    }
    return {rows, unlocked, changed:update && changed};
  }
  function matchesAxis(id, axis) {
    const i = axisNames.indexOf(axis);
    return i >= 0 && Boolean(scoreMasks.get(id) & (1 << i));
  }
  return {states, matchesAxis};
}
