export const LEVEL_CELLS=10,LEVEL_CHARGE=[1,2,4,8,16],LEVEL_REFERENCE=100;

export function createLevelWeights(baseWeights) {
const LEVEL_FULL=baseWeights.slice();
const LEVEL_START=[40000,10000,400,20,1];
function originalLevelWeights(lv){
  const k=.045,t=(1-Math.exp(-k*(lv-1)))/(1-Math.exp(-k*(LEVEL_REFERENCE-1)));
  return LEVEL_START.map((a,i)=>a**(1-t)*LEVEL_FULL[i]**t);
}
function weightShares(weights){
  const total=weights.reduce((sum,w)=>sum+w,0);
  return weights.map(w=>w/total);
}
const LEVEL_REFERENCE_SHARES=weightShares(LEVEL_FULL);
const LEVEL_NEXT_SHARES=weightShares(originalLevelWeights(LEVEL_REFERENCE+1));
// Keep the original first step past 100, then taper toward each target.
const HIGH_LEVEL_CURVES=[.10,.01,.001].map((target,i)=>{
  const tier=i+2,start=LEVEL_REFERENCE_SHARES[tier],gap=target-start;
  const rate=Math.log1p(-(LEVEL_NEXT_SHARES[tier]-start)/gap);
  return {start,gap,rate};
});
function levelWeights(lv){
  const weights=originalLevelWeights(lv),extra=lv-LEVEL_REFERENCE;
  if(extra<=0)return weights;
  const rare=weightShares(weights)[1];
  const high=HIGH_LEVEL_CURVES.map(({start,gap,rate})=>start-gap*Math.expm1(rate*extra));
  return [1-rare-high.reduce((sum,p)=>sum+p,0),rare,...high];
}

return levelWeights;
}

export const PILOT_BATCH_LEVEL = 12;
export const PILOT_UR_PITY_EXP = 990;

export function levelCost(level, pilot) {
  if (!pilot) return LEVEL_CELLS;
  if (level < 5) return 12;
  if (level < 20) return 20;
  if (level < 50) return 30;
  if (level < 100) return 40;
  return 50;
}

const hasLifetimeExperience = level => Number.isSafeInteger(level?.lifetimeExp) && level.lifetimeExp >= 0;

export function validLevel(raw, pilot) {
  if (pilot && raw?.lifetimeExp !== undefined && !hasLifetimeExperience(raw)) return false;
  return Number.isSafeInteger(raw?.lv) && raw.lv >= 1 &&
    Number.isSafeInteger(raw.charge) && raw.charge >= 0 && raw.charge < levelCost(raw.lv, pilot && hasLifetimeExperience(raw));
}

export function readLevel(raw, pilot) {
  const modern = pilot && hasLifetimeExperience(raw);
  const valid = validLevel(raw, pilot);
  const lv = valid ? raw.lv : 1;
  const oldCharge = valid ? raw.charge : 0;
  const charge = pilot && !modern ? Math.floor(oldCharge * levelCost(lv, true) / LEVEL_CELLS) : oldCharge;
  const tints = Array.from({length:charge}, (_, i) => {
    const source = pilot && !modern ? Math.floor(i * LEVEL_CELLS / levelCost(lv, true)) : i;
    return Array.isArray(raw?.tints) ? Math.max(0, Math.min(4, raw.tints[source] | 0)) : 0;
  });
  const level = {lv, charge, tints};
  if (pilot) level.lifetimeExp = modern && valid ? raw.lifetimeExp :
    Math.min(Number.MAX_SAFE_INTEGER, (lv - 1) * LEVEL_CELLS + oldCharge);
  return level;
}

// Shared by saved awards and simulated draws. Preview draws omit the tint array.
export function creditExperience(level, points, tier, pilot) {
  const before = level.lv;
  if (pilot) level.lifetimeExp = Math.min(Number.MAX_SAFE_INTEGER, level.lifetimeExp + points);
  let remaining = points;
  while (remaining > 0) {
    const needed = levelCost(level.lv, pilot);
    const amount = Math.min(remaining, needed - level.charge);
    level.charge += amount;
    remaining -= amount;
    if (level.tints) for (let i = 0; i < amount; i++) level.tints.push(tier);
    if (level.charge === needed) {
      level.lv++;
      level.charge = 0;
      if (level.tints) level.tints.length = 0;
    }
  }
  return level.lv - before;
}

export function urPityUnlocked(level, pilot) {
  return pilot ? level.lifetimeExp >= PILOT_UR_PITY_EXP : level.lv >= LEVEL_REFERENCE;
}
