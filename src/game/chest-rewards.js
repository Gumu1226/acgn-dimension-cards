const CHEST_ODDS = [['base', 60], ['normal', 20], ['blue', 10], ['purple', 5], ['gold', 5]];

export const pilotChestPackCount = level => level < 20 ? 1 : level < 100 ? 2 : 3;

// Keep the visible chest total for older saves. An unclassified chest was earned
// under the one-pack rules. Newly earned chests have monotonically rising sizes.
export function readPilotChestRewards(chests, raw) {
  const sizes = [0, 0, 0];
  if (!Array.isArray(raw)) return sizes;
  let remaining = chests;
  for (const index of sizes.keys()) {
    const count = raw[index];
    if (!Number.isSafeInteger(count) || count < 0) return [0, 0, 0];
    sizes[index] = Math.min(count, remaining);
    remaining -= sizes[index];
  }
  return sizes;
}

export function addPilotChestRewards(state, firstLevel, levels) {
  const counts = state.chestRewards.slice();
  for (let i = 0; i < levels; i++) counts[pilotChestPackCount(firstLevel + i) - 1]++;
  state.chestRewards = counts;
}

export function takePilotChestRewards(chests, sizes, count) {
  const legacy = chests - sizes.reduce((sum, n) => sum + n, 0);
  let wanted = count;
  const groups = [];
  const record = (available, packs, oldOdds) => {
    const taken = Math.min(available, wanted);
    if (taken) groups.push({count:taken, packs, oldOdds});
    wanted -= taken;
    return available - taken;
  };
  record(legacy, 1, true);
  const remaining = sizes.map((n, i) => record(n, i + 1, false));
  return {groups, remaining};
}

export function rollChestPack(basic, shelfKinds, kinds, oldOdds, random = Math.random) {
  let draw = random() * 100;
  const [tier] = CHEST_ODDS.find(([, weight]) => (draw -= weight) < 0);
  if (tier === 'base') return basic;
  const pool = shelfKinds(tier);
  if (!pool.length) return basic;
  const adjustedPurple = !oldOdds && tier === 'purple' &&
    pool.includes('acgnStar') && pool.includes('acgnTen');
  const pick = random();
  const kind = adjustedPurple ? (pick < .8 ? 'acgnStar' : 'acgnTen') : pool[Math.floor(pick * pool.length)];
  const size = tier === 'normal' ? (random() < .5 ? 3 : 5) : tier === 'blue' ? 3 : kinds[kind].size ?? (kind === 'mega' ? 10 : 1);
  return kind + ':' + size;
}
